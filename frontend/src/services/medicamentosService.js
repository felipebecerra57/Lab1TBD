import api from './api';

export const getMedicamentos = (params = {}) =>
    api.get('/medicamentos', { params }).then(r => r.data);

export const getMedicamentoPorId = (idMedicamento) =>
    api.get(`/medicamentos/${idMedicamento}`).then(r => r.data);

export const crearMedicamento = (datos) =>
    api.post('/medicamentos', datos).then(r => r.data);

export const actualizarMedicamento = (idMedicamento, datos) =>
    api.put(`/medicamentos/${idMedicamento}`, datos).then(r => r.data);

export const eliminarMedicamento = (idMedicamento) =>
    api.delete(`/medicamentos/${idMedicamento}`).then(r => r.data);

export const getPrincipiosDeMedicamento = (idMedicamento) =>
    api.get(`/medicamentos/${idMedicamento}/principios-activos`).then(r => r.data);

export const agregarPrincipioAMedicamento = (idMedicamento, idPrincipioActivo) =>
    api.post(`/medicamentos/${idMedicamento}/principios-activos`, { idPrincipioActivo }).then(r => r.data);

export const quitarPrincipioDeMedicamento = (idMedicamento, idPrincipioActivo) =>
    api.delete(`/medicamentos/${idMedicamento}/principios-activos/${idPrincipioActivo}`).then(r => r.data);
