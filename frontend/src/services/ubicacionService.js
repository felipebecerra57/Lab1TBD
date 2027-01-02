import api from './api.js';

/**
 * Obtiene la ubicación y dirección registrada del tutor autenticado.
 */
export const getUbicacionTutor = () => {
  return api.get('/usuarios/tutor/ubicacion').then(r => r.data);
};

/**
 * Lista las sedes registradas.
 */
export const getSedes = () => {
  return api.get('/sedes').then(r => r.data);
};

/**
 * Obtiene el polígono de cobertura de una sede en GeoJSON.
 */
export const getCoberturaSede = (idSede) => {
  return api.get(`/usuarios/sedes/${idSede}/cobertura`).then(r => r.data);
};
