<template>
  <div class="crud">
    <h2>Personal y tutores</h2>
    <div class="tabs">
      <button :class="{ activa: tab === 'personal' }" @click="cambiarTab('personal')">Personal</button>
      <button :class="{ activa: tab === 'tutores' }" @click="cambiarTab('tutores')">Tutores</button>
    </div>

    <div class="card">
      <h3>{{ editando ? 'Editar' : 'Crear' }} {{ tab === 'personal' ? 'empleado' : 'tutor' }}</h3>
      <form @submit.prevent="guardar">
        <label v-if="tab === 'personal' && !editando">Rol
          <select v-model="form.rol">
            <option value="VET">Veterinario</option>
            <option value="ADMIN">Administrador</option>
          </select>
        </label>
        <template v-if="!editando">
          <label>Correo <input type="email" v-model="form.email" maxlength="100" required /></label>
          <label>Contraseña <input type="password" v-model="form.password" minlength="6" required autocomplete="new-password" /></label>
        </template>
        <template v-if="tab === 'personal'">
          <label>Nombre <input v-model="form.nombreEmp" maxlength="50" required /></label>
          <label>Apellido <input v-model="form.apellidoEmp" maxlength="50" required /></label>
        </template>
        <label>RUT <input v-model="form.rut" maxlength="20" required /></label>
        <label>Teléfono <input v-model="form.telefono" maxlength="20" required /></label>
        <label v-if="tab === 'personal' && form.rol === 'VET'">Especialidad
          <input v-model="form.especialidad" maxlength="100" />
        </label>
        <button type="submit" :disabled="guardando">{{ editando ? 'Guardar cambios' : 'Crear' }}</button>
        <button v-if="editando" type="button" class="secundario" @click="limpiar">Cancelar</button>
      </form>
      <p v-if="exito" class="exito">{{ exito }}</p>
      <p v-if="error" class="error">{{ error }}</p>
    </div>

    <div class="tabla-wrapper">
      <table>
        <thead>
          <tr>
            <th v-if="tab === 'personal'">Nombre</th>
            <th v-if="tab === 'personal'">Rol</th>
            <th>Correo</th><th>RUT</th><th>Teléfono</th><th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in visibles" :key="u.idusuario">
            <td v-if="tab === 'personal'">{{ u.nombreemp }} {{ u.apellidoemp }}</td>
            <td v-if="tab === 'personal'">{{ u.rol === 'VET' ? 'Veterinario' : u.rol === 'ADMIN' ? 'Administrador' : 'Sin rol' }}</td>
            <td>{{ u.email }}</td><td>{{ u.rut }}</td><td>{{ u.telefono }}</td>
            <td>
              <button class="editar" @click="editar(u)">Editar</button>
              <button class="eliminar" @click="eliminar(u)">Eliminar</button>
            </td>
          </tr>
          <tr v-if="!lista.length"><td :colspan="tab === 'personal' ? 6 : 4">No hay registros.</td></tr>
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
import { usarPaginacion } from '../utils/paginacion';

const vacio = () => ({ rol: 'VET', email: '', password: '', nombreEmp: '', apellidoEmp: '', rut: '', telefono: '', especialidad: '' });
const tab = ref('personal');
const lista = ref([]);
const form = ref(vacio());
const editando = ref(null);
const guardando = ref(false);
const error = ref('');
const exito = ref('');
const { pagina, totalPages, visibles } = usarPaginacion(lista);

const mensaje = (e, porDefecto) => e.response?.data?.error || porDefecto;

async function cargar() {
  const pedida = tab.value;
  try {
    const { data } = await api.get(`/usuarios/${pedida}`);
    if (pedida === tab.value) lista.value = data;
  } catch (e) {
    error.value = mensaje(e, 'No se pudo cargar el listado.');
  }
}

function limpiar() {
  editando.value = null;
  form.value = vacio();
}

function cambiarTab(nueva) {
  tab.value = nueva;
  lista.value = [];
  pagina.value = 1;
  error.value = exito.value = '';
  limpiar();
  cargar();
}

// El backend devuelve las claves en minúscula
function editar(u) {
  editando.value = u.idusuario;
  error.value = exito.value = '';
  form.value = {
    ...vacio(), rol: u.rol, rut: u.rut || '', telefono: u.telefono || '',
    nombreEmp: u.nombreemp || '', apellidoEmp: u.apellidoemp || '', especialidad: u.especialidad || ''
  };
}

async function guardar() {
  error.value = exito.value = '';
  guardando.value = true;
  const { rol, email, password, especialidad, ...comunes } = form.value;
  const { rut, telefono } = comunes;
  const extra = rol === 'VET' ? { especialidad } : {};
  try {
    if (tab.value === 'tutores') {
      if (editando.value) await api.put(`/usuarios/tutor/${editando.value}`, { rut, telefono });
      else await api.post('/auth/register', { email, password, rut, telefono });
    } else if (editando.value) {
      await api.put(`/usuarios/empleado/${editando.value}`, { ...comunes, ...extra });
    } else {
      const ruta = rol === 'VET' ? 'veterinario' : 'administrador';
      await api.post(`/usuarios/${ruta}`, { email, password, ...comunes, ...extra });
    }
    exito.value = editando.value ? 'Cambios guardados.' : 'Cuenta creada.';
    limpiar();
    await cargar();
  } catch (e) {
    error.value = mensaje(e, 'No se pudo guardar.');
  } finally {
    guardando.value = false;
  }
}

async function eliminar(u) {
  if (!confirm(`¿Eliminar la cuenta ${u.email}?`)) return;
  error.value = exito.value = '';
  try {
    await api.delete(`/usuarios/${u.idusuario}`);
    exito.value = 'Cuenta eliminada.';
    limpiar();
    await cargar();
  } catch (e) {
    error.value = mensaje(e, 'No se pudo eliminar.');
  }
}

onMounted(cargar);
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
.tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.tabs button:not(.activa) { background: #757575; }
.tabla-wrapper { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
th { background: #f2f2f2; color: #333; }
.paginacion { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.exito { color: #2e7d32; font-weight: bold; }
.error { color: #c62828; font-weight: bold; }
</style>