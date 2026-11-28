import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import sequelize from '../database/db.js';
import { Clientes, Roles, Usuarios } from '../models/index.js';
import tokenUtil from '../utils/token.util.js';

const createTokens = (usuario, role) => {
  const payload = {
    id: usuario.id,
    username: usuario.email,
    role,
    clientId: null
  };

  return {
    accessToken: tokenUtil.generateToken(payload, 'access'),
    refreshToken: tokenUtil.generateToken(payload, 'refresh')
  };
};

const usuarioResponse = (usuario, role) => ({
  id: usuario.id,
  nombres: usuario.nombres,
  apellidos: usuario.apellidos,
  email: usuario.email,
  rol: role
});

export const login = async (email, password) => {
  const emailNormalizado = email.trim().toLowerCase();
  const usuario = await Usuarios.findOne({
    where: { email: emailNormalizado },
    include: [{ association: 'rol', attributes: ['id', 'nombre'] }]
  });

  if (!usuario || !usuario.activo) {
    throw new Error('Credenciales inválidas');
  }

  const passwordValida = await bcrypt.compare(password, usuario.password);
  if (!passwordValida) {
    throw new Error('Credenciales inválidas');
  }

  const role = usuario.rol?.nombre;
  return {
    ...createTokens(usuario, role),
    usuario: usuarioResponse(usuario, role)
  };
};

export const register = async ({
  nombres,
  apellidos,
  cedula,
  email,
  telefono,
  password
}) => {
  const datos = {
    nombres: nombres.trim(),
    apellidos: apellidos.trim(),
    cedula: cedula.trim(),
    email: email.trim().toLowerCase(),
    telefono: telefono.trim()
  };

  let resultado;
  try {
    resultado = await sequelize.transaction(async (transaction) => {
      const usuarioExistente = await Usuarios.findOne({
        where: {
          [Op.or]: [
            { email: datos.email },
            { cedula: datos.cedula }
          ]
        },
        transaction
      });
      const clienteExistente = await Clientes.findOne({
        where: { cedula: datos.cedula },
        transaction
      });

      if (usuarioExistente || clienteExistente) {
        throw new Error('El correo electrónico o la cédula ya están registrados');
      }

      const rolCliente = await Roles.findOne({
        where: { nombre: 'cliente' },
        transaction
      });
      if (!rolCliente) {
        throw new Error('La configuración de clientes no está disponible');
      }

      const usuario = await Usuarios.create({
        rol_id: rolCliente.id,
        ...datos,
        password: await bcrypt.hash(password, 10),
        activo: true
      }, { transaction });

      await Clientes.create({
        nombres: datos.nombres,
        apellidos: datos.apellidos,
        cedula: datos.cedula,
        telefono: datos.telefono,
        email: datos.email,
        activo: true
      }, { transaction });

      return { usuario, role: rolCliente.nombre };
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      throw new Error('El correo electrónico o la cédula ya están registrados', {
        cause: error
      });
    }
    throw error;
  }

  return {
    ...createTokens(resultado.usuario, resultado.role),
    usuario: usuarioResponse(resultado.usuario, resultado.role)
  };
};
