const pool = require('../config/db');

const columnas = `idEspecie as "idEspecie", tipo`;
const columnasListado = `e.idEspecie as "idEspecie",
    e.tipo,
    (SELECT count(*)::int FROM Mascota m WHERE m.idEspecie = e.idEspecie) AS "mascotas"`;

async function getEspecies(tipo = null, limit = null, offset = null){
    let query = `SELECT ${columnasListado}
        FROM Especie e
        WHERE ($1::text IS NULL OR e.tipo ILIKE '%' || $1 || '%')
        ORDER BY e.idEspecie`;
    const params = [tipo ?? null];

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

async function countEspecies(tipo = null) {
    const { rows } = await pool.query(
        `SELECT count(*)::int AS total
         FROM Especie
         WHERE ($1::text IS NULL OR tipo ILIKE '%' || $1 || '%')`,
        [tipo ?? null]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getEspecie(id){
    const {rows} = await pool.query(`
    SELECT ${columnasListado} FROM Especie e WHERE e.idEspecie = $1`, [id]);
    return rows[0];
}

async function crearEspecie({tipo}){
    const { rows } = await pool.query(`
    insert into Especie (tipo)
    values ($1) returning ${columnas}`, [tipo]
    );
    return rows[0];
}

async function actualizarEspecie(id, tipo) {
    const { rows } = await pool.query(
        `UPDATE Especie SET tipo = $1 WHERE idEspecie = $2 RETURNING ${columnas}`,
        [tipo, id]
    );
    return rows[0] || null;
}

async function eliminarEspecie(id){
    const {rowCount} = await pool.query(`
    delete from Especie where idEspecie = $1`, [id]);
    return rowCount > 0;
}

module.exports = {getEspecie, getEspecies, countEspecies, crearEspecie, actualizarEspecie, eliminarEspecie};
