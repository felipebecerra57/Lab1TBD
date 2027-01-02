const pool = require('../config/db');

const columnas = `t.idTurno AS "idTurno", t.idVeterinario AS "idVeterinario", t.idSede AS "idSede", 
    t.diaSemana AS "diaSemana", t.horaInicio AS "horaInicio", t.horaTermino AS "horaTermino",
    e.nombreEmp AS "nombreVeterinario", e.apellidoEmp AS "apellidoVeterinario"`;

async function getTurnos(idVeterinario = null, idSede = null, diaSemana = null, limit = null, offset = null){
    let query = `
        select ${columnas}
        from Turno t
        JOIN Empleado e ON t.idVeterinario = e.idEmpleado
        where ($1::int is null or t.idVeterinario = $1)
          and ($2::int is null or t.idSede = $2)
          and ($3::int is null or t.diaSemana = $3)
       order by t.diaSemana, t.horaInicio asc`;
    const params = [idVeterinario, idSede, diaSemana];

    if (limit !== null && offset !== null) {
        query += ` limit $${params.length + 1} offset $${params.length + 2}`;
        params.push(limit, offset);
    }

    const {rows} = await pool.query(query, params);
    return rows;
}

async function countTurnos(idVeterinario = null, idSede = null, diaSemana = null){
    const {rows} = await pool.query(
        `select count(*)::int as total
        from Turno t
        where ($1::int is null or t.idVeterinario = $1)
          and ($2::int is null or t.idSede = $2)
          and ($3::int is null or t.diaSemana = $3)`,
        [idVeterinario, idSede, diaSemana]
    );
    return rows;
}

async function getTurnoPorId(idTurno){
    const {rows} = await pool.query(
        `select ${columnas} 
        from Turno t
        JOIN Empleado e ON t.idVeterinario = e.idEmpleado
        where t.idTurno = $1`,
        [idTurno]
    );
    return rows[0] || null;
}

async function getBloquesLibres(idVeterinario, fecha, idSede = null) {
    const { rows } = await pool.query(
        `with turno_dia as (
            select idSede, horaInicio, horaTermino
            from Turno
            where idVeterinario = $1
              and diaSemana = extract(isodow from $2::date)
              and ($3::int is null or idSede = $3)
        ),
        bloques as (
            select t.idSede as idSede,
                   slot as inicio,
                   slot + interval '30 minutes' as termino
            from turno_dia t,
                 generate_series(
                     $2::date + t.horaInicio,
                     $2::date + t.horaTermino - interval '30 minutes',
                     interval '30 minutes'
                 ) as slot
        )
        select b.idSede as "idSede",
               to_char(b.inicio, 'HH24:MI') as "horaInicio",
               to_char(b.termino, 'HH24:MI') as "horaTermino"
        from bloques b
        where not exists (
            select 1
            from CitaMedica c
            where c.idVeterinario = $1
              and c.estado = 'PROGRAMADA'
              and c.fecha < b.termino
              and c.fecha + (c.duracionMin * interval '1 minute') > b.inicio
        )
          and ($2::date > current_date or b.inicio > localtimestamp)
        order by b.inicio asc, b.idSede asc`,
        [idVeterinario, fecha, idSede]
    );
    return rows;
}

async function crearTurno(idVeterinario, idSede, diaSemana, horaInicio, horaTermino) {
    const { rows } = await pool.query(
        `insert into Turno (idVeterinario, idSede, diaSemana, horaInicio, horaTermino)
     values ($1, $2, $3, $4, $5)
     returning idTurno as "idTurno"`,
        [idVeterinario ?? null,
            idSede ?? null,
            diaSemana ?? null,
            horaInicio ?? null,
            horaTermino?? null
        ]
    );
    return rows[0]?.idTurno;
}

async function existeTurnoSolapado(idVeterinario, diaSemana, horaInicio, horaTermino, idTurnoExcluir = null){
    const { rows } = await pool.query(
        `SELECT 1
         FROM Turno
         WHERE idVeterinario = $1
           AND diaSemana = $2
           AND horaInicio < $4
           AND horaTermino > $3
           AND ($5::int IS NULL OR idTurno <> $5)`,
        [idVeterinario, diaSemana, horaInicio, horaTermino, idTurnoExcluir]
    );
    return rows.length > 0;
}

async function getTurnosPorVetDia(idVeterinario, diaSemana){
    const { rows } = await pool.query(
        `SELECT idTurno AS "idTurno",
                idSede AS "idSede",
                horaInicio AS "horaInicio",
                horaTermino AS "horaTermino"
         FROM Turno
         WHERE idVeterinario = $1 AND diaSemana = $2
         ORDER BY horaInicio`,
        [idVeterinario, diaSemana]
    );
    return rows;
}

async function actualizarTurno(idTurno, idVeterinario, idSede, diaSemana, horaInicio, horaTermino) {
    const { rowCount } = await pool.query(
        `update Turno
         set idVeterinario = coalesce($1, idVeterinario),
             idSede = coalesce($2, idSede),
             diaSemana = coalesce($3, diaSemana),
             horaInicio = coalesce($4, horaInicio),
             horaTermino = coalesce($5, horaTermino)
         where idTurno = $6`,
        [
            idVeterinario ?? null,
            idSede ?? null,
            diaSemana ?? null,
            horaInicio ?? null,
            horaTermino ?? null,
            idTurno
        ]
    );
    return rowCount > 0;
}
async function eliminarTurno(idTurno){
    const {rowCount} = await pool.query(
        `delete from Turno where idTurno = $1`,
        [idTurno]
    );
    return rowCount >0;
}

async function existeCitaAsociada(idTurno){
    const { rows } = await pool.query(
        `SELECT 1
         FROM Turno t
         JOIN CitaMedica c
           ON c.idVeterinario = t.idVeterinario
          AND c.idSede = t.idSede
          AND c.estado <> 'CANCELADA'
          AND EXTRACT(ISODOW FROM c.fecha) = t.diaSemana
          AND c.fecha < date_trunc('day', c.fecha) + t.horaTermino
          AND c.fecha + (c.duracionMin * interval '1 minute') > date_trunc('day', c.fecha) + t.horaInicio
         WHERE t.idTurno = $1
         LIMIT 1`,
        [idTurno]
    );
    return rows.length > 0;
}

module.exports = {getTurnos, countTurnos, getTurnoPorId, getBloquesLibres, crearTurno, existeTurnoSolapado, getTurnosPorVetDia, existeCitaAsociada, actualizarTurno, eliminarTurno};