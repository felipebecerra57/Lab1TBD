const turnoRepository = require('../repositories/turno.repository');
const citaMedicaRepository = require('../repositories/citaMedica.repository');

function horaAMinutos(horaValor) {
    if (horaValor === null || horaValor === undefined) return null;

    // Si viene como objeto Date (pg driver puede devolver time como Date)
    if (horaValor instanceof Date) {
        return horaValor.getUTCHours() * 60 + horaValor.getUTCMinutes();
    }

    const h = String(horaValor);

    // Formato "HH:MM" o "HH:MM:SS"
    const match = h.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;

    return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function hayTurnoSedeDistintaConMenosDeUnaHora(turnosDia, idSedeNuevo, horaInicioNuevo, horaTerminoNuevo, idTurnoExcluir = null) {
    const idSedeNum = Number(idSedeNuevo);
    const inicioMin = horaAMinutos(horaInicioNuevo);
    const terminoMin = horaAMinutos(horaTerminoNuevo);
    if (inicioMin === null || terminoMin === null) return false;

    for (const t of turnosDia) {
        if (idTurnoExcluir !== null && Number(t.idTurno) === Number(idTurnoExcluir)) continue;
        if (Number(t.idSede) === idSedeNum) continue; // misma sede, no aplica

        const tInicio = horaAMinutos(t.horaInicio);
        const tTermino = horaAMinutos(t.horaTermino);
        if (tInicio === null || tTermino === null) continue;

        // Si el nuevo termina antes o igual que empieza el existente, gap < 60 min
        if (terminoMin <= tInicio && (tInicio - terminoMin) < 60) return true;
        // Si el existente termina antes o igual que empieza el nuevo, gap < 60 min
        if (tTermino <= inicioMin && (inicioMin - tTermino) < 60) return true;
    }
    return false;
}

async function getTurnos(req, res) {
    try {
        const { idVeterinario, idSede, diaSemana, page, limit } = req.query;

        // Un veterinario solo puede ver sus propios turnos
        let idVet = idVeterinario ? Number(idVeterinario) : null;
        if (req.usuario && req.usuario.rol === 'VET') {
            const idToken = req.usuario.idVeterinario ?? req.usuario.idUsuario ?? req.usuario.id ?? null;
            idVet = idToken ? Number(idToken) : null;
        }

        const pageNum = page ? Math.max(1, parseInt(page, 10)) : 1;
        const limitNum = limit ? Math.min(100, Math.max(1, parseInt(limit, 10))) : 10;
        const offset = (pageNum - 1) * limitNum;

        const turnos = await turnoRepository.getTurnos(
            idVet ? idVet : null,
            idSede ? Number(idSede) : null,
            diaSemana ? Number(diaSemana) : null,
            limitNum,
            offset
        );

        // Contar total para paginación
        const totalRows = await turnoRepository.countTurnos(
            idVet ? idVet : null,
            idSede ? Number(idSede) : null,
            diaSemana ? Number(diaSemana) : null
        );
        const total = totalRows[0] ? parseInt(totalRows[0].total, 10) : 0;

        return res.status(200).json({
            turnos,
            total,
            page: pageNum,
            limit: limitNum,
            totalPages: Math.ceil(total / limitNum)
        });
    } catch (error) {
        console.error('Error al obtener turnos:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getTurnoPorId(req, res) {
    try {
        const { idTurno } = req.params;

        if (!idTurno) {
            return res.status(400).json({ error: 'El id del turno es requerido' });
        }

        const turno = await turnoRepository.getTurnoPorId(idTurno);
        if (!turno) {
            return res.status(404).json({ error: 'Turno no encontrado' });
        }

        // Un veterinario solo puede ver sus propios turnos
        if (req.usuario && req.usuario.rol === 'VET') {
            const idToken = req.usuario.idVeterinario ?? req.usuario.idUsuario ?? req.usuario.id ?? null;
            if (Number(turno.idVeterinario) !== Number(idToken)) {
                return res.status(403).json({ error: 'No puedes ver los turnos de otro veterinario' });
            }
        }

        return res.status(200).json(turno);
    } catch (error) {
        console.error('Error al obtener turno por id:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function getBloquesLibres(req, res) {
    try {
        const { idVeterinario, fecha } = req.query;

        if (!idVeterinario || !fecha) {
            return res.status(400).json({
                error: 'idVeterinario y fecha son requeridos como parámetros de consulta'
            });
        }

        const idVet = Number(idVeterinario);
        if (isNaN(idVet)) {
            return res.status(400).json({ error: 'idVeterinario debe ser un número válido' });
        }

        const bloques = await turnoRepository.getBloquesLibres(idVet, fecha);
        return res.status(200).json(bloques);
    } catch (error) {
        console.error('Error al obtener bloques libres:', error);
        return res.status(500).json({ error: 'Error interno del servidor' });
    }
}

async function crearTurno(req, res) {
    try {
        const {idVeterinario, idSede, diaSemana, horaInicio, horaTermino} = req.body;

        if (!idVeterinario || !idSede || !diaSemana || !horaInicio || !horaTermino) {
            return res.status(400).json({
                error: 'Todos los campos son obligatorios',
            });
        }

        const idVetNum = Number(idVeterinario);
        const idSedeNum = Number(idSede);
        const diaNum = Number(diaSemana);

        if (isNaN(idVetNum) || isNaN(idSedeNum) || isNaN(diaNum)) {
            return res.status(400).json({
                error: 'idVeterinario, idSede y diaSemana deben ser números válidos',
            });
        }

        if (horaTermino <= horaInicio) {
            return res.status(400).json({
                error: 'La hora de término debe ser posterior a la hora de inicio',
            });
        }

        const yaExiste = await turnoRepository.existeTurnoSolapado(
            idVetNum, diaNum, horaInicio, horaTermino, null
        );
        if (yaExiste) {
            return res.status(409).json({
                error: 'Ya existe un turno para este veterinario en ese día que se solapa con el horario solicitado',
            });
        }

        const turnosDia = await turnoRepository.getTurnosPorVetDia(idVetNum, diaNum);
        const sedeConflicto = hayTurnoSedeDistintaConMenosDeUnaHora(
            turnosDia, idSedeNum, horaInicio, horaTermino, null
        );
        if (sedeConflicto) {
            return res.status(409).json({
                error: 'No se puede crear el turno: existe otro turno en una sede distinta con menos de una hora de diferencia',
            });
        }

        const idTurno = await turnoRepository.crearTurno(idVetNum, idSedeNum, diaNum, horaInicio, horaTermino);

        return res.status(201).json({ mensaje: 'Turno creado exitosamente', idTurno });
    } catch (error) {
        console.error('Error al crear el turno:', error);
        return res.status(500).json({ error: 'Error interno del servidor al crear el turno' });
    }
}

async function actualizarTurno(req, res) {
    try {
        const { idTurno } = req.params;
        const id = Number(idTurno);
        if (isNaN(id)) {
            return res.status(400).json({ error: 'El idTurno debe ser un número válido' });
        }
        const {idVeterinario, idSede, diaSemana, horaInicio, horaTermino} = req.body;

        if (horaInicio && horaTermino && horaTermino <= horaInicio) {
            return res.status(400).json({
                error: 'La hora de término debe ser posterior a la hora de inicio',
            });
        }

        // Obtener turno actual para mezclar valores por defecto en la validación de solapamiento
        const turnoActual = await turnoRepository.getTurnoPorId(id);
        if (!turnoActual) {
            return res.status(404).json({ error: 'Turno no encontrado' });
        }

        const vetId = idVeterinario !== undefined ? Number(idVeterinario) : Number(turnoActual.idVeterinario);
        const dia = diaSemana !== undefined ? Number(diaSemana) : Number(turnoActual.diaSemana);
        const idSedeNum = idSede !== undefined ? Number(idSede) : Number(turnoActual.idSede);
        const hInicio = horaInicio !== undefined ? horaInicio : turnoActual.horaInicio;
        const hTermino = horaTermino !== undefined ? horaTermino : turnoActual.horaTermino;

        if (isNaN(vetId) || isNaN(dia) || isNaN(idSedeNum)) {
            return res.status(400).json({ error: 'Datos de turno inválidos' });
        }

        const yaExiste = await turnoRepository.existeTurnoSolapado(vetId, dia, hInicio, hTermino, id);
        if (yaExiste) {
            return res.status(409).json({
                error: 'Ya existe un turno para este veterinario en ese día que se solapa con el horario solicitado',
            });
        }

        const turnosDia = await turnoRepository.getTurnosPorVetDia(vetId, dia);
        const sedeConflicto = hayTurnoSedeDistintaConMenosDeUnaHora(
            turnosDia, idSedeNum, hInicio, hTermino, id
        );
        if (sedeConflicto) {
            return res.status(409).json({
                error: 'No se puede actualizar el turno: existe otro turno en una sede distinta con menos de una hora de diferencia',
            });
        }

        const actualizada = await turnoRepository.actualizarTurno(
            id,
            idVeterinario !== undefined ? vetId : undefined,
            idSede !== undefined ? idSedeNum : undefined,
            diaSemana !== undefined ? dia : undefined,
            horaInicio,
            horaTermino
        );

        if (!actualizada) {
            return res.status(404).json({ error: 'Turno no encontrado' });
        }

        return res.status(200).json({ mensaje: 'Turno actualizado exitosamente' });
    } catch (error) {
        console.error('Error al actualizar el turno:', error);
        return res.status(500).json({ error: 'Error interno del servidor al actualizar el turno' });
    }
}

async function eliminarTurno(req, res) {
    try {
        const { idTurno } = req.params;
        const id = Number(idTurno);

        if (isNaN(id)) {
            return res.status(400).json({ error: 'El idTurno debe ser un número válido' });
        }

        const turno = await turnoRepository.getTurnoPorId(id);

        if (!turno) {
            return res.status(404).json({ error: 'Turno no encontrada' });
        }

        // Verificar si hay citas asociadas a este turno (mismo vet, sede, día y rango horario)
        const citasVetSede = await citaMedicaRepository.getCitas(turno.idVeterinario, turno.idSede);
        const diaSemanaTurno = Number(turno.diaSemana);
        const hInicioTurno = horaAMinutos(turno.horaInicio);
        const hTerminoTurno = horaAMinutos(turno.horaTermino);

        const tieneCita = citasVetSede.some(c => {
            if (!c.fecha) return false;
            const fechaCita = new Date(c.fecha);
            const diaSemanaCita = fechaCita.getDay() === 0 ? 7 : fechaCita.getDay();
            if (diaSemanaCita !== diaSemanaTurno) return false;

            const horaCita = fechaCita.getUTCHours() * 60 + fechaCita.getUTCMinutes();
            if (horaCita >= hInicioTurno && horaCita < hTerminoTurno) return true;
            return false;
        });

        if (tieneCita) {
            return res.status(409).json({
                error: 'No se puede eliminar el turno porque tiene citas médicas asociadas',
            });
        }

        await turnoRepository.eliminarTurno(id);

        return res.status(200).json({ mensaje: 'Turno eliminado de la base de datos exitosamente' });
    } catch (error) {
        console.error('Error al eliminar el turno:', error);
        return res.status(500).json({ error: 'Error interno del servidor al eliminar el turno' });
    }
}

module.exports = {getTurnos, getTurnoPorId, getBloquesLibres, crearTurno, actualizarTurno, eliminarTurno};