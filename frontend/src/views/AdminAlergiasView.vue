<template>
  <div class="crud">
    <h2>Alergias de mascotas</h2>
    <div class="card">
      <h3>{{ editando ? 'Editar severidad' : 'Registrar alergia' }}</h3>
      <form @submit.prevent="guardar">
        <label>Mascota
          <select v-model="form.idMascota" :disabled="!!editando" required>
            <option v-for="m in mascotas" :key="m.idMascota" :value="m.idMascota">{{ m.nombre }} (N° {{ m.idMascota }})</option>
          </select>
        </label>
        <label>Principio activo
          <select v-model="form.idPrincipioActivo" :disabled="!!editando" required>
            <option v-for="p in principios" :key="p.idPrincipioActivo" :value="p.idPrincipioActivo">{{ p.nombre }}</option>
          </select>
        </label>
        <label>Severidad
          <select v-model="form.severidad" required>
            <option value="LEVE">Leve</option>
            <option value="MODERADA">Moderada</option>
            <option value="GRAVE">Grave</option>
          </select>
        </label>
        <button type="submit">{{ editando ? 'Guardar cambios' : 'Registrar' }}</button>
        <button v-if="editando" type="button" class="secundario" @click="limpiar">Cancelar</button>
      </form>
      <p v-if="exito" class="exito">{{ exito }}</p>
      <p v-if="error" class="error">{{ error }}</p>
    </div>

    <div class="tabla-wrapper">
      <table>
        <thead><tr><th>Mascota</th><th>Principio activo</th><th>Severidad</th><th>Acciones</th></tr></thead>
        <tbody>
          <tr v-for="a in visibles" :key="`${a.idMascota}-${a.idPrincipioActivo}`">
            <td>{{ a.mascota }}</td><td>{{ a.principioActivo }}</td><td>{{ a.severidad || 'Sin definir' }}</td>
            <td>
              <button class="editar" @click="editar(a)">Editar</button>
              <button class="eliminar" @click="eliminar(a)">Eliminar</button>
            </td>
          </tr>
          <tr v-if="!lista.length"><td colspan="4">No hay alergias registradas.</td></tr>
        </tbody>
      </table>
    </div>
    <div class="paginacion">
      <button :disabled="pagina === 1" @click="pagina--">Anterior</button>
      <span>Página {{ pagina }} de {{ totalPages }}</span>
      <button :disabled="pagina === totalPages" @click="pagina++">Siguiente</button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../services/api';
import { getTodosLosPrincipiosActivos } from '../services/principiosActivosService';
import { usarPaginacion } from '../utils/paginacion';

const vacio = () => ({ idMascota: '', idPrincipioActivo: '', severidad: 'LEVE' });
const lista = ref([]);
const mascotas = ref([]);
const principios = ref([]);
const form = ref(vacio());
const editando = ref(null);
const error = ref('');
const exito = ref('');
const { pagina, totalPages, visibles } = usarPaginacion(lista);

const ruta = a => `/alergias/mascota/${a.idMascota}/principio/${a.idPrincipioActivo}`;
const mensaje = (e, porDefecto) => e.response?.data?.error || porDefecto;

async function cargar() {
  lista.value = (await api.get('/alergias')).data;
}

function limpiar() {
  editando.value = null;
  form.value = vacio();
}

function editar(a) {
  editando.value = a;
  error.value = exito.value = '';
  form.value = { idMascota: a.idMascota, idPrincipioActivo: a.idPrincipioActivo, severidad: ['LEVE', 'MODERADA', 'GRAVE'].includes(a.severidad) ? a.severidad : '' };
}

async function guardar() {
  error.value = exito.value = '';
  try {
    if (editando.value) await api.put(ruta(editando.value), { severidad: form.value.severidad });
    else await api.post('/alergias', form.value);
    exito.value = editando.value ? 'Cambios guardados.' : 'Alergia registrada.';
    limpiar();
    await cargar();
  } catch (e) {
    error.value = mensaje(e, 'No se pudo guardar.');
  }
}

async function eliminar(a) {
  if (!confirm(`¿Eliminar la alergia de ${a.mascota} a ${a.principioActivo}?`)) return;
  error.value = exito.value = '';
  try {
    await api.delete(ruta(a));
    exito.value = 'Alergia eliminada.';
    limpiar();
    await cargar();
  } catch (e) {
    error.value = mensaje(e, 'No se pudo eliminar.');
  }
}

onMounted(async () => {
  try {
    const [m, p] = await Promise.all([api.get('/mascotas'), getTodosLosPrincipiosActivos(), cargar()]);
    mascotas.value = m.data;
    principios.value = p;
  } catch (e) {
    error.value = mensaje(e, 'No se pudieron cargar los datos.');
  }
});
</script>

<style scoped>
.crud { max-width: 900px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background: #f9f9f9; color: #333; }
form { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
label { display: flex; flex-direction: column; flex: 1; min-width: 200px; font-weight: 600; font-size: 0.9rem; }
input, select { padding: 8px; border: 1px solid #ccc; border-radius: 4px; margin-top: 4px; }
button { padding: 8px 14px; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; background: #2c6e49; color: white; }
button:disabled { background: #ccc; cursor: not-allowed; }
.secundario { background: #757575; }
.editar { background: #1976d2; margin-right: 5px; }
.eliminar { background: #d32f2f; }
.tabla-wrapper { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
th { background: #f2f2f2; color: #333; }
.paginacion { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.exito { color: #2e7d32; font-weight: bold; }
.error { color: #c62828; font-weight: bold; }
</style>