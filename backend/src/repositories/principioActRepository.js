const pool = require('../config/db');

const COLUMNAS = `idPrincipioActivo AS "idPrincipioActivo", nombre`;
const COLUMNAS_LISTADO = `pa.idPrincipioActivo AS "idPrincipioActivo",
    pa.nombre,
    (SELECT count(*)::int FROM MedCompone mc WHERE mc.idPrincipioActivo = pa.idPrincipioActivo) AS "medicamentos",
    (SELECT count(*)::int FROM MascotaAlergia ma WHERE ma.idPrincipioActivo = pa.idPrincipioActivo) AS "alergias"`;

async function getPrincipios(nombre = null, limit = null, offset = null) {
    let query = `SELECT ${COLUMNAS_LISTADO}
        FROM PrincipioActivo pa
        WHERE ($1::text IS NULL OR pa.nombre ILIKE '%' || $1 || '%')
        ORDER BY pa.nombre`;
    const params = [nombre ?? null];

    if (limit !== null) {
        query += ` LIMIT $${params.length + 1}`;
        params.push(limit);
    }
    if (offset !== null) {
        query += ` OFFSET $${params.length + 1}`;
        params.push(offset);
    }

    const { rows } = await pool.query(query, params);
    return rows;
}

async function countPrincipios(nombre = null) {
    const { rows } = await pool.query(
        `SELECT count(*)::int AS total
         FROM PrincipioActivo
         WHERE ($1::text IS NULL OR nombre ILIKE '%' || $1 || '%')`,
        [nombre ?? null]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getPrincipio(id) {
    const { rows } = await pool.query(
        `SELECT ${COLUMNAS} FROM PrincipioActivo WHERE idPrincipioActivo = $1`,
        [id]
    );
    return rows[0];
}

async function crear({ nombre }) {
    const { rows } = await pool.query(
        `INSERT INTO PrincipioActivo (nombre) VALUES ($1) RETURNING ${COLUMNAS}`,
        [nombre]
    );
    return rows[0];
}

async function actualizar(id, nombre) {
    const { rows } = await pool.query(
        `UPDATE PrincipioActivo
         SET nombre = $1
         WHERE idPrincipioActivo = $2
         RETURNING ${COLUMNAS}`,
        [nombre, id]
    );
    return rows[0] || null;
}

async function eliminar(id) {
    const { rowCount } = await pool.query(
        'DELETE FROM PrincipioActivo WHERE idPrincipioActivo = $1',
        [id]
    );
    return rowCount > 0;
}

module.exports = { getPrincipio, getPrincipios, countPrincipios, crear, actualizar, eliminar };

