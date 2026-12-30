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

async function getBloquesLibres(idVeterinario, fecha) {
    const { rows } = await pool.query(
        `with turno_dia as (
            select horaInicio, horaTermino
            from Turno
            where idVeterinario = $1
              and diaSemana = extract(isodow from $2::date)
        ),
        bloques as (
            select slot as "horaInicio",
                   slot + interval '30 minutes' as "horaTermino"
            from turno_dia,
                 generate_series(
                     $2::date + horaInicio,
                     $2::date + horaTermino - interval '30 minutes',
                     interval '30 minutes'
                 ) as slot
        )
        select to_char("horaInicio", 'HH24:MI') as "horaInicio",
               to_char("horaTermino", 'HH24:MI') as "horaTermino"
        from bloques b
        where not exists (
            select 1
            from CitaMedica c
            where c.idVeterinario = $1
              and c.estado = 'PROGRAMADA'
              and c.fecha = b."horaInicio"
        )
        order by b."horaInicio" asc`,
        [idVeterinario, fecha]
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
    const turnoRes = await pool.query(
        `SELECT idVeterinario, idSede, diaSemana, horaInicio, horaTermino FROM Turno WHERE idTurno = $1`,
        [idTurno]
    );
    if (turnoRes.rows.length === 0) return false;

    const t = turnoRes.rows[0];
    const { rows } = await pool.query(
        `SELECT 1
         FROM CitaMedica c
         WHERE c.idVeterinario = $1
           AND c.idSede = $2
           AND EXTRACT(ISODOW FROM c.fecha) = $3
           AND EXTRACT(HOUR FROM c.fecha) >= EXTRACT(HOUR FROM $4::time)
           AND EXTRACT(HOUR FROM c.fecha) < EXTRACT(HOUR FROM $5::time)
         LIMIT 1`,
        [t.idVeterinario, t.idSede, t.diaSemana, t.horaInicio, t.horaTermino]
    );
    return rows.length > 0;
}

module.exports = {getTurnos, countTurnos, getTurnoPorId, getBloquesLibres, crearTurno, existeTurnoSolapado, getTurnosPorVetDia, existeCitaAsociada, actualizarTurno, eliminarTurno};