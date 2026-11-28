import { Reservas } from '../models/index.js';

const incluirRelaciones = [
  { association: 'cliente' },
  { association: 'habitacion' },
  { association: 'pagos' },
  { association: 'alquiler' }
];

export const getReservas = async () => {
  try {
    return await Reservas.findAll({ include: incluirRelaciones });
  } catch (error) {
    throw new Error('Error al obtener las reservas', { cause: error });
  }
};

export const getReservaById = async (id) => {
  try {
    return await Reservas.findByPk(id, { include: incluirRelaciones });
  } catch (error) {
    throw new Error('Error al obtener la reserva', { cause: error });
  }
};
