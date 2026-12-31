import api from './api';

export const getPrincipiosActivos = (params = {}) =>
    api.get('/principios-activos', { params }).then(r => r.data);

export const getTodosLosPrincipiosActivos = async () => {
    const limit = 100;
    let page = 1;
    let todos = [];

    while (true) {
        const data = await getPrincipiosActivos({ page, limit });
        if (Array.isArray(data)) return data;

        const lista = Array.isArray(data.principios) ? data.principios : [];
        todos = todos.concat(lista);

        const totalPages = Number(data.totalPages) || 0;
        if (totalPages <= page || lista.length === 0) break;
        page += 1;
    }

    return todos;
};

export const crearPrincipioActivo = (datos) =>
    api.post('/principios-activos', datos).then(r => r.data);

export const actualizarPrincipioActivo = (id, datos) =>
    api.put(`/principios-activos/${id}`, datos).then(r => r.data);

export const eliminarPrincipioActivo = (id) =>
    api.delete(`/principios-activos/${id}`).then(r => r.data);
