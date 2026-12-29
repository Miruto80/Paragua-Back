import { randomUUID } from 'node:crypto';
import { mkdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
import sequelize from '../database/db.js';
import {
  Alquileres,
  Clientes,
  Habitaciones,
  Pagos,
  Reservas
} from '../models/index.js';
import { buscarOCrearCliente, getClienteByUsuarioAuth } from './clientes.service.js';

const incluirRelaciones = [
  { association: 'cliente' },
  { association: 'habitacion' },
  { association: 'pagos' },
  { association: 'alquiler' }
];
const directorioComprobantes = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/pagos'
);
const rutaComprobantePublica = '/uploads/pagos/';

const errorSolicitud = (mensaje, statusCode = 400) => {
  const error = new Error(mensaje);
  error.statusCode = statusCode;
  return error;
};

const obtenerAbonoConfirmadoEnEuros = async (reservaId, transaction) => {
  const pagos = await Pagos.findAll({
    attributes: ['monto', 'moneda', 'tasa_cambio'],
    where: { reserva_id: reservaId, tipo: 'pago', estado: 'confirmado' },
    transaction
  });

  const totalCentimos = pagos.reduce((total, pago) => {
    const monto = Number(pago.monto);
    let montoEnEuros;
    if (pago.moneda === 'EUR') {
      montoEnEuros = monto;
    } else if (pago.moneda === 'VES') {
      const tasaCambio = Number(pago.tasa_cambio);
      if (!Number.isFinite(tasaCambio) || tasaCambio <= 0) {
        throw errorSolicitud(
          'No se puede verificar el abono: falta una tasa de cambio válida en un pago en VES',
          409
        );
      }
      montoEnEuros = monto / tasaCambio;
    } else {
      throw errorSolicitud(
        `No se puede verificar el abono de un pago en ${pago.moneda}`,
        409
      );
    }

    return total + Math.round((montoEnEuros + Number.EPSILON) * 100);
  }, 0);
  return totalCentimos / 100;
};

const actualizarVencimientoReserva = async (reserva, transaction, fechaHoy) => {
  if (
    reserva.estado !== 'pendiente' ||
    !reserva.fecha_limite_pago ||
    reserva.fecha_limite_pago >= fechaHoy
  ) {
    return false;
  }

  const abonoConfirmado = await obtenerAbonoConfirmadoEnEuros(reserva.id, transaction);
  const estado = abonoConfirmado >= Number(reserva.monto_abono_requerido)
    ? 'confirmada'
    : 'cancelada';
  await reserva.update({ estado }, { transaction });
  return estado === 'cancelada';
};

const actualizarReservasVencidas = async (transaction) => {
  const fechaHoy = new Date().toISOString().slice(0, 10);
  const reservasVencidas = await Reservas.findAll({
    where: {
      estado: 'pendiente',
      fecha_limite_pago: { [Op.lt]: fechaHoy }
    },
    transaction,
    lock: transaction.LOCK.UPDATE
  });

  for (const reserva of reservasVencidas) {
    await actualizarVencimientoReserva(reserva, transaction, fechaHoy);
  }

  const reservasConPagosConfirmados = await Reservas.findAll({
    attributes: ['id', 'monto_abono_requerido', 'estado'],
    where: { estado: 'pendiente' },
    include: [{
      association: 'pagos',
      attributes: [],
      where: { tipo: 'pago', estado: 'confirmado' },
      required: true
    }],
    transaction,
    lock: transaction.LOCK.UPDATE
  });

  for (const reserva of reservasConPagosConfirmados) {
    const abonoConfirmado = await obtenerAbonoConfirmadoEnEuros(reserva.id, transaction);
    if (abonoConfirmado >= Number(reserva.monto_abono_requerido)) {
      await reserva.update({ estado: 'confirmada' }, { transaction });
    }
  }
};

const validarDisponibilidad = async (habitaciones, fechaEntrada, fechaSalida, transaction) => {
  const ids = habitaciones.map(({ habitacion_id }) => habitacion_id);
  const disponibles = await Habitaciones.findAll({
    // La disponibilidad la deciden las fechas; solo se excluyen las inactivas.
    where: { id: { [Op.in]: ids }, estatus: { [Op.ne]: 'inactiva' } },
    transaction,
    lock: transaction.LOCK.UPDATE
  });
  if (disponibles.length !== ids.length) {
    throw errorSolicitud('Una o más habitaciones ya no están disponibles', 409);
  }

  const reservaExistente = await Reservas.findOne({
    attributes: ['id'],
    where: {
      habitacion_id: { [Op.in]: ids },
      estado: { [Op.ne]: 'cancelada' },
      fecha_entrada: { [Op.lt]: fechaSalida },
      fecha_salida: { [Op.gt]: fechaEntrada }
    },
    transaction
  });
  const alquilerExistente = await Alquileres.findOne({
    attributes: ['id'],
    include: [{
      association: 'habitaciones',
      attributes: [],
      where: { habitacion_id: { [Op.in]: ids } },
      required: true
    }],
    where: {
      estado: { [Op.in]: ['en_curso', 'pendiente_checkout'] },
      fecha_entrada: { [Op.lt]: fechaSalida },
      fecha_salida: { [Op.gt]: fechaEntrada }
    },
    transaction
  });
  if (reservaExistente || alquilerExistente) {
    throw errorSolicitud('Una o más habitaciones ya no están disponibles para esas fechas', 409);
  }
  return disponibles;
};

const obtenerClientePresencial = async (datosCliente) => {
  const clienteExistente = await Clientes.findOne({
    where: { cedula: datosCliente.cedula.trim() }
  });
  if (clienteExistente) return clienteExistente;

  try {
    return await buscarOCrearCliente(datosCliente);
  } catch (error) {
    if (error.message?.startsWith('Ya existe un cliente')) error.statusCode = 409;
    throw error;
  }
};

const aCentimos = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100);

// Reparte un pago único entre las reservas de un grupo (todo en céntimos).
// Primero cubre el abono mínimo de cada habitación y el excedente se reparte
// en proporción al saldo que le queda a cada una, sin pasar de su total.
const repartirPago = (montoCentimos, detalles) => {
  const asignado = detalles.map(({ abonoCentimos }) => abonoCentimos);
  let excedente = montoCentimos - asignado.reduce((suma, centimos) => suma + centimos, 0);
  const saldos = detalles.map(({ totalCentimos, abonoCentimos }) => totalCentimos - abonoCentimos);
  const saldoTotal = saldos.reduce((suma, centimos) => suma + centimos, 0);

  if (excedente > 0 && saldoTotal > 0) {
    const excedenteInicial = excedente;
    saldos.forEach((saldo, indice) => {
      const extra = Math.min(saldo, Math.floor((excedenteInicial * saldo) / saldoTotal));
      asignado[indice] += extra;
      excedente -= extra;
    });
    for (let indice = 0; excedente > 0 && indice < asignado.length; indice += 1) {
      const libre = detalles[indice].totalCentimos - asignado[indice];
      const extra = Math.min(libre, excedente);
      asignado[indice] += extra;
      excedente -= extra;
    }
  }
  return asignado;
};

export const crearReservaEnLinea = async (body, archivo) => {
  let archivoMovido = false;
  let rutaArchivo;

  try {
    const solicitud = {
      cliente: body.cliente,
      habitaciones: body.habitaciones,
      fechaEntrada: body.fecha_entrada,
      fechaSalida: body.fecha_salida,
      datosPago: {
        banco_origen: body.banco_origen,
        banco_destino: body.banco_destino,
        telefono_emisor: body.telefono_emisor,
        referencia: body.referencia
      }
    };
    let tasaCambio;
    try {
      const respuesta = await fetch('https://ve.dolarapi.com/v1/euros/oficial');
      if (!respuesta.ok) throw new Error(`Error HTTP: ${respuesta.status}`);
      const datos = await respuesta.json();
      tasaCambio = Number(datos.promedio);
      if (!Number.isFinite(tasaCambio) || tasaCambio <= 0) {
        throw new Error('La tasa oficial recibida no es válida');
      }
    } catch (error) {
      throw errorSolicitud(`No se pudo consultar la tasa oficial: ${error.message}`, 503);
    }
    const noches = (Date.parse(`${solicitud.fechaSalida}T00:00:00Z`) -
      Date.parse(`${solicitud.fechaEntrada}T00:00:00Z`)) / 86400000;
    const nombreArchivo = `${randomUUID()}${path.extname(archivo.originalname).toLowerCase()}`;
    rutaArchivo = path.join(directorioComprobantes, nombreArchivo);
    const comprobante = `${rutaComprobantePublica}${nombreArchivo}`;

    await mkdir(directorioComprobantes, { recursive: true });
    await rename(archivo.path, rutaArchivo);
    archivoMovido = true;

    return await sequelize.transaction(async (transaction) => {
      const habitacionesDisponibles = await validarDisponibilidad(
        solicitud.habitaciones,
        solicitud.fechaEntrada,
        solicitud.fechaSalida,
        transaction
      );
      const habitacionesPorId = new Map(
        habitacionesDisponibles.map((habitacion) => [Number(habitacion.id), habitacion])
      );
      const cedula = solicitud.cliente.cedula.trim();
      const email = solicitud.cliente.email?.trim().toLowerCase() || null;
      const clienteExistente = await Clientes.findOne({
        where: { cedula },
        transaction
      });
      const clientePorCorreo = email
        ? await Clientes.findOne({ where: { email }, transaction })
        : null;
      if (
        clientePorCorreo &&
        clientePorCorreo.cedula !== cedula &&
        (!clienteExistente || clientePorCorreo.id !== clienteExistente.id)
      ) {
        throw errorSolicitud('El correo electrónico ya está asociado a otro huésped', 409);
      }
      const cliente = clienteExistente || await Clientes.create({
        nombres: solicitud.cliente.nombres.trim(),
        apellidos: solicitud.cliente.apellidos.trim(),
        cedula,
        telefono: solicitud.cliente.telefono.trim(),
        email,
        activo: true
      }, { transaction });
      const reservas = [];
      const grupoId = randomUUID();

      for (const seleccion of solicitud.habitaciones) {
        const habitacion = habitacionesPorId.get(seleccion.habitacion_id);
        if (seleccion.cantidad_personas > habitacion.capacidad) {
          throw errorSolicitud(`La habitación ${habitacion.numero} no tiene capacidad para ese grupo`);
        }
        const precio = Number(habitacion.precio_por_persona);
        if (!Number.isFinite(precio) || precio <= 0) {
          throw errorSolicitud(`La habitación ${habitacion.numero} no tiene una tarifa válida`);
        }
        const montoTotal = Number((precio * seleccion.cantidad_personas * noches).toFixed(2));
        const montoAbono = Number((montoTotal * 0.2).toFixed(2));
        const reserva = await Reservas.create({
          grupo_id: grupoId,
          cliente_id: cliente.id,
          habitacion_id: habitacion.id,
          fecha_entrada: solicitud.fechaEntrada,
          fecha_salida: solicitud.fechaSalida,
          cantidad_personas: seleccion.cantidad_personas,
          noches,
          precio_por_persona: precio,
          monto_total: montoTotal,
          monto_abono_requerido: montoAbono,
          modalidad: 'online',
          estado: 'pendiente'
        }, { transaction });
        await Pagos.create({
          reserva_id: reserva.id,
          tipo: 'pago',
          metodo_pago: 'transferencia',
          estado: 'pendiente',
          monto: Number((montoAbono * tasaCambio).toFixed(2)),
          moneda: 'VES',
          tasa_cambio: tasaCambio,
          referencia: solicitud.datosPago.referencia,
          comprobante,
          observaciones: JSON.stringify({
            banco_origen: solicitud.datosPago.banco_origen,
            banco_destino: solicitud.datosPago.banco_destino,
            telefono_emisor: solicitud.datosPago.telefono_emisor
          })
        }, { transaction });
        reservas.push(reserva);
      }

      return reservas;
    });
  } catch (error) {
    const rutaLimpiar = archivoMovido ? rutaArchivo : archivo?.path;
    if (rutaLimpiar) {
      try {
        await unlink(rutaLimpiar);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.error(`No se pudo eliminar el comprobante ${rutaLimpiar}:`, cleanupError);
        }
      }
    }
    throw error;
  }
};

export const crearReservaPresencial = async (body, usuarioId = null) => {
  const solicitud = {
    cliente: body.cliente,
    habitaciones: body.habitaciones,
    fechaEntrada: body.fecha_entrada,
    fechaSalida: body.fecha_salida,
    pago: body.pago
  };
  const noches = (Date.parse(`${solicitud.fechaSalida}T00:00:00Z`) -
    Date.parse(`${solicitud.fechaEntrada}T00:00:00Z`)) / 86400000;

  const cliente = await obtenerClientePresencial(solicitud.cliente);

  return sequelize.transaction(async (transaction) => {
    const habitacionesDisponibles = await validarDisponibilidad(
      solicitud.habitaciones,
      solicitud.fechaEntrada,
      solicitud.fechaSalida,
      transaction
    );
    const habitacionesPorId = new Map(
      habitacionesDisponibles.map((habitacion) => [Number(habitacion.id), habitacion])
    );
    const grupoId = randomUUID();

    // Los precios salen siempre de la base de datos, nunca del cliente.
    const detalles = solicitud.habitaciones.map((seleccion) => {
      const habitacion = habitacionesPorId.get(seleccion.habitacion_id);
      if (seleccion.cantidad_personas > habitacion.capacidad) {
        throw errorSolicitud(`La habitación ${habitacion.numero} no tiene capacidad para ese grupo`);
      }
      const precio = Number(habitacion.precio_por_persona);
      if (!Number.isFinite(precio) || precio <= 0) {
        throw errorSolicitud(`La habitación ${habitacion.numero} no tiene una tarifa válida`);
      }
      const montoTotal = Number((precio * seleccion.cantidad_personas * noches).toFixed(2));
      const montoAbono = Number((montoTotal * 0.2).toFixed(2));
      return {
        habitacion,
        cantidadPersonas: seleccion.cantidad_personas,
        precio,
        montoTotal,
        montoAbono,
        totalCentimos: aCentimos(montoTotal),
        abonoCentimos: aCentimos(montoAbono)
      };
    });

    let pagosCentimos = null;
    if (solicitud.pago) {
      const totalCentimos = detalles.reduce((suma, { totalCentimos: valor }) => suma + valor, 0);
      const abonoCentimos = detalles.reduce((suma, { abonoCentimos: valor }) => suma + valor, 0);
      const montoCentimos = solicitud.pago.monto == null
        ? abonoCentimos
        : aCentimos(solicitud.pago.monto);
      if (montoCentimos < abonoCentimos) {
        throw errorSolicitud('El abono debe ser igual o mayor al 20% del total de la reserva');
      }
      if (montoCentimos > totalCentimos) {
        throw errorSolicitud('El abono no puede superar el total de la reserva');
      }
      pagosCentimos = repartirPago(montoCentimos, detalles);
    }

    for (const [indice, detalle] of detalles.entries()) {
      const pagoCentimos = pagosCentimos?.[indice] ?? 0;
      const abonoCubierto = pagosCentimos !== null && pagoCentimos >= detalle.abonoCentimos;
      const reserva = await Reservas.create({
        grupo_id: grupoId,
        cliente_id: cliente.id,
        habitacion_id: detalle.habitacion.id,
        usuario_id: usuarioId,
        fecha_entrada: solicitud.fechaEntrada,
        fecha_salida: solicitud.fechaSalida,
        cantidad_personas: detalle.cantidadPersonas,
        noches,
        precio_por_persona: detalle.precio,
        monto_total: detalle.montoTotal,
        monto_abono_requerido: detalle.montoAbono,
        modalidad: 'presencial',
        estado: abonoCubierto ? 'confirmada' : 'pendiente'
      }, { transaction });

      if (pagoCentimos > 0) {
        // El pago se recibe en recepción, así que entra ya confirmado.
        await Pagos.create({
          reserva_id: reserva.id,
          usuario_id: usuarioId,
          tipo: 'pago',
          metodo_pago: solicitud.pago.metodo_pago,
          estado: 'confirmado',
          monto: pagoCentimos / 100,
          moneda: 'EUR',
          referencia: solicitud.pago.referencia || null,
          observaciones: detalles.length > 1
            ? `Pago presencial repartido entre ${detalles.length} habitaciones (grupo ${grupoId})`
            : null
        }, { transaction });
      }
    }

    return Reservas.findAll({
      where: { grupo_id: grupoId },
      include: incluirRelaciones,
      order: [['id', 'ASC']],
      transaction
    });
  });
};

export const getReservas = async () => {
  try {
    return await sequelize.transaction(async (transaction) => {
      await actualizarReservasVencidas(transaction);
      return Reservas.findAll({ include: incluirRelaciones, transaction });
    });
  } catch (error) {
    throw new Error('Error al obtener las reservas', { cause: error });
  }
};

export const getReservaById = async (id) => {
  try {
    return await sequelize.transaction(async (transaction) => {
      await actualizarReservasVencidas(transaction);
      return Reservas.findByPk(id, { include: incluirRelaciones, transaction });
    });
  } catch (error) {
    throw new Error('Error al obtener la reserva', { cause: error });
  }
};

const extraerMotivoRechazo = (observaciones) => {
  if (!observaciones) return null;
  const linea = String(observaciones)
    .split('\n')
    .find((l) => l.trim().startsWith('Motivo de rechazo:'));
  return linea ? linea.replace(/^Motivo de rechazo:\s*/i, '').trim() : null;
};

const incluirRelacionesMisReservas = [
  {
    association: 'habitacion',
    attributes: ['id', 'numero', 'piso', 'capacidad', 'descripcion']
  },
  {
    association: 'pagos',
    attributes: { exclude: ['usuario_id', 'alquiler_id'] },
    separate: true,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    required: false
  }
];

const ESTADO_PRIORIDAD = {
  pendiente: 1,
  confirmada: 2,
  en_curso: 3,
  finalizada: 4,
  cancelada: 5
};

const PAGO_PRIORIDAD = {
  anulado: 1,
  pendiente: 2,
  confirmado: 3
};

const resolverEstadoGrupo = (estados) => (
  [...estados].sort(
    (a, b) => (ESTADO_PRIORIDAD[a] ?? 99) - (ESTADO_PRIORIDAD[b] ?? 99)
  )[0] || 'pendiente'
);

export const getMisReservas = async (usuarioAuth) => {
  try {
    const cliente = await getClienteByUsuarioAuth(usuarioAuth);
    if (!cliente) return [];

    const filas = await sequelize.transaction(async (transaction) => {
      await actualizarReservasVencidas(transaction);
      return Reservas.findAll({
        where: { cliente_id: cliente.id },
        include: incluirRelacionesMisReservas,
        order: [['fecha_entrada', 'DESC'], ['id', 'DESC']],
        transaction
      });
    });

    const grupos = new Map();

    for (const fila of filas) {
      const clave = fila.grupo_id || `res-${fila.id}`;
      const subtotal = Number(fila.monto_total || 0);
      const abono = Number(fila.monto_abono_requerido || 0);

      if (!grupos.has(clave)) {
        const codigoCorto = String(fila.grupo_id || fila.id).slice(0, 8).toUpperCase();
        grupos.set(clave, {
          grupo_id: clave,
          codigo: `LP-${codigoCorto}`,
          fecha_entrada: fila.fecha_entrada,
          fecha_salida: fila.fecha_salida,
          noches: Number(fila.noches || 1),
          modalidad: fila.modalidad,
          estados: new Set([fila.estado]),
          estado: fila.estado,
          habitaciones: [],
          monto_total: 0,
          monto_abono_requerido: 0,
          pagos: [],
          _pagosVistos: new Set()
        });
      }

      const grupo = grupos.get(clave);
      grupo.estados.add(fila.estado);
      grupo.estado = resolverEstadoGrupo(grupo.estados);
      grupo.monto_total = Number((grupo.monto_total + subtotal).toFixed(2));
      grupo.monto_abono_requerido = Number((grupo.monto_abono_requerido + abono).toFixed(2));

      grupo.habitaciones.push({
        id: fila.id,
        habitacion_id: fila.habitacion_id,
        numero: fila.habitacion?.numero ?? String(fila.habitacion_id),
        cantidad_personas: Number(fila.cantidad_personas || 1),
        subtotal,
        estado: fila.estado
      });

      for (const pago of fila.pagos || []) {
        if (grupo._pagosVistos.has(pago.id)) continue;
        grupo._pagosVistos.add(pago.id);

        const montoNum = Number(pago.monto || 0);
        const tasa = Number(pago.tasa_cambio || 0);
        const montoEur = pago.moneda === 'VES' && tasa > 0
          ? Number((montoNum / tasa).toFixed(2))
          : montoNum;

        grupo.pagos.push({
          id: pago.id,
          estado: pago.estado,
          monto: montoEur,
          moneda_original: pago.moneda,
          monto_original: montoNum,
          referencia: pago.referencia,
          metodo_pago: pago.metodo_pago,
          motivo: pago.estado === 'anulado'
            ? extraerMotivoRechazo(pago.observaciones)
            : null,
          createdAt: pago.createdAt
        });
      }
    }

    return Array.from(grupos.values()).map(({ estados, _pagosVistos, ...grupo }) => ({
      ...grupo,
      pagos: grupo.pagos.sort(
        (a, b) => (PAGO_PRIORIDAD[a.estado] ?? 99) - (PAGO_PRIORIDAD[b.estado] ?? 99)
      )
    }));
  } catch (error) {
    throw new Error('Error al obtener tus reservas', { cause: error });
  }
};

export const patchPagoReserva = async (
  reservaId,
  pagoId,
  estado,
  motivo,
  usuarioId
) => {
  const resultado = await sequelize.transaction(async (transaction) => {
    const reserva = await Reservas.findByPk(reservaId, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!reserva) throw errorSolicitud('Reserva no encontrada', 404);

    const pago = await Pagos.findOne({
      where: { id: pagoId, reserva_id: reserva.id, tipo: 'pago' },
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!pago) throw errorSolicitud('Pago no encontrado para esta reserva', 404);
    if (pago.estado !== 'pendiente') {
      throw errorSolicitud('Solo se pueden revisar pagos pendientes', 409);
    }
    if (!['pendiente', 'confirmada'].includes(reserva.estado)) {
      throw errorSolicitud(
        'Solo se pueden revisar pagos de reservas pendientes o confirmadas',
        409
      );
    }

    const fechaHoy = new Date().toISOString().slice(0, 10);
    const vencida = await actualizarVencimientoReserva(reserva, transaction, fechaHoy);
    if (vencida) return { expirada: true };

    const observaciones = estado === 'anulado'
      ? [
        pago.observaciones?.trim(),
        `Motivo de rechazo: ${motivo.trim()}`
      ].filter(Boolean).join('\n')
      : pago.observaciones;
    await pago.update({
      estado,
      usuario_id: usuarioId || pago.usuario_id,
      observaciones
    }, { transaction });

    const abonoConfirmado = await obtenerAbonoConfirmadoEnEuros(
      reserva.id,
      transaction
    );
    await reserva.update({
      estado: abonoConfirmado >= Number(reserva.monto_abono_requerido)
        ? 'confirmada'
        : 'pendiente'
    }, { transaction });

    return {
      pago: await Pagos.findByPk(pago.id, { transaction }),
      reserva: await Reservas.findByPk(reserva.id, { transaction })
    };
  });

  if (resultado.expirada) {
    throw errorSolicitud(
      'Venció el plazo de pago y la reserva fue cancelada por falta del abono mínimo confirmado',
      409
    );
  }
  return resultado;
};

export const patchCancelarReserva = async (id) => sequelize.transaction(async (transaction) => {
  const reserva = await Reservas.findByPk(id, {
    transaction,
    lock: transaction.LOCK.UPDATE
  });
  if (!reserva) throw errorSolicitud('Reserva no encontrada', 404);
  if (reserva.estado === 'cancelada') return reserva;
  if (!['pendiente', 'confirmada'].includes(reserva.estado)) {
    throw errorSolicitud('Solo se pueden cancelar reservas pendientes o confirmadas', 409);
  }

  const alquiler = await Alquileres.findOne({
    attributes: ['id'],
    where: { reserva_id: reserva.id },
    transaction
  });
  if (alquiler) {
    throw errorSolicitud('No se puede cancelar una reserva asociada a un alquiler', 409);
  }

  await reserva.update({ estado: 'cancelada' }, { transaction });
  return Reservas.findByPk(id, { include: incluirRelaciones, transaction });
});