const repo = require('../repositories/especieRepository');
const { idValido } = require('../util/validar');

const MAX_TIPO = 50;

function validarTipo(body) {
    const tipo = body && typeof body.tipo === 'string' ? body.tipo.trim() : '';
    if (!tipo) return { error: 'El tipo de especie es obligatorio' };
    if (tipo.length > MAX_TIPO) {
        return { error: `El tipo no puede superar los ${MAX_TIPO} caracteres` };
    }
    return { tipo };
}

async function obtenerTodas(req, res){
    try {
        const filtroTipo = typeof req.query.tipo === 'string' && req.query.tipo.trim() !== ''
            ? req.query.tipo.trim()
            : null;
        const paginado = req.query.page !== undefined || req.query.limit !== undefined;

        // Sin page/limit mantiene la respuesta como arreglo para los selectores existentes
        if (!paginado) {
            res.json(await repo.getEspecies(filtroTipo));
            return;
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const offset = (page - 1) * limit;

        const [especies, total] = await Promise.all([
            repo.getEspecies(filtroTipo, limit, offset),
            repo.countEspecies(filtroTipo)
        ]);

        res.json({
            especies,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno'});
    }
}

async function obtener(req, res){
    try {
        if (!idValido(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
        const especie = await repo.getEspecie(req.params.id);
        if (!especie) return res.status(404).json({ error: 'Especie no encontrada' });
        res.json(especie);
    } catch (e){
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function crear(req, res){
    try {
        const { tipo, error } = validarTipo(req.body);
        if (error) return res.status(400).json({ error });
        const especie = await repo.crearEspecie({ tipo });
        res.status(201).json(especie);
    } catch (e) {
        console.error(e);
        if (e.code === '23505') return res.status(409).json({ error: 'Ya existe una especie con ese tipo' });
        if (e.code === '22001') return res.status(400).json({ error: `El tipo no puede superar los ${MAX_TIPO} caracteres` });
        res.status(500).json({ error: 'Error interno' });
    }
}

async function actualizar(req, res){
    try {
        if (!idValido(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
        const { tipo, error } = validarTipo(req.body);
        if (error) return res.status(400).json({ error });

        const actualizada = await repo.actualizarEspecie(req.params.id, tipo);
        if (!actualizada) return res.status(404).json({ error: 'Especie no encontrada' });
        res.json(actualizada);
    } catch (e) {
        console.error(e);
        if (e.code === '23505') return res.status(409).json({ error: 'Ya existe una especie con ese tipo' });
        if (e.code === '22001') return res.status(400).json({ error: `El tipo no puede superar los ${MAX_TIPO} caracteres` });
        res.status(500).json({ error: 'Error interno' });
    }
}

async function eliminar(req, res){
    try {
        if (!idValido(req.params.id)) return res.status(400).json({ error: 'ID inválido' });
        const ok = await repo.eliminarEspecie(req.params.id);
        if (!ok) return res.status(404).json({ error: 'Especie no encontrada' });
        res.status(204).send();
    } catch (e) {
        console.error(e);
        if (e.code === '23503') return res.status(409).json({ error: 'No se puede eliminar: tiene mascotas asociadas' });
        res.status(500).json({ error: 'Error interno' });
    }
}

module.exports = {obtenerTodas, obtener, crear, actualizar, eliminar};
