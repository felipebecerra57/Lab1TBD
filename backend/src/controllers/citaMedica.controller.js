const citaMedicaRepository = require('../repositories/citaMedica.repository');
const mascotasRepository = require('../repositories/mascotasRepository');
const turnoRepository = require('../repositories/turno.repository');

function horaAMinutos(horaValor) {
    if (horaValor === null || horaValor === undefined) return null;
    if (horaValor instanceof Date) {
        return horaValor.getUTCHours() * 60 + horaValor.getUTCMinutes();
    }
    const h = String(horaValor);
    const match = h.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

async function getCitas(req, res) {
    try {
        const { idVeterinario, idSede, page = 1, limit = 20 } = req.query;
        const pPage = Math.max(1, Number(page) || 1);
        const pLimit = Math.max(1, Math.min(100, Number(limit) || 20));
        const offset = (pPage - 1) * pLimit;
        const citas = await citaMedicaRepository.getCitas(
            idVeterinario ? Number(idVeterinario) : null,
            idSede ? Number(idSede) : null,
            pLimit,
            offset
        );
        return res.status(200).json(citas);
    } catch (error) {
        console.error('Error al obtener citas:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getCitasPorMascota(req, res) {
    try {
        const { idMascota } = req.params;

        if (!idMascota) {
            return res.status(400).json({ error: 'El id de la mascota es requerido' });
        }

        // Protección por ownership: un tutor solo puede ver citas de sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(idMascota, req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para ver las citas de esta mascota' });
            }
        }

        const { page = 1, limit = 20 } = req.query;
        const pPage = Math.max(1, Number(page) || 1);
        const pLimit = Math.max(1, Math.min(100, Number(limit) || 20));
        const offset = (pPage - 1) * pLimit;

        const citas = await citaMedicaRepository.getCitasPorMascota(idMascota, pLimit, offset);
        return res.status(200).json(citas);
    } catch (error) {
        console.error('Error al obtener citas por mascota:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function crearCita(req, res) {
    try {
        const {fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin} = req.body;

        if (!fecha || !idVeterinario || !idMascota || !idSede) {
            return res.status(400).json({
                error: 'Los campos fecha, idVeterinario, idMascota e idSede son obligatorios',
            });
        }

        if (modalidad === 'DOMICILIO' && !direccionDomicilio) {
            return res.status(400).json({
                error: 'Para la modalidad DOMICILIO es obligatorio indicar direccionDomicilio',
            });
        }

        // Protección por ownership: un tutor solo puede crear citas para sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(idMascota, req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para crear citas para esta mascota' });
            }
        }

        // Validar que exista un turno para este veterinario, sede, día y horario
        const fechaCita = new Date(fecha);
        const diaSemanaCita = fechaCita.getDay() === 0 ? 7 : fechaCita.getDay(); // ISODOW: 1=lunes...7=domingo
        const horaCitaMin = fechaCita.getUTCHours() * 60 + fechaCita.getUTCMinutes();

        const turnosVetDia = await turnoRepository.getTurnosPorVetDia(Number(idVeterinario), diaSemanaCita);
        const turnoValido = turnosVetDia.some(t => {
            if (Number(t.idSede) !== Number(idSede)) return false;
            const hInicio = horaAMinutos(t.horaInicio);
            const hTermino = horaAMinutos(t.horaTermino);
            if (hInicio === null || hTermino === null) return false;
            return horaCitaMin >= hInicio && horaCitaMin < hTermino;
        });

        if (!turnoValido) {
            return res.status(409).json({
                error: 'No se puede agendar la cita: no existe un turno para este veterinario en esta sede y horario',
            });
        }

        const idCita = await citaMedicaRepository.crearCita(fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin);

        return res.status(201).json({ mensaje: 'Cita creada exitosamente', idCita });
    } catch (error) {
        console.error('Error al crear la cita:', error);
        return res.status(500).json({ error: 'Error interno del servidor al crear la cita' });
    }
}

async function actualizarCita(req, res) {
    try {
        const { idCita } = req.params;
        const id = Number(idCita);
        if (isNaN(id)) {
            return res.status(400).json({ error: 'El idCita debe ser un número válido' });
        }
        const {fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin} = req.body;

        // Verificar que la cita exista antes de validar ownership y actualizar
        const citaExistente = await citaMedicaRepository.getCitaPorId(Number(idCita));
        if (!citaExistente || citaExistente.length === 0) {
            return res.status(404).json({ error: 'Cita médica no encontrada' });
        }

        // Protección por ownership: un tutor solo puede modificar citas de sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            // Si se intenta cambiar la mascota, validar que la nueva pertenezca al tutor;
            // si no se envía idMascota, se conserva la de la cita existente.
            const idMascotaFinal = idMascota ?? citaExistente[0].idMascota;
            const mascota = await mascotasRepository.getMascota(idMascotaFinal, req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para modificar esta cita o reasignarla a otra mascota' });
            }
        }

        const actualizada = await citaMedicaRepository.actualizarCita(
            Number(idCita),
            fecha,
            idVeterinario,
            idMascota,
            idSede,
            estado, // agregar logica de notificacion por cancelacion de cita
            modalidad,
            direccionDomicilio,
            duracionMin
        );

        if (!actualizada) {
            return res.status(404).json({ error: 'Cita médica no encontrada' });
        }

        return res.status(200).json({ mensaje: 'Cita actualizada exitosamente' });
    } catch (error) {
        console.error('Error al actualizar la cita:', error);
        return res.status(500).json({ error: 'Error interno del servidor al actualizar la cita' });
    }
}

async function eliminarCita(req, res) {
    try {
        const { idCita } = req.params;
        const id = Number(idCita);

        if (isNaN(id)) {
            return res.status(400).json({ error: 'El idCita debe ser un número válido' });
        }

        const cita = await citaMedicaRepository.getCitaPorId(id);

        if (!cita) {
            return res.status(404).json({ error: 'Cita médica no encontrada' });
        }

        if (cita.estado === 'PROGRAMADA') {
            return res.status(400).json({
                error: 'No se puede eliminar una cita en estado PROGRAMADA. Debe cancelarla primero.'
        });
        }

        await citaMedicaRepository.eliminarCita(id);

        return res.status(200).json({ mensaje: 'Cita eliminada de la base de datos exitosamente' });
    } catch (error) {
        console.error('Error al eliminar la cita:', error);
        return res.status(500).json({ error: 'Error interno del servidor al eliminar la cita' });
    }
}

module.exports = {getCitas, getCitasPorMascota, crearCita, actualizarCita, eliminarCita};