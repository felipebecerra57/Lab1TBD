const pool = require('../config/db');

const columnas = `idMedicamento AS "idMedicamento", nombre, tipo`;

async function getMedicamentos(nombre = null, tipo = null, limit = null, offset = null){
    let query = `
        select ${columnas}
        from Medicamento m
        where ($1::text is null or m.nombre ilike '%' || $1 || '%')
        and ($2::text is null or m.tipo ilike '%' || $2 || '%')
        order by m.nombre, m.tipo asc`;
    const params = [nombre ?? null, tipo ?? null];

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

async function countMedicamentos(nombre = null, tipo = null){
    const {rows} = await pool.query(
        `select count(*)::int as total
        from Medicamento m
        where ($1::text is null or m.nombre ilike '%' || $1 || '%')
        and ($2::text is null or m.tipo ilike '%' || $2 || '%')`,
        [nombre ?? null, tipo ?? null]
    );
    return rows[0] ? rows[0].total : 0;
}

async function getMedicamentoPorId(idMedicamento){
    const {rows} = await pool.query(
        `select ${columnas} 
        from Medicamento
        where idMedicamento = $1`,
        [idMedicamento]
    );
    return rows[0];
}


async function crearMedicamento(nombre, tipo) {
    const { rows } = await pool.query(
        `insert into Medicamento (nombre, tipo)
     values ($1, $2)
     returning idMedicamento as "idMedicamento"`,
        [nombre ?? null, tipo ?? null]
    );
    return rows[0]?.idMedicamento;
}

async function actualizarMedicamento(idMedicamento, nombre, tipo) {
    const { rowCount } = await pool.query(
        `update Medicamento
         set nombre = $1,
             tipo = $2
         where idMedicamento = $3`,
        [
            nombre,
            tipo ?? null,
            idMedicamento
        ]
    );
    return rowCount > 0;
}
async function eliminarMedicamento(idMedicamento){
    const {rowCount} = await pool.query(
        `delete from Medicamento where idMedicamento = $1`,
        [idMedicamento]
    );
    return rowCount >0;
}

async function getPrincipiosActivosDeMedicamento(idMedicamento) {
    const { rows } = await pool.query(
        `select pa.idPrincipioActivo AS "idPrincipioActivo", pa.nombre
         from MedCompone mc
         join PrincipioActivo pa on mc.idPrincipioActivo = pa.idPrincipioActivo
         where mc.idMedicamento = $1
         order by pa.nombre asc`,
    [idMedicamento]
);
    return rows;
}

async function agregarPrincipioActivoAMedicamento(idMedicamento, idPrincipioActivo) {
    const { rows } = await pool.query(
        `insert into MedCompone (idMedicamento, idPrincipioActivo)
         values ($1, $2)
         returning idMedicamento as "idMedicamento", idPrincipioActivo as "idPrincipioActivo"`,
    [idMedicamento, idPrincipioActivo]
);
    return rows[0];
}

async function quitarPrincipioActivoDeMedicamento(idMedicamento, idPrincipioActivo) {
    const { rowCount } = await pool.query(
        `delete from MedCompone
         where idMedicamento = $1
           and idPrincipioActivo = $2`,
    [idMedicamento, idPrincipioActivo]
);
    return rowCount > 0;
}
module.exports = {getMedicamentos, countMedicamentos, getMedicamentoPorId, crearMedicamento, actualizarMedicamento, eliminarMedicamento,
    getPrincipiosActivosDeMedicamento, agregarPrincipioActivoAMedicamento, quitarPrincipioActivoDeMedicamento};