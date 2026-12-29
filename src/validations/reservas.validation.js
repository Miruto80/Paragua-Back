import { unlink } from 'node:fs/promises';
import { body, param, validationResult } from 'express-validator';

const limpiarComprobanteTemporal = async (req) => {
  if (!req.file?.path) return;
  try {
    await unlink(req.file.path);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`No se pudo eliminar el comprobante temporal ${req.file.path}:`, error);
    }
  }
};

const metodosPago = ['efectivo', 'transferencia', 'tarjeta', 'pago_movil', 'otro'];

// Fecha de hoy en Venezuela (YYYY-MM-DD), para no depender de la zona horaria del servidor.
const hoyEnCaracas = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Caracas',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
}).format(new Date());

const reglasFechasReserva = [
  body('fecha_entrada')
    .isISO8601({ strict: true })
    .withMessage('La fecha de entrada debe tener formato YYYY-MM-DD')
    .bail()
    .custom((value) => value >= hoyEnCaracas())
    .withMessage('La fecha de entrada no puede estar en el pasado'),
  body('fecha_salida')
    .isISO8601({ strict: true })
    .withMessage('La fecha de salida debe tener formato YYYY-MM-DD')
    .bail()
    .custom((value, { req }) => value > req.body.fecha_entrada)
    .withMessage('La fecha de salida debe ser posterior a la fecha de entrada')
];

const reglasClienteReserva = [
  body('cliente')
    .isObject()
    .withMessage('Los datos del huésped no son válidos'),
  body('cliente.nombres')
    .isString()
    .withMessage('Completa los nombres del huésped')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Completa los nombres del huésped'),
  body('cliente.apellidos')
    .isString()
    .withMessage('Completa los apellidos del huésped')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Completa los apellidos del huésped'),
  body('cliente.cedula')
    .isString()
    .withMessage('La cédula del huésped no es válida')
    .bail()
    .trim()
    .matches(/^[VE]?-?\d+$/i)
    .withMessage('La cédula del huésped no es válida'),
  body('cliente.telefono')
    .isString()
    .withMessage('El teléfono del huésped no es válido')
    .bail()
    .trim()
    .matches(/^04\d{2}-?\d{7}$/)
    .withMessage('El teléfono del huésped debe tener formato 04xx-xxxxxxx'),
  body('cliente.email')
    .custom((value) => (
      value === undefined ||
      value === null ||
      value === '' ||
      (typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
    ))
    .withMessage('El correo electrónico del huésped no es válido')
];

const reglasHabitacionesReserva = [
  body('habitaciones')
    .isArray({ min: 1, max: 10 })
    .withMessage('Agrega entre 1 y 10 habitaciones a la reserva')
    .bail()
    .custom((habitaciones) => {
      if (habitaciones.some((habitacion) => !habitacion || typeof habitacion !== 'object')) {
        return false;
      }

      const ids = habitaciones.map(({ habitacion_id }) => Number(habitacion_id));
      const asignacionesValidas = habitaciones.every(({ cantidad_personas }) => (
        Number.isInteger(Number(cantidad_personas)) &&
        Number(cantidad_personas) >= 1 &&
        Number(cantidad_personas) <= 7
      ));

      return (
        ids.every((id) => Number.isInteger(id) && id > 0) &&
        new Set(ids).size === ids.length &&
        asignacionesValidas
      );
    })
    .withMessage('La selección de habitaciones o cantidad de huéspedes no es válida')
    .customSanitizer((habitaciones) => (
      Array.isArray(habitaciones)
        ? habitaciones.map((habitacion) => (
          habitacion && typeof habitacion === 'object'
            ? {
              habitacion_id: Number(habitacion.habitacion_id),
              cantidad_personas: Number(habitacion.cantidad_personas)
            }
            : habitacion
        ))
        : habitaciones
    ))
];

export const parsearDatosReserva = async (req, res, next) => {
  req.body = req.body || {};
  try {
    req.body.cliente = typeof req.body.cliente === 'string'
      ? JSON.parse(req.body.cliente)
      : req.body.cliente ?? {};
    req.body.habitaciones = typeof req.body.habitaciones === 'string'
      ? JSON.parse(req.body.habitaciones)
      : req.body.habitaciones ?? [];
    return next();
  } catch {
    await limpiarComprobanteTemporal(req);
    return res.status(400).json({
      message: 'Los datos del cliente o de las habitaciones no son válidos'
    });
  }
};

export const validarCreacionReservaEnLinea = [
  ...reglasFechasReserva,
  ...reglasClienteReserva,
  ...reglasHabitacionesReserva,
  body('banco_origen')
    .isString()
    .withMessage('Completa el banco de origen')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Completa el banco de origen'),
  body('banco_destino')
    .isString()
    .withMessage('Completa el banco de destino')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Completa el banco de destino'),
  body('telefono_emisor')
    .isString()
    .withMessage('El teléfono del emisor debe ser texto')
    .bail()
    .matches(/^\d{4}-\d{7}$/)
    .withMessage('El teléfono del emisor debe tener formato 04xx-xxxxxxx'),
  body('referencia')
    .isString()
    .withMessage('La referencia bancaria debe ser texto')
    .bail()
    .matches(/^\d{4,30}$/)
    .withMessage('La referencia bancaria debe tener entre 4 y 30 dígitos'),
  body('acepta_terminos')
    .equals('true')
    .withMessage('Debes aceptar las condiciones para continuar')
];

export const validarCreacionReservaPresencial = [
  ...reglasFechasReserva,
  ...reglasClienteReserva,
  ...reglasHabitacionesReserva,
  body('pago')
    .optional({ nullable: true })
    .isObject()
    .withMessage('Los datos del pago no son válidos'),
  body('pago.metodo_pago')
    .if(body('pago').exists({ checkNull: true }))
    .isString()
    .withMessage('Indica el método de pago')
    .bail()
    .trim()
    .isIn(metodosPago)
    .withMessage(`El método de pago debe ser uno de: ${metodosPago.join(', ')}`),
  body('pago.monto')
    .if(body('pago').exists({ checkNull: true }))
    .optional({ nullable: true })
    .isFloat({ gt: 0 })
    .withMessage('El monto del pago debe ser un número mayor a 0')
    .toFloat(),
  body('pago.referencia')
    .if(body('pago').exists({ checkNull: true }))
    .optional({ nullable: true, checkFalsy: true })
    .isString()
    .withMessage('La referencia del pago debe ser texto')
    .bail()
    .trim()
    .isLength({ min: 4, max: 30 })
    .withMessage('La referencia del pago debe tener entre 4 y 30 caracteres')
];

export const validarDecisionPagoReserva = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('El id de la reserva debe ser un entero positivo')
    .toInt(),
  param('pagoId')
    .isInt({ min: 1 })
    .withMessage('El id del pago debe ser un entero positivo')
    .toInt(),
  body('estado')
    .isIn(['confirmado', 'anulado'])
    .withMessage('El estado del pago debe ser confirmado o anulado'),
  body('motivo')
    .custom((motivo, { req }) => (
      req.body?.estado !== 'anulado' ||
      (
        typeof motivo === 'string' &&
        motivo.trim().length > 0 &&
        motivo.trim().length <= 500
      )
    ))
    .withMessage('Indica un motivo de rechazo de hasta 500 caracteres')
    .customSanitizer((motivo) => (
      typeof motivo === 'string' ? motivo.trim() : motivo
    ))
];

export const validarCancelacionReserva = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('El id de la reserva debe ser un entero positivo')
    .toInt()
];

export const validarComprobanteReserva = (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Adjunta el comprobante de pago' });
  }
  return next();
};

export const responderErroresReserva = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    await limpiarComprobanteTemporal(req);
    return res.status(400).json({ errors: errors.array() });
  }
  return next();
};