import express from 'express';
import {
  getReservaByIdController,
  getReservasController,
  postReservaEnLineaController
} from '../controllers/reservas.controller.js';
import { upload } from '../middlewares/uploadImage.middleware.js';
import {
  parsearDatosReserva,
  responderErroresReserva,
  validarComprobanteReserva,
  validarCreacionReservaEnLinea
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
router.get('/reservas/:id', getReservaByIdController);

export default router;
