import { Op } from 'sequelize';
import { Clientes, Usuarios } from '../models/index.js';

export const getClientes = async () => {
  try {
    return await Clientes.findAll();
  } catch (error) {
    console.error('Error al obtener los clientes:', error);
    throw error;
  }
};

export const getClienteByEmail = async (email) => {
  try {
    return await Clientes.findOne({
      where: { email: email.trim().toLowerCase() }
    });
  } catch (error) {
    console.error('Error al obtener el cliente por correo:', error);
    throw error;
  }
};

export const getClienteByCedula = async (cedula) => {
  try {
    return await Clientes.findOne({
      attributes: ['id', 'nombres', 'apellidos', 'cedula', 'telefono', 'email'],
      where: { cedula: cedula.trim() }
    });
  } catch (error) {
    console.error('Error al obtener el cliente por cédula:', error);
    throw error;
  }
};

export const buscarOCrearCliente = async (datos = {}) => {
  const documento = datos.cedula || datos.documento;
  const cedula = typeof documento === 'string' ? documento.trim() : '';
  const email = typeof datos.email === 'string'
    ? datos.email.trim().toLowerCase()
    : '';
  const nombres = typeof datos.nombres === 'string' ? datos.nombres.trim() : '';
  const apellidos = typeof datos.apellidos === 'string' ? datos.apellidos.trim() : '';
  const telefono = typeof datos.telefono === 'string' ? datos.telefono.trim() : '';

  if (!cedula) {
    throw new Error('Se requiere la cédula para identificar al cliente');
  }
  if (!nombres || !telefono) {
    throw new Error('Nombres y teléfono son requeridos');
  }

  try {
    const where = email
      ? { [Op.or]: [{ cedula }, { email }] }
      : { cedula };
    const [cliente, creado] = await Clientes.findOrCreate({
      where,
      defaults: {
        nombres,
        apellidos,
        cedula,
        telefono,
        email: email || null,
        activo: true
      }
    });

    if (!creado) {
      throw new Error('Ya existe un cliente registrado con esa cédula o correo electrónico');
    }

    return cliente;
  } catch (error) {
    console.error('Error al buscar o crear el cliente:', error);
    throw error;
  }
};

export const getClienteByUsuarioAuth = async ({ id, email, cedula } = {}) => {
  let correo = email ? String(email).trim().toLowerCase() : null;
  let doc = cedula ? String(cedula).trim() : null;

  // Fallback si el JWT solo trae { id } (usuario_id)
  if ((!correo && !doc) && id) {
    const usuario = await Usuarios.findByPk(id, {
      attributes: ['id', 'email', 'cedula'],
    });
    if (usuario) {
      correo = usuario.email ? String(usuario.email).trim().toLowerCase() : null;
      doc = usuario.cedula ? String(usuario.cedula).trim() : null;
    }
  }

  if (correo) {
    const porEmail = await Clientes.findOne({
      attributes: ['id', 'email', 'cedula'],
      where: { email: correo },
    });
    if (porEmail) return porEmail;
  }

  if (doc) {
    return Clientes.findOne({
      attributes: ['id', 'email', 'cedula'],
      where: { cedula: doc },
    });
  }

  return null;
};