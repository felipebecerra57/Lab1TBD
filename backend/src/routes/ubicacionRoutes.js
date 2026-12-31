const router = require('express').Router();
const ubicacionController = require('../controllers/ubicacionController');
const { verificarToken, verificarRol } = require('../middlewares/authMiddleware');

router.use(verificarToken);

// Tutor: gestionar su propia ubicación GPS
router.put('/tutor/ubicacion', verificarRol(['TUTOR']), ubicacionController.actualizarUbicacionTutor);
router.get('/tutor/ubicacion', verificarRol(['TUTOR']), ubicacionController.obtenerUbicacionTutor);

// Admin: gestionar cobertura de sedes
router.put('/sedes/:id/cobertura', verificarRol(['ADMIN']), ubicacionController.actualizarCoberturaSede);
router.get('/sedes/:id/cobertura', verificarRol(['ADMIN', 'VET', 'TUTOR']), ubicacionController.obtenerCoberturaSede);

module.exports = router;
