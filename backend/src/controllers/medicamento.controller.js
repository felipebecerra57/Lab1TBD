const medicamentoRepository = require('../repositories/medicamento.repository');
const { idValido } = require('../util/validar');

const MAX_NOMBRE = 50;
const MAX_TIPO = 50;

function validarNombreYTipo(nombre, tipo) {
    if (!nombre) return 'El campo nombre es obligatorio';
    if (nombre.length > MAX_NOMBRE) return `El nombre no puede superar los ${MAX_NOMBRE} caracteres`;
    if (tipo && tipo.length > MAX_TIPO) return `El tipo no puede superar los ${MAX_TIPO} caracteres`;
    return null;
}

async function getMedicamentos(req, res) {
    try {
        const { nombre, tipo } = req.query;
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const offset = (page - 1) * limit;

        const filtroNombre = nombre ? String(nombre).trim() : null;
        const filtroTipo = tipo ? String(tipo).trim() : null;

        const [medicamentos, total] = await Promise.all([
            medicamentoRepository.getMedicamentos(filtroNombre, filtroTipo, limit, offset),
            medicamentoRepository.countMedicamentos(filtroNombre, filtroTipo)
        ]);

        return res.status(200).json({
            medicamentos,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Error al obtener medicamentos:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getMedicamentoPorId(req, res) {
    try {
        const { idMedicamento } = req.params;
        if (!idValido(idMedicamento)) {
            return res.status(400).json({ error: 'El idMedicamento debe ser un entero positivo' });
        }
        const id = Number(idMedicamento);

        const medicamento = await medicamentoRepository.getMedicamentoPorId(id);
        if (!medicamento) {
            return res.status(404).json({ error: 'Medicamento no encontrado' });
        }

        return res.status(200).json(medicamento);
    } catch (error) {
        console.error('Error al obtener medicamento por id:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}


async function crearMedicamento(req, res) {
    try {
        const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
        const tipo = typeof req.body.tipo === 'string' ? req.body.tipo.trim() : '';

        const errorValidacion = validarNombreYTipo(nombre, tipo);
        if (errorValidacion) {
            return res.status(400).json({ error: errorValidacion });
        }

        const idMedicamento = await medicamentoRepository.crearMedicamento(nombre, tipo || null);

        return res.status(201).json({ mensaje: 'Medicamento creado exitosamente', idMedicamento });
    } catch (error) {
        // 23505 = unique_violation en PostgreSQL
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya existe un medicamento con ese nombre' });
        }
        if (error.code === '22001') {
            return res.status(400).json({ error: 'El nombre o el tipo superan el largo permitido' });
        }
        console.error('Error al crear el medicamento:', error);
        return res.status(500).json({ error: 'Error interno del servidor al crear el medicamento' });
    }
}

async function actualizarMedicamento(req, res) {
    try {
        const { idMedicamento } = req.params;
        if (!idValido(idMedicamento)) {
            return res.status(400).json({ error: 'El idMedicamento debe ser un entero positivo' });
        }
        const id = Number(idMedicamento);
        const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
        const tipo = typeof req.body.tipo === 'string' ? req.body.tipo.trim() : '';

        const errorValidacion = validarNombreYTipo(nombre, tipo);
        if (errorValidacion) {
            return res.status(400).json({ error: errorValidacion });
        }

        const actualizada = await medicamentoRepository.actualizarMedicamento(
            id,
            nombre,
            tipo || null
        );

        if (!actualizada) {
            return res.status(404).json({ error: 'Medicamento no encontrado' });
        }

        return res.status(200).json({ mensaje: 'Medicamento actualizado exitosamente' });
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Ya existe otro medicamento con ese nombre' });
        }
        if (error.code === '22001') {
            return res.status(400).json({ error: 'El nombre o el tipo superan el largo permitido' });
        }
        console.error('Error al actualizar el medicamento:', error);
        return res.status(500).json({ error: 'Error interno del servidor al actualizar el medicamento' });
    }
}

async function eliminarMedicamento(req, res) {
    try {
        const { idMedicamento } = req.params;
        if (!idValido(idMedicamento)) {
            return res.status(400).json({ error: 'El idMedicamento debe ser un entero positivo' });
        }
        const id = Number(idMedicamento);

        const medicamento = await medicamentoRepository.getMedicamentoPorId(id);

        if (!medicamento) {
            return res.status(404).json({ error: 'Medicamento no encontrado' });
        }

        await medicamentoRepository.eliminarMedicamento(id);

        return res.status(200).json({ mensaje: 'Medicamento eliminado de la base de datos exitosamente' });
    } catch (error) {
        // 23503 = foreign_key_violation en PostgreSQL
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'No se puede eliminar el medicamento porque tiene principios activos asociados o está incluido en recetas. Quite primero sus principios activos.'
            });
        }
        console.error('Error al eliminar el medicamento:', error);
        return res.status(500).json({ error: 'Error interno del servidor al eliminar el medicamento' });
    }
}

async function getPrincipiosActivos(req, res) {
    try {
        const { idMedicamento } = req.params;
        if (!idValido(idMedicamento)) {
            return res.status(400).json({ error: 'idMedicamento debe ser un entero positivo' });
        }
        const idMed = Number(idMedicamento);

        const principios = await medicamentoRepository.getPrincipiosActivosDeMedicamento(idMed);
        return res.status(200).json(principios);
    } catch (error) {
        console.error('Error al obtener principios activos del medicamento:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function agregarPrincipioActivo(req, res) {
    try {
        const { idMedicamento } = req.params;
        const { idPrincipioActivo } = req.body;

        if (!idValido(idMedicamento) || !idValido(idPrincipioActivo)) {
            return res.status(400).json({
                error: 'idMedicamento e idPrincipioActivo deben ser enteros positivos'
            });
        }
        const idMed = Number(idMedicamento);
        const idPa = Number(idPrincipioActivo);

        const vinculacion = await medicamentoRepository.agregarPrincipioActivoAMedicamento(idMed, idPa);
        return res.status(201).json({
            mensaje: 'Principio activo asociado al medicamento exitosamente',
            vinculacion
        });
    } catch (error) {
        // 23505 = Registro duplicado (el medicamento ya contiene ese principio activo)
        if (error.code === '23505') {
            return res.status(409).json({ error: 'El principio activo ya está asignado a este medicamento' });
        }
        // 23503 = El medicamento o el principio activo no existen en la base de datos
        if (error.code === '23503') {
            return res.status(404).json({ error: 'El medicamento o el principio activo no existen' });
        }
        console.error('Error al asociar principio activo al medicamento:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function quitarPrincipioActivo(req, res) {
    try {
        const { idMedicamento, idPrincipioActivo } = req.params;
        if (!idValido(idMedicamento) || !idValido(idPrincipioActivo)) {
            return res.status(400).json({
                error: 'idMedicamento e idPrincipioActivo deben ser enteros positivos'
            });
        }
        const idMed = Number(idMedicamento);
        const idPa = Number(idPrincipioActivo);

        const eliminado = await medicamentoRepository.quitarPrincipioActivoDeMedicamento(idMed, idPa);

        if (!eliminado) {
            return res.status(404).json({ error: 'Asociación no encontrada entre el medicamento y el principio activo' });
        }

        return res.status(200).json({ mensaje: 'Principio activo desvinculado exitosamente del medicamento' });
    } catch (error) {
        console.error('Error al desvincular principio activo:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

module.exports = {getMedicamentos, getMedicamentoPorId, crearMedicamento, actualizarMedicamento, eliminarMedicamento,
    getPrincipiosActivos, agregarPrincipioActivo, quitarPrincipioActivo};