import { param, validationResult } from 'express-validator';

export const validarCedulaCliente = [
  param('cedula')
    .isString()
    .withMessage('La cédula debe ser texto')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('La cédula es requerida')
    .bail()
    .isLength({ max: 30 })
    .withMessage('La cédula no puede superar los 30 caracteres')
];

export const responderErroresCliente = (req, res, next) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errors: errores.array() });
  }
  return next();
};
