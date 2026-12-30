const pool = require('../config/db');

const columnas = `c.idCita AS "idCita", c.fecha, to_char(c.fecha, 'HH24:MI') AS "hora", c.idVeterinario AS "idVeterinario", c.idMascota AS "idMascota", c.idSede AS "idSede", 
    c.estado, c.modalidad, c.direccionDomicilio AS "direccionDomicilio", c.duracionMin AS "duracionMin"`;

const filtrosCitas = `
    where ($1::int is null or c.idVeterinario = $1)
      and ($2::int is null or c.idSede = $2)
      and ($3::date is null or c.fecha >= $3::date)
      and ($4::date is null or c.fecha < $4::date + interval '1 day')`;

async function getCitas(idVeterinario = null, idSede = null, limit = null, offset = null, desde = null, hasta = null){
    let query = `
        select ${columnas}
        from CitaMedica c
        ${filtrosCitas}
        order by c.fecha desc`;

    const params = [idVeterinario, idSede, desde, hasta];

    if (limit !== null) {
        query += ` LIMIT $${params.length + 1}`;
        params.push(limit);
    }
    if (offset !== null) {
        query += ` OFFSET $${params.length + 1}`;
        params.push(offset);
    }

    const {rows} = await pool.query(query, params);
    return rows;
}

async function countCitas(idVeterinario = null, idSede = null, desde = null, hasta = null){
    const {rows} = await pool.query(
        `select count(*)::int as total
         from CitaMedica c
         ${filtrosCitas}`,
        [idVeterinario, idSede, desde, hasta]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getCitasPorMascota(idMascota, limit = null, offset = null){
    let query = `
        select ${columnas} 
        from CitaMedica c
        where c.idMascota = $1
        order by c.fecha desc`;

    const params = [idMascota];

    if (limit !== null) {
        query += ` LIMIT $${params.length + 1}`;
        params.push(limit);
    }
    if (offset !== null) {
        query += ` OFFSET $${params.length + 1}`;
        params.push(offset);
    }

    const {rows} = await pool.query(query, params);
    return rows;
}

async function countCitasPorMascota(idMascota){
    const {rows} = await pool.query(
        `select count(*)::int as total
         from CitaMedica c
         where c.idMascota = $1`,
        [idMascota]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getCitaPorId(idCita){
    const {rows} = await pool.query(
        `select ${columnas} 
        from CitaMedica c
        where c.idCita = $1`,
        [idCita]
    );
    return rows[0] || null;
}

async function existeCitaSolapada(idVeterinario, fecha, duracionMin, idCitaExcluir = null){
    const { rows } = await pool.query(
        `SELECT 1
         FROM CitaMedica c
         WHERE c.idVeterinario = $1
           AND c.estado = 'PROGRAMADA'
           AND ($4::int IS NULL OR c.idCita <> $4)
           AND c.fecha < $2::timestamp + ($3::int * interval '1 minute')
           AND c.fecha + (c.duracionMin * interval '1 minute') > $2::timestamp
         LIMIT 1`,
        [idVeterinario, fecha, duracionMin, idCitaExcluir]
    );
    return rows.length > 0;
}

async function crearCita(fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin) {
    const { rows } = await pool.query(
    `insert into CitaMedica (fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin)
     values ($1, $2, $3, $4, coalesce($5, 'PROGRAMADA'), coalesce($6, 'SEDE'), $7, coalesce($8, 30))
     returning idCita as "idCita"`,
        [
            fecha ?? null,
            idVeterinario ?? null,
            idMascota ?? null,
            idSede ?? null,
            estado ?? null,
            modalidad ?? null,
            direccionDomicilio ?? null,
            duracionMin ?? null
        ]
    );
    return rows[0]?.idCita;
}

async function actualizarCita(idCita, fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin) {
    const { rowCount } = await pool.query(
    `update CitaMedica
         set fecha = $1,
             idVeterinario = $2,
             idMascota = $3,
             idSede = $4,
             estado = $5,
             modalidad = $6,
             direccionDomicilio = $7,
             duracionMin = $8
         where idCita = $9`,
    [
        fecha ?? null,
        idVeterinario ?? null,
        idMascota ?? null,
        idSede ?? null,
        estado ?? null,
        modalidad ?? null,
        direccionDomicilio ?? null,
        duracionMin ?? null,
        idCita
    ]
);
    return rowCount > 0;
}

async function eliminarCita(idCita){
    const {rowCount} = await pool.query(
        `delete from CitaMedica where idCita = $1`,
        [idCita]
    );
    return rowCount > 0;
}

module.exports = {
    getCitas,
    countCitas,
    getCitasPorMascota,
    countCitasPorMascota,
    getCitaPorId,
    existeCitaSolapada,
    crearCita,
    actualizarCita,
    eliminarCita
};
