<template>
  <div class="admin-container">
    <h2>Gestión de Principios Activos</h2>

    <div class="card">
      <h3>{{ editandoId ? 'Editar Principio Activo' : 'Registrar Nuevo Principio Activo' }}</h3>
      <form @submit.prevent="guardarPrincipio" class="form-principio">
        <div class="input-group">
          <label for="nombrePrincipio">Nombre *</label>
          <input
              id="nombrePrincipio"
              type="text"
              v-model="formulario.nombre"
              required
              maxlength="100"
              placeholder="Ej: Ibuprofeno"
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
      <form @submit.prevent="buscar" class="form-principio">
        <div class="input-group">
          <label for="filtroNombrePrincipio">Nombre</label>
          <input
              id="filtroNombrePrincipio"
              type="text"
              v-model="filtros.nombre"
              placeholder="Buscar por nombre"
          />
        </div>
        <div class="botones-form">
          <button type="submit" class="btn-guardar">Buscar</button>
          <button type="button" class="btn-cancelar" @click="limpiarFiltros">Limpiar</button>
        </div>
      </form>
    </div>

    <p v-if="cargando" class="ayuda">Cargando principios activos...</p>

    <div v-else class="tabla-wrapper">
      <table class="tabla-principios">
        <thead>
          <tr>
            <th>ID</th>
            <th>Nombre</th>
            <th>Medicamentos</th>
            <th>Alergias</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="principio in principios" :key="principio.idPrincipioActivo">
            <td>{{ principio.idPrincipioActivo }}</td>
            <td>{{ principio.nombre }}</td>
            <td class="centrado">{{ principio.medicamentos ?? 0 }}</td>
            <td class="centrado">{{ principio.alergias ?? 0 }}</td>
            <td>
              <button class="btn-editar" @click="prepararEdicion(principio)">Editar</button>
              <button class="btn-eliminar" @click="eliminarPrincipio(principio)">Eliminar</button>
            </td>
          </tr>
          <tr v-if="principios.length === 0">
            <td colspan="5" class="vacio">No hay principios activos registrados.</td>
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
  getPrincipiosActivos,
  crearPrincipioActivo,
  actualizarPrincipioActivo,
  eliminarPrincipioActivo
} from '../services/principiosActivosService';

const principios = ref([]);
const cargando = ref(false);
const guardando = ref(false);
const editandoId = ref(null);
const formulario = ref({ nombre: '' });
const mensaje = ref('');
const esError = ref(false);

const filtros = ref({ nombre: '' });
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

const cargarPrincipios = async () => {
  cargando.value = true;
  try {
    const data = await getPrincipiosActivos({
      page: pagina.value,
      limit: limit.value,
      nombre: filtros.value.nombre.trim() || undefined
    });
    if (Array.isArray(data)) {
      principios.value = data;
      total.value = data.length;
      totalPages.value = 1;
      pagina.value = 1;
    } else {
      principios.value = data.principios || [];
      total.value = data.total || 0;
      totalPages.value = data.totalPages || 0;
      pagina.value = data.page || 1;
    }
  } catch (error) {
    console.error('Error al cargar principios activos:', error);
    principios.value = [];
    total.value = 0;
    totalPages.value = 0;
    mostrarMensaje(error.response?.data?.error || 'Error al cargar los principios activos', true);
  } finally {
    cargando.value = false;
  }
};

const buscar = () => {
  pagina.value = 1;
  cargarPrincipios();
};

const limpiarFiltros = () => {
  filtros.value.nombre = '';
  pagina.value = 1;
  cargarPrincipios();
};

const cambiarPagina = (nuevaPagina) => {
  if (nuevaPagina < 1 || nuevaPagina > totalPages.value) return;
  pagina.value = nuevaPagina;
  cargarPrincipios();
};

const guardarPrincipio = async () => {
  const nombre = formulario.value.nombre.trim();
  if (!nombre) {
    mostrarMensaje('El nombre es obligatorio', true);
    return;
  }

  guardando.value = true;
  try {
    mensaje.value = '';
    if (editandoId.value) {
      await actualizarPrincipioActivo(editandoId.value, { nombre });
      mostrarMensaje('Principio activo actualizado correctamente', false);
    } else {
      await crearPrincipioActivo({ nombre });
      mostrarMensaje('Principio activo creado correctamente', false);
    }
    cancelarEdicion();
    await cargarPrincipios();
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al guardar el principio activo', true);
  } finally {
    guardando.value = false;
  }
};

const eliminarPrincipio = async (principio) => {
  const medicamentos = Number(principio.medicamentos) || 0;
  const alergias = Number(principio.alergias) || 0;
  if (medicamentos + alergias > 0) {
    const usos = [];
    if (medicamentos > 0) usos.push(`${medicamentos} medicamento${medicamentos === 1 ? '' : 's'}`);
    if (alergias > 0) usos.push(`${alergias} alergia${alergias === 1 ? '' : 's'}`);
    mostrarMensaje(
        `No se puede eliminar "${principio.nombre}": está asociado a ${usos.join(' y ')}`,
        true
    );
    return;
  }
  if (!confirm(`¿Estás seguro de eliminar el principio activo "${principio.nombre}"?`)) return;

  try {
    await eliminarPrincipioActivo(principio.idPrincipioActivo);
    mostrarMensaje('Principio activo eliminado correctamente', false);
    if (editandoId.value === principio.idPrincipioActivo) {
      cancelarEdicion();
    }
    await cargarPrincipios();
    if (principios.value.length === 0 && pagina.value > 1) {
      pagina.value -= 1;
      await cargarPrincipios();
    }
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al eliminar el principio activo', true);
  }
};

const prepararEdicion = (principio) => {
  formulario.value = { nombre: principio.nombre || '' };
  editandoId.value = principio.idPrincipioActivo;
};

const cancelarEdicion = () => {
  formulario.value = { nombre: '' };
  editandoId.value = null;
};

onMounted(() => {
  cargarPrincipios();
});
</script>

<style scoped>
.admin-container { max-width: 900px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background-color: #f9f9f9; }
.card h3 { margin-top: 0; color: #333; }
.form-principio { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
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
.tabla-principios { width: 100%; border-collapse: collapse; margin-top: 10px; }
.tabla-principios th, .tabla-principios td { border: 1px solid #ddd; padding: 10px; text-align: left; }
.tabla-principios th { background-color: #f2f2f2; }
.centrado { text-align: center; }
.vacio { text-align: center; color: #666; padding: 20px; }
.ayuda { color: #666; font-size: 13px; }
.exito { color: green; margin-top: 10px; font-weight: bold; }
.error { color: red; margin-top: 10px; font-weight: bold; }
</style>
