const router = require('express').Router();
const controller = require('../controllers/epidemiologia.controller');
const { verificarToken, verificarRol } = require('../middlewares/authMiddleware');

router.use(verificarToken);

router.get('/mapa', verificarRol(['ADMIN', 'VET']), controller.getMapa);
router.get('/catalogos', verificarRol(['ADMIN', 'VET']), controller.getCatalogos);
router.get('/estado', verificarRol(['ADMIN', 'VET']), controller.getEstado);
router.post('/refrescar', verificarRol(['ADMIN']), controller.refrescar);

module.exports = router;
