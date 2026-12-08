import express from 'express';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import {
  getClienteByCedulaController,
  getClientesController,
  getMeController,
  postBuscarOCrearController
} from '../controllers/clientes.controller.js';
import {
  responderErroresCliente,
  validarCedulaCliente
} from '../validations/clientes.validation.js';

const router = express.Router();

router.get('/clientes/me', authMiddleware, getMeController);
router.get(
  '/clientes/cedula/:cedula',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  validarCedulaCliente,
  responderErroresCliente,
  getClienteByCedulaController
);
router.get('/clientes', getClientesController);
router.post('/clientes/buscar-o-crear', postBuscarOCrearController);

export default router;
