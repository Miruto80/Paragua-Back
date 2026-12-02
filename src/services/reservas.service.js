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
      estado: 'en_curso',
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

export const getReservas = async () => {
  try {
    return await Reservas.findAll({ include: incluirRelaciones });
  } catch (error) {
    throw new Error('Error al obtener las reservas', { cause: error });
  }
};

export const getReservaById = async (id) => {
  try {
    return await Reservas.findByPk(id, { include: incluirRelaciones });
  } catch (error) {
    throw new Error('Error al obtener la reserva', { cause: error });
  }
};