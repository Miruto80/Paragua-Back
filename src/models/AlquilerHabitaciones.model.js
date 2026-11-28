import { DataTypes } from 'sequelize';
import sequelize from '../database/db.js';

export const AlquilerHabitaciones = sequelize.define('AlquilerHabitaciones', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  alquiler_id: { type: DataTypes.INTEGER, allowNull: false },
  habitacion_id: { type: DataTypes.INTEGER, allowNull: false },
  cantidad_personas: {
    type: DataTypes.INTEGER,
    allowNull: false,
    validate: { min: 1, max: 7 }
  },
  precio_por_persona: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: { min: 0 }
  },
  monto_total: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    validate: { min: 0 }
  },
  fecha_salida_real: { type: DataTypes.DATE, allowNull: true },
  estado_llave: {
    type: DataTypes.ENUM(
      'con_huesped',
      'pendiente_devolucion',
      'devuelta',
      'extraviada'
    ),
    allowNull: false,
    defaultValue: 'con_huesped'
  },
  fecha_devolucion_llave: { type: DataTypes.DATE, allowNull: true },
  llave_recibida_por_usuario_id: { type: DataTypes.INTEGER, allowNull: true }
}, {
  tableName: 'alquiler_habitaciones',
  indexes: [{ unique: true, fields: ['alquiler_id', 'habitacion_id'] }]
});

export const associateAlquilerHabitaciones = (models = sequelize.models) => {
  AlquilerHabitaciones.belongsTo(models.Alquileres, {
    foreignKey: 'alquiler_id',
    as: 'alquiler'
  });
  AlquilerHabitaciones.belongsTo(models.Habitaciones, {
    foreignKey: 'habitacion_id',
    as: 'habitacion'
  });
  AlquilerHabitaciones.belongsTo(models.Usuarios, {
    foreignKey: 'llave_recibida_por_usuario_id',
    as: 'usuario_recibe_llave'
  });
};
