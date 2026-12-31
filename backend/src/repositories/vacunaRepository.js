const pool = require('../config/db');

const columnas = `idVacuna AS "idVacuna", nombreV AS "nombreV", totalDosis AS "totalDosis", intervaloDias AS "intervaloDias"`;
const columnasListado = `vac.idVacuna AS "idVacuna",
    vac.nombreV AS "nombreV",
    vac.totalDosis AS "totalDosis",
    vac.intervaloDias AS "intervaloDias",
    (SELECT count(*)::int FROM Vacunacion v WHERE v.idVacuna = vac.idVacuna) AS "aplicaciones"`;

async function getVacunas(nombre = null, limit = null, offset = null) {
    let query = `SELECT ${columnasListado}
        FROM Vacuna vac
        WHERE ($1::text IS NULL OR vac.nombreV ILIKE '%' || $1 || '%')
        ORDER BY vac.idVacuna`;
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

async function countVacunas(nombre = null) {
    const { rows } = await pool.query(
        `SELECT count(*)::int AS total
         FROM Vacuna
         WHERE ($1::text IS NULL OR nombreV ILIKE '%' || $1 || '%')`,
        [nombre ?? null]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getVacuna(id){
    const { rows } = await pool.query(
        `SELECT ${columnasListado} FROM Vacuna vac WHERE vac.idVacuna = $1`,
        [id]
    );
    return rows[0];
}

async function crear({nombreV, totalDosis, intervaloDias}){
    const {rows} = await pool.query(`
    insert into Vacuna (nombreV, totalDosis, intervaloDias)
    values ($1, $2, $3)
    returning ${columnas}`, [nombreV, totalDosis, intervaloDias]);
    return rows[0];
}

async function actualizar(id, {nombreV, totalDosis, intervaloDias}) {
    const { rows } = await pool.query(
        `UPDATE Vacuna
         SET nombreV = $1, totalDosis = $2, intervaloDias = $3
         WHERE idVacuna = $4
         RETURNING ${columnas}`,
        [nombreV, totalDosis, intervaloDias, id]
    );
    return rows[0] || null;
}

async function eliminar(id) {
    const { rowCount } = await pool.query('DELETE FROM Vacuna WHERE idVacuna = $1', [id]);
    return rowCount > 0;
}

module.exports = {getVacuna, getVacunas, countVacunas, crear, actualizar, eliminar};
