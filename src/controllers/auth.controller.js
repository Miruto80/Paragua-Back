import { login, register } from '../services/auth.service.js';

export const loginController = async (req, res) => {
  try {
    const body = req.body || {};
    const email = body.email || body.correo;
    const { password } = body;

    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Correo y contraseña son requeridos' });
    }

    const result = await login(email, password);
    return res.json(result);
  } catch (error) {
    return res.status(401).json({ message: error.message });
  }
};

export const registerController = async (req, res) => {
  try {
    const body = req.body || {};
    const nombres = body.nombres || body.nombre;
    const apellidos = body.apellidos || body.apellido;
    const cedula = body.cedula || body.documento;
    const email = body.email || body.correo;
    const { telefono, password } = body;

    if (
      [nombres, apellidos, cedula, email, telefono, password]
        .some((value) => typeof value !== 'string' || !value.trim())
    ) {
      return res.status(400).json({
        message: 'Nombres, apellidos, cédula, correo, teléfono y contraseña son requeridos'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'La contraseña debe tener al menos 6 caracteres' });
    }

    return res.status(201).json(await register({
      nombres,
      apellidos,
      cedula,
      email,
      telefono,
      password
    }));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};