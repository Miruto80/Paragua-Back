import bcrypt from 'bcryptjs';
import { Clientes, Habitaciones, Reservas, Roles, Usuarios } from './models/index.js';

const seedStaffUser = async ({
  email,
  nombres,
  apellidos,
  cedula,
  telefono,
  roleName,
  passwordEnv
}) => {
  const usuarioExistente = await Usuarios.findOne({ where: { email } });
  if (usuarioExistente) return;

  const password = process.env[passwordEnv];
  if (typeof password !== 'string' || password.length < 6) {
    console.warn(
      `No se creó ${email}: configura ${passwordEnv} con una contraseña de al menos 6 caracteres.`
    );
    return;
  }

  const role = await Roles.findOne({ where: { nombre: roleName } });
  if (!role) {
    throw new Error(`No existe el rol ${roleName} necesario para crear ${email}.`);
  }

  await Usuarios.create({
    rol_id: role.id,
    nombres,
    apellidos,
    cedula,
    email,
    telefono,
    password: await bcrypt.hash(password, 10),
    activo: true
  });
};

const seedClientUser = async () => {
  const email = 'cliente@paragua.local';
  const password = process.env.SEED_CLIENTE_PASSWORD;
  if (typeof password !== 'string' || password.length < 6) {
    console.warn(
      `No se creó ${email}: configura SEED_CLIENTE_PASSWORD con una contraseña de al menos 6 caracteres.`
    );
    return;
  }

  const role = await Roles.findOne({ where: { nombre: 'cliente' } });
  if (!role) {
    throw new Error('No existe el rol cliente necesario para crear la cuenta de prueba.');
  }

  const datos = {
    nombres: 'Cliente',
    apellidos: 'Demostración',
    cedula: 'SEED-CLIENTE-001',
    email,
    telefono: '0000000000'
  };

  await Usuarios.findOrCreate({
    where: { email },
    defaults: {
      rol_id: role.id,
      ...datos,
      password: await bcrypt.hash(password, 10),
      activo: true
    }
  });

  await Clientes.findOrCreate({
    where: { cedula: datos.cedula },
    defaults: { ...datos, activo: true }
  });
};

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

  await seedStaffUser({
    email: 'admin@paragua.local',
    nombres: 'Administrador',
    apellidos: 'Paragua',
    cedula: 'SEED-ADMIN-001',
    telefono: '0000000000',
    roleName: 'admin',
    passwordEnv: 'SEED_ADMIN_PASSWORD'
  });

  await seedStaffUser({
    email: 'recepcionista@paragua.local',
    nombres: 'Recepcionista',
    apellidos: 'Paragua',
    cedula: 'SEED-RECEPCIONISTA-001',
    telefono: '0000000000',
    roleName: 'recepcionista',
    passwordEnv: 'SEED_RECEPCIONISTA_PASSWORD'
  });

  await seedClientUser();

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
