const router = require('express').Router();
const c = require('../controllers/principioActController');
const { verificarToken, verificarRol } = require('../middlewares/authMiddleware');

router.use(verificarToken);

router.get('/', verificarRol(['ADMIN', 'VET']), c.listar);
router.get('/:id', verificarRol(['ADMIN', 'VET']), c.obtener);
router.post('/', verificarRol(['ADMIN']), c.crear);
router.put('/:id', verificarRol(['ADMIN']), c.actualizar);
router.delete('/:id', verificarRol(['ADMIN']), c.eliminar);

module.exports = router;