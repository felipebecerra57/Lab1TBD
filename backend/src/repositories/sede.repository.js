const pool = require('../config/db');

const COLUMNAS = `idSede AS "idSede", nombre, calle, numero, comuna, telefono, idAdmin AS "idAdmin", 
    ST_Y(ubicacion) AS "latitud",
    ST_X(ubicacion) AS "longitud",
    CASE
        WHEN ubicacion IS NOT NULL THEN ST_AsGeoJSON(ubicacion)::jsonb
        ELSE NULL
    END AS "ubicacionGeoJson"`;

// listar sedes
async function getSedes() {
    const { rows } = await pool.query(`SELECT ${COLUMNAS} FROM Sede ORDER BY idSede`);
    return rows;
}

// buscar por id
async function getSede(id) {
    const { rows } = await pool.query(`select ${COLUMNAS} from Sede where idSede = $1`, [id]);
    return rows[0];
}

// Listar todas las sedes con ubicación en formato GeoJSON FeatureCollection
async function getSedesGeoJSON() {
    const { rows } = await pool.query(`
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(
                jsonb_agg(
                    jsonb_build_object(
                        'type', 'Feature',
                        'geometry', ST_AsGeoJSON(s.ubicacion)::jsonb,
                        'properties', jsonb_build_object(
                            'idSede', s.idSede,
                            'nombre', s.nombre,
                            'calle', s.calle,
                            'numero', s.numero,
                            'comuna', s.comuna,
                            'telefono', s.telefono,
                            'idAdmin', s.idAdmin,
                            'latitud', ST_Y(s.ubicacion),
                            'longitud', ST_X(s.ubicacion)
                        )
                    )
                    ORDER BY s.idSede ASC
                ),
                '[]'::jsonb
            )
        ) AS geojson
        FROM Sede s
        WHERE s.ubicacion IS NOT NULL
    `);
    return rows[0]?.geojson ?? { type: 'FeatureCollection', features: [] };
}

// Buscar sedes más cercanas con bloques horarios disponibles para la fecha solicitada (GeoJSON)
async function getSedesCercanasGeoJSON({ lng, lat, fecha, radioMetros = null, limit = 10 }) {
    const { rows } = await pool.query(
        `WITH punto_tutor AS (
            SELECT ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326) AS geom
        ),
        turnos_dia AS (
            SELECT t.idSede,
                   t.idVeterinario,
                   CONCAT_WS(' ', e.nombreEmp, e.apellidoEmp) AS nombreVeterinario,
                   t.horaInicio,
                   t.horaTermino
            FROM Turno t
            JOIN Empleado e ON e.idEmpleado = t.idVeterinario
            WHERE t.diaSemana = EXTRACT(ISODOW FROM $3::date)
        ),
        bloques AS (
            SELECT t.idSede,
                   t.idVeterinario,
                   t.nombreVeterinario,
                   slot AS inicio,
                   slot + INTERVAL '30 minutes' AS termino
            FROM turnos_dia t,
                 generate_series(
                     $3::date + t.horaInicio,
                     $3::date + t.horaTermino - INTERVAL '30 minutes',
                     INTERVAL '30 minutes'
                 ) AS slot
        ),
        bloques_libres AS (
            SELECT b.idSede,
                   b.inicio,
                   b.termino,
                   b.idVeterinario,
                   b.nombreVeterinario
            FROM bloques b
            WHERE NOT EXISTS (
                SELECT 1
                FROM CitaMedica c
                WHERE c.idVeterinario = b.idVeterinario
                  AND c.estado = 'PROGRAMADA'
                  AND c.fecha < b.termino
                  AND c.fecha + (c.duracionMin * INTERVAL '1 minute') > b.inicio
            )
              AND ($3::date > CURRENT_DATE OR b.inicio > LOCALTIMESTAMP)
        ),
        bloques_por_hora AS (
            SELECT bl.idSede,
                   bl.inicio,
                   bl.termino,
                   jsonb_agg(
                       jsonb_build_object(
                           'idVeterinario', bl.idVeterinario,
                           'nombre', bl.nombreVeterinario
                       )
                       ORDER BY bl.nombreVeterinario, bl.idVeterinario
                   ) AS veterinarios
            FROM bloques_libres bl
            GROUP BY bl.idSede, bl.inicio, bl.termino
        ),
        disponibilidad_sede AS (
            SELECT bph.idSede,
                   COUNT(*)::int AS cantidad_bloques,
                   jsonb_agg(
                       jsonb_build_object(
                           'horaInicio', to_char(bph.inicio, 'HH24:MI'),
                           'horaTermino', to_char(bph.termino, 'HH24:MI'),
                           'veterinarios', bph.veterinarios
                       )
                       ORDER BY bph.inicio ASC
                   ) AS bloques_disponibles
            FROM bloques_por_hora bph
            GROUP BY bph.idSede
        ),
        sedes_filtradas AS (
            SELECT s.idSede,
                   s.nombre,
                   s.calle,
                   s.numero,
                   s.comuna,
                   s.telefono,
                   s.idAdmin,
                   s.ubicacion,
                   ROUND(ST_Distance(s.ubicacion::geography, pt.geom::geography)::numeric, 2) AS distancia_metros,
                   COALESCE(ds.cantidad_bloques, 0) AS cantidad_bloques,
                   -- Cada bloque de 30 minutos disponible en bloquesDisponibles equivale a un cupo.
                   COALESCE(ds.cantidad_bloques, 0) AS cupos_disponibles,
                   COALESCE(ds.bloques_disponibles, '[]'::jsonb) AS bloques_disponibles
            FROM Sede s
            CROSS JOIN punto_tutor pt
            LEFT JOIN disponibilidad_sede ds ON ds.idSede = s.idSede
            WHERE s.ubicacion IS NOT NULL
              AND (
                  $4::double precision IS NULL
                  OR ST_DWithin(s.ubicacion::geography, pt.geom::geography, $4::double precision)
              )
            ORDER BY ST_Distance(s.ubicacion::geography, pt.geom::geography) ASC
            LIMIT $5::int
        )
        SELECT jsonb_build_object(
            'type', 'FeatureCollection',
            'features', COALESCE(
                jsonb_agg(
                    jsonb_build_object(
                        'type', 'Feature',
                        'geometry', ST_AsGeoJSON(sf.ubicacion)::jsonb,
                        'properties', jsonb_build_object(
                            'idSede', sf.idSede,
                            'nombre', sf.nombre,
                            'calle', sf.calle,
                            'numero', sf.numero,
                            'comuna', sf.comuna,
                            'telefono', sf.telefono,
                            'idAdmin', sf.idAdmin,
                            'latitud', ST_Y(sf.ubicacion),
                            'longitud', ST_X(sf.ubicacion),
                            'distanciaMetros', sf.distancia_metros,
                            'distanciaKm', ROUND((sf.distancia_metros / 1000.0)::numeric, 2),
                            'cantidadBloques', sf.cantidad_bloques,
                            'cuposDisponibles', sf.cupos_disponibles,
                            'bloquesDisponibles', sf.bloques_disponibles
                        )
                    )
                    ORDER BY sf.distancia_metros ASC, sf.idSede ASC
                ),
                '[]'::jsonb
            )
        ) AS geojson
        FROM sedes_filtradas sf`,
        [lng, lat, fecha, radioMetros ?? null, limit ?? 10]
    );
    return rows[0]?.geojson ?? { type: 'FeatureCollection', features: [] };
}

async function crearSede({ nombre, calle, numero, comuna, telefono, idAdmin, ubicacion }) {
    const lng = ubicacion ? ubicacion.lng : null;
    const lat = ubicacion ? ubicacion.lat : null;

    const { rows } = await pool.query(
        `INSERT INTO Sede (nombre, calle, numero, comuna, telefono, idAdmin, ubicacion)
         VALUES (
             $1, $2, $3, $4, $5, $6,
             CASE
                 WHEN $7::double precision IS NOT NULL AND $8::double precision IS NOT NULL
                     THEN ST_SetSRID(ST_MakePoint($7::double precision, $8::double precision), 4326)
                 ELSE NULL
             END
         )
         RETURNING ${COLUMNAS}`,
        [nombre, calle, numero, comuna, telefono, idAdmin ?? null, lng, lat]
    );
    return rows[0];
}

// Actualizar sede con actualización parcial: solo modifica los campos presentes en `cambios`.
// Para ubicacion: si la propiedad no viene se conserva; si es null se limpia.
async function actualizarSede(id, cambios = {}) {
    const tiene = (campo) => Object.prototype.hasOwnProperty.call(cambios, campo);
    const sets = [];
    const valores = [];
    const agregarParametro = (valor) => {
        valores.push(valor);
        return `$${valores.length}`;
    };

    for (const campo of ['nombre', 'calle', 'numero', 'comuna', 'telefono', 'idAdmin']) {
        if (tiene(campo)) {
            sets.push(`${campo} = ${agregarParametro(cambios[campo])}`);
        }
    }

    if (tiene('ubicacion')) {
        const ubicacion = cambios.ubicacion;
        if (ubicacion === null) {
            sets.push('ubicacion = NULL');
        } else {
            const pLng = agregarParametro(ubicacion.lng);
            const pLat = agregarParametro(ubicacion.lat);
            sets.push(`ubicacion = ST_SetSRID(ST_MakePoint(${pLng}::double precision, ${pLat}::double precision), 4326)`);
        }
    }

    if (sets.length === 0) {
        return getSede(id);
    }

    const idParam = agregarParametro(id);
    const { rows } = await pool.query(
        `UPDATE Sede
         SET ${sets.join(', ')}
         WHERE idSede = ${idParam}
         RETURNING ${COLUMNAS}`,
        valores
    );
    return rows[0] || null;
}

// Eliminar sede por ID
async function eliminarSede(id) {
    const { rowCount } = await pool.query('DELETE FROM Sede WHERE idSede = $1', [id]);
    return rowCount > 0; // Retorna true si se eliminó, false si no existía
}

module.exports = { getSedes, getSede, getSedesGeoJSON, getSedesCercanasGeoJSON,crearSede, actualizarSede, eliminarSede};