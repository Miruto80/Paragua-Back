import { Clientes, Habitaciones, Reservas, Roles } from './models/index.js';

export const seedInitialData = async () => {
  const roles = [
    { nombre: 'admin', descripcion: 'Administración del hotel' },
    { nombre: 'recepcionista', descripcion: 'Gestión de recepción y reservas' },
    { nombre: 'cliente', descripcion: 'Cliente del hotel' }
  ];

  for (const role of roles) {
    await Roles.findOrCreate({
      where: { nombre: role.nombre },
      defaults: role
    });
  }

  const habitacionData = {
    numero: '101',
    piso: 1,
    capacidad: 2,
    precio_por_persona: 12.5,
    descripcion: 'Habitación de muestra para dos personas',
    estatus: 'activa'
  };

  const [habitacion] = await Habitaciones.findOrCreate({
    where: { numero: habitacionData.numero },
    defaults: habitacionData
  });

  const [cliente] = await Clientes.findOrCreate({
    where: { cedula: 'DEMO-RESERVA-001' },
    defaults: {
      nombres: 'Cliente',
      apellidos: 'Demostración',
      cedula: 'DEMO-RESERVA-001',
      telefono: '0000000000',
      email: null
    }
  });

  const reservaObservaciones = 'Reserva de muestra creada por el seed';
  const fechaEntrada = new Date();
  fechaEntrada.setUTCDate(fechaEntrada.getUTCDate() + 1);
  const fechaSalida = new Date(fechaEntrada);
  fechaSalida.setUTCDate(fechaSalida.getUTCDate() + 2);
  const formatDate = (date) => date.toISOString().slice(0, 10);
  const cantidadPersonas = 2;
  const noches = 2;
  const precioPorPersona = Number(habitacion.precio_por_persona);

  await Reservas.findOrCreate({
    where: {
      cliente_id: cliente.id,
      habitacion_id: habitacion.id,
      observaciones: reservaObservaciones
    },
    defaults: {
      cliente_id: cliente.id,
      habitacion_id: habitacion.id,
      fecha_entrada: formatDate(fechaEntrada),
      fecha_salida: formatDate(fechaSalida),
      cantidad_personas: cantidadPersonas,
      noches,
      precio_por_persona: precioPorPersona,
      monto_total: precioPorPersona * cantidadPersonas * noches,
      monto_abono_requerido: precioPorPersona * cantidadPersonas,
      modalidad: 'presencial',
      estado: 'confirmada',
      observaciones: reservaObservaciones
    }
  });
};
