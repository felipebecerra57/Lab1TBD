const repo = require('../repositories/sede.repository');

function esIdPositivo(valor) {
    return /^\d+$/.test(String(valor)) && Number(valor) > 0;
}

function esFechaDia(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const [y, m, d] = valor.split('-').map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d));
    return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

function fechaHoyLocal() {
    const ahora = new Date();
    return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
}

function parsearNumero(valor) {
    if (valor === undefined || valor === null || typeof valor === 'boolean') return null;
    if (typeof valor === 'string' && valor.trim() === '') return null;
    if (typeof valor === 'object') return null;
    const n = Number(valor);
    return Number.isFinite(n) ? n : null;
}

function validarLatLng(lat, lng) {
    if (lat < -90 || lat > 90) {
        return 'La latitud debe estar entre -90 y 90';
    }
    if (lng < -180 || lng > 180) {
        return 'La longitud debe estar entre -180 y 180';
    }
    return null;
}

// Acepta GeoJSON Point ({ ubicacion: { type: 'Point', coordinates: [lng, lat] } }) o { latitud, longitud }
function extraerUbicacion(body = {}) {
    if (Object.prototype.hasOwnProperty.call(body, 'ubicacion')) {
        if (body.ubicacion === null) {
            return { ok: true, provisto: true, valor: null };
        }
        const geo = body.ubicacion;
        if (!geo || typeof geo !== 'object' || geo.type !== 'Point' || !Array.isArray(geo.coordinates) || geo.coordinates.length !== 2) {
            return { ok: false, error: 'ubicacion debe ser un GeoJSON válido: { "type": "Point", "coordinates": [longitud, latitud] }' };
        }
        const lng = parsearNumero(geo.coordinates[0]);
        const lat = parsearNumero(geo.coordinates[1]);
        if (lng === null || lat === null) {
            return { ok: false, error: 'Las coordenadas GeoJSON deben ser números válidos [longitud, latitud]' };
        }
        const errorRango = validarLatLng(lat, lng);
        if (errorRango) return { ok: false, error: errorRango };
        return { ok: true, provisto: true, valor: { lng, lat } };
    }

    const tieneLat = Object.prototype.hasOwnProperty.call(body, 'latitud');
    const tieneLng = Object.prototype.hasOwnProperty.call(body, 'longitud');
    if (tieneLat || tieneLng) {
        if (body.latitud === null && body.longitud === null) {
            return { ok: true, provisto: true, valor: null };
        }
        if (!tieneLat || !tieneLng) {
            return { ok: false, error: 'Debe enviar tanto latitud como longitud' };
        }
        const lat = parsearNumero(body.latitud);
        const lng = parsearNumero(body.longitud);
        if (lat === null || lng === null) {
            return { ok: false, error: 'latitud y longitud deben ser números válidos' };
        }
        const errorRango = validarLatLng(lat, lng);
        if (errorRango) return { ok: false, error: errorRango };
        return { ok: true, provisto: true, valor: { lng, lat } };
    }

    return { ok: true, provisto: false, valor: undefined };
}

async function getSedes(req, res) {
    try {
        res.json(await repo.getSedes());
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function getSedesGeoJSON(req, res) {
    try {
        const geojson = await repo.getSedesGeoJSON();
        res.json(geojson);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function getSedesCercanas(req, res) {
    try {
        const { lat, lng, fecha, radioMetros, limit } = req.query;

        const latNum = parsearNumero(lat);
        const lngNum = parsearNumero(lng);
        if (latNum === null || lngNum === null || !fecha) {
            return res.status(400).json({
                error: 'Los parámetros lat, lng y fecha (YYYY-MM-DD) son obligatorios'
            });
        }

        const errorRango = validarLatLng(latNum, lngNum);
        if (errorRango) return res.status(400).json({ error: errorRango });

        if (!esFechaDia(fecha)) {
            return res.status(400).json({ error: 'fecha debe tener formato YYYY-MM-DD válido' });
        }
        if (fecha < fechaHoyLocal()) {
            return res.status(400).json({ error: 'La fecha no puede ser anterior a hoy' });
        }

        let radioNum = null;
        if (radioMetros !== undefined && radioMetros !== '') {
            radioNum = parsearNumero(radioMetros);
            if (radioNum === null || radioNum <= 0) {
                return res.status(400).json({ error: 'radioMetros debe ser un número mayor a 0' });
            }
        }

        let limitNum = 10;
        if (limit !== undefined && limit !== '') {
            if (!/^\d+$/.test(String(limit)) || Number(limit) < 1 || Number(limit) > 100) {
                return res.status(400).json({ error: 'limit debe ser un entero entre 1 y 100' });
            }
            limitNum = Number(limit);
        }

        const geojson = await repo.getSedesCercanasGeoJSON({
            lng: lngNum,
            lat: latNum,
            fecha,
            radioMetros: radioNum,
            limit: limitNum
        });
        res.json(geojson);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function getSedeById(req, res) {
    try {
        if (!esIdPositivo(req.params.id)) {
            return res.status(400).json({ error: 'El id de sede debe ser un entero positivo' });
        }
        const sede = await repo.getSede(Number(req.params.id));
        if (!sede) return res.status(404).json({ error: 'Sede no encontrada' });
        res.json(sede);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error interno' });
    }
}

async function crearSede(req, res) {
    try {
        const body = req.body ?? {};
        const parsedUbicacion = extraerUbicacion(body);
        if (!parsedUbicacion.ok) {
            return res.status(400).json({ error: parsedUbicacion.error });
        }

        const sede = await repo.crearSede({
            nombre: body.nombre,
            calle: body.calle,
            numero: body.numero,
            comuna: body.comuna,
            telefono: body.telefono,
            idAdmin: body.idAdmin,
            ubicacion: parsedUbicacion.valor ?? null
        });
        res.status(201).json(sede);
    } catch (e) {
        console.error(e);
        if (e.code === '23503') return res.status(400).json({ error: 'El administrador indicado no existe' });
        if (e.code === '22P02') return res.status(400).json({ error: 'Formato de datos inválido' });
        res.status(500).json({ error: 'Error interno' });
    }
}

async function actualizarSede(req, res) {
    try {
        if (!esIdPositivo(req.params.id)) {
            return res.status(400).json({ error: 'El id de sede debe ser un entero positivo' });
        }
        const body = req.body ?? {};
        const parsedUbicacion = extraerUbicacion(body);
        if (!parsedUbicacion.ok) {
            return res.status(400).json({ error: parsedUbicacion.error });
        }

        const cambios = {};
        for (const campo of ['nombre', 'calle', 'numero', 'comuna', 'telefono', 'idAdmin']) {
            if (Object.prototype.hasOwnProperty.call(body, campo)) {
                cambios[campo] = body[campo];
            }
        }
        if (parsedUbicacion.provisto) {
            cambios.ubicacion = parsedUbicacion.valor;
        }

        const sede = await repo.actualizarSede(Number(req.params.id), cambios);
        if (!sede) return res.status(404).json({ error: 'Sede no encontrada' });
        res.json(sede);
    } catch (e) {
        console.error(e);
        if (e.code === '23503') return res.status(400).json({ error: 'El administrador indicado no existe' });
        if (e.code === '22P02') return res.status(400).json({ error: 'Formato de datos inválido' });
        res.status(500).json({ error: 'Error interno' });
    }
}



async function eliminarSede(req, res) {
    try {
        if (!esIdPositivo(req.params.id)) {
            return res.status(400).json({ error: 'El id de sede debe ser un entero positivo' });
        }
        const eliminado = await repo.eliminarSede(Number(req.params.id));
        if (!eliminado) {
            return res.status(404).json({ error: 'Sede no encontrada' });
        }
        res.json({ mensaje: 'Sede eliminada exitosamente' });
    } catch (e) {
        console.error(e);
        if (e.code === '23503') {
            return res.status(400).json({ error: 'No se puede eliminar: la sede tiene registros asociados' });
        }
        res.status(500).json({ error: 'Error interno' });
    }
}

module.exports = {
    getSedes,
    getSedeById,
    getSedesGeoJSON,
    getSedesCercanas,
    crearSede,
    actualizarSede,
    eliminarSede
};

