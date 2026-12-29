import express from 'express';
import {
  getReservaByIdController,
  getReservasController,
  patchCancelarReservaController,
  patchPagoReservaController,
  postReservaEnLineaController,
  postReservaPresencialController,
  getMisReservasController
} from '../controllers/reservas.controller.js';
import { upload } from '../middlewares/uploadImage.middleware.js';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import {
  parsearDatosReserva,
  responderErroresReserva,
  validarCancelacionReserva,
  validarComprobanteReserva,
  validarCreacionReservaEnLinea,
  validarDecisionPagoReserva,
  validarCreacionReservaPresencial
} from '../validations/reservas.validation.js';

const router = express.Router();

const recibirComprobante = (req, res, next) => {
  upload.single('comprobante')(req, res, (error) => {
    if (error) return res.status(400).json({ message: error.message });
    return next();
  });
};

router.get('/reservas', getReservasController);
router.post(
  '/reservas',
  recibirComprobante,
  parsearDatosReserva,
  validarCreacionReservaEnLinea,
  responderErroresReserva,
  validarComprobanteReserva,
  postReservaEnLineaController
);
router.post(
  '/reservas/presencial',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  parsearDatosReserva,
  validarCreacionReservaPresencial,
  responderErroresReserva,
  postReservaPresencialController
);
router.patch(
  '/reservas/:id/pagos/:pagoId',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarDecisionPagoReserva,
  responderErroresReserva,
  patchPagoReservaController
);
router.patch(
  '/reservas/:id/cancelar',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarCancelacionReserva,
  responderErroresReserva,
  patchCancelarReservaController
);
router.get('/reservas/mis-reservas', authMiddleware, getMisReservasController);

router.get('/reservas/:id', getReservaByIdController);

export default router;
