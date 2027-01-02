const pool = require('../config/db');

// Todas las comunas en GeoJSON; las que no tienen casos salen con total 0
async function getMapa({ enfermedad, comuna, desde, hasta }) {
    const { rows } = await pool.query(
        `with casos as (
            select v.idComuna, e.nombre as enfermedad, sum(v.casos)::int as casos
            from mv_vigilancia_epidemiologica v
            join EnfermedadContagiosa e on e.idEnfermedad = v.idEnfermedad
            where ($1::int is null or v.idEnfermedad = $1)
              and ($2::date is null or v.fecha >= $2)
              and ($3::date is null or v.fecha <= $3)
            group by v.idComuna, e.nombre
        )
        select c.idComuna as "idComuna", c.nombre,
               ST_AsGeoJSON(c.geom)::json as geometry,
               coalesce(sum(k.casos), 0)::int as total,
               coalesce(json_agg(json_build_object('enfermedad', k.enfermedad, 'casos', k.casos)
                        order by k.casos desc) filter (where k.enfermedad is not null), '[]') as detalle
        from Comuna c
        left join casos k on k.idComuna = c.idComuna
        where ($4::int is null or c.idComuna = $4)
        group by c.idComuna
        order by c.nombre`,
        [enfermedad, desde, hasta, comuna]
    );
    return {
        type: 'FeatureCollection',
        features: rows.map(({ geometry, ...properties }) => ({ type: 'Feature', geometry, properties }))
    };
}

async function getCatalogos() {
    const enfermedades = await pool.query('select idEnfermedad as "idEnfermedad", nombre from EnfermedadContagiosa order by nombre');
    const comunas = await pool.query('select idComuna as "idComuna", nombre from Comuna order by nombre');
    return { enfermedades: enfermedades.rows, comunas: comunas.rows };
}

async function getUltimaActualizacion() {
    const { rows } = await pool.query('select fecha from RefrescoEpidemiologia where id = 1');
    return rows[0]?.fecha ?? null;
}

async function refrescar() {
    const { rows } = await pool.query('select fn_refrescar_vigilancia() as fecha');
    return rows[0].fecha;
}

module.exports = { getMapa, getCatalogos, getUltimaActualizacion, refrescar };