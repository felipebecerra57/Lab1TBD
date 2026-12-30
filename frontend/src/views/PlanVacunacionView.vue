<!-- views/PlanVacunacionView.vue -->
<template>
  <div class="vacunacion-form">
    <h2>Registrar y Aplicar Plan de Vacunación</h2>

    <form @submit.prevent="aplicarPlan" class="form-container">

      <div class="form-group">
        <label>Mascota:</label>
        <select v-model.number="form.idMascota" required>
          <option disabled value="">Seleccione una mascota</option>
          <option v-for="m in mascotas" :key="idDe(m)" :value="idDe(m)">
            {{ m.nombre }} — {{ m.especie }} (Tutor: {{ m.emailTutor || '—' }})
          </option>
        </select>
      </div>

      <div v-if="mascotaSeleccionada" class="ficha-mascota">
        <h3>Ficha de {{ mascotaSeleccionada.nombre }}</h3>
        <p>
          <strong>Especie:</strong> {{ mascotaSeleccionada.especie }}
          <span v-if="edad !== null"> · <strong>Edad aprox.:</strong> {{ edad }} años</span>
        </p>
        <p>
          <strong>Peso:</strong> {{ mascotaSeleccionada.peso ? `${mascotaSeleccionada.peso} kg` : '—' }}
          · <strong>Tutor:</strong> {{ mascotaSeleccionada.emailTutor || '—' }}
        </p>
        <div class="historial">
          <strong>Vacunas aplicadas:</strong>
          <p v-if="!historial.length" class="ayuda">Sin vacunas aplicadas.</p>
          <ul v-else>
            <li v-for="h in historial" :key="`${h.idVacuna}-${h.numeroDosis}`">
              {{ h.vacuna }} — dosis {{ h.numeroDosis }} ({{ h.fechaAplicacion || 'pendiente' }})
              <span v-if="h.fechaProximaDosis"> · próxima: {{ h.fechaProximaDosis }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div class="form-group">
        <label>Seleccionar Vacuna:</label>
        <select v-model.number="form.idVacuna" required :disabled="!form.idMascota || cargandoVacunas">
          <option disabled value="">
            {{ cargandoVacunas ? 'Cargando vacunas...' : 'Seleccione una vacuna' }}
          </option>
          <option v-for="vacuna in vacunasDisponibles" :key="vacuna.idVacuna" :value="vacuna.idVacuna">
            {{ vacuna.nombreV }} ({{ vacuna.totalDosis }} dosis<span v-if="vacuna.totalDosis > 1">, cada {{ vacuna.intervaloDias }} días</span>)
          </option>
        </select>
        <p v-if="form.idMascota && !cargandoVacunas && !vacunasDisponibles.length" class="ayuda">
          No hay vacunas disponibles para la especie de esta mascota o ya tienen un plan iniciado.
        </p>
      </div>

      <div v-if="vacunaSeleccionada" class="resumen-plan">
        <h3>Resumen del plan: {{ vacunaSeleccionada.nombreV }}</h3>
        <p>
          Total de dosis: {{ vacunaSeleccionada.totalDosis }}
          <span v-if="vacunaSeleccionada.totalDosis > 1"> · Intervalo: {{ vacunaSeleccionada.intervaloDias }} días</span>
        </p>
        <ul v-if="fechasPlan.length">
          <li v-for="(fecha, i) in fechasPlan" :key="i">
            Dosis {{ i + 1 }}: {{ fecha }}
          </li>
        </ul>
      </div>

      <div class="form-group">
        <label>Sede de Atención:</label>
        <select v-model.number="form.idSede" required>
          <option disabled value="">Seleccione una sede</option>
          <option v-for="sede in sedes" :key="sede.idSede" :value="sede.idSede">
            {{ sede.nombre }}
          </option>
        </select>
      </div>

      <div class="form-group" v-if="rolUsuario === 'ADMIN'">
        <label>Veterinario a cargo:</label>
        <select v-model.number="form.idVeterinario" required>
          <option disabled value="">Seleccione un veterinario</option>
          <option v-for="v in veterinarios" :key="v.idUsuario" :value="v.idUsuario">
            {{ v.nombreEmp }} {{ v.apellidoEmp }}
          </option>
        </select>
      </div>

      <div class="form-group">
        <label>Fecha de Aplicación (1ra Dosis):</label>
        <input type="date" v-model="form.fechaInicio" :min="fechaMin" required>
      </div>

      <div class="form-group">
        <label>Modalidad:</label>
        <select v-model="form.modalidad">
          <option value="SEDE">En Sede</option>
          <option value="DOMICILIO">A Domicilio</option>
        </select>
      </div>

      <div class="form-group" v-if="form.modalidad === 'DOMICILIO'">
        <label>Dirección (Domicilio):</label>
        <input type="text" v-model="form.direccionDomicilio" required placeholder="Ej: Av. Principal 123">
      </div>

      <button type="submit" class="btn-submit" :disabled="loading || cargandoVacunas || !form.idMascota">
        {{ loading ? 'Generando Plan...' : 'Aplicar Plan y Agendar Refuerzos' }}
      </button>
    </form>

    <p v-if="mensaje" class="mensaje-exito">{{ mensaje }}</p>
    <p v-if="errorMsg" class="mensaje-error">{{ errorMsg }}</p>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '../services/api';

const route = useRoute();

const vacunasDisponibles = ref([]);
const historial = ref([]);
const mascotas = ref([]);
const sedes = ref([]);
const veterinarios = ref([]);
const loading = ref(false);
const cargandoVacunas = ref(false);
const mensaje = ref('');
const errorMsg = ref('');
const rolUsuario = ref(localStorage.getItem('rol'));

function fechaLocalISO(fecha = new Date()) {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const fechaMin = fechaLocalISO();

const form = reactive({
  idMascota: '',
  idVacuna: '',
  idSede: '',
  idVeterinario: rolUsuario.value === 'VET' ? Number(localStorage.getItem('usuarioId')) || '' : '',
  fechaInicio: fechaMin,
  modalidad: 'SEDE',
  direccionDomicilio: ''
});

const idDe = (m) => m.idMascota ?? m.idmascota;

const mascotaSeleccionada = computed(() =>
  mascotas.value.find(m => Number(idDe(m)) === Number(form.idMascota)) ?? null
);

const edad = computed(() =>
  mascotaSeleccionada.value?.anioNacimiento
    ? new Date().getFullYear() - mascotaSeleccionada.value.anioNacimiento
    : null
);

const vacunaSeleccionada = computed(() =>
  vacunasDisponibles.value.find(v => Number(v.idVacuna) === Number(form.idVacuna)) ?? null
);

const fechasPlan = computed(() => {
  const v = vacunaSeleccionada.value;
  if (!v || !form.fechaInicio) return [];
  const base = new Date(`${form.fechaInicio}T00:00:00`);
  if (isNaN(base)) return [];
  const fechas = [];
  for (let i = 0; i < v.totalDosis; i++) {
    if (i > 0 && !v.intervaloDias) break;
    const fecha = new Date(base);
    fecha.setDate(base.getDate() + i * (v.intervaloDias || 0));
    fechas.push(fecha.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  }
  return fechas;
});

let consultaActual = 0;

async function cargarDetalleMascota(id) {
  const consulta = ++consultaActual;
  vacunasDisponibles.value = [];
  historial.value = [];
  form.idVacuna = '';
  if (!id) return;

  cargandoVacunas.value = true;
  try {
    const [resVacunas, resHistorial] = await Promise.all([
      api.get(`/mascotas/${id}/vacunas-disponibles`),
      api.get(`/mascotas/${id}/vacunaciones`)
    ]);
    if (consulta !== consultaActual) return;
    vacunasDisponibles.value = resVacunas.data;
    historial.value = resHistorial.data;
  } catch (error) {
    if (consulta !== consultaActual) return;
    errorMsg.value = error.response?.data?.error || 'No se pudieron cargar las vacunas de la mascota.';
  } finally {
    if (consulta === consultaActual) cargandoVacunas.value = false;
  }
}

watch(() => form.idMascota, (id) => {
  mensaje.value = '';
  errorMsg.value = '';
  cargarDetalleMascota(id);
});

onMounted(async () => {
  try {
    const [resMascotas, resSedes] = await Promise.all([
      api.get('/mascotas'),
      api.get('/sedes')
    ]);
    mascotas.value = resMascotas.data;
    sedes.value = resSedes.data;

    if (rolUsuario.value === 'ADMIN') {
      const resVets = await api.get('/usuarios/veterinarios');
      veterinarios.value = resVets.data;
    }

    const idMascotaQuery = Number(route.query.idMascota);
    if (idMascotaQuery > 0) form.idMascota = idMascotaQuery;
    const idSedeQuery = Number(route.query.idSede);
    if (idSedeQuery > 0) form.idSede = idSedeQuery;
  } catch (error) {
    console.error('Error cargando datos base:', error);
    errorMsg.value = error.response?.data?.error || 'No se pudieron cargar los datos base.';
  }
});

const aplicarPlan = async () => {
  mensaje.value = '';
  errorMsg.value = '';

  if (!form.idMascota || !form.idVacuna || !form.idSede || !form.fechaInicio) {
    errorMsg.value = 'Completa mascota, vacuna, sede y fecha de aplicación.';
    return;
  }
  if (form.fechaInicio < fechaMin) {
    errorMsg.value = 'La fecha de aplicación no puede ser anterior a hoy.';
    return;
  }
  if (rolUsuario.value === 'ADMIN' && !form.idVeterinario) {
    errorMsg.value = 'Selecciona el veterinario a cargo.';
    return;
  }
  if (form.modalidad === 'DOMICILIO' && !form.direccionDomicilio.trim()) {
    errorMsg.value = 'Una cita a domicilio debe incluir dirección.';
    return;
  }
  if (!vacunaSeleccionada.value) {
    errorMsg.value = 'La vacuna seleccionada no está disponible para esta mascota.';
    return;
  }

  loading.value = true;
  try {
    const payload = {
      idVacuna: form.idVacuna,
      idSede: form.idSede,
      fechaInicio: form.fechaInicio,
      modalidad: form.modalidad
    };

    if (rolUsuario.value === 'ADMIN') {
      payload.idVeterinario = form.idVeterinario;
    }
    if (form.modalidad === 'DOMICILIO') {
      payload.direccionDomicilio = form.direccionDomicilio.trim();
    }

    const { data } = await api.post(`/mascotas/${form.idMascota}/plan-vacunacion`, payload);

    mensaje.value = `${data.mensaje}. Citas de refuerzo agendadas: ${data.citasRefuerzoAgendadas}`;
    form.idVacuna = '';
    form.direccionDomicilio = '';
    await cargarDetalleMascota(form.idMascota);
  } catch (error) {
    console.error('Error al aplicar plan:', error);
    errorMsg.value = error.response?.data?.error || 'Ocurrió un error inesperado al aplicar el plan.';
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped>
.vacunacion-form {
  padding: 20px;
  max-width: 600px;
  margin: 0 auto;
}
.form-container {
  display: flex;
  flex-direction: column;
  gap: 15px;
  background-color: #f9f9f9;
  padding: 20px;
  border-radius: 8px;
  border: 1px solid #ddd;
}
.form-group {
  display: flex;
  flex-direction: column;
}
.form-group label {
  font-weight: bold;
  margin-bottom: 5px;
}
.form-group input, .form-group select {
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
}
.ficha-mascota, .resumen-plan {
  border: 1px solid #bbf7d0;
  background-color: #f0fdf4;
  border-radius: 6px;
  padding: 12px 14px;
  font-size: 0.9rem;
  color: #166534;
}
.ficha-mascota h3, .resumen-plan h3 {
  margin: 0 0 8px 0;
  font-size: 1rem;
}
.ficha-mascota p, .resumen-plan p {
  margin: 4px 0;
}
.historial {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #bbf7d0;
}
.historial ul, .resumen-plan ul {
  margin: 6px 0 0 0;
  padding-left: 1.2rem;
}
.ayuda {
  color: #4b5563;
  font-size: 0.85rem;
  margin: 4px 0 0 0;
}
.btn-submit {
  background-color: #2c6e49;
  color: white;
  padding: 10px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-weight: bold;
  margin-top: 10px;
}
.btn-submit:disabled {
  background-color: #a0d8c0;
  cursor: not-allowed;
}
.mensaje-exito {
  color: #2c6e49;
  font-weight: bold;
  margin-top: 15px;
}
.mensaje-error {
  color: #b00020;
  font-weight: bold;
  margin-top: 15px;
}
</style>
