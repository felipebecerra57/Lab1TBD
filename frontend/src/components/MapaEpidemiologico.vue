<template>
  <div ref="mapEl" class="mapa-epidemiologico"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { colorCasos } from '../utils/escalaCasos.js';

const props = defineProps({
  geojson: { type: Object, default: null }
});
const emit = defineEmits(['seleccionar']);

const mapEl = ref(null);
const CENTRO_DEFECTO = [-33.4489, -70.6693];

let map = null;
let capa = null;
let resizeObserver = null;

function dibujar() {
  if (!map || !capa) return;
  capa.clearLayers();
  if (!props.geojson?.features.length) return;

  const comunas = L.geoJSON(props.geojson, {
    style: f => ({ color: '#475569', weight: 1, fillColor: colorCasos(f.properties.total), fillOpacity: 0.6 }),
    onEachFeature: (f, poligono) => {
      poligono.bindTooltip(`${f.properties.nombre}: ${f.properties.total} caso(s)`, { sticky: true });
      poligono.on('click', () => emit('seleccionar', f.properties.idComuna));
    }
  }).addTo(capa);

  map.fitBounds(comunas.getBounds(), { padding: [20, 20] });
}

onMounted(() => {
  map = L.map(mapEl.value, { scrollWheelZoom: false }).setView(CENTRO_DEFECTO, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
  capa = L.layerGroup().addTo(map);
  dibujar();

  setTimeout(() => map?.invalidateSize(), 0);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize());
    resizeObserver.observe(mapEl.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  map?.remove();
  map = null;
  capa = null;
});

watch(() => props.geojson, dibujar);
</script>

<style scoped>
.mapa-epidemiologico {
  width: 100%;
  height: 420px;
  margin-top: 0.85rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
  z-index: 0;
}
</style>
