import api from './api';

export const getVacunas = (params = {}) =>
    api.get('/vacunas', { params }).then(r => r.data);

export const crearVacuna = (datos) =>
    api.post('/vacunas', datos).then(r => r.data);

export const actualizarVacuna = (id, datos) =>
    api.put(`/vacunas/${id}`, datos).then(r => r.data);

export const eliminarVacuna = (id) =>
    api.delete(`/vacunas/${id}`).then(r => r.data);
