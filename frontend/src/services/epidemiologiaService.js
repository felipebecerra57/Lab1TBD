import api from './api';

export const getMapaCasos = params => api.get('/epidemiologia/mapa', { params }).then(r => r.data);
export const getCatalogos = () => api.get('/epidemiologia/catalogos').then(r => r.data);
export const getEstado = () => api.get('/epidemiologia/estado').then(r => r.data);
export const refrescarCasos = () => api.post('/epidemiologia/refrescar').then(r => r.data);