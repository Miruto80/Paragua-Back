import {
  crearReservaEnLinea,
  getReservaById,
  getReservas
} from '../services/reservas.service.js';

export const getReservasController = async (_req, res) => {
  try {
    return res.json(await getReservas());
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getReservaByIdController = async (req, res) => {
  try {
    const reserva = await getReservaById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ message: 'Reserva no encontrada' });
    }
    return res.json(reserva);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const postReservaEnLineaController = async (req, res) => {
  try {
    const reservas = await crearReservaEnLinea(req.body || {}, req.file);
    return res.status(201).json({ reservas });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ message: error.message });
  }
};
