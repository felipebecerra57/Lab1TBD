<template>
  <div ref="mapEl" class="mapa-sedes"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { obtenerCoordenadasPunto } from '../utils/geo.js';

const props = defineProps({
  geojson: { type: Object, default: null },
  punto: { type: Object, default: null },
  seleccionadaId: { type: [Number, String], default: null }
});

const emit = defineEmits(['seleccionar']);

const mapEl = ref(null);
const CENTRO_DEFECTO = [-33.4489, -70.6693];

let map = null;
let capa = null;
let resizeObserver = null;
const marcadores = new Map();

function coordenadasPunto(punto) {
  const coordenadas = obtenerCoordenadasPunto(punto);
  if (!coordenadas) return null;
  const [lng, lat] = coordenadas.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lat, lng];
}

function coordenadasFeature(feature) {
  const desdeGeometria = coordenadasPunto(feature?.geometry);
  if (desdeGeometria) return desdeGeometria;

  const propiedades = feature?.properties;
  const lat = Number(propiedades?.latitud);
  const lng = Number(propiedades?.longitud);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  return null;
}

function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[caracter]);
}

function formatearDistancia(propiedades) {
  const metros = Number(propiedades?.distanciaMetros);
  const km = Number(propiedades?.distanciaKm);
  if (Number.isFinite(metros) && metros < 1000) return `${Math.round(metros)} m`;
  if (Number.isFinite(km)) return `${km.toFixed(2)} km`;
  if (Number.isFinite(metros)) return `${(metros / 1000).toFixed(2)} km`;
  return '';
}

function etiquetaSede(feature, index) {
  const p = feature.properties || {};
  const nombre = p.nombre || `Sede #${p.idSede}`;
  const distancia = formatearDistancia(p);
  const cupos = Number(p.cuposDisponibles ?? p.cantidadBloques ?? 0);
  const partes = [nombre];
  if (distancia) partes.push(distancia);
  if (index === 0) partes.push('más cercana');
  partes.push(`${cupos} cupo(s)`);
  return partes.join(' · ');
}

function dibujar(ajustarVista = true) {
  if (!map || !capa) return;
  capa.clearLayers();
  marcadores.clear();
  const bounds = L.latLngBounds([]);

  const features = props.geojson?.type === 'FeatureCollection'
    ? (props.geojson.features || [])
    : [];

  features.forEach((feature, index) => {
    const coordenadas = coordenadasFeature(feature);
    if (!coordenadas) return;

    const propiedades = feature.properties || {};
    const idSede = propiedades.idSede;
    const esSeleccionada = String(idSede) === String(props.seleccionadaId);
    const esMasCercana = index === 0;
    const color = esSeleccionada
      ? '#d97706'
      : (esMasCercana ? '#16a34a' : '#2563eb');

    const marcador = L.circleMarker(coordenadas, {
      radius: esSeleccionada ? 10 : (esMasCercana ? 9 : 7),
      color: '#ffffff',
      weight: 2,
      fillColor: color,
      fillOpacity: 1
    })
      .bindTooltip(escaparHtml(etiquetaSede(feature, index)), { sticky: true })
      .on('click', () => emit('seleccionar', idSede))
      .addTo(capa);

    marcadores.set(String(idSede), { marcador, coordenadas });
    bounds.extend(coordenadas);
  });

  const coordenadasUsuario = coordenadasPunto(props.punto);
  if (coordenadasUsuario) {
    L.circleMarker(coordenadasUsuario, {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#1e293b',
      fillOpacity: 1
    })
      .bindTooltip('Tu ubicación', { sticky: true })
      .addTo(capa);
    bounds.extend(coordenadasUsuario);
  }

  if (ajustarVista) {
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
    } else {
      map.setView(CENTRO_DEFECTO, 12);
    }
  }
}

function enfocarSede(idSede) {
  const item = marcadores.get(String(idSede));
  if (!item || !map) return;
  map.setView(item.coordenadas, Math.max(map.getZoom(), 15), { animate: true });
  item.marcador.openTooltip();
}

defineExpose({ enfocarSede });

onMounted(() => {
  map = L.map(mapEl.value, { scrollWheelZoom: false }).setView(CENTRO_DEFECTO, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);
  capa = L.layerGroup().addTo(map);
  dibujar(true);

  setTimeout(() => map?.invalidateSize(), 0);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize());
    resizeObserver.observe(mapEl.value);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  marcadores.clear();
  if (map) {
    map.remove();
    map = null;
  }
  capa = null;
});

watch(
  () => [props.geojson, props.punto],
  () => dibujar(true),
  { deep: true }
);

watch(
  () => props.seleccionadaId,
  () => dibujar(false)
);
</script>

<style scoped>
.mapa-sedes {
  width: 100%;
  height: 360px;
  margin-top: 0.85rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
  z-index: 0;
}
</style>
