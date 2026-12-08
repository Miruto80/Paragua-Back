import {
  buscarOCrearCliente,
  getClienteByEmail,
  getClienteByCedula,
  getClientes
} from '../services/clientes.service.js';

export const getClientesController = async (_req, res) => {
  try {
    return res.json(await getClientes());
  } catch (_error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export const getMeController = async (req, res) => {
  try {
    const cliente = await getClienteByEmail(req.user.username);
    if (!cliente) {
      return res.status(404).json({
        message: 'No se encontró un cliente asociado a este usuario'
      });
    }
    return res.json(cliente);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getClienteByCedulaController = async (req, res) => {
  try {
    const cliente = await getClienteByCedula(req.params.cedula);
    if (!cliente) {
      return res.status(404).json({ message: 'No se encontró un cliente con esa cédula' });
    }
    return res.json(cliente);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const postBuscarOCrearController = async (req, res) => {
  try {
    return res.json(await buscarOCrearCliente(req.body || {}));
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};
