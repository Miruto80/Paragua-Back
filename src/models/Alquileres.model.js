import { DataTypes } from 'sequelize';
import sequelize from '../database/db.js';

export const Alquileres = sequelize.define('Alquileres', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  cliente_id: { type: DataTypes.INTEGER, allowNull: false },
  reserva_id: { type: DataTypes.INTEGER, allowNull: true, unique: true },
  usuario_id: { type: DataTypes.INTEGER, allowNull: true },
  fecha_entrada: { type: DataTypes.DATEONLY, allowNull: false },
  fecha_salida: { type: DataTypes.DATEONLY, allowNull: false },
  noches: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
  nacionalidad: { type: DataTypes.STRING(80), allowNull: true },
  edad: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 0, max: 120 } },
  estado_civil: { type: DataTypes.STRING(50), allowNull: true },
  ocupacion: { type: DataTypes.STRING(100), allowNull: true },
  procedencia: { type: DataTypes.STRING(150), allowNull: true },
  direccion: { type: DataTypes.TEXT, allowNull: true },
  vehiculo_numero: { type: DataTypes.STRING(50), allowNull: true },
  con_mascota: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  monto_total: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false,
    validate: { min: 0 }
  },
  estado: {
    type: DataTypes.ENUM('en_curso', 'pendiente_checkout', 'finalizada', 'cancelada'),
    allowNull: false,
    defaultValue: 'en_curso'
  },
  observaciones: { type: DataTypes.TEXT, allowNull: true }
}, { tableName: 'alquileres' });

export const associateAlquileres = (models = sequelize.models) => {
  Alquileres.belongsTo(models.Clientes, { foreignKey: 'cliente_id', as: 'cliente' });
  Alquileres.belongsTo(models.Reservas, { foreignKey: 'reserva_id', as: 'reserva' });
  Alquileres.belongsTo(models.Usuarios, { foreignKey: 'usuario_id', as: 'usuario' });
  Alquileres.hasMany(models.AlquilerHabitaciones, {
    foreignKey: 'alquiler_id',
    as: 'habitaciones'
  });
  Alquileres.hasMany(models.Pagos, { foreignKey: 'alquiler_id', as: 'pagos' });
};
