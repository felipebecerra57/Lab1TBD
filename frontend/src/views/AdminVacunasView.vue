<template>
  <div class="admin-container">
    <h2>Gestión de Vacunas</h2>

    <div class="card">
      <h3>{{ editandoId ? 'Editar Vacuna' : 'Registrar Nueva Vacuna' }}</h3>
      <form @submit.prevent="guardarVacuna" class="form-vacuna">
        <div class="input-group">
          <label for="nombreVacuna">Nombre *</label>
          <input
              id="nombreVacuna"
              type="text"
              v-model="formulario.nombreV"
              required
              maxlength="100"
              placeholder="Ej: Antirrábica"
          />
        </div>
        <div class="input-group input-group-chico">
          <label for="totalDosis">Total de dosis *</label>
          <input
              id="totalDosis"
              type="number"
              v-model.number="formulario.totalDosis"
              required
              min="1"
              step="1"
          />
        </div>
        <div class="input-group input-group-chico">
          <label for="intervaloDias">Intervalo en días</label>
          <input
              id="intervaloDias"
              type="number"
              v-model.number="formulario.intervaloDias"
              :required="requiereIntervalo"
              :disabled="!requiereIntervalo"
              min="1"
              step="1"
              placeholder="Ej: 21"
          />
        </div>
        <div class="botones-form">
          <button type="submit" class="btn-guardar" :disabled="guardando">
            {{ guardando ? 'Guardando...' : (editandoId ? 'Actualizar' : 'Guardar') }}
          </button>
          <button type="button" class="btn-cancelar" v-if="editandoId" @click="cancelarEdicion">Cancelar</button>
        </div>
      </form>
      <p class="ayuda">{{ resumenPlan }}</p>
      <p class="ayuda">
        La compatibilidad con especies se deduce del nombre de la vacuna
        (por ejemplo, antirrábica, triple felina u óctuple canina).
      </p>
      <p v-if="mensaje" :class="{ 'error': esError, 'exito': !esError }">{{ mensaje }}</p>
    </div>

    <div class="card">
      <h3>Filtros</h3>
      <form @submit.prevent="buscar" class="form-vacuna">
        <div class="input-group">
          <label for="filtroNombreVacuna">Nombre</label>
          <input
              id="filtroNombreVacuna"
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

    <p v-if="cargando" class="ayuda">Cargando vacunas...</p>

    <div v-else class="tabla-wrapper">
      <table class="tabla-vacunas">
        <thead>
          <tr>
            <th>ID</th>
            <th>Nombre</th>
            <th>Dosis</th>
            <th>Intervalo</th>
            <th>Dosis aplicadas</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="vacuna in vacunas" :key="vacuna.idVacuna">
            <td>{{ vacuna.idVacuna }}</td>
            <td>{{ vacuna.nombreV }}</td>
            <td class="centrado">{{ vacuna.totalDosis }}</td>
            <td>{{ textoIntervalo(vacuna) }}</td>
            <td class="centrado">{{ vacuna.aplicaciones ?? 0 }}</td>
            <td>
              <button class="btn-editar" @click="prepararEdicion(vacuna)">Editar</button>
              <button class="btn-eliminar" @click="eliminarVacuna(vacuna)">Eliminar</button>
            </td>
          </tr>
          <tr v-if="vacunas.length === 0">
            <td colspan="6" class="vacio">No hay vacunas registradas.</td>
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
import { ref, computed, watch, onMounted } from 'vue';
import {
  getVacunas,
  crearVacuna,
  actualizarVacuna,
  eliminarVacuna as eliminarVacunaApi
} from '../services/vacunasService';

const vacunas = ref([]);
const cargando = ref(false);
const guardando = ref(false);
const editandoId = ref(null);
const formulario = ref({ nombreV: '', totalDosis: 1, intervaloDias: '' });
const mensaje = ref('');
const esError = ref(false);

const filtros = ref({ nombre: '' });
const pagina = ref(1);
const limit = ref(10);
const total = ref(0);
const totalPages = ref(0);

const requiereIntervalo = computed(() => Number(formulario.value.totalDosis) > 1);

const resumenPlan = computed(() => {
  const dosis = Number(formulario.value.totalDosis);
  if (!Number.isInteger(dosis) || dosis < 1) {
    return 'Plan: indique un total de dosis entero mayor o igual a 1.';
  }
  if (dosis === 1) {
    return 'Plan: dosis única.';
  }
  const intervalo = Number(formulario.value.intervaloDias);
  if (!Number.isInteger(intervalo) || intervalo < 1) {
    return `Plan: ${dosis} dosis (indique el intervalo entre dosis).`;
  }
  return `Plan: ${dosis} dosis, refuerzos cada ${intervalo} día${intervalo === 1 ? '' : 's'}.`;
});

watch(
    () => formulario.value.totalDosis,
    (valor) => {
      if (!(Number(valor) > 1)) {
        formulario.value.intervaloDias = '';
      }
    }
);

let mensajeTimer = null;

const mostrarMensaje = (texto, errorStatus) => {
  mensaje.value = texto;
  esError.value = errorStatus;
  clearTimeout(mensajeTimer);
  mensajeTimer = setTimeout(() => { mensaje.value = ''; }, 3000);
};

const textoIntervalo = (vacuna) => {
  if (Number(vacuna.totalDosis) <= 1) return 'No aplica';
  const dias = Number(vacuna.intervaloDias);
  if (!Number.isInteger(dias) || dias < 1) return '—';
  return `${dias} día${dias === 1 ? '' : 's'}`;
};

const cargarVacunas = async () => {
  cargando.value = true;
  try {
    const data = await getVacunas({
      page: pagina.value,
      limit: limit.value,
      nombre: filtros.value.nombre.trim() || undefined
    });
    if (Array.isArray(data)) {
      vacunas.value = data;
      total.value = data.length;
      totalPages.value = 1;
      pagina.value = 1;
    } else {
      vacunas.value = data.vacunas || [];
      total.value = data.total || 0;
      totalPages.value = data.totalPages || 0;
      pagina.value = data.page || 1;
    }
  } catch (error) {
    console.error('Error al cargar vacunas:', error);
    vacunas.value = [];
    total.value = 0;
    totalPages.value = 0;
    mostrarMensaje(error.response?.data?.error || 'Error al cargar las vacunas', true);
  } finally {
    cargando.value = false;
  }
};

const buscar = () => {
  pagina.value = 1;
  cargarVacunas();
};

const limpiarFiltros = () => {
  filtros.value.nombre = '';
  pagina.value = 1;
  cargarVacunas();
};

const cambiarPagina = (nuevaPagina) => {
  if (nuevaPagina < 1 || nuevaPagina > totalPages.value) return;
  pagina.value = nuevaPagina;
  cargarVacunas();
};

const guardarVacuna = async () => {
  const nombreV = String(formulario.value.nombreV ?? '').trim();
  if (!nombreV) {
    mostrarMensaje('El nombre es obligatorio', true);
    return;
  }
  if (nombreV.length > 100) {
    mostrarMensaje('El nombre no puede superar los 100 caracteres', true);
    return;
  }

  const totalDosis = Number(formulario.value.totalDosis);
  if (!Number.isInteger(totalDosis) || totalDosis < 1) {
    mostrarMensaje('El total de dosis debe ser un entero mayor o igual a 1', true);
    return;
  }

  let intervaloDias = null;
  if (totalDosis > 1) {
    intervaloDias = Number(formulario.value.intervaloDias);
    if (!Number.isInteger(intervaloDias) || intervaloDias < 1) {
      mostrarMensaje('Una vacuna con refuerzos requiere un intervalo en días entero mayor a 0', true);
      return;
    }
  }

  const payload = { nombreV, totalDosis, intervaloDias };

  guardando.value = true;
  try {
    mensaje.value = '';
    if (editandoId.value) {
      await actualizarVacuna(editandoId.value, payload);
      mostrarMensaje('Vacuna actualizada correctamente', false);
    } else {
      await crearVacuna(payload);
      mostrarMensaje('Vacuna creada correctamente', false);
    }
    cancelarEdicion();
    await cargarVacunas();
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al guardar la vacuna', true);
  } finally {
    guardando.value = false;
  }
};

const eliminarVacuna = async (vacuna) => {
  const aplicaciones = Number(vacuna.aplicaciones) || 0;
  if (aplicaciones > 0) {
    mostrarMensaje(
        `No se puede eliminar "${vacuna.nombreV}": tiene ${aplicaciones} dosis aplicada${aplicaciones === 1 ? '' : 's'} registrada${aplicaciones === 1 ? '' : 's'}`,
        true
    );
    return;
  }
  if (!confirm(`¿Estás seguro de eliminar la vacuna "${vacuna.nombreV}"?`)) return;

  try {
    await eliminarVacunaApi(vacuna.idVacuna);
    mostrarMensaje('Vacuna eliminada correctamente', false);
    if (editandoId.value === vacuna.idVacuna) {
      cancelarEdicion();
    }
    await cargarVacunas();
    if (vacunas.value.length === 0 && pagina.value > 1) {
      pagina.value -= 1;
      await cargarVacunas();
    }
  } catch (error) {
    mostrarMensaje(error.response?.data?.error || 'Error al eliminar la vacuna', true);
  }
};

const prepararEdicion = (vacuna) => {
  formulario.value = {
    nombreV: vacuna.nombreV || '',
    totalDosis: vacuna.totalDosis ?? 1,
    intervaloDias: vacuna.intervaloDias ?? ''
  };
  editandoId.value = vacuna.idVacuna;
};

const cancelarEdicion = () => {
  formulario.value = { nombreV: '', totalDosis: 1, intervaloDias: '' };
  editandoId.value = null;
};

onMounted(() => {
  cargarVacunas();
});
</script>

<style scoped>
.admin-container { max-width: 1000px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background-color: #f9f9f9; }
.card h3 { margin-top: 0; color: #333; }
.form-vacuna { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.input-group { display: flex; flex-direction: column; min-width: 220px; flex: 1; }
.input-group-chico { min-width: 150px; max-width: 190px; }
.input-group label { font-size: 0.9rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.input-group input { padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
.input-group input:disabled { background-color: #eee; cursor: not-allowed; }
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
.tabla-vacunas { width: 100%; border-collapse: collapse; margin-top: 10px; }
.tabla-vacunas th, .tabla-vacunas td { border: 1px solid #ddd; padding: 10px; text-align: left; }
.tabla-vacunas th { background-color: #f2f2f2; }
.centrado { text-align: center; }
.vacio { text-align: center; color: #666; padding: 20px; }
.ayuda { color: #666; font-size: 13px; margin: 8px 0 0; }
.exito { color: green; margin-top: 10px; font-weight: bold; }
.error { color: red; margin-top: 10px; font-weight: bold; }
</style>
