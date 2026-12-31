<template>
  <div class="auditoria">
    <h2>Auditoría de diagnósticos</h2>
    <p>Cambios hechos a diagnósticos de atenciones ya cerradas.</p>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="!registros.length">Todavía no hay cambios registrados.</p>

    <template v-else>
      <div class="tabla-wrapper">
        <table>
          <thead>
            <tr>
              <th>Fecha</th><th>Usuario</th><th>Mascota</th><th>Atención</th>
              <th>Antes</th><th>Después</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in registros" :key="r.idAuditoria">
              <td>{{ r.fecha }}</td>
              <td>{{ r.usuario || 'Sin usuario' }}</td>
              <td>{{ r.mascota }}</td>
              <td>N° {{ r.idAtencion }}</td>
              <td><strong>{{ r.nombreAnterior }}</strong><br />{{ r.detalleAnterior }}</td>
              <td><strong>{{ r.nombreNuevo }}</strong><br />{{ r.detalleNuevo }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="paginacion">
        <button :disabled="pagina === 1" @click="cargar(pagina - 1)">Anterior</button>
        <span>Página {{ pagina }} de {{ totalPages }}</span>
        <button :disabled="pagina >= totalPages" @click="cargar(pagina + 1)">Siguiente</button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../services/api';

const registros = ref([]);
const pagina = ref(1);
const totalPages = ref(0);
const cargando = ref(true);
const error = ref('');

async function cargar(nueva = 1) {
  cargando.value = true;
  error.value = '';
  try {
    const { data } = await api.get('/diagnosticos/auditoria', { params: { page: nueva, limit: 10 } });
    registros.value = data.registros;
    pagina.value = data.page;
    totalPages.value = data.totalPages;
  } catch (e) {
    error.value = e.response?.data?.error || 'No se pudo cargar la auditoría.';
  } finally {
    cargando.value = false;
  }
}

onMounted(() => cargar());
</script>

<style scoped>
.auditoria { padding: 2rem; }
.tabla-wrapper { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ddd; padding: 0.6rem; text-align: left; vertical-align: top; }
th { background: #2c3e50; color: white; }
.paginacion { display: flex; gap: 1rem; align-items: center; margin-top: 1rem; }
.error { color: #c0392b; }
</style>
