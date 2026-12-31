const repo = require('../repositories/vacunaRepository');
const { idValido } = require('../util/validar');

const MAX_NOMBRE = 100;

// Devuelve { datos } con los campos normalizados o { error } si algo no es válido
function validarBody(body) {
    const datos = body || {};
    const nombreV = typeof datos.nombreV === 'string' ? datos.nombreV.trim() : '';
    if (!nombreV) return { error: 'nombreV es obligatorio' };
    if (nombreV.length > MAX_NOMBRE) {
        return { error: `nombreV no puede superar los ${MAX_NOMBRE} caracteres` };
    }

    const totalDosis = datos.totalDosis;
    if (!Number.isInteger(totalDosis) || totalDosis < 1) {
        return { error: 'totalDosis debe ser un entero mayor o igual a 1' };
    }

    // El procedimiento de vacunación necesita el intervalo para agendar los refuerzos
    if (totalDosis > 1) {
        const intervaloDias = datos.intervaloDias;
        if (!Number.isInteger(intervaloDias) || intervaloDias < 1) {
            return { error: 'Una vacuna con refuerzos requiere intervaloDias (entero mayor a 0)' };
        }
        return { datos: { nombreV, totalDosis, intervaloDias } };
    }

    return { datos: { nombreV, totalDosis, intervaloDias: null } };
}

async function getVacunas(req, res){
    try {
        const filtroNombre = typeof req.query.nombre === 'string' && req.query.nombre.trim() !== ''
            ? req.query.nombre.trim()
            : null;
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const offset = (page - 1) * limit;

        const [vacunas, total] = await Promise.all([
            repo.getVacunas(filtroNombre, limit, offset),
            repo.countVacunas(filtroNombre)
        ]);

        res.json({
            vacunas,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function getVacuna(req, res){
    try{
        if(!idValido(req.params.id)) return res.status(400).json({ error: 'ID no válido' });
        const vacuna = await repo.getVacuna(req.params.id);
        if(!vacuna) return res.status(404).json({ error: 'Vacuna no encontrada' });
        res.json(vacuna);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function crear(req, res) {
    try {
        const { datos, error } = validarBody(req.body);
        if (error) return res.status(400).json({ error });
        res.status(201).json(await repo.crear(datos));
    } catch (e) {
        console.error(e);
        if (e.code === '22001') return res.status(400).json({ error: `nombreV no puede superar los ${MAX_NOMBRE} caracteres` });
        res.status(500).json({ error: 'Error interno' });
    }
}

async function actualizar(req, res) {
    try {
        if (!idValido(req.params.id)) return res.status(400).json({ error: 'ID no válido' });
        const { datos, error } = validarBody(req.body);
        if (error) return res.status(400).json({ error });

        const actualizada = await repo.actualizar(req.params.id, datos);
        if (!actualizada) return res.status(404).json({ error: 'Vacuna no encontrada' });
        res.json(actualizada);
    } catch (e) {
        console.error(e);
        if (e.code === '22001') return res.status(400).json({ error: `nombreV no puede superar los ${MAX_NOMBRE} caracteres` });
        res.status(500).json({ error: 'Error interno' });
    }
}

async function eliminar(req, res){
    try{
        if(!idValido(req.params.id)) return res.status(400).json({ error: 'ID no válido' });
        const vacuna = await repo.eliminar(req.params.id);
        if(!vacuna) return res.status(404).json({ error: 'Vacuna no encontrada' });
        res.status(204).send();
    } catch (e) {
        console.error(e);
        if (e.code === '23503') {
            return res.status(409).json({ error: 'No se puede eliminar: tiene dosis aplicadas registradas' });
        }
        res.status(500).json({ error: 'Error interno' });
    }
}

module.exports = { getVacuna, getVacunas, eliminar, crear, actualizar };
