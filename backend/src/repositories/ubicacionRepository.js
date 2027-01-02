const pool = require('../config/db');

async function actualizarUbicacionTutor(idTutor, lng, lat) {
    const { rows } = await pool.query(
        `UPDATE Tutor
         SET ubicacion = ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)
         WHERE idTutor = $3
         RETURNING idTutor,
                   ST_AsGeoJSON(ubicacion)::jsonb AS ubicacion,
                   calle, numero, comuna`,
        [lng, lat, idTutor]
    );
    return rows[0] || null;
}

async function obtenerUbicacionTutor(idTutor) {
    const { rows } = await pool.query(
        `SELECT idTutor,
                ST_AsGeoJSON(ubicacion)::jsonb AS ubicacion,
                calle, numero, comuna
         FROM Tutor
         WHERE idTutor = $1`,
        [idTutor]
    );
    return rows[0] || null;
}

async function actualizarCoberturaSede(idSede, geojsonText) {
    const { rows } = await pool.query(
        `UPDATE Sede
         SET area_cobertura = ST_GeomFromGeoJSON($1)
         WHERE idSede = $2
         RETURNING idSede,
                   ST_AsGeoJSON(area_cobertura)::jsonb AS area_cobertura`,
        [geojsonText, idSede]
    );
    return rows[0] || null;
}

async function obtenerCoberturaSede(idSede) {
    const { rows } = await pool.query(
        `SELECT idSede,
                ST_AsGeoJSON(area_cobertura)::jsonb AS area_cobertura
         FROM Sede
         WHERE idSede = $1`,
        [idSede]
    );
    return rows[0] || null;
}

module.exports = {
    actualizarUbicacionTutor,
    obtenerUbicacionTutor,
    actualizarCoberturaSede,
    obtenerCoberturaSede
};
