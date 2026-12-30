import express from 'express';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import {
  getAlquilerByIdController,
  getAlquileresController,
  getDatosReservaAlquilerController,
  patchEstadoLlaveAlquilerController,
  patchEstadoAlquilerController,
  postAlquilerController,
  patchRenovarAlquilerController
} from '../controllers/alquileres.controller.js';
import {
  responderErroresAlquiler,
  validarCambioLlaveAlquiler,
  validarCambioEstadoAlquiler,
  validarCreacionAlquiler,
  validarIdAlquiler,
  validarIdReservaAlquiler,
  validarRenovacionAlquiler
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
router.patch(
  '/alquileres/:id/llaves/:habitacionAlquilerId',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarCambioLlaveAlquiler,
  responderErroresAlquiler,
  patchEstadoLlaveAlquilerController
);
router.patch(
  '/alquileres/:id/renovar',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarRenovacionAlquiler,
  responderErroresAlquiler,
  patchRenovarAlquilerController
);

export default router;
