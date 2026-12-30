<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '../services/api';
import VacunasPendientes from '../components/vacunasPendientes.vue';

import { useRouter } from 'vue-router';
import { getMisMascotas, getMisFichas, getVacunasPendientes, eliminarMascota } from '../services/mascotasService';
import MascotaCard from '../components/mascotaCard.vue';
import MascotaForm from '../components/mascotaFrom.vue';

const router = useRouter();


const mascotas = ref([]);
const fichas = ref([]);
const citas = ref([]);
const cargando = ref(true);
const error = ref('');
const mostrarForm = ref(false);
const mascotaEditando = ref(null);
const pendientes = ref([]);


const mascotasConFicha = computed(() =>
    mascotas.value.map(m => ({
      ...m,
      ficha: fichas.value.find(f => f.idMascota === m.idMascota) ?? null,
      pendientes: pendientes.value.filter(p => p.idMascota === m.idMascota),
      proximaCita: proximaCitaDeMascota(m.idMascota ?? m.idmascota)
    }))
);

async function cargarCitasTutor(listaMascotas) {
  if (!listaMascotas || !listaMascotas.length) {
    citas.value = [];
    return;
  }
  try {
    const promesas = listaMascotas.map(async (m) => {
      const id = m.idMascota ?? m.idmascota;
      try {
        // Verifica si tu ruta base en api.js ya incluye '/citas' o si es '/citas/mascota/${id}'
        const { data } = await api.get(`/citas/mascota/${id}`);
        console.log(`Citas recibidas para mascota ${id}:`, data);
        return Array.isArray(data) ? data : (data.citas || data.data || []);
      } catch (err) {
        console.error(`Error al cargar citas de mascota ${id}:`, err);
        return [];
      }
    });

    const resultados = await Promise.all(promesas);
    citas.value = resultados.flat();
    console.log('Todas las citas unificadas:', citas.value);
  } catch (err) {
    console.error('Error general cargando citas:', err);
    citas.value = [];
  }
}

async function cargar() {
  cargando.value = true;
  error.value = '';
  try {
    const [m, f, p] = await Promise.all([
      getMisMascotas(),
      getMisFichas(),
      getVacunasPendientes().catch(() => [])
    ]);
    mascotas.value = m;
    fichas.value = f;
    pendientes.value = p;

    // Ejecutar después de tener la lista de mascotas 'm':
    await cargarCitasTutor(m);

  } catch (e) {
    error.value = e.response?.data?.error ?? 'No se pudieron cargar tus mascotas';
  } finally {
    cargando.value = false;
  }
}
function proximaCitaDeMascota(idMascota) {
  if (!idMascota || !citas.value.length) return null;

  // Fecha local YYYY-MM-DD
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  const hoyStr = `${y}-${m}-${d}`;

  const citasMascota = citas.value.filter(c => {
    const idM = c.idMascota ?? c.idmascota;
    const fecha = c.fecha ? (c.fecha.includes('T') ? c.fecha.split('T')[0] : c.fecha.slice(0, 10)) : '';
    const estado = (c.estado || '').toLowerCase();

    return (
        Number(idM) === Number(idMascota) &&
        fecha >= hoyStr &&
        estado !== 'cancelada' &&
        estado !== 'atendida' &&
        estado !== 'realizada' &&
        estado !== 'completada'
    );
  });

  if (!citasMascota.length) return null;

  // Ordenar cronológicamente para obtener la más cercana
  return citasMascota.sort((a, b) => {
    const fechaA = (a.fecha?.includes('T') ? a.fecha.split('T')[0] : a.fecha?.slice(0, 10)) || '';
    const horaA = a.hora ? a.hora.slice(0, 5) : '00:00';

    const fechaB = (b.fecha?.includes('T') ? b.fecha.split('T')[0] : b.fecha?.slice(0, 10)) || '';
    const horaB = b.hora ? b.hora.slice(0, 5) : '00:00';

    return new Date(`${fechaA}T${horaA}`) - new Date(`${fechaB}T${horaB}`);
  })[0];
}

onMounted(cargar);

// se ejecuta cuando el formulario avisa "guardada" (crear o editar): cierra el form y recarga la lista
async function alGuardar() {
  mostrarForm.value = false;
  mascotaEditando.value = null;
  await cargar();
}

function abrirEdicion(mascota) {
  mostrarForm.value = false;
  mascotaEditando.value = mascota;
}

function cerrarForm() {
  mostrarForm.value = false;
  mascotaEditando.value = null;
}

async function alEliminar(mascota) {
  const id = mascota.idMascota ?? mascota.idmascota;
  if (!confirm(`¿Estás seguro de eliminar a ${mascota.nombre}? Esta acción no se puede deshacer.`)) return;
  try {
    await eliminarMascota(id);
    if ((mascotaEditando.value?.idMascota ?? mascotaEditando.value?.idmascota) === id) {
      mascotaEditando.value = null;
    }
    await cargar();
  } catch (err) {
    const msg = err.response?.data?.error || 'No se pudo eliminar la mascota.';
    error.value = msg;
    alert(msg);
  }
}

// Cancelar una cita propia (estado CANCELADA)
async function cancelarCita(idCita) {
  if (!confirm('¿Estás seguro de cancelar esta cita?')) return;
  try {
    await api.put(`/citas/${idCita}`, { estado: 'CANCELADA' });
    await cargar(); // recarga mascotas y citas
  } catch (err) {
    const msg = err.response?.data?.error || 'No se pudo cancelar la cita.';
    error.value = msg;
    alert(msg);
  }
}

// Obtiene el nombre de la mascota a partir de su id, usando la lista cargada del tutor
const nombreMascotaDeCita = (idMascota) => {
  const m = mascotas.value.find(
    mascota => Number(mascota.idMascota ?? mascota.idmascota) === Number(idMascota)
  );
  return m ? m.nombre : `Mascota #${idMascota}`;
};

// Citas próximas (programadas y con fecha futura) para mostrar en sección propia
const citasProximas = computed(() => {
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  const hoyStr = `${y}-${m}-${d}`;
  return citas.value.filter(c => {
    const fecha = c.fecha ? (c.fecha.includes('T') ? c.fecha.split('T')[0] : c.fecha.slice(0, 10)) : '';
    const estado = (c.estado || '').toLowerCase();
    return fecha >= hoyStr && estado === 'programada';
  });
});

function cerrarSesion() {
  localStorage.removeItem('token');
  router.push('/login');
}
</script>

<template>
  <section class="mis-mascotas">
    <div class="encabezado">
      <h1>Mis mascotas</h1>
      <div class="acciones-encabezado">
        <button class="btn-agenda" @click="router.push('/agenda')">
          📅 Ver disponibilidad / Agenda
        </button>
        <button v-if="!mostrarForm && !mascotaEditando" @click="mostrarForm = true">
          + Registrar mascota
        </button>
        <button class="btn-salir" @click="cerrarSesion">
          Cerrar sesión
        </button>
      </div>
    </div>

    <MascotaForm
        v-if="mostrarForm || mascotaEditando"
        :key="mascotaEditando ? (mascotaEditando.idMascota ?? mascotaEditando.idmascota) : 'nueva'"
        :mascota="mascotaEditando"
        @guardada="alGuardar"
        @cancelar="cerrarForm"
    />

    <VacunasPendientes :pendientes="pendientes" />

    <!-- Sección de citas próximas del tutor -->
    <section v-if="citasProximas.length" class="mis-citas">
      <h2>Mis citas próximas</h2>
      <table class="tabla-citas">
        <thead>
          <tr>
            <th>Mascota</th>
            <th>Fecha</th>
            <th>Hora</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in citasProximas" :key="c.idCita">
            <td>{{ nombreMascotaDeCita(c.idMascota) }}</td>
            <td>{{ c.fecha ? (c.fecha.includes('T') ? c.fecha.split('T')[0] : c.fecha.slice(0,10)) : '-' }}</td>
            <td>{{ c.hora ? c.hora.slice(0,5) : '-' }}</td>
            <td><span class="estado programada">{{ c.estado }}</span></td>
            <td>
              <button class="btn-cancelar" @click="cancelarCita(c.idCita)">Cancelar cita</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="mascotasConFicha.length === 0">Aún no tienes mascotas registradas.</p>

    <div v-else class="grid">
      <MascotaCard
          v-for="m in mascotasConFicha"
          :key="m.idMascota"
          :mascota="m"
          :citas="citas"
          @editar="abrirEdicion"
          @eliminar="alEliminar"
      />
    </div>
  </section>
</template>

<style scoped>
.mis-mascotas { max-width: 960px; margin: 2rem auto; padding: 0 1rem; }
.encabezado { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem; }
.error { color: #b00020; }
button {
  padding: 8px 14px;
  cursor: pointer;
  border-radius: 4px;
  border: 1px solid #ccc;
  font-weight: 500;
}

.btn-agenda {
  background-color: #2c6e49;
  color: white;
  border: none;
}

.btn-agenda:hover {
  background-color: #225638;
}

.btn-salir {
  background-color: #f1f5f9;
  color: #475569;
}

/* Mis citas próximas - estilo panel verde similar a vacunas pendientes */
.mis-citas {
  border: 1px solid #bbf7d0;
  background: #f0fdf4;
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 2rem; /* espaciado hacia el grid de mascotas */
}
.mis-citas h2 {
  margin: 0 0 0.8rem 0;
  font-size: 1.1rem;
  color: #166534;
}
.tabla-citas {
  width: 100%;
  border-collapse: collapse;
  margin-top: 0.5rem;
}
.tabla-citas th, .tabla-citas td {
  border: 1px solid #bbf7d0;
  padding: 8px 10px;
  text-align: left;
  font-size: 0.9rem;
}
.tabla-citas th {
  background-color: #dcfce7;
  color: #166534;
  font-weight: 600;
}
.estado.programada {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 10px;
  background: #bbf7d0;
  color: #166534;
  font-size: 0.8rem;
  font-weight: 600;
}
.btn-cancelar {
  background-color: #2c6e49;
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.85rem;
}
.btn-cancelar:hover {
  background-color: #225638;
}
</style>