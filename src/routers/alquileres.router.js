import express from 'express';
import authMiddleware from '../middlewares/auth.midd.js';
import requireRoles from '../middlewares/requireRoles.midd.js';
import { getAlquileresController } from '../controllers/alquileres.controller.js';

const router = express.Router();

router.get(
  '/alquileres',
  authMiddleware,
  requireRoles('admin', 'recepcionista'),
  getAlquileresController
);

export default router;
