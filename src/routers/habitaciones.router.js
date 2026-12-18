import express from 'express';
import multer from 'multer';
import { unlink } from 'node:fs/promises';
import { validationResult } from 'express-validator';
import {
  cambiarDestacadaHabitacionController,
  cambiarEstadoHabitacionController,
  deleteImagenHabitacionController,
  deleteHabitacionController,
  establecerImagenPrincipalController,
  getHabitacionByCapacidadController,
  getHabitacionByIdController,
  getHabitacionesController,
  getHabitacionesDisponiblesController,
  postHabitacionesController,
  putHabitacionController,
  getHabitacionesDestacadasController
} from '../controllers/habitaciones.controller.js';
import {
  responderErroresValidacion,
  validarActualizacionHabitacion,
  validarCambioDestacadaHabitacion,
  validarCambioEstadoHabitacion,
  validarCapacidadHabitacion,
  validarCreacionHabitacion,
  validarFechasDisponibilidad,
  validarIdHabitacion,
  validarIdsImagenHabitacion
} from '../validations/habitaciones.validation.js';
import { upload } from '../middlewares/uploadImage.middleware.js';

const router = express.Router();

const responderErroresHabitacion = async (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();

  await Promise.all((req.files || []).map(async (file) => {
    try {
      await unlink(file.path);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error(`No se pudo limpiar el archivo temporal ${file.path}:`, error);
      }
    }
  }));
  return res.status(400).json({ errors: errors.array() });
};

router.get('/habitaciones/destacadas', getHabitacionesDestacadasController);
router.get('/habitaciones', getHabitacionesController);
router.patch(
  '/habitaciones/:id/imagenes/:imagenId/principal',
  validarIdsImagenHabitacion,
  responderErroresValidacion,
  establecerImagenPrincipalController
);
router.delete(
  '/habitaciones/:id/imagenes/:imagenId',
  validarIdsImagenHabitacion,
  responderErroresValidacion,
  deleteImagenHabitacionController
);
router.post(
  '/habitaciones',
  upload.array('imagenes', 8),
  validarCreacionHabitacion,
  responderErroresHabitacion,
  postHabitacionesController
);
router.get(
  '/habitaciones/disponibles',
  validarFechasDisponibilidad,
  responderErroresValidacion,
  getHabitacionesDisponiblesController
);
router.get('/habitaciones/capacidad/:capacidad', validarCapacidadHabitacion, responderErroresValidacion, getHabitacionByCapacidadController);
router.get('/habitaciones/:id', validarIdHabitacion, responderErroresValidacion, getHabitacionByIdController);
router.put(
  '/habitaciones/:id',
  upload.array('imagenes', 8),
  validarActualizacionHabitacion,
  responderErroresHabitacion,
  putHabitacionController
);
router.delete('/habitaciones/:id', validarIdHabitacion, responderErroresValidacion, deleteHabitacionController);
router.patch(
  '/habitaciones/:id/destacada',
  validarCambioDestacadaHabitacion,
  responderErroresValidacion,
  cambiarDestacadaHabitacionController
);
router.patch('/habitaciones/:id/estado', validarCambioEstadoHabitacion, responderErroresValidacion, cambiarEstadoHabitacionController);

router.use((error, _req, res, next) => {
  if (
    error instanceof multer.MulterError ||
    error.message === 'Solo se permiten imágenes (jpg, jpeg, png, webp)'
  ) {
    return res.status(400).json({ message: error.message });
  }
  return next(error);
});

export default router;
