<template>
  <div class="admin-container">
    <h2>Gestión de Especies</h2>

    <div class="card">
      <h3>{{ editandoId ? 'Editar Especie' : 'Registrar Nueva Especie' }}</h3>
      <form @submit.prevent="guardarEspecie" class="form-especie">
        <div class="input-group">
          <label for="tipoEspecie">Tipo *</label>
          <input
              id="tipoEspecie"
              type="text"
              v-model="formulario.tipo"
              required
              maxlength="50"
              placeholder="Ej: Perro"
          />
        </div>
        <div class="botones-form">
          <button type="submit" class="btn-guardar" :disabled="guardando">
            {{ guardando ? 'Guardando...' : (editandoId ? 'Actualizar' : 'Guardar') }}
          </button>
          <button type="button" class="btn-cancelar" v-if="editandoId" @click="cancelarEdicion">Cancelar</button>
        </div>
      </form>
      <p v-if="mensaje" :class="{ 'error': esError, 'exito': !esError }">{{ mensaje }}</p>
    </div>

    <div class="card">
      <h3>Filtros</h3>
      <form @submit.prevent="buscar" class="form-especie">
        <div class="input-group">
          <label for="filtroTipoEspecie">Tipo</label>
          <input
              id="filtroTipoEspecie"
              type="text"
              v-model="filtros.tipo"
              placeholder="Buscar por tipo"
          />
        </div>
        <div class="botones-form">
          <button type="submit" class="btn-guardar">Buscar</button>
          <button type="button" class="btn-cancelar" @click="limpiarFiltros">Limpiar</button>
        </div>
      </form>
    </div>

    <p v-if="cargando" class="ayuda">Cargando especies...</p>

    <div v-else class="tabla-wrapper">
      <table class="tabla-especies">
        <thead>
          <tr>
            <th>ID</th>
            <th>Tipo</th>
            <th>Mascotas</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="especie in especies" :key="especie.idEspecie">
            <td>{{ especie.idEspecie }}</td>
            <td>{{ especie.tipo }}</td>
            <td class="centrado">{{ especie.mascotas ?? 0 }}</td>
            <td>
              <button class="btn-editar" @click="prepararEdicion(especie)">Editar</button>
              <button class="btn-eliminar" @click="eliminarEspecie(especie)">Eliminar</button>
            </td>
          </tr>
          <tr v-if="especies.length === 0">
            <td colspan="4" class="vacio">No hay especies registradas.</td>
          </tr>
        </tbody>
      </table>

      <div v-if="total > 0" class="paginacion">
        <span>Página {{ pagina }} de {{ totalPages }}</span>
        <button
            class="btn-pagina"
            :disabled="pagina === 1"
            @click="cambiarPagina(pagina - 1)"
        >
          Anterior
        </button>
        <button
            class="btn-pagina"
            :disabled="pagina === totalPages"
            @click="cambiarPagina(pagina + 1)"
        >
          Siguiente
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import {
  getEspecies,
  crearEspecie,
  actualizarEspecie,
  eliminarEspecie as eliminarEspecieApi
} from '../services/especiesService';

const especies = ref([]);
const cargando = ref(false);
const guardando = ref(false);
const editandoId = ref(null);
const formulario = ref({ tipo: '' });
const mensaje = ref('');
const esError = ref(false);

const filtros = ref({ tipo: '' });
const pagina = ref(1);
const limit = ref(10);
const total = ref(0);
const totalPages = ref(0);

let mensajeTimer = null;

const mostrarMensaje = (texto, errorStatus) => {
  mensaje.value = texto;
  esError.value = errorStatus;
  clearTimeout(mensajeTimer);
  mensajeTimer = setTimeout(() => { mensaje.value = ''; }, 3000);
};

const cargarEspecies = async () => {
  cargando.value = true;
  try {
    const data = await getEspecies({
      page: pagina.value,
      limit: limit.value,
      tipo: filtros.value.tipo.trim() || undefined
    });
    if (Array.isArray(data)) {
      especies.value = data;
      total.value = data.length;
      totalPages.value = 1;
      pagina.value = 1;
    } else {
      especies.value = data.especies || [];
      total.value = data.total || 0;
      totalPages.value = data.totalPages || 0;
      pagina.value = data.page || 1;
    }
  } catch (error) {
    console.error('Error al cargar especies:', error);
    especies.value = [];
    total.value = 0;
    totalPages.value = 0;
    mostrarMensaje(error.response?.data?.error || 'Error al cargar las especies', true);
  } finally {
    cargando.value = false;
  }
};

const buscar = () => {
  pagina.value = 1;
  cargarEspecies();
};

const limpiarFiltros = () => {
  filtros.value.tipo = '';
  pagina.value = 1;
  cargarEspecies();
};

const cambiarPagina = (nuevaPagina) => {
  if (nuevaPagina < 1 || nuevaPagina > totalPages.value) return;
  pagina.value = nuevaPagina;
  cargarEspecies();
};

const guardarEspecie = async () => {
  const tipo = formulario.value.tipo.trim();
  if (!tipo) {
    mostrarMensaje('El tipo de especie es obligatorio', true);
    return;
  }
  if (tipo.length > 50) {
    mostrarMensaje('El tipo no puede superar los 50 caracteres', true);
    return;
  }

  guardando.value = true;
  try {
    mensaje.value = '';
    if (editandoId.value) {
      await actualizarEspecie(editandoId.value, { tipo });
      mostrarMensaje('Especie actualizada correctamente', false);
    } else {
      await crearEspecie({ tipo });
      mostrarMensaje('Especie creada correctamente', false);
    }
    cancelarEdicion();
    await cargarEspecies();
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al guardar la especie', true);
  } finally {
    guardando.value = false;
  }
};

const eliminarEspecie = async (especie) => {
  const mascotas = Number(especie.mascotas) || 0;
  if (mascotas > 0) {
    mostrarMensaje(
        `No se puede eliminar "${especie.tipo}": tiene ${mascotas} mascota${mascotas === 1 ? '' : 's'} asociada${mascotas === 1 ? '' : 's'}`,
        true
    );
    return;
  }
  if (!confirm(`¿Estás seguro de eliminar la especie "${especie.tipo}"?`)) return;

  try {
    await eliminarEspecieApi(especie.idEspecie);
    mostrarMensaje('Especie eliminada correctamente', false);
    if (editandoId.value === especie.idEspecie) {
      cancelarEdicion();
    }
    await cargarEspecies();
    if (especies.value.length === 0 && pagina.value > 1) {
      pagina.value -= 1;
      await cargarEspecies();
    }
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al eliminar la especie', true);
  }
};

const prepararEdicion = (especie) => {
  formulario.value = { tipo: especie.tipo || '' };
  editandoId.value = especie.idEspecie;
};

const cancelarEdicion = () => {
  formulario.value = { tipo: '' };
  editandoId.value = null;
};

onMounted(() => {
  cargarEspecies();
});
</script>

<style scoped>
.admin-container { max-width: 900px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background-color: #f9f9f9; }
.card h3 { margin-top: 0; color: #333; }
.form-especie { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.input-group { display: flex; flex-direction: column; min-width: 220px; flex: 1; }
.input-group label { font-size: 0.9rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.input-group input { padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
.botones-form { display: flex; gap: 10px; margin-top: 4px; }
button { padding: 8px 14px; cursor: pointer; border: none; border-radius: 4px; font-weight: bold; }
button:disabled { background-color: #ccc; cursor: not-allowed; }
.btn-guardar { background-color: #4CAF50; color: white; }
.btn-cancelar { background-color: #9e9e9e; color: white; }
.btn-editar { background-color: #2196F3; color: white; margin-right: 5px; padding: 5px 10px; }
.btn-eliminar { background-color: #f44336; color: white; padding: 5px 10px; }
.btn-pagina { background-color: #2c6e49; color: white; }
.paginacion { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.tabla-wrapper { overflow-x: auto; }
.tabla-especies { width: 100%; border-collapse: collapse; margin-top: 10px; }
.tabla-especies th, .tabla-especies td { border: 1px solid #ddd; padding: 10px; text-align: left; }
.tabla-especies th { background-color: #f2f2f2; }
.centrado { text-align: center; }
.vacio { text-align: center; color: #666; padding: 20px; }
.ayuda { color: #666; font-size: 13px; }
.exito { color: green; margin-top: 10px; font-weight: bold; }
.error { color: red; margin-top: 10px; font-weight: bold; }
</style>
