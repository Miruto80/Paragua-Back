import { randomUUID } from 'node:crypto';
import { mkdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sequelize from '../database/db.js';
import { Op } from 'sequelize';
import { HabitacionImagenes, Habitaciones, Reservas, Alquileres } from '../models/index.js';

const imagenesDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/habitaciones'
);
const incluirImagenes = [{ association: 'imagenes' }];
const rutaImagenPublica = '/uploads/habitaciones/';

const quitarDestacada = (habitacionesData) => {
  const datosHabitacion = { ...habitacionesData };
  delete datosHabitacion.destacada;
  return datosHabitacion;
};

const limpiarRutas = async (rutas) => {
  await Promise.all(rutas.map(async (ruta) => {
    try {
      await unlink(ruta);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error(`No se pudo eliminar el archivo ${ruta}:`, error);
      }
    }
  }));
};

const limpiarArchivosTemporales = async (archivos) => {
  await limpiarRutas(archivos.map(({ path: ruta }) => ruta));
};

const rutaImagenGuardada = (imagen) => {
  if (!imagen.startsWith(rutaImagenPublica)) return null;
  const nombreArchivo = imagen.slice(rutaImagenPublica.length);
  if (!nombreArchivo || path.basename(nombreArchivo) !== nombreArchivo) return null;
  return path.join(imagenesDirectory, nombreArchivo);
};

const guardarImagenes = async (habitacionId, archivos, transaction) => {
  const rutasGuardadas = [];
  if (archivos.length === 0) return rutasGuardadas;

  try {
    await mkdir(imagenesDirectory, { recursive: true });
    const yaTienePrincipal = Boolean(await HabitacionImagenes.findOne({
      where: { habitacion_id: habitacionId, principal: true },
      transaction
    }));

    for (const [index, archivo] of archivos.entries()) {
      const extension = path.extname(archivo.originalname).toLowerCase();
      const nombreArchivo = `${randomUUID()}${extension}`;
      const rutaDestino = path.join(imagenesDirectory, nombreArchivo);
      await rename(archivo.path, rutaDestino);
      rutasGuardadas.push(rutaDestino);

      await HabitacionImagenes.create({
        habitacion_id: habitacionId,
        imagen: `${rutaImagenPublica}${nombreArchivo}`,
        principal: !yaTienePrincipal && index === 0
      }, { transaction });
    }

    return rutasGuardadas;
  } catch (error) {
    await limpiarRutas(rutasGuardadas);
    throw error;
  }
};

export const getHabitaciones = async () => {
  try {
    return await Habitaciones.findAll({ include: incluirImagenes });
  } catch (error) {
    throw new Error('Error al obtener las habitaciones');
  }
};

export const postHabitaciones = async (habitacionesData, archivos = []) => {
  const rutasGuardadas = [];
  try {
    return await sequelize.transaction(async (transaction) => {
      const habitacion = await Habitaciones.create(
        quitarDestacada(habitacionesData),
        { transaction }
      );
      rutasGuardadas.push(...await guardarImagenes(habitacion.id, archivos, transaction));
      return Habitaciones.findByPk(habitacion.id, {
        include: incluirImagenes,
        transaction
      });
    });
  } catch (error) {
    await limpiarArchivosTemporales(archivos);
    await limpiarRutas(rutasGuardadas);
    throw new Error('Error al crear la habitación');
  }
};

export const getHabitacionById = async (id) => {
  try {
    return await Habitaciones.findByPk(id, { include: incluirImagenes });
  } catch (error) {
    throw new Error('Error al obtener la habitación');
  }
};

export const getHabitacionByCapacidad = async (capacidad) => {
  try {
    return await Habitaciones.findOne({
      where: { capacidad },
      include: incluirImagenes
    });
  } catch (error) {
    throw new Error('Error al obtener la habitación por capacidad');
  }
};

export const getHabitacionesDestacadas = async () => {
  try {
    return await Habitaciones.findAll({
      where: { destacada: true },
      include: incluirImagenes
    });
  }
  catch (error) {
    throw new Error('Error al obtener la habitación destacada');
  }
};

export const putHabitacion = async (id, habitacionesData, archivos = []) => {
  const rutasGuardadas = [];
  try {
    return await sequelize.transaction(async (transaction) => {
      const habitacion = await Habitaciones.findByPk(id, { transaction });
      if (!habitacion) {
        throw new Error('Habitación no encontrada');
      }

      await habitacion.update(quitarDestacada(habitacionesData), { transaction });
      rutasGuardadas.push(...await guardarImagenes(habitacion.id, archivos, transaction));
      return Habitaciones.findByPk(habitacion.id, {
        include: incluirImagenes,
        transaction
      });
    });
  } catch (error) {
    await limpiarArchivosTemporales(archivos);
    await limpiarRutas(rutasGuardadas);
    if (error.message === 'Habitación no encontrada') throw error;
    throw new Error('Error al actualizar la habitación');
  }
};

export const deleteHabitacion = async (id) => {
  try {
    const habitacion = await Habitaciones.findByPk(id, { include: incluirImagenes });
    if (!habitacion) {
      throw new Error('Habitación no encontrada');
    }

    const rutasImagenes = habitacion.imagenes
      .map(({ imagen }) => rutaImagenGuardada(imagen))
      .filter(Boolean);

    await habitacion.destroy();
    await limpiarRutas(rutasImagenes);
    return habitacion;
  } catch (error) {
    if (error.message === 'Habitación no encontrada') throw error;
    throw new Error('Error al eliminar la habitación');
  }
};

export const establecerImagenPrincipal = async (habitacionId, imagenId) => {
  try {
    return await sequelize.transaction(async (transaction) => {
      const habitacion = await Habitaciones.findByPk(habitacionId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!habitacion) {
        throw new Error('Habitación no encontrada');
      }

      const imagen = await HabitacionImagenes.findOne({
        where: { id: imagenId, habitacion_id: habitacionId },
        transaction
      });
      if (!imagen) {
        throw new Error('Imagen no encontrada');
      }

      await HabitacionImagenes.update(
        { principal: false },
        { where: { habitacion_id: habitacionId }, transaction }
      );
      await imagen.update({ principal: true }, { transaction });

      return Habitaciones.findByPk(habitacionId, {
        include: incluirImagenes,
        transaction
      });
    });
  } catch (error) {
    if (['Habitación no encontrada', 'Imagen no encontrada'].includes(error.message)) {
      throw error;
    }
    throw new Error('Error al establecer la imagen principal');
  }
};

export const deleteImagenHabitacion = async (habitacionId, imagenId) => {
  let rutaImagen;
  try {
    const habitacionActualizada = await sequelize.transaction(async (transaction) => {
      const habitacion = await Habitaciones.findByPk(habitacionId, {
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      if (!habitacion) {
        throw new Error('Habitación no encontrada');
      }

      const imagen = await HabitacionImagenes.findOne({
        where: { id: imagenId, habitacion_id: habitacionId },
        transaction
      });
      if (!imagen) {
        throw new Error('Imagen no encontrada');
      }

      const eraPrincipal = imagen.principal;
      rutaImagen = rutaImagenGuardada(imagen.imagen);
      await imagen.destroy({ transaction });

      if (eraPrincipal) {
        const siguientePrincipal = await HabitacionImagenes.findOne({
          where: { habitacion_id: habitacionId },
          order: [['id', 'ASC']],
          transaction
        });
        if (siguientePrincipal) {
          await HabitacionImagenes.update(
            { principal: false },
            { where: { habitacion_id: habitacionId }, transaction }
          );
          await siguientePrincipal.update({ principal: true }, { transaction });
        }
      }

      return Habitaciones.findByPk(habitacionId, {
        include: incluirImagenes,
        transaction
      });
    });

    if (rutaImagen) await limpiarRutas([rutaImagen]);
    return habitacionActualizada;
  } catch (error) {
    if (['Habitación no encontrada', 'Imagen no encontrada'].includes(error.message)) {
      throw error;
    }
    throw new Error('Error al eliminar la imagen de la habitación');
  }
};

export const cambiarEstadoHabitacion = async (id, estado) => {
  try {
    const habitacion = await Habitaciones.findByPk(id);
    if (!habitacion) {
      throw new Error('Habitación no encontrada');
    }
    habitacion.estatus = estado;
    await habitacion.save();
    return habitacion;
  } catch (error) {
    if (error.message === 'Habitación no encontrada') throw error;
    throw new Error('Error al cambiar el estado de la habitación');
  }
};

export const cambiarDestacadaHabitacion = async (id, destacada) => {
  if (typeof destacada !== 'boolean') {
    throw new Error('El campo destacada debe ser un valor booleano');
  }

  try {
    const habitacion = await Habitaciones.findByPk(id);
    if (!habitacion) {
      throw new Error('Habitación no encontrada');
    }

    await habitacion.update({ destacada });
    return await Habitaciones.findByPk(id, { include: incluirImagenes });
  } catch (error) {
    if (error.message === 'Habitación no encontrada') throw error;
    throw new Error('Error al cambiar la habitación destacada');
  }
};

export const getHabitacionesDisponibles = async (fechaEntrada, fechaSalida) => {
  const hayFechas = fechaEntrada !== undefined || fechaSalida !== undefined;

  try {
    // Con fechas, la disponibilidad la deciden las reservas y alquileres; solo se excluyen las inactivas.
    let where = { estatus: hayFechas ? { [Op.ne]: 'inactiva' } : 'activa' };
    if (hayFechas) {
      const rangoReserva = {
        fecha_entrada: { [Op.lt]: fechaSalida },
        fecha_salida: { [Op.gt]: fechaEntrada }
      };
      const reservas = await Reservas.findAll({
        attributes: ['habitacion_id'],
        where: {
          ...rangoReserva,
          estado: { [Op.ne]: 'cancelada' }
        }
      });
      const alquileres = await Alquileres.findAll({
        attributes: ['reserva_id'],
        include: [{
          association: 'habitaciones',
          attributes: ['habitacion_id']
        }],
        where: {
          fecha_entrada: { [Op.lt]: fechaSalida },
          fecha_salida: { [Op.gt]: fechaEntrada },
          estado: { [Op.in]: ['en_curso', 'pendiente_checkout'] }
        }
      });
      const reservadas = new Set(reservas.map(({ habitacion_id }) => Number(habitacion_id)));
      alquileres.forEach(({ habitaciones = [] }) => {
        habitaciones.forEach(({ habitacion_id }) => reservadas.add(Number(habitacion_id)));
      });
      if (reservadas.size) where.id = { [Op.notIn]: [...reservadas] };
    }

    return await Habitaciones.findAll({
      where,
      include: incluirImagenes
    });
  } catch (error) {
    if (error.statusCode) throw error;
    throw new Error('Error al obtener las habitaciones disponibles', { cause: error });
  }
};