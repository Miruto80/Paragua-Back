import { body, param, query, validationResult } from 'express-validator';

const estadosValidos = ['activa', 'inactiva', 'limpieza', 'ocupada', 'reservada'];

const esFechaValida = (valor) => (
  typeof valor === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
  !Number.isNaN(Date.parse(`${valor}T00:00:00Z`)) &&
  new Date(`${valor}T00:00:00Z`).toISOString().slice(0, 10) === valor
);

export const validarFechasDisponibilidad = [
  query('fecha_entrada')
    .custom((fechaEntrada, { req }) => {
      const fechaSalida = req.query.fecha_salida;
      if (fechaEntrada === undefined && fechaSalida === undefined) return true;
      return esFechaValida(fechaEntrada) && esFechaValida(fechaSalida);
    })
    .withMessage('Las fechas de entrada y salida deben tener formato YYYY-MM-DD'),
  query('fecha_salida')
    .custom((fechaSalida, { req }) => {
      if (fechaSalida === undefined && req.query.fecha_entrada === undefined) return true;
      return (
        esFechaValida(req.query.fecha_entrada) &&
        esFechaValida(fechaSalida) &&
        req.query.fecha_entrada < fechaSalida
      );
    })
    .withMessage('La fecha de salida debe ser posterior a la fecha de entrada')
];

export const validarIdHabitacion = [
  param('id').isInt({ min: 1 }).withMessage('El id debe ser un entero positivo').toInt()
];

export const validarIdsImagenHabitacion = [
  ...validarIdHabitacion,
  param('imagenId')
    .isInt({ min: 1 })
    .withMessage('El id de la imagen debe ser un entero positivo')
    .toInt()
];

export const validarCapacidadHabitacion = [
  param('capacidad')
    .isInt({ min: 2, max: 7 })
    .withMessage('La capacidad debe ser un entero entre 2 y 7')
    .toInt()
];

export const validarCreacionHabitacion = [
  body('numero').trim().notEmpty().withMessage('El número es requerido'),
  body('piso')
    .isInt({ min: 0, max: 1 })
    .withMessage('El piso debe ser 0 (PB) o 1')
    .toInt(),
  body('capacidad')
    .isInt({ min: 2, max: 7 })
    .withMessage('La capacidad debe ser un entero entre 2 y 7')
    .toInt(),
  body('precio_por_persona')
    .isFloat({ min: 0 })
    .withMessage('El precio por persona debe ser un número mayor o igual a 0')
    .toFloat(),
  body('descripcion').optional().isString().withMessage('La descripción debe ser texto'),
  body('estatus').optional().isIn(estadosValidos).withMessage('El estatus no es válido')
];

export const validarActualizacionHabitacion = [
  ...validarIdHabitacion,
  body('numero').optional().trim().notEmpty().withMessage('El número no puede estar vacío'),
  body('piso')
    .optional()
    .isInt({ min: 0, max: 1 })
    .withMessage('El piso debe ser 0 (PB) o 1')
    .toInt(),
  body('capacidad')
    .optional()
    .isInt({ min: 2, max: 7 })
    .withMessage('La capacidad debe ser un entero entre 2 y 7')
    .toInt(),
  body('precio_por_persona')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('El precio por persona debe ser un número mayor o igual a 0')
    .toFloat(),
  body('descripcion').optional().isString().withMessage('La descripción debe ser texto'),
  body('estatus').optional().isIn(estadosValidos).withMessage('El estatus no es válido')
];

export const validarCambioEstadoHabitacion = [
  ...validarIdHabitacion,
  body('estado').isIn(estadosValidos).withMessage(`El estado debe ser uno de: ${estadosValidos.join(', ')}`)
];

export const validarCambioDestacadaHabitacion = [
  ...validarIdHabitacion,
  body('destacada')
    .isBoolean()
    .withMessage('La destacada debe ser un valor booleano')
    .toBoolean()
];

export const responderErroresValidacion = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  return next();
};
