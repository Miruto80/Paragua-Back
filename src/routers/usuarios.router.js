import express from 'express';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import { getUsuariosController } from '../controllers/usuarios.controller.js';

const router = express.Router();

router.get(
  '/usuarios',
  authMiddleware,
  requireRoles('admin'),
  getUsuariosController
);

export default router;
