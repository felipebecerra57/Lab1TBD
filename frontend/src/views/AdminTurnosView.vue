<!-- views/AdminTurnosView.vue -->
<template>
  <div class="admin-container">
    <h2>Gestión de Turnos</h2>

    <!-- Filtros -->
    <div class="card filtro-card">
      <h3>Filtros</h3>
      <form @submit.prevent="cargarTurnos" class="form-filtro">
        <div class="campo">
          <label for="idVeterinario">Veterinario</label>
          <select id="idVeterinario" v-model="filtros.idVeterinario">
            <option value="">Todos</option>
            <option v-for="vet in veterinarios" :key="vet.id" :value="vet.id">
              {{ vet.nombre }}
            </option>
          </select>
        </div>
        <div class="campo">
          <label for="idSede">Sede</label>
          <select id="idSede" v-model="filtros.idSede">
            <option value="">Todas</option>
            <option v-for="sede in sedes" :key="sede.idSede" :value="sede.idSede">
              {{ sede.nombre }}
            </option>
          </select>
        </div>
        <div class="campo">
          <label for="diaSemana">Día de la semana</label>
          <select id="diaSemana" v-model="filtros.diaSemana">
            <option value="">Todos</option>
            <option value="1">Lunes</option>
            <option value="2">Martes</option>
            <option value="3">Miércoles</option>
            <option value="4">Jueves</option>
            <option value="5">Viernes</option>
            <option value="6">Sábado</option>
            <option value="7">Domingo</option>
          </select>
        </div>
        <div class="acciones">
          <button type="submit" class="btn-primario">Buscar</button>
          <button type="button" class="btn-secundario" @click="limpiarFiltros">Limpiar</button>
        </div>
      </form>
    </div>

    <!-- Mensajes -->
    <p v-if="mensaje" :class="{ 'exito': !esError, 'error': esError }">{{ mensaje }}</p>

    <!-- Estado de carga -->
    <p v-if="cargando" class="ayuda">Cargando turnos...</p>

    <!-- Tabla de turnos -->
    <div v-if="!cargando" class="tabla-wrapper">
      <table v-if="turnos.length > 0" class="tabla-turnos">
        <thead>
          <tr>
            <th>ID</th>
            <th>Veterinario</th>
            <th>Sede</th>
            <th>Día</th>
            <th>Hora inicio</th>
            <th>Hora término</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="turno in turnos" :key="turno.idTurno">
            <td>{{ turno.idTurno }}</td>
            <td>{{ turno.nombreVeterinario && turno.apellidoVeterinario ? turno.nombreVeterinario + ' ' + turno.apellidoVeterinario : 'Vet #' + turno.idVeterinario }}</td>
            <td>{{ turno.nombreSede || `Sede #${turno.idSede}` }}</td>
            <td>{{ nombreDiaSemana(turno.diaSemana) }}</td>
            <td>{{ formatearHora(turno.horaInicio) }}</td>
            <td>{{ formatearHora(turno.horaTermino) }}</td>
            <td>
              <button class="btn-editar" @click="abrirEdicion(turno)">Editar</button>
              <button class="btn-eliminar" @click="eliminarTurno(turno.idTurno)">Eliminar</button>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="turnos.length === 0" class="vacio">
        <p>No se encontraron turnos con los filtros seleccionados.</p>
      </div>

      <!-- Paginación -->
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

    <!-- Formulario crear / editar (siempre visible) -->
    <div class="card form-card">
      <h3>{{ editandoId ? 'Editar turno' : 'Crear nuevo turno' }}</h3>
      <form @submit.prevent="guardarTurno" class="form-turno">
        <div class="campo">
          <label for="formIdVeterinario">Veterinario *</label>
          <select id="formIdVeterinario" v-model="form.idVeterinario" required>
            <option value="">Seleccione un veterinario</option>
            <option v-for="vet in veterinarios" :key="vet.id" :value="vet.id">
              {{ vet.nombre }}
            </option>
          </select>
        </div>
        <div class="campo">
          <label for="formIdSede">Sede *</label>
          <select id="formIdSede" v-model="form.idSede" required>
            <option value="">Seleccione una sede</option>
            <option v-for="sede in sedes" :key="sede.idSede" :value="sede.idSede">
              {{ sede.nombre }}
            </option>
          </select>
        </div>
        <div class="campo">
          <label for="formDiaSemana">Día de la semana *</label>
          <select id="formDiaSemana" v-model="form.diaSemana" required>
            <option value="">Seleccione un día</option>
            <option value="1">Lunes</option>
            <option value="2">Martes</option>
            <option value="3">Miércoles</option>
            <option value="4">Jueves</option>
            <option value="5">Viernes</option>
            <option value="6">Sábado</option>
            <option value="7">Domingo</option>
          </select>
        </div>
        <div class="campo">
          <label for="formHoraInicio">Hora inicio *</label>
          <input id="formHoraInicio" type="time" v-model="form.horaInicio" required />
        </div>
        <div class="campo">
          <label for="formHoraTermino">Hora término *</label>
          <input id="formHoraTermino" type="time" v-model="form.horaTermino" required />
        </div>
        <div class="botones-form">
          <button type="submit" class="btn-guardar">{{ editandoId ? 'Actualizar' : 'Guardar' }}</button>
          <button type="button" class="btn-cancelar" v-if="editandoId" @click="cancelarEdicion">Cancelar</button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import {
  getTurnos,
  getTurnoPorId,
  crearTurno,
  actualizarTurno,
  eliminarTurno as eliminarTurnoApi
} from '../services/turnosService';
import api from '../services/api';

const turnos = ref([]);
const veterinarios = ref([]);
const sedes = ref([]);
const cargando = ref(false);
const mensaje = ref('');
const esError = ref(false);

// Paginación
const pagina = ref(1);
const limit = ref(10);
const total = ref(0);
const totalPages = ref(0);

// Filtros
const filtros = ref({
  idVeterinario: '',
  idSede: '',
  diaSemana: ''
});

// Formulario
const editandoId = ref(null);
const form = ref({
  idVeterinario: '',
  idSede: '',
  diaSemana: '',
  horaInicio: '',
  horaTermino: ''
});

const DIAS_SEMANA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const nombreDiaSemana = (d) => DIAS_SEMANA[Number(d)] || '';

const formatearHora = (hora) => {
  if (!hora) return '';
  return hora.toString().slice(0, 5);
};

const cargarVeterinarios = async () => {
  try {
    const { data } = await api.get('/usuarios/veterinarios');
    const lista = Array.isArray(data) ? data : (data.veterinarios || data.data || []);
    veterinarios.value = lista.map(v => ({
      id: v.idusuario ?? v.idUsuario ?? v.idveterinario ?? v.idVeterinario ?? v.id,
      nombre: (v.nombreemp || v.nombreEmp || v.nombre || '') + ' ' + (v.apellidoemp || v.apellidoEmp || v.apellido || '')
    })).filter(v => v.id && v.nombre.trim());
  } catch (e) {
    console.error('Error al cargar veterinarios:', e);
    veterinarios.value = [];
    mostrarMensaje('No se pudo cargar la lista de veterinarios', true);
  }
};

const cargarSedes = async () => {
  try {
    const { data } = await api.get('/sedes');
    sedes.value = Array.isArray(data) ? data : (data.sedes || data.data || []);
  } catch (e) {
    console.error('Error al cargar sedes:', e);
    sedes.value = [];
  }
};

const cargarTurnos = async () => {
  cargando.value = true;
  mensaje.value = '';
  try {
    const params = {
      page: pagina.value,
      limit: limit.value,
      idVeterinario: filtros.value.idVeterinario || undefined,
      idSede: filtros.value.idSede || undefined,
      diaSemana: filtros.value.diaSemana || undefined
    };
    const data = await getTurnos(params);
    turnos.value = Array.isArray(data.turnos) ? data.turnos : (Array.isArray(data) ? data : []);
    total.value = data.total || 0;
    totalPages.value = data.totalPages || 0;
    pagina.value = data.page || 1;
  } catch (e) {
    turnos.value = [];
    total.value = 0;
    totalPages.value = 0;
    mostrarMensaje(e.response?.data?.error || 'Error al cargar los turnos', true);
  } finally {
    cargando.value = false;
  }
};

const limpiarFiltros = () => {
  filtros.value = { idVeterinario: '', idSede: '', diaSemana: '' };
  pagina.value = 1;
  cargarTurnos();
};

const cambiarPagina = (nuevaPagina) => {
  if (nuevaPagina < 1 || nuevaPagina > totalPages.value) return;
  pagina.value = nuevaPagina;
  cargarTurnos();
};

const abrirEdicion = async (turno) => {
  editandoId.value = turno.idTurno;
  form.value = {
    idVeterinario: turno.idVeterinario,
    idSede: turno.idSede,
    diaSemana: turno.diaSemana,
    horaInicio: formatearHora(turno.horaInicio),
    horaTermino: formatearHora(turno.horaTermino)
  };
};

const cancelarEdicion = () => {
  editandoId.value = null;
  form.value = { idVeterinario: '', idSede: '', diaSemana: '', horaInicio: '', horaTermino: '' };
};

const guardarTurno = async () => {
  mensaje.value = '';
  const payload = {
    idVeterinario: Number(form.value.idVeterinario),
    idSede: Number(form.value.idSede),
    diaSemana: Number(form.value.diaSemana),
    horaInicio: form.value.horaInicio,
    horaTermino: form.value.horaTermino
  };

  try {
    if (editandoId.value) {
      await actualizarTurno(editandoId.value, payload);
      mostrarMensaje('Turno actualizado correctamente', false);
    } else {
      await crearTurno(payload);
      mostrarMensaje('Turno creado correctamente', false);
    }
    cancelarEdicion();
    await cargarTurnos();
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al guardar el turno', true);
  }
};

const eliminarTurno = async (id) => {
  if (!confirm('¿Estás seguro de eliminar este turno?')) return;
  try {
    await eliminarTurnoApi(id);
    mostrarMensaje('Turno eliminado correctamente', false);
    await cargarTurnos();
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al eliminar el turno', true);
  }
};

const mostrarMensaje = (texto, errorStatus) => {
  mensaje.value = texto;
  esError.value = errorStatus;
  setTimeout(() => { mensaje.value = ''; }, 3000);
};

onMounted(async () => {
  await cargarVeterinarios();
  await cargarSedes();
  await cargarTurnos();
});
</script>

<style scoped>
.admin-container { max-width: 1000px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background-color: #f9f9f9; }
.card h2, .card h3 { margin-top: 0; color: #333; }
.form-filtro { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.form-turno { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.campo { display: flex; flex-direction: column; min-width: 150px; flex: 1; }
.campo label { font-size: 0.9rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.campo input, .campo select { padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
.acciones, .botones-form { display: flex; gap: 10px; margin-top: 4px; }
button { padding: 8px 14px; cursor: pointer; border: none; border-radius: 4px; font-weight: bold; }
.btn-primario { background-color: #2c6e49; color: white; }
.btn-secundario { background-color: #9e9e9e; color: white; }
.btn-guardar { background-color: #4CAF50; color: white; }
.btn-cancelar { background-color: #9e9e9e; color: white; }
.btn-editar { background-color: #2196F3; color: white; margin-right: 5px; padding: 5px 10px; }
.btn-eliminar { background-color: #f44336; color: white; padding: 5px 10px; }
.btn-pagina { background-color: #2c6e49; color: white; margin: 0 5px; }
.btn-pagina:disabled { background-color: #ccc; cursor: not-allowed; }
.paginacion { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.acciones-encabezado { margin-bottom: 15px; }
.tabla-wrapper { overflow-x: auto; }
.tabla-turnos { width: 100%; border-collapse: collapse; margin-top: 10px; }
.tabla-turnos th, .tabla-turnos td { border: 1px solid #ddd; padding: 10px; text-align: left; }
.tabla-turnos th { background-color: #f2f2f2; }
.vacio { text-align: center; color: #666; margin-top: 20px; padding: 20px; }
.vacio button { margin-top: 10px; }
.ayuda { color: #666; font-size: 13px; }
.exito { color: green; margin-top: 10px; font-weight: bold; }
.error { color: red; margin-top: 10px; font-weight: bold; }
</style>
