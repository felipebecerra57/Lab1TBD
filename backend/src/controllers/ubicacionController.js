const ubicacionRepo = require('../repositories/ubicacionRepository');

function parsearNumero(valor) {
    if (valor === undefined || valor === null || typeof valor === 'boolean') return null;
    if (typeof valor === 'string' && valor.trim() === '') return null;
    if (typeof valor === 'object' && !Array.isArray(valor)) return null;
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

function extraerPuntoDesdeBody(body = {}) {
    if (Object.prototype.hasOwnProperty.call(body, 'ubicacion')) {
        const geo = body.ubicacion;
        if (geo === null) {
            return { ok: true, valor: null };
        }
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
        return { ok: true, valor: { lng, lat } };
    }

    const tieneLat = Object.prototype.hasOwnProperty.call(body, 'latitud');
    const tieneLng = Object.prototype.hasOwnProperty.call(body, 'longitud');
    if (tieneLat || tieneLng) {
        if (body.latitud === null && body.longitud === null) {
            return { ok: true, valor: null };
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
        return { ok: true, valor: { lng, lat } };
    }

    return { ok: false, error: 'Debe enviar ubicacion (GeoJSON Point) o latitud y longitud' };
}

function validarGeoJSONPoligono(geo) {
    if (!geo || typeof geo !== 'object') {
        return { ok: false, error: 'Debe enviar un GeoJSON válido (Polygon o MultiPolygon)' };
    }
    if (geo.type !== 'Polygon' && geo.type !== 'MultiPolygon') {
        return { ok: false, error: 'area_cobertura debe ser un GeoJSON Polygon o MultiPolygon' };
    }
    if (!Array.isArray(geo.coordinates)) {
        return { ok: false, error: 'El GeoJSON debe incluir coordinates' };
    }
    return { ok: true };
}

function construirDireccionTutor(resultado) {
    return {
        calle: resultado.calle ?? null,
        numero: resultado.numero ?? null,
        comuna: resultado.comuna ?? null
    };
}

async function actualizarUbicacionTutor(req, res) {
    try {
        const idTutor = Number(req.usuario.idUsuario);
        const parsed = extraerPuntoDesdeBody(req.body);
        if (!parsed.ok) {
            return res.status(400).json({ error: parsed.error });
        }

        const resultado = await ubicacionRepo.actualizarUbicacionTutor(idTutor, parsed.valor.lng, parsed.valor.lat);
        if (!resultado) {
            return res.status(404).json({ error: 'Tutor no encontrado' });
        }

        return res.status(200).json({
            mensaje: 'Ubicación actualizada correctamente',
            idTutor: resultado.idTutor,
            ubicacion: resultado.ubicacion,
            direccion: construirDireccionTutor(resultado)
        });
    } catch (e) {
        console.error('Error al actualizar ubicación del tutor:', e);
        if (e.code === '22P02') return res.status(400).json({ error: 'Formato de datos inválido' });
        return res.status(500).json({ error: 'Error interno' });
    }
}

async function obtenerUbicacionTutor(req, res) {
    try {
        const idTutor = Number(req.usuario.idUsuario);
        const resultado = await ubicacionRepo.obtenerUbicacionTutor(idTutor);
        if (!resultado) {
            return res.status(404).json({ error: 'Tutor no encontrado' });
        }

        return res.status(200).json({
            idTutor: resultado.idTutor,
            ubicacion: resultado.ubicacion,
            direccion: construirDireccionTutor(resultado)
        });
    } catch (e) {
        console.error('Error al obtener ubicación del tutor:', e);
        return res.status(500).json({ error: 'Error interno' });
    }
}

async function actualizarCoberturaSede(req, res) {
    try {
        const idSede = Number(req.params.id);
        const parsed = validarGeoJSONPoligono(req.body);
        if (!parsed.ok) {
            return res.status(400).json({ error: parsed.error });
        }

        const geojsonText = JSON.stringify(req.body);
        const resultado = await ubicacionRepo.actualizarCoberturaSede(idSede, geojsonText);
        if (!resultado) {
            return res.status(404).json({ error: 'Sede no encontrada' });
        }

        return res.status(200).json({
            mensaje: 'Área de cobertura actualizada correctamente',
            idSede: resultado.idSede,
            area_cobertura: resultado.area_cobertura
        });
    } catch (e) {
        console.error('Error al actualizar cobertura de sede:', e);
        if (e.code === '22P02') return res.status(400).json({ error: 'GeoJSON inválido' });
        return res.status(500).json({ error: 'Error interno' });
    }
}

async function obtenerCoberturaSede(req, res) {
    try {
        const idSede = Number(req.params.id);
        const resultado = await ubicacionRepo.obtenerCoberturaSede(idSede);
        if (!resultado) {
            return res.status(404).json({ error: 'Sede no encontrada' });
        }

        return res.status(200).json({
            idSede: resultado.idSede,
            area_cobertura: resultado.area_cobertura
        });
    } catch (e) {
        console.error('Error al obtener cobertura de sede:', e);
        return res.status(500).json({ error: 'Error interno' });
    }
}

module.exports = {
    actualizarUbicacionTutor,
    obtenerUbicacionTutor,
    actualizarCoberturaSede,
    obtenerCoberturaSede
};
