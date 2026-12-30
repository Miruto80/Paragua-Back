import { Op } from 'sequelize';
import sequelize from '../database/db.js';
import {
  Alquileres,
  AlquilerHabitaciones,
  Clientes,
  Habitaciones,
  Pagos,
  Reservas
} from '../models/index.js';

const incluirAlquiler = [
  {
    association: 'cliente',
    attributes: ['id', 'nombres', 'apellidos', 'cedula', 'telefono', 'email']
  },
  {
    association: 'reserva',
    attributes: ['id', 'estado']
  },
  {
    association: 'usuario',
    attributes: ['id', 'nombres', 'apellidos']
  },
  {
    association: 'habitaciones',
    attributes: [
      'id',
      'habitacion_id',
      'cantidad_personas',
      'precio_por_persona',
      'monto_total',
      'fecha_salida_real',
      'estado_llave',
      'fecha_devolucion_llave',
      'llave_recibida_por_usuario_id'
    ],
    include: [
      {
        association: 'habitacion',
        attributes: ['id', 'numero', 'capacidad']
      },
      {
        association: 'usuario_recibe_llave',
        attributes: ['id', 'nombres', 'apellidos']
      }
    ]
  },
  {
    association: 'pagos'
  }
];

const errorSolicitud = (mensaje, statusCode = 400) => {
  const error = new Error(mensaje);
  error.statusCode = statusCode;
  return error;
};

const calcularNoches = (fechaEntrada, fechaSalida) => (
  (
    Date.parse(`${fechaSalida}T00:00:00Z`) -
    Date.parse(`${fechaEntrada}T00:00:00Z`)
  ) / 86400000
);

const esFechaValida = (valor) => (
  typeof valor === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
  !Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) &&
  new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) === valor
);

const obtenerFechaHoraCaracas = () => {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value])
  );

  return {
    fecha: `${partes.year}-${partes.month}-${partes.day}`,
    hora: Number(partes.hour)
  };
};

const actualizarAlquileresVencidos = async (transaction) => {
  const { fecha, hora } = obtenerFechaHoraCaracas();

  const salidasVencidas = [
    { fecha_salida: { [Op.lt]: fecha } }
  ];

  if (hora >= 12) {
    salidasVencidas.push({ fecha_salida: fecha });
  }

  await Alquileres.update(
    { estado: 'pendiente_checkout' },
    {
      where: {
        estado: 'en_curso',
        [Op.or]: salidasVencidas
      },
      transaction
    }
  );
};

// Convierte los pagos a céntimos de euro para comparar saldos.
const convertirPagoAEurosCentimos = (pago, tasaCambioVES = null) => {
  const monto = Number(pago.monto);
  const moneda = pago.moneda || 'EUR';

  if (!Number.isFinite(monto) || monto <= 0) {
    throw errorSolicitud('El monto del pago no es válido');
  }

  if (moneda === 'EUR') {
    return Math.round(monto * 100);
  }

  if (moneda === 'VES') {
    const tasaCambio = Number(
      pago.tasa_cambio ?? tasaCambioVES
    );

    if (!Number.isFinite(tasaCambio) || tasaCambio <= 0) {
      throw errorSolicitud(
        'El pago en VES requiere una tasa de cambio válida',
        409
      );
    }

    return Math.round((monto / tasaCambio) * 100);
  }

  throw errorSolicitud(
    `No se puede calcular el saldo de un pago en ${moneda}`,
    409
  );
};

// Obtiene los pagos confirmados de una reserva expresados en euros.
const obtenerPagosConfirmadosEnEurosCentimos = async (
  reservaId,
  transaction
) => {
  const pagos = await Pagos.findAll({
    attributes: ['monto', 'moneda', 'tasa_cambio'],
    where: {
      reserva_id: reservaId,
      tipo: 'pago',
      estado: 'confirmado'
    },
    transaction
  });

  return pagos.reduce(
    (total, pago) => (
      total + convertirPagoAEurosCentimos(pago)
    ),
    0
  );
};

// Consulta la tasa oficial del euro.
const obtenerTasaCambioEuro = async () => {
  try {
    const respuesta = await fetch(
      'https://ve.dolarapi.com/v1/euros/oficial'
    );

    if (!respuesta.ok) {
      throw new Error(`Error HTTP: ${respuesta.status}`);
    }

    const datos = await respuesta.json();
    const tasa = Number(datos.promedio);

    if (!Number.isFinite(tasa) || tasa <= 0) {
      throw new Error('La tasa oficial recibida no es válida');
    }

    return tasa;
  } catch (error) {
    throw errorSolicitud(
      `No se pudo consultar la tasa oficial del euro: ${error.message}`,
      503
    );
  }
};

// Busca una reserva y sus relaciones.
const cargarReserva = async (id, transaction) => {
  const opciones = transaction
    ? {
        transaction,
        lock: transaction.LOCK.UPDATE
      }
    : undefined;

  const reserva = await Reservas.findByPk(id, opciones);

  if (!reserva) {
    return null;
  }

  return Reservas.findByPk(id, {
    include: [
      { association: 'cliente' },
      { association: 'habitacion' },
      { association: 'pagos' },
      {
        association: 'alquiler',
        attributes: ['id']
      }
    ],
    transaction
  });
};

export const getAlquileres = async () => {
  try {
    return await sequelize.transaction(async (transaction) => {
      await actualizarAlquileresVencidos(transaction);

      return Alquileres.findAll({
        include: incluirAlquiler,
        order: [['id', 'DESC']],
        transaction
      });
    });
  } catch (error) {
    console.error('Error al obtener los alquileres:', error);

    throw new Error('Error al obtener los alquileres', {
      cause: error
    });
  }
};

export const getAlquilerById = async (id) => {
  try {
    return await sequelize.transaction(async (transaction) => {
      await actualizarAlquileresVencidos(transaction);

      return Alquileres.findByPk(id, {
        include: incluirAlquiler,
        transaction
      });
    });
  } catch (error) {
    throw new Error('Error al obtener el alquiler', {
      cause: error
    });
  }
};

export const getDatosReservaAlquiler = async (id) => {
  try {
    const reserva = await cargarReserva(id);

    if (!reserva) {
      return null;
    }

    return {
      reserva: reserva.toJSON(),
      cliente: reserva.cliente,
      fecha_entrada: reserva.fecha_entrada,
      fecha_salida: reserva.fecha_salida,
      noches: reserva.noches,
      monto_total: reserva.monto_total,
      con_mascota: reserva.con_mascota,
      habitaciones: [
        {
          habitacion_id: reserva.habitacion_id,
          numero: reserva.habitacion?.numero,
          cantidad_personas: reserva.cantidad_personas,
          precio_por_persona: reserva.precio_por_persona,
          monto_total: reserva.monto_total
        }
      ],
      alquiler_existente: Boolean(reserva.alquiler)
    };
  } catch (error) {
    throw new Error(
      'Error al consultar los datos de la reserva',
      { cause: error }
    );
  }
};

// Busca o registra al cliente.
const obtenerCliente = async (datos, transaction) => {
  const nombres = datos.nombres.trim();
  const apellidos = datos.apellidos.trim();
  const cedula = datos.cedula.trim();
  const telefono = datos.telefono.trim();
  const email = datos.email?.trim().toLowerCase() || null;

  const cliente = await Clientes.findOne({
    where: { cedula },
    transaction
  });

  if (cliente) {
    return cliente;
  }

  if (email) {
    const clientePorCorreo = await Clientes.findOne({
      where: { email },
      transaction
    });

    if (clientePorCorreo) {
      throw errorSolicitud(
        'El correo electrónico ya está asociado a otro huésped',
        409
      );
    }
  }

  return Clientes.create(
    {
      nombres,
      apellidos,
      cedula,
      telefono,
      email,
      activo: true
    },
    { transaction }
  );
};

// Obtiene y valida las habitaciones seleccionadas.
const obtenerHabitaciones = async (selecciones, transaction) => {
  const identificadores = new Set();
  const habitaciones = [];

  if (!Array.isArray(selecciones) || selecciones.length === 0) {
    throw errorSolicitud('Debe seleccionar al menos una habitación');
  }

  for (const seleccion of selecciones) {
    const habitacion = seleccion.habitacion_id
      ? await Habitaciones.findByPk(
          seleccion.habitacion_id,
          {
            transaction,
            lock: transaction.LOCK.UPDATE
          }
        )
      : await Habitaciones.findOne({
          where: { numero: seleccion.numero },
          transaction,
          lock: transaction.LOCK.UPDATE
        });

    if (!habitacion) {
      throw errorSolicitud(
        `No se encontró la habitación ${
          seleccion.numero || seleccion.habitacion_id
        }`,
        404
      );
    }

    if (identificadores.has(habitacion.id)) {
      throw errorSolicitud(
        'No se puede incluir la misma habitación más de una vez'
      );
    }

    identificadores.add(habitacion.id);

    const cantidadPersonas = Number(
      seleccion.cantidad_personas
    );

    const precio = Number(
      seleccion.precio_por_persona ??
      habitacion.precio_por_persona
    );

    if (
      !Number.isInteger(cantidadPersonas) ||
      cantidadPersonas <= 0
    ) {
      throw errorSolicitud(
        `La cantidad de personas de la habitación ${habitacion.numero} no es válida`
      );
    }

    if (cantidadPersonas > habitacion.capacidad) {
      throw errorSolicitud(
        `La cantidad de personas excede la capacidad de la habitación ${habitacion.numero}`
      );
    }

    if (!Number.isFinite(precio) || precio <= 0) {
      throw errorSolicitud(
        `La habitación ${habitacion.numero} no tiene una tarifa válida`
      );
    }

    if (habitacion.estatus === 'inactiva') {
      throw errorSolicitud(
        `La habitación ${habitacion.numero} no está disponible`,
        409
      );
    }

    habitaciones.push({
      habitacion,
      cantidadPersonas,
      precio
    });
  }

  return habitaciones;
};

// Verifica que las habitaciones no estén ocupadas.
const validarDisponibilidad = async (
  habitaciones,
  fechaEntrada,
  fechaSalida,
  transaction,
  reservaId = null,
  alquilerId = null
) => {
  const ids = habitaciones.map(
    ({ habitacion }) => habitacion.id
  );

  const whereReservas = {
    habitacion_id: { [Op.in]: ids },
    estado: {
      [Op.notIn]: ['cancelada', 'finalizada']
    },
    fecha_entrada: { [Op.lt]: fechaSalida },
    fecha_salida: { [Op.gt]: fechaEntrada }
  };

  if (reservaId) {
    whereReservas.id = { [Op.ne]: reservaId };
  }

  const reservaOcupante = await Reservas.findOne({
    attributes: ['id'],
    where: whereReservas,
    transaction
  });

  const alquilerOcupante = await Alquileres.findOne({
    attributes: ['id'],
    include: [
      {
        association: 'habitaciones',
        attributes: [],
        where: {
          habitacion_id: { [Op.in]: ids }
        },
        required: true
      }
    ],
    where: {
  ...(alquilerId
    ? { id: { [Op.ne]: alquilerId } }
    : {}),
  estado: {
    [Op.in]: ['en_curso', 'pendiente_checkout']
  },
  fecha_entrada: { [Op.lt]: fechaSalida },
  fecha_salida: { [Op.gt]: fechaEntrada }
},
  });
  if (reservaOcupante || alquilerOcupante) {
    throw errorSolicitud(
      'Una o más habitaciones ya están ocupadas para esas fechas',
      409
    );
  }
  if (reservaId) {
  whereReservas.id = { [Op.ne]: reservaId };
}
};

// Registra uno o varios pagos asociados al mismo alquiler.
const crearPagos = async (
  pagos,
  alquiler,
  usuarioId,
  transaction,
  reservaId = null,
  tasaCambioVES = null,
  saldoDisponibleCentimos = null
) => {
  if (!Array.isArray(pagos) || pagos.length === 0) {
    return;
  }

  let totalPagosCentimos = 0;

  // Primero validamos todos los pagos y calculamos su equivalente en euros.
  for (const pago of pagos) {
    const monto = Number(pago.monto);
    const moneda = pago.moneda || 'EUR';

    if (!Number.isFinite(monto) || monto <= 0) {
      throw errorSolicitud(
        'Todos los pagos deben tener un monto válido'
      );
    }

    if (
      ![
        'efectivo',
        'transferencia',
        'tarjeta',
        'pago_movil',
        'otro'
      ].includes(pago.metodo_pago)
    ) {
      throw errorSolicitud(
        'Uno de los métodos de pago no es válido'
      );
    }

    if (
      ['transferencia', 'pago_movil'].includes(pago.metodo_pago) &&
      !pago.referencia?.trim()
    ) {
      throw errorSolicitud(
        'Los pagos por transferencia y Pago Móvil requieren una referencia'
      );
    }

    const montoCentimos = convertirPagoAEurosCentimos(
      { ...pago, moneda },
      tasaCambioVES
    );

    totalPagosCentimos += montoCentimos;
  }

  // Calculamos el saldo disponible.
  let saldoCentimos;

if (saldoDisponibleCentimos !== null) {
  saldoCentimos = saldoDisponibleCentimos;
} else if (reservaId) {
  const pagosConfirmadosCentimos =
    await obtenerPagosConfirmadosEnEurosCentimos(
      reservaId,
      transaction
    );

  saldoCentimos = Math.max(
    Math.round(Number(alquiler.monto_total) * 100) -
    pagosConfirmadosCentimos,
    0
  );
} else {
  saldoCentimos = Math.round(
    Number(alquiler.monto_total) * 100
  );
}

  // Creamos un registro independiente por cada pago.
  for (const pago of pagos) {
    const moneda = pago.moneda || 'EUR';

    await Pagos.create(
      {
        alquiler_id: alquiler.id,
        reserva_id: reservaId,
        usuario_id: usuarioId || null,
        tipo: 'pago',
        metodo_pago: pago.metodo_pago,
        estado: 'confirmado',
        monto: Number(pago.monto),
        moneda,
        tasa_cambio: moneda === 'VES'
          ? tasaCambioVES
          : null,
        referencia: pago.referencia?.trim() || null
      },
      { transaction }
    );
  }
};

export const postAlquiler = async (datos, usuarioId) => {
  const referenciaReserva =
    datos.reserva_id ??
    datos.reservaId ??
    datos.reservationId;

  const reservaId = referenciaReserva
    ? Number(referenciaReserva)
    : null;

  // Admite el nuevo arreglo "pagos" y el formato anterior "pago".
  const pagos = Array.isArray(datos.pagos)
    ? datos.pagos
    : datos.pago || datos.payment
      ? [datos.pago || datos.payment]
      : [];

  // Consulta la tasa si cualquiera de los pagos está expresado en VES.
  const necesitaTasaVES = pagos.some(
    (pago) => (pago.moneda || 'EUR') === 'VES'
  );

  const tasaCambioVES = necesitaTasaVES
    ? await obtenerTasaCambioEuro()
    : null;

  return sequelize.transaction(async (transaction) => {
    let reserva = null;

    if (reservaId) {
      if (!Number.isInteger(reservaId) || reservaId <= 0) {
        throw errorSolicitud('El identificador de la reserva no es válido');
      }

      reserva = await cargarReserva(
        reservaId,
        transaction
      );

      if (!reserva) {
        throw errorSolicitud('Reserva no encontrada', 404);
      }

      if (reserva.alquiler) {
        throw errorSolicitud(
          'La reserva ya tiene un alquiler asociado',
          409
        );
      }

      if (
        ['cancelada', 'finalizada', 'en_curso'].includes(
          reserva.estado
        )
      ) {
        throw errorSolicitud(
          'La reserva no se encuentra disponible para check-in',
          409
        );
      }
    }

    const fechaEntrada =
      reserva?.fecha_entrada || datos.fecha_entrada;

    const fechaSalida =
      reserva?.fecha_salida || datos.fecha_salida;

    const noches = calcularNoches(
      fechaEntrada,
      fechaSalida
    );

    if (
      !fechaEntrada ||
      !fechaSalida ||
      !Number.isInteger(noches) ||
      noches <= 0
    ) {
      throw errorSolicitud(
        'Las fechas de entrada y salida no son válidas'
      );
    }

    const cliente = reserva?.cliente ||
      await obtenerCliente(
        datos.cliente ||
        datos.huesped ||
        datos.guest ||
        datos,
        transaction
      );

    const habitaciones = reserva
      ? [
          {
            habitacion: await Habitaciones.findByPk(
              reserva.habitacion_id,
              {
                transaction,
                lock: transaction.LOCK.UPDATE
              }
            ),
            cantidadPersonas: reserva.cantidad_personas,
            precio: Number(reserva.precio_por_persona)
          }
        ]
      : await obtenerHabitaciones(
          datos.habitaciones,
          transaction
        );

    if (
      habitaciones.some(
        ({ habitacion }) => !habitacion
      )
    ) {
      throw errorSolicitud(
        'La habitación de la reserva ya no existe',
        409
      );
    }

    await validarDisponibilidad(
      habitaciones,
      fechaEntrada,
      fechaSalida,
      transaction,
      reserva?.id
    );

    const detalleHabitaciones = habitaciones.map(
      ({ habitacion, cantidadPersonas, precio }) => ({
        habitacion_id: habitacion.id,
        cantidad_personas: cantidadPersonas,
        precio_por_persona: precio,
        monto_total: Number(
          (cantidadPersonas * precio * noches).toFixed(2)
        )
      })
    );

    const montoTotal = reserva
      ? Number(reserva.monto_total)
      : Number(
          detalleHabitaciones
            .reduce(
              (total, item) => total + item.monto_total,
              0
            )
            .toFixed(2)
        );

    const edad =
      datos.edad === '' || datos.edad == null
        ? null
        : Number(datos.edad);

    if (
      edad !== null &&
      (!Number.isInteger(edad) || edad < 0)
    ) {
      throw errorSolicitud('La edad del huésped no es válida');
    }

    const alquiler = await Alquileres.create(
      {
        cliente_id: cliente.id,
        reserva_id: reserva?.id || null,
        usuario_id: usuarioId || null,
        fecha_entrada: fechaEntrada,
        fecha_salida: fechaSalida,
        noches,
        nacionalidad: datos.nacionalidad || null,
        edad,
        estado_civil: datos.estado_civil || null,
        ocupacion: datos.ocupacion || null,
        procedencia: datos.procedencia || null,
        direccion: datos.direccion || null,
        vehiculo_numero: datos.vehiculo_numero || null,
        con_mascota:
          reserva?.con_mascota ??
          Boolean(datos.con_mascota),
        monto_total: montoTotal,
        estado: 'en_curso',
        observaciones: datos.observaciones || null
      },
      { transaction }
    );

    await Promise.all(
      detalleHabitaciones.map((detalle) =>
        AlquilerHabitaciones.create(
          {
            alquiler_id: alquiler.id,
            ...detalle,
            estado_llave: 'con_huesped'
          },
          { transaction }
        )
      )
    );

    // Registrar todos los pagos del check-in.
    await crearPagos(
      pagos,
      alquiler,
      usuarioId,
      transaction,
      reserva?.id || null,
      tasaCambioVES
    );

    if (reserva) {
      await reserva.update(
        {
          estado: 'en_curso',
          usuario_id: usuarioId || reserva.usuario_id
        },
        { transaction }
      );
    }

    return Alquileres.findByPk(alquiler.id, {
      include: incluirAlquiler,
      transaction
    });
  });
};

export const patchEstadoAlquiler = async (
  id,
  estado,
  usuarioId,
  llavesDevueltas = []
) => {
  return sequelize.transaction(async (transaction) => {
    const alquilerBloqueado = await Alquileres.findByPk(
      id,
      {
        transaction,
        lock: transaction.LOCK.UPDATE
      }
    );

    if (!alquilerBloqueado) {
      throw errorSolicitud('Alquiler no encontrado', 404);
    }

    const alquiler = await Alquileres.findByPk(id, {
      include: [{ association: 'reserva' }],
      transaction
    });

    if (
      !['en_curso', 'pendiente_checkout'].includes(
        alquiler.estado
      ) &&
      alquiler.estado !== estado
    ) {
      throw errorSolicitud(
        'No se puede cambiar el estado de un alquiler finalizado o cancelado',
        409
      );
    }

    if (alquiler.estado === estado) {
      return Alquileres.findByPk(id, {
        include: incluirAlquiler,
        transaction
      });
    }

    if (estado === 'finalizada') {
      const habitaciones = await AlquilerHabitaciones.findAll({
        where: {
          alquiler_id: alquiler.id
        },
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      const idsHabitaciones = new Set(
        habitaciones.map(({ id: habitacionAlquilerId }) =>
          Number(habitacionAlquilerId)
        )
      );

      const idsDevueltas = new Set(
        llavesDevueltas.map(Number)
      );

      if (
        [...idsDevueltas].some(
          (habitacionId) => !idsHabitaciones.has(habitacionId)
        )
      ) {
        throw errorSolicitud(
          'Una o más llaves no pertenecen a este alquiler',
          400
        );
      }

      const fechaSalidaReal = new Date();

      for (const habitacion of habitaciones) {
        const actualizacion = {
          fecha_salida_real: fechaSalidaReal
        };

        if (habitacion.estado_llave === 'con_huesped') {
          const devuelta = idsDevueltas.has(
            Number(habitacion.id)
          );

          Object.assign(actualizacion, {
            estado_llave: devuelta
              ? 'devuelta'
              : 'pendiente_devolucion',

            fecha_devolucion_llave: devuelta
              ? fechaSalidaReal
              : null,

            llave_recibida_por_usuario_id: devuelta
              ? usuarioId
              : null
          });
        }

        await habitacion.update(
          actualizacion,
          { transaction }
        );
      }
    }

    await alquiler.update(
      { estado },
      { transaction }
    );

    if (alquiler.reserva) {
      await alquiler.reserva.update(
        { estado },
        { transaction }
      );
    }

    return Alquileres.findByPk(id, {
      include: incluirAlquiler,
      transaction
    });
  });
};

export const patchEstadoLlaveAlquiler = async (
  alquilerId,
  habitacionAlquilerId,
  estado,
  usuarioId
) => sequelize.transaction(async (transaction) => {
  const alquiler = await Alquileres.findByPk(
    alquilerId,
    {
      transaction,
      lock: transaction.LOCK.UPDATE
    }
  );

  if (!alquiler) {
    throw errorSolicitud('Alquiler no encontrado', 404);
  }

  if (alquiler.estado !== 'finalizada') {
    throw errorSolicitud(
      'Las llaves solo se pueden actualizar después del check-out',
      409
    );
  }

  const habitacionAlquiler = await AlquilerHabitaciones.findOne({
    where: {
      id: habitacionAlquilerId,
      alquiler_id: alquiler.id
    },
    transaction,
    lock: transaction.LOCK.UPDATE
  });

  if (!habitacionAlquiler) {
    throw errorSolicitud(
      'La habitación no pertenece a este alquiler',
      404
    );
  }

  if (
    habitacionAlquiler.estado_llave !== 'pendiente_devolucion'
  ) {
    throw errorSolicitud(
      'Solo se pueden actualizar llaves pendientes de devolución',
      409
    );
  }

  const devuelta = estado === 'devuelta';

  if (!devuelta) {
    throw errorSolicitud('El estado de llave solicitado no es válido');
  }

  await habitacionAlquiler.update(
    {
      estado_llave: estado,
      fecha_devolucion_llave: new Date(),
      llave_recibida_por_usuario_id: usuarioId
    },
    { transaction }
  );

  return Alquileres.findByPk(alquiler.id, {
    include: incluirAlquiler,
    transaction
  });
});
export const patchRenovarAlquiler = async (
  id,
  datos,
  usuarioId
) => {
  const pagos = datos?.pagos ?? [];

  if (!datos || typeof datos !== 'object') {
    throw errorSolicitud('Datos de renovación inválidos');
  }

  if (!datos.fecha_salida) {
    throw errorSolicitud('La nueva fecha de salida es obligatoria');
  }

  if (!Array.isArray(pagos)) {
    throw errorSolicitud('Los pagos deben enviarse en una lista');
  }

  const nuevaFechaSalida = datos.fecha_salida;

  const fechaRegex = /^\d{4}-\d{2}-\d{2}$/;

  if (
    !fechaRegex.test(nuevaFechaSalida) ||
    !esFechaValida(nuevaFechaSalida)
  ) {
    throw errorSolicitud('La fecha de salida no es válida');
  }

  const necesitaTasaVES = pagos.some(
    (pago) => pago.moneda === 'VES'
  );

  const tasaCambioVES = necesitaTasaVES
    ? await obtenerTasaCambioEuro()
    : null;

  return sequelize.transaction(async (transaction) => {
    const alquiler = await Alquileres.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!alquiler) {
      throw errorSolicitud('Alquiler no encontrado', 404);
    }

    if (
      !['en_curso', 'pendiente_checkout'].includes(
        alquiler.estado
      )
    ) {
      throw errorSolicitud(
        'Solo se pueden renovar alquileres en curso o pendientes de checkout',
        409
      );
    }

    if (nuevaFechaSalida <= alquiler.fecha_salida) {
      throw errorSolicitud(
        'La nueva fecha de salida debe ser posterior a la fecha actual'
      );
    }

    const nochesAdicionales = calcularNoches(
      alquiler.fecha_salida,
      nuevaFechaSalida
    );

    const nochesTotales = calcularNoches(
      alquiler.fecha_entrada,
      nuevaFechaSalida
    );

    if (nochesAdicionales <= 0 || nochesTotales <= 0) {
      throw errorSolicitud(
        'El período de renovación no es válido'
      );
    }

    const detalles = await AlquilerHabitaciones.findAll({
      where: {
        alquiler_id: alquiler.id
      },
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!detalles.length) {
      throw errorSolicitud(
        'El alquiler no tiene habitaciones asociadas',
        409
      );
    }

    // Verificar disponibilidad únicamente durante la extensión.
    // Se excluyen la reserva original y el propio alquiler.
    const habitacionesDisponibilidad = detalles.map(
      (detalle) => ({
        habitacion: {
          id: detalle.habitacion_id
        }
      })
    );

    await validarDisponibilidad(
      habitacionesDisponibilidad,
      alquiler.fecha_salida,
      nuevaFechaSalida,
      transaction,
      alquiler.reserva_id || null,
      alquiler.id
    );

    let totalAdicionalCentimos = 0;

    // Calcular el costo adicional usando la tarifa original
    // almacenada en cada detalle del alquiler.
    for (const detalle of detalles) {
      const cantidadPersonas = Number(
        detalle.cantidad_personas
      );

      const precioPorPersona = Number(
        detalle.precio_por_persona
      );

      if (
        !Number.isFinite(cantidadPersonas) ||
        cantidadPersonas <= 0 ||
        !Number.isFinite(precioPorPersona) ||
        precioPorPersona < 0
      ) {
        throw errorSolicitud(
          'Los datos de precio o cantidad de personas de una habitación no son válidos',
          409
        );
      }

      const adicionalCentimos = Math.round(
        cantidadPersonas *
          precioPorPersona *
          nochesAdicionales *
          100
      );

      const montoAnteriorCentimos = Math.round(
        Number(detalle.monto_total) * 100
      );

      const nuevoMontoCentimos =
        montoAnteriorCentimos + adicionalCentimos;

      await detalle.update(
        {
          monto_total: Number(
            (nuevoMontoCentimos / 100).toFixed(2)
          )
        },
        { transaction }
      );

      totalAdicionalCentimos += adicionalCentimos;
    }

    const montoAnteriorCentimos = Math.round(
      Number(alquiler.monto_total) * 100
    );

    const nuevoMontoTotalCentimos =
      montoAnteriorCentimos + totalAdicionalCentimos;

    await alquiler.update(
      {
        fecha_salida: nuevaFechaSalida,
        noches: nochesTotales,
        monto_total: Number(
          (nuevoMontoTotalCentimos / 100).toFixed(2)
        ),
        estado: 'en_curso'
      },
      { transaction }
    );

    // Los pagos nuevos se asocian al mismo alquiler.
    // Su límite es exclusivamente el costo de la renovación.
    if (pagos.length > 0) {
      await crearPagos(
        pagos,
        alquiler,
        usuarioId,
        transaction,
        alquiler.reserva_id || null,
        tasaCambioVES,
        totalAdicionalCentimos
      );
    }

    return await Alquileres.findByPk(alquiler.id, {
      include: incluirAlquiler,
      transaction
    });
  });
};
