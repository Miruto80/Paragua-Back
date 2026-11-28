import express from 'express';
import {
  getReservaByIdController,
  getReservasController
} from '../controllers/reservas.controller.js';

const router = express.Router();

router.get('/reservas', getReservasController);
router.get('/reservas/:id', getReservaByIdController);

export default router;
