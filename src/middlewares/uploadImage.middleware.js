import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const temporaryDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../uploads/tmp'
);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(temporaryDirectory)) {
      fs.mkdirSync(temporaryDirectory, { recursive: true });
    }
    cb(null, temporaryDirectory);
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${extension}`);
  },
});

const fileFilter = (req, file, cb) => {
  const tiposPermitidos = /jpeg|jpg|png|webp/;
  const extension = tiposPermitidos.test(path.extname(file.originalname).toLowerCase());
  const mimetype = tiposPermitidos.test(file.mimetype);

  if (extension && mimetype) {
    cb(null, true);
  } else {
    cb(new Error('Solo se permiten imágenes (jpg, jpeg, png, webp)'));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});