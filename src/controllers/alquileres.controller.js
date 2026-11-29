import { getAlquileres } from '../services/alquileres.service.js';

export const getAlquileresController = async (_req, res) => {
  try {
    return res.json(await getAlquileres());
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
