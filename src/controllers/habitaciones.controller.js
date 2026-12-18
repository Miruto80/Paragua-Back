import {
  cambiarDestacadaHabitacion,
  cambiarEstadoHabitacion,
  deleteImagenHabitacion,
  deleteHabitacion,
  establecerImagenPrincipal,
  getHabitacionByCapacidad,
  getHabitacionById,
  getHabitaciones,
  getHabitacionesDisponibles,
  postHabitaciones,
  putHabitacion,
  getHabitacionesDestacadas
} from '../services/habitaciones.service.js';

const handleError = (res, error) => {
  const status = ['Habitación no encontrada', 'Imagen no encontrada'].includes(error.message)
    ? 404
    : 500;
  return res.status(status).json({ message: error.message });
};

export const getHabitacionesController = async (_req, res) => {
  try {
    res.json(await getHabitaciones());
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getHabitacionesDestacadasController = async (_req, res) => {
  try {
    const habitaciones = await getHabitacionesDestacadas();
    res.json(habitaciones);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const postHabitacionesController = async (req, res) => {
  const body = req.body || {};

  try {
    res.status(201).json(await postHabitaciones(body, req.files || []));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const getHabitacionByIdController = async (req, res) => {
  try {
    const habitacion = await getHabitacionById(req.params.id);
    if (!habitacion) {
      return res.status(404).json({ message: 'Habitación no encontrada' });
    }
    return res.json(habitacion);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getHabitacionByCapacidadController = async (req, res) => {
  try {
    const habitacion = await getHabitacionByCapacidad(req.params.capacidad);
    if (!habitacion) {
      return res.status(404).json({ message: 'Habitación no encontrada' });
    }
    return res.json(habitacion);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const putHabitacionController = async (req, res) => {
  try {
    res.json(await putHabitacion(req.params.id, req.body || {}, req.files || []));
  } catch (error) {
    return handleError(res, error);
  }
};

export const deleteHabitacionController = async (req, res) => {
  try {
    res.json(await deleteHabitacion(req.params.id));
  } catch (error) {
    return handleError(res, error);
  }
};

export const establecerImagenPrincipalController = async (req, res) => {
  try {
    res.json(await establecerImagenPrincipal(req.params.id, req.params.imagenId));
  } catch (error) {
    return handleError(res, error);
  }
};

export const deleteImagenHabitacionController = async (req, res) => {
  try {
    res.json(await deleteImagenHabitacion(req.params.id, req.params.imagenId));
  } catch (error) {
    return handleError(res, error);
  }
};

export const cambiarEstadoHabitacionController = async (req, res) => {
  const { estado } = req.body || {};

  try {
    res.json(await cambiarEstadoHabitacion(req.params.id, estado));
  } catch (error) {
    return handleError(res, error);
  }
};

export const cambiarDestacadaHabitacionController = async (req, res) => {
  const { destacada } = req.body || {};

  try {
    res.json(await cambiarDestacadaHabitacion(req.params.id, destacada));
  } catch (error) {
    return handleError(res, error);
  }
};

export const getHabitacionesDisponiblesController = async (req, res) => {
  try {
    res.json(await getHabitacionesDisponibles(
      req.query.fecha_entrada,
      req.query.fecha_salida
    ));
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
