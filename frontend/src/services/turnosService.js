import api from './api';

export const getTurnos = (params = {}) =>
    api.get('/turnos', { params }).then(r => r.data);

export const getTurnoPorId = (id) =>
    api.get(`/turnos/${id}`).then(r => r.data);

export const crearTurno = (datos) =>
    api.post('/turnos', datos).then(r => r.data);

export const actualizarTurno = (id, datos) =>
    api.put(`/turnos/${id}`, datos).then(r => r.data);

export const eliminarTurno = (id) =>
    api.delete(`/turnos/${id}`).then(r => r.data);

export const getBloquesLibres = (idVeterinario, fecha) =>
    api.get('/turnos/libres', { params: { idVeterinario, fecha } }).then(r => r.data);
