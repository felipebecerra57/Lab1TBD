import api from './api';

export const getEspecies = (params = {}) =>
    api.get('/especies', { params }).then(r => r.data);

export const crearEspecie = (datos) =>
    api.post('/especies', datos).then(r => r.data);

export const actualizarEspecie = (id, datos) =>
    api.put(`/especies/${id}`, datos).then(r => r.data);

export const eliminarEspecie = (id) =>
    api.delete(`/especies/${id}`).then(r => r.data);
