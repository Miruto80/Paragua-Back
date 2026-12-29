import {
  crearReservaEnLinea,
  crearReservaPresencial,
  getReservaById,
  getReservas,
  patchCancelarReserva,
  patchPagoReserva,
  getMisReservas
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

export const postReservaPresencialController = async (req, res) => {
  try {
    const usuarioId = req.user?.id ?? null;
    const reservas = await crearReservaPresencial(req.body || {}, usuarioId);
    return res.status(201).json({ reservas });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};
 


export const patchPagoReservaController = async (req, res) => {
  try {
    const resultado = await patchPagoReserva(
      req.params.id,
      req.params.pagoId,
      req.body.estado,
      req.body.motivo,
      req.user.id
    );
    return res.json(resultado);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const patchCancelarReservaController = async (req, res) => {
  try {
    return res.json(await patchCancelarReserva(req.params.id));
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getMisReservasController = async (req, res) => {
  try {
    const reservas = await getMisReservas(req.user);
    return res.status(200).json(reservas);
  } catch (error) {
    console.error('Error en getMisReservasController:', error, error?.cause);
    return res.status(500).json({ message: 'Error al obtener tus reservas sadad' });
  }
};