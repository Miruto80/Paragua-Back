import { DataTypes } from 'sequelize';
import sequelize from '../database/db.js';

export const HabitacionImagenes = sequelize.define('HabitacionImagenes', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  habitacion_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'habitaciones', key: 'id' }
  },
  imagen: { type: DataTypes.STRING(500), allowNull: false },
  principal: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'habitacion_imagenes' });
