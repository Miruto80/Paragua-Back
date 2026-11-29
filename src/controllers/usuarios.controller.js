import { getUsuarios } from '../services/usuarios.service.js';

export const getUsuariosController = async (_req, res) => {
  try {
    return res.json(await getUsuarios());
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
