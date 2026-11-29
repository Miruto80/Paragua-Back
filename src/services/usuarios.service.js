import { Usuarios } from '../models/index.js';

export const getUsuarios = async () => {
  try {
    return await Usuarios.findAll({
      attributes: { exclude: ['password'] },
      include: [{
        association: 'rol',
        attributes: ['id', 'nombre']
      }],
      order: [['id', 'ASC']]
    });
  } catch (error) {
    console.error('Error al obtener los usuarios:', error);
    throw new Error('Error al obtener los usuarios', { cause: error });
  }
};
