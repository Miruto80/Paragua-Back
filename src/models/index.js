import sequelize from '../database/db.js';
import { AlquilerHabitaciones, associateAlquilerHabitaciones } from './AlquilerHabitaciones.model.js';
import { Alquileres, associateAlquileres } from './Alquileres.model.js';
import { Clientes, associateClientes } from './Clientes.model.js';
import { Habitaciones, associateHabitaciones } from './Habitaciones.model.js';
import { HabitacionImagenes } from './HabitacionImagenes.model.js';
import { Pagos, associatePagos } from './Pagos.model.js';
import { Reservas, associateReservas } from './Reservas.model.js';
import { Roles, associateRoles } from './Roles.model.js';
import { Usuarios, associateUsuarios } from './Usuarios.model.js';

export const associateAllModels = (models = sequelize.models) => {
  associateRoles(models);
  associateUsuarios(models);
  associateClientes(models);
  associateHabitaciones(models);
  associateReservas(models);
  associateAlquileres(models);
  associateAlquilerHabitaciones(models);
  associatePagos(models);
};

export {
  Alquileres,
  AlquilerHabitaciones,
  Clientes,
  Habitaciones,
  HabitacionImagenes,
  Pagos,
  Reservas,
  Roles,
  Usuarios
};