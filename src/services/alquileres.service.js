import { Alquileres } from '../models/index.js';

export const getAlquileres = async () => {
  try {
    return await Alquileres.findAll({
      include: [
        {
          association: 'cliente',
          attributes: ['id', 'nombres', 'apellidos', 'cedula']
        },
        { association: 'reserva', attributes: ['id'] },
        {
          association: 'usuario',
          attributes: ['id', 'nombres', 'apellidos']
        },
        {
          association: 'habitaciones',
          attributes: ['id', 'habitacion_id', 'cantidad_personas'],
          include: [{
            association: 'habitacion',
            attributes: ['id', 'numero']
          }]
        }
      ],
      order: [['id', 'DESC']]
    });
  } catch (error) {
    console.error('Error al obtener los alquileres:', error);
    throw new Error('Error al obtener los alquileres', { cause: error });
  }
};
