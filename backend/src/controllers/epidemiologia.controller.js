const repo = require('../repositories/epidemiologia.repository');

const esId = v => /^[1-9]\d{0,8}$/.test(v);
const esFecha = v => /^\d{4}-\d{2}-\d{2}$/.test(v)
    && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

function error500(res, e) {
    console.error(e);
    res.status(500).json({ error: 'Error interno' });
}

async function getMapa(req, res) {
    const filtros = {};
    for (const [campo, valido] of [['enfermedad', esId], ['comuna', esId], ['desde', esFecha], ['hasta', esFecha]]) {
        const valor = req.query[campo];
        if (valor && !(typeof valor === 'string' && valido(valor))) {
            return res.status(400).json({ error: `Parámetro ${campo} inválido` });
        }
        filtros[campo] = valor || null;
    }
    if (filtros.desde && filtros.hasta && filtros.desde > filtros.hasta) {
        return res.status(400).json({ error: 'La fecha inicial no puede ser posterior a la final' });
    }
    try {
        res.json(await repo.getMapa(filtros));
    } catch (e) { error500(res, e); }
}

async function getCatalogos(req, res) {
    try { res.json(await repo.getCatalogos()); } catch (e) { error500(res, e); }
}

async function getEstado(req, res) {
    try {
        res.json({ ultimaActualizacion: await repo.getUltimaActualizacion() });
    } catch (e) { error500(res, e); }
}

async function refrescar(req, res) {
    try {
        res.json({ ultimaActualizacion: await repo.refrescar() });
    } catch (e) { error500(res, e); }
}

module.exports = { getMapa, getCatalogos, getEstado, refrescar };
