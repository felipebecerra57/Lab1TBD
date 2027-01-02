<template>
  <div class="agenda-container">
    <header class="encabezado">
      <h1>Agenda Veterinaria</h1>
      <button class="btn-secundario" @click="volver">Volver</button>
    </header>

    <!-- Aviso si viene desde una mascota -->
    <div v-if="$route.query.idMascota" class="aviso-mascota">
      🐾 Agendando cita médica para:
      <strong>{{ $route.query.nombreMascota || `Mascota #${$route.query.idMascota}` }}</strong>
    </div>

    <!-- Paso previo para tutores: elegir modalidad antes de consultar disponibilidad -->
    <section v-if="mostrarSelectorModalidad" class="card modalidad-card">
      <h2>¿Dónde quieres agendar la cita?</h2>
      <p class="ayuda">Selecciona la modalidad antes de consultar los bloques disponibles.</p>

      <div class="opciones-modalidad">
        <button type="button" class="opcion-modalidad" @click="seleccionarModalidad('SEDE')">
          <span class="opcion-icono">🏥</span>
          <strong>Cita en sede</strong>
          <span class="opcion-descripcion">Te atenderemos en la sede del veterinario seleccionado.</span>
        </button>

        <button type="button" class="opcion-modalidad" @click="seleccionarModalidad('DOMICILIO')">
          <span class="opcion-icono">🏠</span>
          <strong>Atención a domicilio</strong>
          <span class="opcion-descripcion">El veterinario visita la dirección registrada en tu perfil.</span>
        </button>
      </div>
    </section>

    <!-- Dirección registrada del tutor (solo modalidad domicilio) -->
    <section v-if="modalidad === 'DOMICILIO'" class="card direccion-card">
      <div class="filtro-header">
        <h2>Dirección registrada</h2>
        <button
            type="button"
            class="btn-secundario btn-cambiar-modalidad"
            @click="cambiarModalidad"
        >
          Cambiar modalidad
        </button>
      </div>
      <p v-if="cargandoDireccion || cargandoCobertura" class="mensaje ayuda">
        Cargando tu dirección y la cobertura de las sedes...
      </p>
      <template v-else>
        <p v-if="errorDireccion" class="mensaje error">{{ errorDireccion }}</p>
        <template v-else-if="ubicacionTutor">
          <p v-if="direccionTutorTexto" class="direccion-texto">{{ direccionTutorTexto }}</p>
          <p v-else class="mensaje error">
            No tienes una dirección registrada. Debes registrarla antes de agendar a domicilio.
          </p>
          <p v-if="!ubicacionTutor.ubicacion" class="mensaje error">
            No tienes una ubicación GPS registrada. Debes registrarla antes de agendar a domicilio.
          </p>
        </template>

        <p v-if="errorCobertura" class="mensaje error">{{ errorCobertura }}</p>
        <template v-else-if="ubicacionTutor?.ubicacion">
          <p v-if="sedesCoberturaDentro.length" class="cobertura-asociada">
            La cita a domicilio quedará asociada a la sede:
            <strong>{{ nombresSedes(sedesCoberturaDentro) }}</strong>.
          </p>
          <div v-else class="notificacion-fuera">
            <p>Estás fuera de nuestro rango de cobertura a domicilio :(, no se podrá agendar una cita a domicilio. Por favor, selecciona una cita en la sede de tu preferencia o actualiza tu dirección.</p>
            <div class="notificacion-acciones">
              <button type="button" class="btn-primario" @click="seleccionarModalidad('SEDE')">
                Seleccionar cita en sede
              </button>
              <button type="button" class="btn-secundario" title="Próximamente">
                Actualizar mi dirección
              </button>
            </div>
          </div>
          <MapaCobertura
              :coberturas="sedesCobertura"
              :punto="ubicacionTutor.ubicacion"
              :estado="estadoCoberturaTutor"
          />
        </template>
      </template>
    </section>

    <!-- Formulario de búsqueda (solo debe aparecer una vez) -->
    <section v-if="mostrarFiltros" class="card filtro-card">
      <div class="filtro-header">
        <h2>Consultar disponibilidad</h2>
        <button
            v-if="puedeReservar && modalidad === 'SEDE'"
            type="button"
            class="btn-secundario btn-cambiar-modalidad"
            @click="cambiarModalidad"
        >
          Cambiar modalidad
        </button>
      </div>
      <form @submit.prevent="consultarDisponibilidad" class="form-filtro">
        <div class="campo">
          <label for="veterinario">Veterinario *</label>
          <select id="veterinario" v-model="idVeterinario" required>
            <option disabled value="">Seleccione un profesional</option>
            <option
                v-for="vet in veterinariosFiltrados"
                :key="obtenerId(vet)"
                :value="obtenerId(vet)"
            >
              {{ obtenerTextoVet(vet) }}
            </option>
          </select>
        </div>

        <div class="campo">
          <label for="fecha">Fecha *</label>
          <input
              id="fecha"
              type="date"
              v-model="fecha"
              :min="fechaMinima"
              required
          />
        </div>

        <div class="acciones">
          <button type="submit" class="btn-primario" :disabled="cargando">
            {{ cargando ? 'Consultando...' : 'Buscar bloques libres' }}
          </button>
        </div>
      </form>
    </section>

    <!-- Estado de carga y mensajes -->
    <p v-if="cargando" class="mensaje ayuda">Consultando disponibilidad en la base de datos...</p>
    <p v-if="error" class="mensaje error">{{ error }}</p>

    <!-- ÚNICA sección de resultados -->
    <section v-if="consultado && !cargando" class="card resultados-card">
      <h3>Bloques disponibles para el {{ formatearFechaVisual(fecha) }}</h3>

      <div v-if="bloques.length === 0" class="mensaje ayuda">
        No hay turnos configurados ni bloques libres disponibles para esta fecha con el profesional seleccionado.
      </div>

      <div v-else class="grid-bloques">
        <p v-if="!puedeReservar" class="mensaje ayuda">
          Solo un tutor puede reservar una cita desde esta pantalla.
        </p>
        <div
            v-for="(bloque, index) in bloques"
            :key="index"
            class="bloque-item"
        >
          <div class="bloque-hora">
            <span class="icono-reloj">🕒</span>
            <strong>{{ formatearHora(bloque.horaInicio || bloque.inicio || bloque) }}</strong>
            <span v-if="bloque.horaTermino || bloque.fin">
              - {{ formatearHora(bloque.horaTermino || bloque.fin) }}
            </span>
          </div>

          <span class="sede-bloque">
            📍 {{ modalidad === 'DOMICILIO' ? 'Sede asociada' : 'Sede' }}:
            {{ nombreSede(idSedeDeBloque(bloque)) }}
          </span>

          <button
              v-if="puedeReservar"
              type="button"
              class="btn-reservar"
              :disabled="agendando"
              @click="confirmarYAgendar(bloque)"
          >
            {{ agendando ? 'Reservando...' : 'Reservar cita' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getVeterinarios, getBloquesLibres } from '../services/agendaService';
import { getUbicacionTutor, getSedes, getCoberturaSede } from '../services/ubicacionService';
import { estadoPuntoEnPoligono } from '../utils/geo.js';
import MapaCobertura from '../components/MapaCobertura.vue';
import { jwtDecode } from 'jwt-decode';
import { agendarCita } from '../services/agendaService';

const veterinarios = ref([]);
const idVeterinario = ref('');
const fecha = ref('');
const bloques = ref([]);
const modalidad = ref(null);
const ubicacionTutor = ref(null);
const sedesCobertura = ref([]);
const cargandoDireccion = ref(false);
const cargandoCobertura = ref(false);
const errorDireccion = ref('');
const errorCobertura = ref('');

const cargando = ref(false);
const consultado = ref(false);
const error = ref('');

const hoy = new Date();
const fechaMinima = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;

const route = useRoute();
const router = useRouter();

const agendando = ref(false);

function obtenerRolUsuario() {
  const token = localStorage.getItem('token');
  if (!token) return '';
  try {
    return jwtDecode(token).rol || '';
  } catch {
    return '';
  }
}

const rolUsuario = ref(obtenerRolUsuario());
const puedeReservar = computed(() => rolUsuario.value === 'TUTOR');
const mostrarSelectorModalidad = computed(() => puedeReservar.value && modalidad.value === null);
const direccionTutorTexto = computed(() => formatearDireccion(ubicacionTutor.value?.direccion));
const sedesCoberturaDentro = computed(() => evaluarCoberturaTutor('DENTRO'));
const estadoCoberturaTutor = computed(() => {
  if (!ubicacionTutor.value?.ubicacion) return 'SIN_UBICACION';
  if (sedesCoberturaDentro.value.length) return 'DENTRO';
  if (evaluarCoberturaTutor('BORDE').length) return 'BORDE';
  return 'FUERA';
});
const mostrarFiltros = computed(() => {
  if (!puedeReservar.value) return true;
  if (modalidad.value === 'SEDE') return true;
  if (modalidad.value !== 'DOMICILIO') return false;
  return (
    !cargandoDireccion.value &&
    !cargandoCobertura.value &&
    !errorDireccion.value &&
    !errorCobertura.value &&
    Boolean(ubicacionTutor.value?.ubicacion) &&
    Boolean(direccionTutorTexto.value) &&
    sedesCoberturaDentro.value.length > 0
  );
});

function evaluarCoberturaTutor(estadoBuscado) {
  const punto = ubicacionTutor.value?.ubicacion;
  if (!punto) return [];
  return sedesCobertura.value.filter(sede =>
    sede.area_cobertura &&
    estadoPuntoEnPoligono(punto, sede.area_cobertura) === estadoBuscado
  );
}

function nombresSedes(sedes) {
  return sedes.map(sede => sede.nombre || `Sede #${sede.idSede}`).join(', ');
}

function nombreSede(idSede) {
  const sede = sedesCobertura.value.find(item => Number(item.idSede) === Number(idSede));
  return sede?.nombre || `Sede #${idSede}`;
}

function idSedeDeBloque(bloque) {
  const vetSeleccionado = veterinarios.value.find(
    v => String(obtenerId(v)) === String(idVeterinario.value)
  );
  return bloque.idSede ?? bloque.idsede ?? route.query.sede
    ?? vetSeleccionado?.idsede ?? vetSeleccionado?.idSede ?? null;
}

function esSedeNoHabitual(bloque) {
  if (!puedeReservar.value || modalidad.value !== 'SEDE') return false;
  const idSede = Number(idSedeDeBloque(bloque));
  if (!idSede || !sedesCoberturaDentro.value.length) return false;
  return !sedesCoberturaDentro.value.some(sede => Number(sede.idSede) === idSede);
}

function crearPuntoSede(sede) {
  if (sede.ubicacionGeoJson?.type === 'Point') return sede.ubicacionGeoJson;
  if (sede.latitud === null || sede.latitud === undefined) return null;
  if (sede.longitud === null || sede.longitud === undefined) return null;
  const lat = Number(sede.latitud);
  const lng = Number(sede.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { type: 'Point', coordinates: [lng, lat] };
}

function formatearDireccion(direccion) {
  if (!direccion) return '';
  const calleNumero = [direccion.calle, direccion.numero]
    .filter(valor => valor !== null && valor !== undefined && String(valor).trim() !== '')
    .map(valor => String(valor).trim())
    .join(' ');
  const comuna = direccion.comuna ? String(direccion.comuna).trim() : '';
  return [calleNumero, comuna].filter(Boolean).join(', ');
}

async function cargarUbicacionTutor() {
  cargandoDireccion.value = true;
  errorDireccion.value = '';
  try {
    ubicacionTutor.value = await getUbicacionTutor();
  } catch (err) {
    ubicacionTutor.value = null;
    errorDireccion.value = err.response?.data?.error || 'No se pudo obtener tu dirección registrada.';
    console.error('Error al obtener la ubicación del tutor:', err);
  } finally {
    cargandoDireccion.value = false;
  }
}

async function cargarCoberturaSedes() {
  cargandoCobertura.value = true;
  errorCobertura.value = '';
  sedesCobertura.value = [];
  try {
    const sedes = await getSedes();
    const listaSedes = Array.isArray(sedes) ? sedes : (sedes.sedes || []);
    const coberturas = await Promise.all(listaSedes.map(async sede => {
      try {
        const data = await getCoberturaSede(sede.idSede);
        return {
          idSede: sede.idSede,
          nombre: sede.nombre,
          calle: sede.calle,
          numero: sede.numero,
          comuna: sede.comuna,
          ubicacion: crearPuntoSede(sede),
          area_cobertura: data.area_cobertura
        };
      } catch (err) {
        console.error(`Error al obtener cobertura de la sede ${sede.idSede}:`, err);
        return {
          idSede: sede.idSede,
          nombre: sede.nombre,
          calle: sede.calle,
          numero: sede.numero,
          comuna: sede.comuna,
          ubicacion: crearPuntoSede(sede),
          area_cobertura: null
        };
      }
    }));
    sedesCobertura.value = coberturas;
  } catch (err) {
    sedesCobertura.value = [];
    errorCobertura.value = err.response?.data?.error || 'No se pudo obtener la cobertura de las sedes.';
    console.error('Error al obtener las sedes para cobertura:', err);
  } finally {
    cargandoCobertura.value = false;
  }
}

async function seleccionarModalidad(nuevaModalidad) {
  modalidad.value = nuevaModalidad;
  error.value = '';
  if (nuevaModalidad === 'DOMICILIO') {
    await Promise.all([cargarUbicacionTutor(), cargarCoberturaSedes()]);
  } else if (!ubicacionTutor.value && !sedesCobertura.value.length && !cargandoCobertura.value) {
    await Promise.all([cargarUbicacionTutor(), cargarCoberturaSedes()]);
  }
}

function cambiarModalidad() {
  modalidad.value = null;
  idVeterinario.value = '';
  fecha.value = '';
  bloques.value = [];
  consultado.value = false;
  error.value = '';
  ubicacionTutor.value = null;
  sedesCobertura.value = [];
  errorDireccion.value = '';
  errorCobertura.value = '';
}

// Al cambiar veterinario o fecha se ocultan los bloques de la consulta anterior
watch([idVeterinario, fecha], () => {
  bloques.value = [];
  consultado.value = false;
  error.value = '';
});

function volver() {
  const token = localStorage.getItem('token');
  if (!token) {
    router.push('/login');
    return;
  }

  try {
    const payload = jwtDecode(token);
    if (payload.rol === 'ADMIN') {
      router.push('/admin/sedes');
    } else if (payload.rol === 'VET') {
      router.push('/vet/atencion');
    } else if (payload.rol === 'TUTOR') {
      router.push('/tutor/mascotas');
    } else {
      router.push('/login');
    }
  } catch {
    router.push('/admin/sedes');
  }
}

const veterinariosFiltrados = computed(() => {
  const idSedeUrl = route.query.sede;
  if (!idSedeUrl) {
    return veterinarios.value; // Si no hay sede en la URL, muestra todos
  }
  return veterinarios.value.filter(v => {
    const sedeVet = v.idsede ?? v.idSede;
    return String(sedeVet) === String(idSedeUrl);
  });
});

onMounted(async () => {
  const tareas = [getVeterinarios()];
  if (puedeReservar.value) {
    tareas.push(cargarUbicacionTutor(), cargarCoberturaSedes());
  }

  try {
    const [data] = await Promise.all(tareas);
    veterinarios.value = Array.isArray(data) ? data : (data.vets || data.data || []);
  } catch (err) {
    error.value = 'No se pudo cargar la lista de veterinarios.';
    console.error('Error al cargar veterinarios:', err);
  }
});

function obtenerId(vet) {
  return vet.idveterinario ?? vet.idVeterinario ?? vet.idusuario ?? vet.idUsuario ?? '';
}

function obtenerTextoVet(vet) {
  const nombre = vet.nombreemp || vet.nombreEmp || '';
  const apellido = vet.apellidoemp || vet.apellidoEmp || '';
  const especialidad = vet.especialidad ? ` (${vet.especialidad})` : '';

  if (nombre || apellido) {
    return `${nombre} ${apellido}${especialidad}`.trim();
  }
  return `Veterinario N° ${obtenerId(vet)}${especialidad}`;
}

async function consultarDisponibilidad() {
  if (!idVeterinario.value || !fecha.value) return;

  error.value = '';
  cargando.value = true;
  consultado.value = false;
  bloques.value = [];

  try {
    const idSedeFiltro = route.query.sede || undefined;
    const data = await getBloquesLibres(idVeterinario.value, fecha.value, idSedeFiltro);
    bloques.value = Array.isArray(data) ? data : (data.bloques || []);
    consultado.value = true;
  } catch (err) {
    error.value = err.response?.data?.error || 'Error al obtener los bloques disponibles.';
    console.error(err);
  } finally {
    cargando.value = false;
  }
}

function formatearHora(valor) {
  if (!valor) return '';
  if (typeof valor === 'string' && valor.includes('T')) {
    return new Date(valor).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  }
  if (typeof valor === 'string') {
    return valor.slice(0, 5);
  }
  return valor;
}

function formatearFechaVisual(f) {
  if (!f) return '';
  const [year, month, day] = f.split('-');
  return `${day}/${month}/${year}`;
}

async function confirmarYAgendar(bloque) {
  const idMascota = route.query.idMascota;
  if (!idMascota) {
    alert('Para reservar, selecciona primero una mascota desde tu perfil ("Mis Mascotas").');
    router.push('/tutor/mascotas');
    return;
  }

  const esDomicilio = modalidad.value === 'DOMICILIO';
  let direccionDomicilio = null;

  if (esDomicilio) {
    if (cargandoDireccion.value) {
      error.value = 'Espera mientras se carga tu dirección registrada.';
      return;
    }
    direccionDomicilio = direccionTutorTexto.value;
    if (!direccionDomicilio) {
      error.value = 'No tienes una dirección registrada. Debes registrarla antes de agendar a domicilio.';
      return;
    }
    if (!ubicacionTutor.value?.ubicacion) {
      error.value = 'No tienes una ubicación GPS registrada. Debes registrarla antes de agendar a domicilio.';
      return;
    }
  }

  // 1. Preferir la sede del bloque; si no viene, usar la del veterinario o de la URL
  const vetSeleccionado = veterinarios.value.find(
      v => String(obtenerId(v)) === String(idVeterinario.value)
  );

  const idSede = bloque.idSede ?? bloque.idsede ?? (route.query.sede || vetSeleccionado?.idsede || vetSeleccionado?.idSede);

  if (!idSede) {
    alert('No se pudo determinar la sede del veterinario para agendar la cita.');
    return;
  }

  const hora = formatearHora(bloque.horaInicio || bloque.inicio || bloque);
  const advertenciaSede = !esDomicilio && esSedeNoHabitual(bloque)
    ? `Esta cita se realizará en la ${nombreSede(idSede)}, tu sede habitual es ${nombresSedes(sedesCoberturaDentro.value)}, ¿deseas continuar?`
    : null;
  const mensajeConfirmacion = advertenciaSede || (
    esDomicilio
      ? `¿Deseas confirmar la cita a domicilio para el ${formatearFechaVisual(fecha.value)} a las ${hora} en ${direccionDomicilio}?`
      : `¿Deseas confirmar la cita para el ${formatearFechaVisual(fecha.value)} a las ${hora}?`
  );
  const confirmar = confirm(mensajeConfirmacion);
  if (!confirmar) return;

  agendando.value = true;
  error.value = '';

  try {
    // 2. Construir timestamp exacto (YYYY-MM-DD HH:mm:ss)
    const fechaHora = `${fecha.value} ${hora}:00`;

    // 3. Enviar la cita. En modalidad SEDE se mantiene el payload original.
    const datosCita = {
      fecha: fechaHora,
      idVeterinario: Number(idVeterinario.value),
      idMascota: Number(idMascota),
      idSede: Number(idSede)
    };
    if (esDomicilio) {
      datosCita.modalidad = 'DOMICILIO';
      datosCita.direccionDomicilio = direccionDomicilio;
    }

    await agendarCita(datosCita);

    alert('¡Cita agendada exitosamente!');
    router.push('/tutor/mascotas');
  } catch (err) {
    console.error('Error al agendar cita:', err);
    if (err.response?.status === 403) {
      error.value = 'No tienes permiso para agendar citas para esta mascota. Asegúrate de que sea una de tus mascotas registradas.';
    } else {
      error.value = err.response?.data?.error || 'No se pudo reservar la cita.';
    }
  } finally {
    agendando.value = false;
  }
}
</script>

<style scoped>
.agenda-container {
  max-width: 850px;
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

.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1.5rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.card h2, .card h3 {
  margin-top: 0;
  color: #334155;
  font-size: 1.2rem;
}

.form-filtro {
  display: flex;
  gap: 1rem;
  align-items: flex-end;
  flex-wrap: wrap;
}

.filtro-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}

.filtro-header h2 {
  margin: 0;
}

.btn-cambiar-modalidad {
  font-size: 0.85rem;
  padding: 6px 10px;
  white-space: nowrap;
}

.opciones-modalidad {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}

.opcion-modalidad {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  padding: 1.25rem;
  border: 2px solid #cbd5e1;
  border-radius: 8px;
  background-color: #f8fafc;
  color: #1e293b;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.opcion-modalidad:hover {
  border-color: #2c6e49;
  background-color: #f0fdf4;
}

.opcion-icono {
  font-size: 1.5rem;
}

.opcion-descripcion {
  font-size: 0.85rem;
  font-weight: 400;
  color: #64748b;
}

.direccion-card {
  border-left: 4px solid #0284c7;
  background-color: #f0f9ff;
}

.direccion-texto {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: #0c4a6e;
}

.cobertura-asociada {
  margin: 0.75rem 0 0;
  padding: 0.65rem 0.8rem;
  border: 1px solid #86efac;
  border-radius: 6px;
  background-color: #dcfce7;
  color: #166534;
}

.notificacion-fuera {
  margin-top: 0.75rem;
  padding: 0.9rem 1rem;
  border: 1px solid #fca5a5;
  border-radius: 6px;
  background-color: #fef2f2;
  color: #991b1b;
}

.notificacion-fuera p {
  margin: 0 0 0.75rem;
  font-weight: 600;
}

.notificacion-acciones {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.campo {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  flex: 1 1 200px;
}

.campo label {
  font-size: 0.9rem;
  font-weight: 600;
  color: #475569;
}

.campo input, .campo select {
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 0.95rem;
  box-sizing: border-box;
  width: 100%;
}

.acciones {
  display: flex;
  align-items: flex-end;
}

button {
  padding: 8px 16px;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
  border: none;
}

.btn-primario {
  background-color: #2c6e49;
  color: white;
}

.btn-primario:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secundario {
  background-color: #f1f5f9;
  color: #475569;
  border: 1px solid #cbd5e1;
}

.grid-bloques {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}

.bloque-item {
  border: 1px solid #bbf7d0;
  background-color: #f0fdf4;
  padding: 12px;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.sede-bloque {
  font-size: 0.78rem;
  color: #475569;
  text-align: center;
}

.bloque-hora {
  font-size: 1rem;
  color: #166534;
  display: flex;
  align-items: center;
  gap: 4px;
}

.etiqueta-libre {
  font-size: 0.75rem;
  background: #dcfce7;
  color: #15803d;
  padding: 2px 8px;
  border-radius: 10px;
  font-weight: bold;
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

.aviso-mascota {
  background-color: #e0f2fe;
  border-left: 4px solid #0284c7;
  color: #0369a1;
  padding: 10px 14px;
  border-radius: 4px;
  margin-bottom: 1rem;
}

.bloque-clickable {
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.bloque-clickable:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  border-color: #86efac;
}

.btn-reservar {
  margin-top: 6px;
  background-color: #166534;
  color: white;
  border: none;
  padding: 4px 10px;
  font-size: 0.8rem;
  border-radius: 4px;
  cursor: pointer;
}
</style>