import { Router } from 'express';
import multer from 'multer';
import { descargarPlantilla, importarCarga, validarCarga } from '../controllers/cargaMasiva.controller.js';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import { requiereAdmin } from '../middlewares/auth.js';

const TAMANO_MAXIMO = 2 * 1024 * 1024;

// El archivo se recibe en memoria: se lee y se descarta, nunca se guarda en disco.
const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: TAMANO_MAXIMO, files: 1 },
  fileFilter: (req, archivo, aceptar) => aceptar(null, /\.xlsx$/i.test(archivo.originalname)),
});

function recibirArchivo(req, res, next) {
  subida.single('archivo')(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const mensaje =
        error.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 2 MB.' : 'No se pudo recibir el archivo.';
      return res.status(400).json({ mensaje });
    }
    if (error) return next(error);
    if (!req.file) return res.status(400).json({ mensaje: 'Selecciona un archivo de Excel (.xlsx).' });
    return next();
  });
}

const router = Router();

// Todas las rutas de carga masiva exigen sesión de administrador
router.use(requiereAdmin);

router.get('/plantilla', asyncHandler(descargarPlantilla));
router.post('/validar', recibirArchivo, asyncHandler(validarCarga));
router.post('/importar', recibirArchivo, asyncHandler(importarCarga));

export default router;
