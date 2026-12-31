const citaMedicaRepository = require('../repositories/citaMedica.repository');
const mascotasRepository = require('../repositories/mascotasRepository');
const turnoRepository = require('../repositories/turno.repository');

const ESTADOS = ['PROGRAMADA', 'REALIZADA', 'CANCELADA'];
const MODALIDADES = ['SEDE', 'DOMICILIO'];
const DURACION_MIN = 1;
const DURACION_MAX = 480;
const TRANSICIONES_ESTADO = {
    PROGRAMADA: ['PROGRAMADA', 'REALIZADA', 'CANCELADA'],
    CANCELADA: ['CANCELADA', 'PROGRAMADA'],
    REALIZADA: ['REALIZADA']
};

function esIdPositivo(valor) {
    return /^\d+$/.test(String(valor)) && Number(valor) > 0;
}

function idVeterinarioToken(usuario) {
    if (!usuario) return null;
    const valor = usuario.idVeterinario ?? usuario.id_veterinario ?? usuario.idUsuario ?? usuario.id ?? null;
    return esIdPositivo(valor) ? Number(valor) : null;
}

function parsePaginacion(query) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    return { page, limit, offset: (page - 1) * limit };
}

function esFechaDia(valor) {
    if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const [y, m, d] = valor.split('-').map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d));
    return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

// Parsea "YYYY-MM-DD HH:MM[:SS]" o "YYYY-MM-DDTHH:MM[:SS]" sin depender de la zona horaria del servidor
function parseFechaHora(valor) {
    if (typeof valor !== 'string') return null;

    const match = valor.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return null;

    const [, anioS, mesS, diaS, horaS, minS, segS = '00'] = match;
    const anio = Number(anioS);
    const mes = Number(mesS);
    const dia = Number(diaS);
    const hora = Number(horaS);
    const min = Number(minS);
    const seg = Number(segS);

    if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hora > 23 || min > 59 || seg > 59) return null;

    const fechaDia = new Date(Date.UTC(anio, mes - 1, dia));
    if (fechaDia.getUTCFullYear() !== anio || fechaDia.getUTCMonth() !== mes - 1 || fechaDia.getUTCDate() !== dia) {
        return null;
    }

    const diaSemana = fechaDia.getUTCDay() === 0 ? 7 : fechaDia.getUTCDay();
    const fechaLocal = new Date(anio, mes - 1, dia, hora, min, seg);

    return {
        fecha: `${anioS}-${mesS}-${diaS} ${horaS}:${minS}:${String(seg).padStart(2, '0')}`,
        diaSemana,
        horaMin: hora * 60 + min,
        fechaMs: fechaLocal.getTime()
    };
}

// Convierte la fecha que entrega pg (Date para timestamp sin zona) al formato SQL esperado
function formatearFechaParaSQL(valor) {
    if (valor instanceof Date) {
        const pad = n => String(n).padStart(2, '0');
        return `${valor.getFullYear()}-${pad(valor.getMonth() + 1)}-${pad(valor.getDate())} ${pad(valor.getHours())}:${pad(valor.getMinutes())}:${pad(valor.getSeconds())}`;
    }
    return valor;
}

function horaAMinutos(horaValor) {
    if (horaValor === null || horaValor === undefined) return null;
    if (horaValor instanceof Date) {
        return horaValor.getUTCHours() * 60 + horaValor.getUTCMinutes();
    }
    const match = String(horaValor).match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

async function hayTurnoParaCita(idVeterinario, idSede, diaSemana, horaMin, duracionMin) {
    const turnosDia = await turnoRepository.getTurnosPorVetDia(idVeterinario, diaSemana);
    return turnosDia.some(t => {
        if (Number(t.idSede) !== Number(idSede)) return false;
        const inicio = horaAMinutos(t.horaInicio);
        const termino = horaAMinutos(t.horaTermino);
        if (inicio === null || termino === null) return false;
        return horaMin >= inicio && horaMin + duracionMin <= termino;
    });
}

function manejarErrorCita(error, res, mensaje) {
    if (error.code === 'P0001') {
        return res.status(400).json({ error: error.message });
    }
    if (error.code === '23503') {
        return res.status(400).json({ error: 'El veterinario, la mascota o la sede indicada no existen' });
    }
    if (error.code === '23514') {
        return res.status(400).json({ error: 'Los datos de la cita no cumplen las restricciones (modalidad, dirección, estado o duración)' });
    }
    console.error(mensaje, error);
    return res.status(500).json({ error: 'Error interno del servidor' });
}

async function getCitas(req, res) {
    try {
        const { idVeterinario, idSede, desde, hasta } = req.query;

        if (idVeterinario !== undefined && !esIdPositivo(idVeterinario)) {
            return res.status(400).json({ error: 'idVeterinario debe ser un entero positivo' });
        }
        if (idSede !== undefined && !esIdPositivo(idSede)) {
            return res.status(400).json({ error: 'idSede debe ser un entero positivo' });
        }
        if (desde !== undefined && !esFechaDia(desde)) {
            return res.status(400).json({ error: 'desde debe tener formato YYYY-MM-DD' });
        }
        if (hasta !== undefined && !esFechaDia(hasta)) {
            return res.status(400).json({ error: 'hasta debe tener formato YYYY-MM-DD' });
        }
        if (desde && hasta && desde > hasta) {
            return res.status(400).json({ error: 'desde no puede ser posterior a hasta' });
        }

        let filtroIdVeterinario = idVeterinario !== undefined ? Number(idVeterinario) : null;
        if (req.usuario.rol === 'VET') {
            const idVetToken = idVeterinarioToken(req.usuario);
            if (!idVetToken) {
                return res.status(403).json({ error: 'No se pudo identificar al veterinario autenticado' });
            }
            filtroIdVeterinario = idVetToken;
        }

        const { page, limit, offset } = parsePaginacion(req.query);
        const filtros = {
            idVeterinario: filtroIdVeterinario,
            idSede: idSede !== undefined ? Number(idSede) : null,
            desde: desde ?? null,
            hasta: hasta ?? null
        };

        const [citas, total] = await Promise.all([
            citaMedicaRepository.getCitas(
                filtros.idVeterinario,
                filtros.idSede,
                limit,
                offset,
                filtros.desde,
                filtros.hasta
            ),
            citaMedicaRepository.countCitas(
                filtros.idVeterinario,
                filtros.idSede,
                filtros.desde,
                filtros.hasta
            )
        ]);

        return res.status(200).json({
            citas,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Error al obtener citas:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getCitasPorMascota(req, res) {
    try {
        const { idMascota } = req.params;

        if (!esIdPositivo(idMascota)) {
            return res.status(400).json({ error: 'El id de la mascota es requerido' });
        }

        // Protección por ownership: un tutor solo puede ver citas de sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(idMascota, req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para ver las citas de esta mascota' });
            }
        }

        const { page, limit, offset } = parsePaginacion(req.query);

        const [citas, total] = await Promise.all([
            citaMedicaRepository.getCitasPorMascota(idMascota, limit, offset),
            citaMedicaRepository.countCitasPorMascota(idMascota)
        ]);

        return res.status(200).json({
            citas,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Error al obtener citas por mascota:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getCitaById(req, res) {
    try {
        const { idCita } = req.params;
        if (!esIdPositivo(idCita)) {
            return res.status(400).json({ error: 'El idCita debe ser un número válido' });
        }

        const cita = await citaMedicaRepository.getCitaPorId(Number(idCita));
        if (!cita) {
            return res.status(404).json({ error: 'Cita médica no encontrada' });
        }

        // Protección por ownership: un tutor solo puede ver citas de sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(cita.idMascota, req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para ver esta cita' });
            }
        }
        if (req.usuario.rol === 'VET') {
            const idVetToken = idVeterinarioToken(req.usuario);
            if (!idVetToken || Number(cita.idVeterinario) !== idVetToken) {
                return res.status(403).json({ error: 'No tienes permiso para ver citas de otro veterinario' });
            }
        }

        return res.status(200).json(cita);
    } catch (error) {
        console.error('Error al obtener cita por id:', error);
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

        if (!esIdPositivo(idVeterinario) || !esIdPositivo(idMascota) || !esIdPositivo(idSede)) {
            return res.status(400).json({
                error: 'idVeterinario, idMascota e idSede deben ser enteros positivos',
            });
        }

        const fechaInfo = parseFechaHora(fecha);
        if (!fechaInfo) {
            return res.status(400).json({
                error: 'La fecha de la cita es inválida. Use el formato YYYY-MM-DD HH:MM[:SS]',
            });
        }

        if (estado !== undefined && estado !== null && estado !== 'PROGRAMADA') {
            return res.status(400).json({ error: 'Una cita nueva debe crearse en estado PROGRAMADA' });
        }
        const estadoFinal = 'PROGRAMADA';
        if (!ESTADOS.includes(estadoFinal)) {
            return res.status(400).json({ error: `estado debe ser uno de: ${ESTADOS.join(', ')}` });
        }

        if (fechaInfo.fechaMs < Date.now()) {
            return res.status(400).json({ error: 'No se puede agendar una cita en una fecha u hora pasada' });
        }

        const modalidadFinal = modalidad ?? 'SEDE';
        if (!MODALIDADES.includes(modalidadFinal)) {
            return res.status(400).json({ error: `modalidad debe ser una de: ${MODALIDADES.join(', ')}` });
        }

        const direccionFinal = typeof direccionDomicilio === 'string' && direccionDomicilio.trim() !== ''
            ? direccionDomicilio.trim()
            : null;
        if (modalidadFinal === 'DOMICILIO' && !direccionFinal) {
            return res.status(400).json({
                error: 'Para la modalidad DOMICILIO es obligatorio indicar direccionDomicilio',
            });
        }

        const duracionFinal = duracionMin === undefined || duracionMin === null || duracionMin === ''
            ? 30
            : Number(duracionMin);
        if (!Number.isInteger(duracionFinal) || duracionFinal < DURACION_MIN || duracionFinal > DURACION_MAX) {
            return res.status(400).json({
                error: `duracionMin debe ser un entero entre ${DURACION_MIN} y ${DURACION_MAX} minutos`,
            });
        }

        // Protección por ownership: un tutor solo puede crear citas para sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(Number(idMascota), req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para crear citas para esta mascota' });
            }
        }
        if (req.usuario.rol === 'VET') {
            const idVetToken = idVeterinarioToken(req.usuario);
            if (!idVetToken || Number(idVeterinario) !== idVetToken) {
                return res.status(403).json({ error: 'Un veterinario solo puede crear citas para sí mismo' });
            }
        }

        // Validar que exista un turno para este veterinario, sede, día y horario
        const turnoValido = await hayTurnoParaCita(
            Number(idVeterinario),
            Number(idSede),
            fechaInfo.diaSemana,
            fechaInfo.horaMin,
            duracionFinal
        );
        if (!turnoValido) {
            return res.status(409).json({
                error: 'No se puede agendar la cita: no existe un turno para este veterinario en esta sede y horario',
            });
        }

        // Evitar doble reserva con citas PROGRAMADA que se solapen en el tiempo
        if (estadoFinal === 'PROGRAMADA') {
            const solapada = await citaMedicaRepository.existeCitaSolapada(
                Number(idVeterinario),
                fechaInfo.fecha,
                duracionFinal,
                null
            );
            if (solapada) {
                return res.status(409).json({
                    error: 'Ya existe una cita programada para este veterinario que se solapa con el horario solicitado',
                });
            }
        }

        const idCita = await citaMedicaRepository.crearCita(
            fechaInfo.fecha,
            Number(idVeterinario),
            Number(idMascota),
            Number(idSede),
            estadoFinal,
            modalidadFinal,
            direccionFinal,
            duracionFinal
        );

        return res.status(201).json({ mensaje: 'Cita creada exitosamente', idCita });
    } catch (error) {
        return manejarErrorCita(error, res, 'Error al crear la cita:');
    }
}

async function actualizarCita(req, res) {
    try {
        const { idCita } = req.params;
        if (!esIdPositivo(idCita)) {
            return res.status(400).json({ error: 'El idCita debe ser un número válido' });
        }

        const id = Number(idCita);
        const citaExistente = await citaMedicaRepository.getCitaPorId(id);
        if (!citaExistente) {
            return res.status(404).json({ error: 'Cita médica no encontrada' });
        }

        if (req.usuario.rol === 'VET') {
            const idVetToken = idVeterinarioToken(req.usuario);
            if (!idVetToken || Number(citaExistente.idVeterinario) !== idVetToken) {
                return res.status(403).json({ error: 'No tienes permiso para modificar citas de otro veterinario' });
            }
        }

        if (citaExistente.estado === 'REALIZADA') {
            return res.status(409).json({ error: 'Una cita en estado REALIZADA no puede modificarse' });
        }

        const {fecha, idVeterinario, idMascota, idSede, estado, modalidad, direccionDomicilio, duracionMin} = req.body;

        const resolverEntero = (valor, actual) => (valor !== undefined ? valor : actual);
        const idVetValor = resolverEntero(idVeterinario, citaExistente.idVeterinario);
        const idMasValor = resolverEntero(idMascota, citaExistente.idMascota);
        const idSedValor = resolverEntero(idSede, citaExistente.idSede);

        if (!esIdPositivo(idVetValor) || !esIdPositivo(idMasValor) || !esIdPositivo(idSedValor)) {
            return res.status(400).json({
                error: 'idVeterinario, idMascota e idSede deben ser enteros positivos',
            });
        }

        // Protección por ownership: un tutor solo puede modificar citas de sus propias mascotas
        if (req.usuario.rol === 'TUTOR') {
            const mascota = await mascotasRepository.getMascota(Number(idMasValor), req.usuario.idUsuario);
            if (!mascota) {
                return res.status(403).json({ error: 'No tienes permiso para modificar esta cita o reasignarla a otra mascota' });
            }
        }
        if (req.usuario.rol === 'VET') {
            const idVetToken = idVeterinarioToken(req.usuario);
            if (!idVetToken || Number(idVetValor) !== idVetToken) {
                return res.status(403).json({ error: 'Un veterinario no puede reasignar la cita a otro veterinario' });
            }
        }

        const fechaRaw = fecha !== undefined ? fecha : formatearFechaParaSQL(citaExistente.fecha);
        const fechaInfo = parseFechaHora(fechaRaw);
        if (!fechaInfo) {
            return res.status(400).json({
                error: 'La fecha de la cita es inválida. Use el formato YYYY-MM-DD HH:MM[:SS]',
            });
        }

        const estadoFinal = estado ?? citaExistente.estado;
        if (!ESTADOS.includes(estadoFinal)) {
            return res.status(400).json({ error: `estado debe ser uno de: ${ESTADOS.join(', ')}` });
        }

        const transicionesPermitidas = TRANSICIONES_ESTADO[citaExistente.estado] || [];
        if (!transicionesPermitidas.includes(estadoFinal)) {
            return res.status(409).json({
                error: `No se puede cambiar una cita de ${citaExistente.estado} a ${estadoFinal}`,
            });
        }

        if (estadoFinal === 'PROGRAMADA' && fechaInfo.fechaMs < Date.now()) {
            return res.status(400).json({ error: 'No se puede programar una cita en una fecha u hora pasada' });
        }

        const modalidadFinal = modalidad ?? citaExistente.modalidad;
        if (!MODALIDADES.includes(modalidadFinal)) {
            return res.status(400).json({ error: `modalidad debe ser una de: ${MODALIDADES.join(', ')}` });
        }

        let direccionFinal;
        if (modalidadFinal === 'DOMICILIO') {
            const direccionValor = direccionDomicilio !== undefined ? direccionDomicilio : citaExistente.direccionDomicilio;
            direccionFinal = typeof direccionValor === 'string' && direccionValor.trim() !== ''
                ? direccionValor.trim()
                : null;
            if (!direccionFinal) {
                return res.status(400).json({
                    error: 'Para la modalidad DOMICILIO es obligatorio indicar direccionDomicilio',
                });
            }
        } else {
            direccionFinal = null;
        }

        const duracionValor = duracionMin !== undefined && duracionMin !== null && duracionMin !== ''
            ? Number(duracionMin)
            : Number(citaExistente.duracionMin);
        if (!Number.isInteger(duracionValor) || duracionValor < DURACION_MIN || duracionValor > DURACION_MAX) {
            return res.status(400).json({
                error: `duracionMin debe ser un entero entre ${DURACION_MIN} y ${DURACION_MAX} minutos`,
            });
        }

        // Solo se revalida turno/solapamiento si cambia algo del horario, si se reactiva la cita
        // o si se envía explícitamente algún campo de agenda.
        const cambiaHorario = fecha !== undefined
            || idVeterinario !== undefined
            || idSede !== undefined
            || duracionMin !== undefined;
        const sePrograma = estadoFinal === 'PROGRAMADA' && (cambiaHorario || citaExistente.estado !== 'PROGRAMADA');

        if (sePrograma) {
            const turnoValido = await hayTurnoParaCita(
                Number(idVetValor),
                Number(idSedValor),
                fechaInfo.diaSemana,
                fechaInfo.horaMin,
                duracionValor
            );
            if (!turnoValido) {
                return res.status(409).json({
                    error: 'No se puede agendar la cita: no existe un turno para este veterinario en esta sede y horario',
                });
            }

            const solapada = await citaMedicaRepository.existeCitaSolapada(
                Number(idVetValor),
                fechaInfo.fecha,
                duracionValor,
                id
            );
            if (solapada) {
                return res.status(409).json({
                    error: 'Ya existe una cita programada para este veterinario que se solapa con el horario solicitado',
                });
            }
        }

        await citaMedicaRepository.actualizarCita(
            id,
            fechaInfo.fecha,
            Number(idVetValor),
            Number(idMasValor),
            Number(idSedValor),
            estadoFinal,
            modalidadFinal,
            direccionFinal,
            duracionValor
        );

        return res.status(200).json({ mensaje: 'Cita actualizada exitosamente' });
    } catch (error) {
        return manejarErrorCita(error, res, 'Error al actualizar la cita:');
    }
}

async function eliminarCita(req, res) {
    try {
        const { idCita } = req.params;

        if (!esIdPositivo(idCita)) {
            return res.status(400).json({ error: 'El idCita debe ser un número válido' });
        }

        const id = Number(idCita);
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
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'No se puede eliminar la cita porque tiene una atención clínica asociada',
            });
        }
        console.error('Error al eliminar la cita:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

module.exports = {
    getCitas,
    getCitasPorMascota,
    getCitaById,
    crearCita,
    actualizarCita,
    eliminarCita
};
