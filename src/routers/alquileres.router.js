import express from 'express';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import {
  getAlquilerByIdController,
  getAlquileresController,
  getDatosReservaAlquilerController,
  patchEstadoAlquilerController,
  postAlquilerController
} from '../controllers/alquileres.controller.js';
import {
  responderErroresAlquiler,
  validarCambioEstadoAlquiler,
  validarCreacionAlquiler,
  validarIdAlquiler,
  validarIdReservaAlquiler
} from '../validations/alquileres.validation.js';

const router = express.Router();

router.get(
  '/alquileres',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  getAlquileresController
);
router.get(
  '/alquileres/reserva/:reservaId',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarIdReservaAlquiler,
  responderErroresAlquiler,
  getDatosReservaAlquilerController
);
router.get(
  '/alquileres/:id',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarIdAlquiler,
  responderErroresAlquiler,
  getAlquilerByIdController
);
router.post(
  '/alquileres',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarCreacionAlquiler,
  responderErroresAlquiler,
  postAlquilerController
);
router.patch(
  '/alquileres/:id/estado',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarCambioEstadoAlquiler,
  responderErroresAlquiler,
  patchEstadoAlquilerController
);

export default router;
