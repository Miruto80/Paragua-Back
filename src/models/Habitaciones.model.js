import { DataTypes } from 'sequelize';
import sequelize from '../database/db.js';

export const Habitaciones = sequelize.define('Habitaciones', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  numero: { type: DataTypes.STRING(20), allowNull: false, unique: true },
  piso: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
    validate: { min: 0, max: 1 }
  },
  capacidad: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 2, max: 7 }
  },
  precio_por_persona: { type: DataTypes.DECIMAL(10, 2), allowNull: false, validate: { min: 0 } },
  descripcion: { type: DataTypes.TEXT, allowNull: true },
  estatus: {
    type: DataTypes.ENUM('activa', 'inactiva', 'limpieza', 'ocupada', 'reservada'),
    allowNull: false,
    defaultValue: 'activa'
  },
  destacada: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'habitaciones' });

export const associateHabitaciones = (models = sequelize.models) => {
  Habitaciones.hasMany(models.Reservas, { foreignKey: 'habitacion_id', as: 'reservas' });
  Habitaciones.hasMany(models.AlquilerHabitaciones, {
    foreignKey: 'habitacion_id',
    as: 'alquileres'
  });
  Habitaciones.hasMany(models.HabitacionImagenes, {
    foreignKey: 'habitacion_id',
    as: 'imagenes',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  });
  models.HabitacionImagenes.belongsTo(Habitaciones, {
    foreignKey: 'habitacion_id',
    as: 'habitacion'
  });
};
