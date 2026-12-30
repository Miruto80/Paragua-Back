import { body, param, validationResult } from 'express-validator';

const estadosValidos = ['en_curso', 'finalizada', 'cancelada'];
const metodosPagoValidos = ['efectivo', 'transferencia', 'pago_movil', 'tarjeta', 'otro'];
const monedasValidas = ['EUR', 'USD', 'VES'];

const tieneReserva = (datos) => (
  Boolean(datos && typeof datos === 'object') &&
  [datos.reserva_id, datos.reservaId, datos.reservationId]
    .some((valor) => valor !== undefined && valor !== null && valor !== '')
);

const esFechaValida = (valor) => (
  typeof valor === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
  !Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) &&
  new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) === valor
);

const obtenerCliente = (datos) => (
  datos?.cliente || datos?.huesped || datos?.guest || datos
);

const validarDatosCliente = (datos) => {
  const cliente = obtenerCliente(datos);
  return (
    cliente &&
    typeof cliente === 'object' &&
    !Array.isArray(cliente) &&
    ['nombres', 'apellidos', 'cedula', 'telefono'].every((campo) => (
      typeof cliente[campo] === 'string' && cliente[campo].trim().length > 0
    )) &&
    (
      cliente.email === undefined ||
      cliente.email === null ||
      cliente.email === '' ||
      (
        typeof cliente.email === 'string' &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.email.trim())
      )
    )
  );
};

const validarHabitaciones = (habitaciones) => {
  if (!Array.isArray(habitaciones) || habitaciones.length < 1 || habitaciones.length > 10) {
    return false;
  }

  const identificadores = [];
  return habitaciones.every((habitacion) => {
    if (!habitacion || typeof habitacion !== 'object') return false;
    const tieneId = habitacion.habitacion_id !== undefined &&
      Number.isInteger(Number(habitacion.habitacion_id)) &&
      Number(habitacion.habitacion_id) > 0;
    const tieneNumero = typeof habitacion.numero === 'string' &&
      habitacion.numero.trim().length > 0;
    const cantidad = Number(habitacion.cantidad_personas);
    const precioValido = habitacion.precio_por_persona === undefined ||
      (
        Number.isFinite(Number(habitacion.precio_por_persona)) &&
        Number(habitacion.precio_por_persona) > 0
      );
    if ((!tieneId && !tieneNumero) || !Number.isInteger(cantidad) ||
      cantidad < 1 || cantidad > 7 || !precioValido) {
      return false;
    }

    const identificador = tieneId
      ? `id:${Number(habitacion.habitacion_id)}`
      : `numero:${habitacion.numero.trim()}`;
    if (identificadores.includes(identificador)) return false;
    identificadores.push(identificador);
    return true;
  });
};

const validarPago = (datos) => {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return false;
  const pago = datos.pago ?? datos.payment;
  if (pago === undefined || pago === null) return true;
  if (!pago || typeof pago !== 'object' || Array.isArray(pago)) return false;

  const monto = Number(pago.monto);
  return (
    metodosPagoValidos.includes(pago.metodo_pago) &&
    Number.isFinite(monto) &&
    monto > 0 &&
    (pago.moneda === undefined || monedasValidas.includes(pago.moneda)) &&
    (
      pago.referencia === undefined ||
      pago.referencia === null ||
      (
        typeof pago.referencia === 'string' &&
        pago.referencia.length <= 100
      )
    )
  );
};

export const validarIdAlquiler = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('El id del alquiler debe ser un entero positivo')
    .toInt()
];

export const validarIdReservaAlquiler = [
  param('reservaId')
    .isInt({ min: 1 })
    .withMessage('El id de la reserva debe ser un entero positivo')
    .toInt()
];

export const validarCreacionAlquiler = [
  body().isObject().withMessage('El cuerpo de la solicitud debe ser un objeto'),
  body('reserva_id')
    .optional()
    .custom((valor) => valor === '' || (Number.isInteger(Number(valor)) && Number(valor) > 0))
    .withMessage('El id de la reserva debe ser un entero positivo')
    .customSanitizer((valor) => (valor === '' ? undefined : Number(valor))),
  body('reservaId')
    .optional()
    .custom((valor) => valor === '' || (Number.isInteger(Number(valor)) && Number(valor) > 0))
    .withMessage('El id de la reserva debe ser un entero positivo')
    .customSanitizer((valor) => (valor === '' ? undefined : Number(valor))),
  body('reservationId')
    .optional()
    .custom((valor) => valor === '' || (Number.isInteger(Number(valor)) && Number(valor) > 0))
    .withMessage('El id de la reserva debe ser un entero positivo')
    .customSanitizer((valor) => (valor === '' ? undefined : Number(valor))),
  body('fecha_entrada')
    .custom((valor, { req }) => (
      (tieneReserva(req.body) && valor === undefined) || esFechaValida(valor)
    ))
    .withMessage('La fecha de entrada debe tener formato YYYY-MM-DD'),
  body('fecha_salida')
    .custom((valor, { req }) => {
      if (tieneReserva(req.body) && valor === undefined) return true;
      return esFechaValida(valor) &&
        (!esFechaValida(req.body.fecha_entrada) || valor > req.body.fecha_entrada);
    })
    .withMessage('La fecha de salida debe ser válida y posterior a la entrada'),
  body('cliente').optional().isObject().withMessage('Los datos del huésped no son válidos'),
  body('huesped').optional().isObject().withMessage('Los datos del huésped no son válidos'),
  body('guest').optional().isObject().withMessage('Los datos del huésped no son válidos'),
  body().custom((datos) => (
    tieneReserva(datos) || validarDatosCliente(datos)
  )).withMessage('Nombres, apellidos, cédula y teléfono del huésped son requeridos; el correo debe ser válido'),
  body('habitaciones')
    .custom((habitaciones, { req }) => (
      (tieneReserva(req.body) && habitaciones === undefined) ||
      validarHabitaciones(habitaciones)
    ))
    .withMessage('Indica entre 1 y 10 habitaciones válidas, con personas y tarifa correctas'),
  body('edad')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 120 })
    .withMessage('La edad debe ser un entero entre 0 y 120')
    .toInt(),
  body('con_mascota')
    .optional()
    .isBoolean({ strict: true })
    .withMessage('El dato de mascota debe ser verdadero o falso')
    .toBoolean(),
  body('pago').optional({ values: 'null' }).isObject().withMessage('Los datos del pago no son válidos'),
  body('payment').optional({ values: 'null' }).isObject().withMessage('Los datos del pago no son válidos'),
  body().custom(validarPago).withMessage('El método, monto, moneda o referencia del pago no son válidos'),
  body([
    'nacionalidad',
    'estado_civil',
    'ocupacion',
    'procedencia',
    'direccion',
    'vehiculo_numero',
    'observaciones'
  ])
    .optional()
    .isString()
    .withMessage('Los datos adicionales del huésped deben ser texto')
];

export const validarCambioEstadoAlquiler = [
  ...validarIdAlquiler,
  body('estado')
    .isIn(estadosValidos)
    .withMessage(`El estado debe ser uno de: ${estadosValidos.join(', ')}`),
  body('llaves_devueltas')
    .optional()
    .isArray()
    .withMessage('Las llaves devueltas deben ser una lista')
    .bail()
    .custom((ids, { req }) => (
      req.body.estado === 'finalizada' &&
      ids.every((id) => Number.isInteger(Number(id)) && Number(id) > 0) &&
      new Set(ids.map(Number)).size === ids.length
    ))
    .withMessage('Indica identificadores válidos y únicos de llaves devueltas')
];

export const validarCambioLlaveAlquiler = [
  ...validarIdAlquiler,
  param('habitacionAlquilerId')
    .isInt({ min: 1 })
    .withMessage('El id de la habitación del alquiler debe ser un entero positivo')
    .toInt(),
  body('estado')
    .isIn(['devuelta', 'extraviada'])
    .withMessage('El estado de la llave debe ser devuelta o extraviada')
];

export const responderErroresAlquiler = (req, res, next) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errors: errores.array() });
  }
  return next();
};

export const validarRenovacionAlquiler = [
  validarIdAlquiler,

  body('fecha_salida')
    .isString()
    .withMessage('La fecha de salida es obligatoria')
    .bail()
    .custom((valor) => esFechaValida(valor))
    .withMessage('La fecha de salida debe ser una fecha válida en formato YYYY-MM-DD'),

  body('pagos')
    .optional()
    .isArray()
    .withMessage('Los pagos deben enviarse en una lista'),

  body('pagos').custom((pagos) => {
  if (pagos === undefined) return true;
  if (!Array.isArray(pagos)) return false;

  return pagos.every((pago) => {
    if (!pago || typeof pago !== 'object' || Array.isArray(pago)) {
      console.log('Pago inválido: estructura', pago);
      return false;
    }

    const metodoValido = metodosPagoValidos.includes(pago.metodo_pago);

    const montoValido =
      Number.isFinite(Number(pago.monto)) &&
      Number(pago.monto) > 0;

    const monedaValida = ['EUR', 'VES'].includes(pago.moneda || 'EUR');

    const referenciaValida =
      pago.referencia == null ||
      (
        typeof pago.referencia === 'string' &&
        pago.referencia.length <= 100
      );

    const requiereReferencia =
      ['transferencia', 'pago_movil'].includes(pago.metodo_pago);

    const referenciaObligatoriaValida =
      !requiereReferencia ||
      (
        typeof pago.referencia === 'string' &&
        pago.referencia.trim().length > 0
      );

    console.log('VALIDACIÓN INDIVIDUAL DEL PAGO:', {
      metodoValido,
      montoValido,
      monedaValida,
      referenciaValida,
      referenciaObligatoriaValida,
      metodosPagoValidos
    });

    return (
      metodoValido &&
      montoValido &&
      monedaValida &&
      referenciaValida &&
      referenciaObligatoriaValida
    );
  });
}).withMessage('Uno o más pagos tienen datos inválidos'),
];