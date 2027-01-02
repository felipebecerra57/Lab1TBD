<template>
  <div class="sedes-container">
    <header class="encabezado">
      <div>
        <h1>Sedes cercanas</h1>
        <p class="subtitulo">Encuentra la sede más cercana y revisa sus cupos disponibles.</p>
      </div>
    </header>

    <section class="card ubicacion-card">
      <div class="filtro-header">
        <h2>Tu ubicación</h2>
        <button
          type="button"
          class="btn-secundario"
          :disabled="cargandoUbicacion"
          @click="usarUbicacionActual"
        >
          {{ cargandoUbicacion ? 'Obteniendo...' : 'Usar mi ubicación actual' }}
        </button>
      </div>

      <p v-if="cargandoUbicacion" class="mensaje ayuda">Obteniendo tu ubicación...</p>
      <p v-if="mensajeUbicacion" class="mensaje" :class="tipoMensajeUbicacion">
        {{ mensajeUbicacion }}
      </p>

      <template v-if="!cargandoUbicacion && coordenadas">
        <template v-if="origenUbicacion === 'geolocalizacion'">
          <p class="ubicacion-texto">Usando tu ubicación actual del navegador.</p>
        </template>
        <template v-else>
          <p class="ubicacion-texto">Usando tu ubicación registrada.</p>
          <p v-if="direccionRegistradaTexto" class="direccion-texto">
            {{ direccionRegistradaTexto }}
          </p>
        </template>
      </template>
    </section>

    <section v-if="coordenadas" class="card mapa-card">
      <div class="filtro-header">
        <h2>Mapa de sedes</h2>
        <div class="campo campo-fecha">
          <label for="fecha-sedes">Fecha para cupos</label>
          <input
            id="fecha-sedes"
            type="date"
            v-model="fecha"
            :min="fechaMinima"
          />
        </div>
      </div>

      <p v-if="cargandoSedes" class="mensaje ayuda">Buscando sedes cercanas...</p>
      <p v-if="errorSedes" class="mensaje error">{{ errorSedes }}</p>

      <MapaSedesCercanas
        v-if="puntoUsuario"
        ref="mapaRef"
        :geojson="sedesGeoJson"
        :punto="puntoUsuario"
        :seleccionada-id="sedeSeleccionadaId"
        @seleccionar="seleccionarSedeDesdeMapa"
      />
    </section>

    <section
      v-if="coordenadas && !cargandoSedes && !errorSedes"
      class="card resultados-card"
    >
      <div class="filtro-header">
        <h3>Sedes ordenadas por cercanía</h3>
        <span class="conteo-sedes">{{ sedes.length }} sede(s)</span>
      </div>

      <p v-if="!sedes.length" class="mensaje ayuda">
        No se encontraron sedes con ubicación registrada para esta fecha.
      </p>

      <div v-else class="lista-sedes">
        <button
          v-for="(sede, index) in sedes"
          :key="sede.idSede"
          type="button"
          class="sede-item"
          :class="{
            seleccionada: String(sede.idSede) === String(sedeSeleccionadaId),
            cercana: index === 0
          }"
          @click="seleccionarSede(sede.idSede, true)"
        >
          <div class="sede-principal">
            <div class="sede-titulo">
              <span class="sede-ranking">{{ index + 1 }}</span>
              <h3>{{ sede.nombre || `Sede #${sede.idSede}` }}</h3>
              <span v-if="index === 0" class="etiqueta-cercana">Más cercana</span>
            </div>
            <span class="sede-distancia">{{ formatearDistancia(sede) }}</span>
          </div>

          <p class="sede-dato">📍 {{ formatearDireccionSede(sede) }}</p>
          <p v-if="sede.telefono" class="sede-dato">📞 {{ sede.telefono }}</p>
          <p class="sede-cupos" :class="{ 'sin-cupos': !tieneCupos(sede) }">
            <template v-if="tieneCupos(sede)">
              <strong>{{ cuposDeSede(sede) }}</strong> cupo(s) disponible(s)
              para el {{ formatearFechaVisual(fecha) }}
            </template>
            <template v-else>
              Sin cupos disponibles para el {{ formatearFechaVisual(fecha) }}
            </template>
          </p>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import MapaSedesCercanas from '../components/MapaSedesCercanas.vue';
import { getSedesCercanas, getUbicacionTutor } from '../services/ubicacionService';
import { obtenerCoordenadasPunto } from '../utils/geo.js';

function fechaLocalISO(fecha = new Date()) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

const fechaMinima = fechaLocalISO();
const fecha = ref(fechaMinima);

const ubicacionRegistrada = ref(null);
const coordenadas = ref(null);
const origenUbicacion = ref('');
const cargandoUbicacion = ref(false);
const mensajeUbicacion = ref('');
const tipoMensajeUbicacion = ref('aviso');

const sedesGeoJson = ref(null);
const cargandoSedes = ref(false);
const errorSedes = ref('');
const sedeSeleccionadaId = ref(null);
const mapaRef = ref(null);
let consultaActual = 0;

function extraerCoordenadas(punto) {
  const resultado = obtenerCoordenadasPunto(punto);
  if (!resultado) return null;
  const [lng, lat] = resultado.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

const puntoUsuario = computed(() => {
  if (!coordenadas.value) return null;
  return {
    type: 'Point',
    coordinates: [coordenadas.value.lng, coordenadas.value.lat]
  };
});

const direccionRegistradaTexto = computed(() => {
  const direccion = ubicacionRegistrada.value?.direccion;
  if (!direccion) return '';
  const calleNumero = [direccion.calle, direccion.numero]
    .filter(valor => valor !== null && valor !== undefined && String(valor).trim() !== '')
    .map(valor => String(valor).trim())
    .join(' ');
  const comuna = direccion.comuna ? String(direccion.comuna).trim() : '';
  return [calleNumero, comuna].filter(Boolean).join(', ');
});

const sedes = computed(() => {
  const features = sedesGeoJson.value?.features || [];
  return features.map(feature => ({
    ...(feature.properties || {}),
    feature
  }));
});

function formatearDistancia(sede) {
  const metros = Number(sede?.distanciaMetros);
  const km = Number(sede?.distanciaKm);
  if (Number.isFinite(metros) && metros < 1000) return `${Math.round(metros)} m`;
  if (Number.isFinite(km)) return `${km.toFixed(2)} km`;
  if (Number.isFinite(metros)) return `${(metros / 1000).toFixed(2)} km`;
  return '';
}

function formatearDireccionSede(sede) {
  const calleNumero = [sede.calle, sede.numero]
    .filter(valor => valor !== null && valor !== undefined && String(valor).trim() !== '')
    .map(valor => String(valor).trim())
    .join(' ');
  return [calleNumero, sede.comuna]
    .filter(valor => valor !== null && valor !== undefined && String(valor).trim() !== '')
    .join(', ') || 'Dirección no registrada';
}

function formatearFechaVisual(valor) {
  if (!valor) return '';
  const [year, month, day] = valor.split('-');
  return `${day}/${month}/${year}`;
}

function cuposDeSede(sede) {
  const cupos = Number(sede?.cuposDisponibles);
  if (Number.isFinite(cupos)) return cupos;
  const bloques = Number(sede?.cantidadBloques);
  return Number.isFinite(bloques) ? bloques : 0;
}

function tieneCupos(sede) {
  return cuposDeSede(sede) > 0;
}

async function cargarUbicacionRegistrada() {
  try {
    const data = await getUbicacionTutor();
    ubicacionRegistrada.value = data;
    return extraerCoordenadas(data?.ubicacion);
  } catch (err) {
    ubicacionRegistrada.value = null;
    console.error('Error al obtener la ubicación registrada:', err);
    return null;
  }
}

function obtenerUbicacionNavegador() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este navegador no permite obtener la ubicación.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          lat: posicion.coords.latitude,
          lng: posicion.coords.longitude
        });
      },
      (error) => {
        let mensaje = 'No se pudo obtener tu ubicación actual.';
        if (error.code === error.PERMISSION_DENIED) {
          mensaje = 'No se otorgó permiso para usar tu ubicación.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          mensaje = 'Tu ubicación actual no está disponible.';
        } else if (error.code === error.TIMEOUT) {
          mensaje = 'Se agotó el tiempo para obtener tu ubicación.';
        }
        reject(new Error(mensaje));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

async function cargarSedesCercanas() {
  if (!coordenadas.value) return;

  const consulta = ++consultaActual;
  cargandoSedes.value = true;
  errorSedes.value = '';
  sedesGeoJson.value = null;
  sedeSeleccionadaId.value = null;

  try {
    const data = await getSedesCercanas({
      lat: coordenadas.value.lat,
      lng: coordenadas.value.lng,
      fecha: fecha.value
    });
    if (consulta !== consultaActual) return;

    const features = Array.isArray(data?.features) ? [...data.features] : [];
    features.sort((a, b) => {
      const distanciaA = Number(a.properties?.distanciaMetros);
      const distanciaB = Number(b.properties?.distanciaMetros);
      const valorA = Number.isFinite(distanciaA) ? distanciaA : Infinity;
      const valorB = Number.isFinite(distanciaB) ? distanciaB : Infinity;
      if (valorA !== valorB) return valorA - valorB;
      return Number(a.properties?.idSede ?? 0) - Number(b.properties?.idSede ?? 0);
    });

    sedesGeoJson.value = { type: 'FeatureCollection', features };
    sedeSeleccionadaId.value = features[0]?.properties?.idSede ?? null;
  } catch (err) {
    if (consulta !== consultaActual) return;
    errorSedes.value = err.response?.data?.error || 'No se pudieron cargar las sedes cercanas.';
    console.error('Error al cargar sedes cercanas:', err);
  } finally {
    if (consulta === consultaActual) cargandoSedes.value = false;
  }
}

async function inicializarUbicacion() {
  cargandoUbicacion.value = true;
  mensajeUbicacion.value = '';

  try {
    const [resultadoRegistrada, resultadoGeolocalizacion] = await Promise.allSettled([
      cargarUbicacionRegistrada(),
      obtenerUbicacionNavegador()
    ]);

    const guardadas = resultadoRegistrada.status === 'fulfilled'
      ? resultadoRegistrada.value
      : null;

    if (resultadoGeolocalizacion.status === 'fulfilled') {
      coordenadas.value = resultadoGeolocalizacion.value;
      origenUbicacion.value = 'geolocalizacion';
    } else if (guardadas) {
      coordenadas.value = guardadas;
      origenUbicacion.value = 'registrada';
      tipoMensajeUbicacion.value = 'aviso';
      mensajeUbicacion.value = `${resultadoGeolocalizacion.reason?.message || 'No se pudo obtener tu ubicación actual.'} Se muestran resultados según tu ubicación registrada.`;
    } else {
      coordenadas.value = null;
      origenUbicacion.value = '';
      tipoMensajeUbicacion.value = 'error';
      mensajeUbicacion.value = `${resultadoGeolocalizacion.reason?.message || 'No se pudo obtener tu ubicación actual.'} Tampoco tienes una ubicación registrada.`;
    }
  } finally {
    cargandoUbicacion.value = false;
  }

  if (coordenadas.value) {
    await cargarSedesCercanas();
  }
}

async function usarUbicacionActual() {
  cargandoUbicacion.value = true;
  mensajeUbicacion.value = '';

  try {
    const nuevasCoordenadas = await obtenerUbicacionNavegador();
    coordenadas.value = nuevasCoordenadas;
    origenUbicacion.value = 'geolocalizacion';
    tipoMensajeUbicacion.value = 'ayuda';
    await cargarSedesCercanas();
  } catch (err) {
    const guardadas = extraerCoordenadas(ubicacionRegistrada.value?.ubicacion);
    if (!coordenadas.value && guardadas) {
      coordenadas.value = guardadas;
      origenUbicacion.value = 'registrada';
      await cargarSedesCercanas();
    }
    tipoMensajeUbicacion.value = 'aviso';
    mensajeUbicacion.value = `${err.message}${coordenadas.value ? ' Se mantiene la ubicación usada anteriormente.' : ''}`;
  } finally {
    cargandoUbicacion.value = false;
  }
}

function seleccionarSede(idSede, enfocar = false) {
  if (idSede === null || idSede === undefined) return;
  sedeSeleccionadaId.value = idSede;
  if (enfocar) {
    nextTick(() => mapaRef.value?.enfocarSede(idSede));
  }
}

function seleccionarSedeDesdeMapa(idSede) {
  seleccionarSede(idSede, false);
}

watch(fecha, () => {
  if (coordenadas.value) cargarSedesCercanas();
});

onMounted(() => {
  inicializarUbicacion();
});
</script>

<style scoped>
.sedes-container {
  max-width: 900px;
  margin: 2rem auto;
  padding: 0 1rem;
}

.encabezado {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.encabezado h1 {
  margin: 0;
  font-size: 1.6rem;
  color: #2c3e50;
}

.subtitulo {
  margin: 0.35rem 0 0;
  color: #64748b;
  font-size: 0.95rem;
}

.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.card h2,
.card h3 {
  margin-top: 0;
  color: #334155;
  font-size: 1.2rem;
}

.filtro-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
  flex-wrap: wrap;
}

.filtro-header h2,
.filtro-header h3 {
  margin: 0;
}

.ubicacion-card {
  border-left: 4px solid #0284c7;
  background-color: #f0f9ff;
}

.ubicacion-texto {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: #0c4a6e;
}

.direccion-texto {
  margin: 0.4rem 0 0;
  color: #334155;
}

.aviso {
  color: #92400e;
  background-color: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 6px;
  padding: 0.65rem 0.8rem;
}

.campo {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.campo label {
  font-size: 0.9rem;
  font-weight: 600;
  color: #475569;
}

.campo input {
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 0.95rem;
  box-sizing: border-box;
  width: 100%;
}

.campo-fecha {
  min-width: 190px;
}

button {
  padding: 8px 16px;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
  border: none;
}

.btn-secundario {
  background-color: #f1f5f9;
  color: #475569;
  border: 1px solid #cbd5e1;
}

.btn-secundario:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.conteo-sedes {
  font-size: 0.85rem;
  color: #64748b;
  font-weight: 600;
}

.lista-sedes {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.sede-item {
  display: block;
  width: 100%;
  text-align: left;
  background-color: #ffffff;
  color: #1e293b;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1rem 1.1rem;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.sede-item:hover {
  border-color: #86efac;
  background-color: #f8fafc;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.08);
}

.sede-item.cercana {
  border-left: 4px solid #16a34a;
}

.sede-item.seleccionada {
  border-color: #2c6e49;
  background-color: #f0fdf4;
  box-shadow: 0 0 0 1px #2c6e49;
}

.sede-principal {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.55rem;
}

.sede-titulo {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.sede-titulo h3 {
  margin: 0;
  color: #1e293b;
  font-size: 1.05rem;
}

.sede-ranking {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background-color: #e2e8f0;
  color: #475569;
  font-size: 0.8rem;
  font-weight: 700;
  flex-shrink: 0;
}

.sede-item.cercana .sede-ranking {
  background-color: #dcfce7;
  color: #166534;
}

.etiqueta-cercana {
  font-size: 0.72rem;
  background-color: #dcfce7;
  color: #166534;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: 700;
}

.sede-distancia {
  font-size: 0.85rem;
  font-weight: 700;
  color: #0369a1;
  white-space: nowrap;
}

.sede-dato {
  margin: 0.25rem 0;
  font-size: 0.9rem;
  color: #475569;
}

.sede-cupos {
  margin: 0.55rem 0 0;
  font-size: 0.9rem;
  color: #166534;
  font-weight: 600;
}

.sede-cupos.sin-cupos {
  color: #b91c1c;
}

.mensaje {
  margin: 1rem 0;
  font-size: 0.95rem;
}

.ayuda {
  color: #64748b;
}

.error {
  color: #b91c1c;
  font-weight: bold;
}

@media (max-width: 600px) {
  .sede-principal {
    flex-direction: column;
  }

  .campo-fecha {
    width: 100%;
  }
}
</style>
