<template>
  <div ref="mapEl" class="mapa-cobertura"></div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { estadoPuntoEnPoligono } from '../utils/geo.js';

const props = defineProps({
  coberturas: { type: Array, default: () => [] },
  punto: { type: Object, default: null },
  estado: { type: String, default: 'SIN_UBICACION' }
});

const mapEl = ref(null);
const CENTRO_DEFECTO = [-33.4489, -70.6693];

let map = null;
let capa = null;
let resizeObserver = null;

function coordenadasPunto(punto) {
  if (!punto) return null;
  if (punto.type === 'Point' && Array.isArray(punto.coordinates) && punto.coordinates.length >= 2) {
    const lng = Number(punto.coordinates[0]);
    const lat = Number(punto.coordinates[1]);
    return Number.isFinite(lng) && Number.isFinite(lat) ? [lat, lng] : null;
  }
  return null;
}

function textoEstado(estado) {
  if (estado === 'DENTRO') return 'dentro de cobertura';
  if (estado === 'BORDE') return 'en el borde de cobertura';
  return 'fuera de cobertura';
}

function colorEstado(estado) {
  if (estado === 'DENTRO') return '#16a34a';
  if (estado === 'BORDE') return '#d97706';
  return '#dc2626';
}

function dibujar() {
  if (!map || !capa) return;
  capa.clearLayers();
  const bounds = L.latLngBounds([]);

  for (const sede of props.coberturas) {
    const nombre = sede.nombre || `Sede #${sede.idSede}`;
    const geometria = sede.area_cobertura;

    if (geometria && geometria.type === 'Polygon') {
      const estadoSede = props.punto
        ? estadoPuntoEnPoligono(props.punto, geometria)
        : 'FUERA';
      const color = estadoSede === 'DENTRO'
        ? '#16a34a'
        : (estadoSede === 'BORDE' ? '#d97706' : '#64748b');

      const capaPoligono = L.geoJSON(geometria, {
        style: {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: estadoSede === 'DENTRO' ? 0.25 : 0.1
        }
      });

      capaPoligono.bindTooltip(`${nombre}: ${textoEstado(estadoSede)}`, { sticky: true });
      capaPoligono.addTo(capa);

      const boundsSede = capaPoligono.getBounds();
      if (boundsSede.isValid()) bounds.extend(boundsSede);
    }

    const coordenadasSede = coordenadasPunto(sede.ubicacion);
    if (coordenadasSede) {
      const direccion = [sede.calle, sede.numero, sede.comuna]
        .filter(valor => valor !== null && valor !== undefined && String(valor).trim() !== '')
        .join(' ');
      const etiqueta = direccion ? `${nombre} — ${direccion}` : nombre;

      L.circleMarker(coordenadasSede, {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: '#2563eb',
        fillOpacity: 1
      })
        .bindTooltip(`🏥 ${etiqueta}`, { sticky: true })
        .addTo(capa);
      bounds.extend(coordenadasSede);
    }
  }

  const coordenadas = coordenadasPunto(props.punto);
  if (coordenadas) {
    const color = colorEstado(props.estado);
    L.circleMarker(coordenadas, {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: color,
      fillOpacity: 1
    })
      .bindTooltip(`Tu ubicación: ${textoEstado(props.estado)}`, { sticky: true })
      .addTo(capa);
    bounds.extend(coordenadas);
  }

  if (bounds.isValid()) {
    map.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
  } else {
    map.setView(CENTRO_DEFECTO, 12);
  }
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
  resizeObserver = null;
  if (map) {
    map.remove();
    map = null;
  }
  capa = null;
});

watch(
  () => [props.coberturas, props.punto, props.estado],
  dibujar,
  { deep: true }
);
</script>

<style scoped>
.mapa-cobertura {
  width: 100%;
  height: 320px;
  margin-top: 0.85rem;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
  z-index: 0;
}
</style>
