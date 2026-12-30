import {
  getAlquilerById,
  getAlquileres,
  getDatosReservaAlquiler,
  patchEstadoLlaveAlquiler,
  patchEstadoAlquiler,
  postAlquiler,
  patchRenovarAlquiler
} from '../services/alquileres.service.js';

export const getAlquileresController = async (_req, res) => {
  try {
    return res.json(await getAlquileres());
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getAlquilerByIdController = async (req, res) => {
  try {
    const alquiler = await getAlquilerById(req.params.id);
    if (!alquiler) {
      return res.status(404).json({ message: 'Alquiler no encontrado' });
    }
    return res.json(alquiler);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getDatosReservaAlquilerController = async (req, res) => {
  try {
    const datos = await getDatosReservaAlquiler(req.params.reservaId);
    if (!datos) {
      return res.status(404).json({ message: 'Reserva no encontrada' });
    }
    return res.json(datos);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const postAlquilerController = async (req, res) => {
  try {
    const alquiler = await postAlquiler(req.body || {}, req.user?.id);
    return res.status(201).json(alquiler);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const patchEstadoAlquilerController = async (req, res) => {
  try {
    return res.json(await patchEstadoAlquiler(
      req.params.id,
      req.body?.estado,
      req.user?.id,
      req.body?.llaves_devueltas || []
    ));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const patchEstadoLlaveAlquilerController = async (req, res) => {
  try {
    return res.json(await patchEstadoLlaveAlquiler(
      req.params.id,
      req.params.habitacionAlquilerId,
      req.body?.estado,
      req.user?.id
    ));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};
export const patchRenovarAlquilerController = async (
  req,
  res
) => {
  try {
    const alquiler = await patchRenovarAlquiler(
      req.params.id,
      req.body || {},
      req.user?.id
    );

    return res.json(alquiler);
  } catch (error) {
    return res
      .status(error.statusCode || 500)
      .json({ message: error.message });
  }
};
