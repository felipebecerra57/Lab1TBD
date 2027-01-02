<template>
  <div class="epidemiologia">
    <h2>Vigilancia epidemiológica</h2>
    <p>Última actualización: {{ actualizado }}</p>

    <form class="filtros" @submit.prevent>
      <label>Enfermedad
        <select v-model="filtros.enfermedad" @change="cargar">
          <option value="">Todas</option>
          <option v-for="e in catalogos.enfermedades" :key="e.idEnfermedad" :value="e.idEnfermedad">{{ e.nombre }}</option>
        </select>
      </label>
      <label>Comuna
        <select v-model="filtros.comuna" @change="cargar">
          <option value="">Todas</option>
          <option v-for="c in catalogos.comunas" :key="c.idComuna" :value="c.idComuna">{{ c.nombre }}</option>
        </select>
      </label>
      <label>Desde <input type="date" v-model="filtros.desde" @change="cargar" /></label>
      <label>Hasta <input type="date" v-model="filtros.hasta" @change="cargar" /></label>
      <button v-if="esAdmin" type="button" :disabled="refrescando" @click="refrescar">
        {{ refrescando ? 'Actualizando...' : 'Actualizar datos' }}
      </button>
    </form>

    <p v-if="error" class="error">{{ error }}</p>

    <ul class="leyenda">
      <li v-for="e in ESCALA" :key="e.desde"><span :style="{ background: e.color }"></span>{{ e.texto }}</li>
    </ul>

    <MapaEpidemiologico :geojson="geojson" @seleccionar="id => seleccionada = id" />

    <div class="detalle">
      <p v-if="!detalle">Haz clic en una comuna para ver el detalle.</p>
      <template v-else>
        <h3>{{ detalle.nombre }}: {{ detalle.total }} caso(s)</h3>
        <p v-if="!detalle.detalle.length">No hay casos con estos filtros.</p>
        <ul>
          <li v-for="d in detalle.detalle" :key="d.enfermedad">{{ d.enfermedad }}: {{ d.casos }}</li>
        </ul>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import MapaEpidemiologico from '../components/MapaEpidemiologico.vue';
import { getMapaCasos, getCatalogos, getEstado, refrescarCasos } from '../services/epidemiologiaService';
import { ESCALA } from '../utils/escalaCasos.js';

const esAdmin = localStorage.getItem('rol') === 'ADMIN';
const filtros = ref({ enfermedad: '', comuna: '', desde: '', hasta: '' });
const catalogos = ref({ enfermedades: [], comunas: [] });
const geojson = ref(null);
const seleccionada = ref(null);
const ultima = ref(null);
const refrescando = ref(false);
const error = ref('');

const actualizado = computed(() => ultima.value ? new Date(ultima.value).toLocaleString('es-CL') : 'sin datos');
const detalle = computed(() =>
  geojson.value?.features.find(f => f.properties.idComuna === seleccionada.value)?.properties);

const mensaje = e => e.response?.data?.error || 'No se pudieron cargar los datos.';
let consulta = 0;

async function cargar() {
  const actual = ++consulta;
  error.value = '';
  try {
    const data = await getMapaCasos(filtros.value);
    if (actual !== consulta) return;
    geojson.value = data;
    if (filtros.value.comuna) seleccionada.value = filtros.value.comuna;
  } catch (e) {
    if (actual !== consulta) return;
    geojson.value = null;
    error.value = mensaje(e);
  }
}

async function refrescar() {
  refrescando.value = true;
  try {
    ultima.value = (await refrescarCasos()).ultimaActualizacion;
    await cargar();
  } catch (e) {
    error.value = mensaje(e);
  } finally {
    refrescando.value = false;
  }
}

onMounted(async () => {
  await cargar();
  try {
    catalogos.value = await getCatalogos();
    ultima.value = (await getEstado()).ultimaActualizacion;
  } catch (e) {
    error.value = mensaje(e);
  }
});
</script>

<style scoped>
.epidemiologia { max-width: 900px; margin: 0 auto; padding: 20px; }
.filtros { display: flex; gap: 1rem; flex-wrap: wrap; align-items: flex-end; }
.filtros label { display: flex; flex-direction: column; font-weight: 600; font-size: 0.9rem; }
.filtros input, .filtros select { padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
.filtros button { padding: 9px 14px; border: none; border-radius: 4px; background: #2c6e49; color: white; font-weight: bold; cursor: pointer; }
.filtros button:disabled { background: #ccc; }
.leyenda { display: flex; gap: 1rem; flex-wrap: wrap; list-style: none; padding: 0; }
.leyenda span { display: inline-block; width: 14px; height: 14px; margin-right: 5px; border: 1px solid #64748b; vertical-align: middle; }
.detalle { margin-top: 1rem; }
.error { color: red; font-weight: bold; }
</style>
