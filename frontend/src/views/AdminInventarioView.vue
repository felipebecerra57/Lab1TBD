<!-- views/AdminInventarioView.vue -->
<template>
  <div class="admin-container">
    <h2>Gestión de Inventario y Medicamentos</h2>

    <!-- Selección de sede + filtros -->
    <div class="card">
      <h3>Seleccionar Sede y Filtros</h3>
      <form @submit.prevent="buscar" class="form-filtro">
        <div class="campo">
          <label for="sedeSelect">Sede *</label>
          <select id="sedeSelect" v-model="sedeSeleccionada" @change="alCambiarSede" required>
            <option disabled value="">Seleccione una sede</option>
            <option v-for="sede in sedes" :key="sede.idSede" :value="sede.idSede">
              {{ sede.nombre }}
            </option>
          </select>
        </div>
        <div class="campo">
          <label for="filtroNombre">Nombre del medicamento</label>
          <input
              id="filtroNombre"
              type="text"
              v-model="filtros.nombre"
              :disabled="!sedeSeleccionada"
              placeholder="Buscar por nombre"
          />
        </div>
        <div class="campo">
          <label for="filtroTipo">Tipo</label>
          <input
              id="filtroTipo"
              type="text"
              v-model="filtros.tipo"
              :disabled="!sedeSeleccionada"
              placeholder="Ej: Analgésico"
          />
        </div>
        <div class="acciones">
          <button type="submit" class="btn-primario" :disabled="!sedeSeleccionada">Buscar</button>
          <button type="button" class="btn-secundario" :disabled="!sedeSeleccionada" @click="limpiarFiltros">
            Limpiar
          </button>
        </div>
      </form>
      <p v-if="!sedeSeleccionada" class="ayuda">
        Seleccione una sede para ver y gestionar los medicamentos y su stock.
      </p>
    </div>

    <!-- Mensajes -->
    <p v-if="mensaje" :class="{ 'exito': !esError, 'error': esError }">{{ mensaje }}</p>

    <template v-if="sedeSeleccionada">
      <!-- Tabla unificada de medicamentos e inventario -->
      <p v-if="cargando" class="ayuda">Cargando medicamentos e inventario...</p>

      <div v-else class="tabla-wrapper">
        <table v-if="filas.length > 0" class="tabla-inventario">
          <thead>
            <tr>
              <th>ID</th>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Stock en {{ nombreSedeSeleccionada }}</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr
                v-for="fila in filas"
                :key="fila.idMedicamento"
                :class="{ 'fila-seleccionada': medicamentoSeleccionado?.idMedicamento === fila.idMedicamento }"
            >
              <td>{{ fila.idMedicamento }}</td>
              <td>{{ fila.nombre }}</td>
              <td>{{ fila.tipo || 'Sin tipo' }}</td>
              <td class="celda-stock">
                <input
                    type="number"
                    v-model.number="fila.nuevaCantidad"
                    min="0"
                    class="input-stock"
                />
                <span v-if="!fila.tieneInventario" class="ayuda">Sin registro</span>
              </td>
              <td class="celda-acciones">
                <button @click="guardarStock(fila)" class="btn-guardar">Guardar Stock</button>
                <button v-if="fila.tieneInventario" @click="quitarStock(fila)" class="btn-eliminar-stock">Quitar stock</button>
                <button @click="prepararEdicion(fila)" class="btn-editar">Editar</button>
                <button @click="eliminarMedicamento(fila)" class="btn-eliminar">Eliminar</button>
                <button @click="seleccionarMedicamento(fila)" class="btn-principios">Gestionar principios</button>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="filas.length === 0" class="vacio">
          <p>No se encontraron medicamentos con los filtros seleccionados.</p>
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

      <!-- Formulario unificado: medicamento + stock + principios activos -->
      <div class="card form-card">
        <h3>{{ editandoId ? 'Editar Medicamento' : 'Registrar Nuevo Medicamento' }}</h3>
        <form @submit.prevent="guardarMedicamento" class="form-medicamento">
          <div class="campo">
            <label for="formNombre">Nombre *</label>
            <input
                id="formNombre"
                type="text"
                v-model="form.nombre"
                required
                maxlength="50"
                placeholder="Ej: Ibuprofeno"
            />
          </div>
          <div class="campo">
            <label for="formTipo">Tipo</label>
            <input
                id="formTipo"
                type="text"
                v-model="form.tipo"
                maxlength="50"
                placeholder="Ej: Analgésico"
            />
          </div>
          <div class="campo campo-cantidad">
            <label for="formCantidad">Stock en {{ nombreSedeSeleccionada }}</label>
            <input
                id="formCantidad"
                type="number"
                v-model.number="form.cantidad"
                min="0"
                required
            />
          </div>
          <div class="botones-form">
            <button type="submit" class="btn-guardar">{{ editandoId ? 'Actualizar' : 'Guardar' }}</button>
            <button type="button" class="btn-cancelar" v-if="editandoId" @click="cancelarEdicion">Cancelar</button>
          </div>
        </form>

        <!-- Principios activos integrados en el mismo formulario -->
        <div class="principios-panel">
          <h4>
            Principios activos
            <template v-if="medicamentoSeleccionado"> de: {{ medicamentoSeleccionado.nombre }}</template>
          </h4>

          <p v-if="!medicamentoSeleccionado" class="ayuda">
            Seleccione un medicamento de la tabla y pulse "Gestionar principios".
          </p>

          <template v-else>
            <p v-if="cargandoPrincipios" class="ayuda">Cargando principios activos...</p>

            <template v-else>
              <ul class="lista-principios">
                <li v-for="principio in principiosAsociados" :key="principio.idPrincipioActivo">
                  <span>{{ principio.nombre }}</span>
                  <button
                      type="button"
                      class="btn-eliminar"
                      @click="quitarPrincipio(principio)"
                  >
                    Quitar
                  </button>
                </li>
                <li v-if="principiosAsociados.length === 0" class="vacio">
                  Este medicamento no tiene principios activos asociados.
                </li>
              </ul>

              <p v-if="todosLosPrincipios.length === 0" class="ayuda">
                No hay principios activos registrados. Créelos primero en la sección "Principios Activos".
              </p>

              <form v-else @submit.prevent="agregarPrincipio" class="form-asociar">
                <div class="campo">
                  <label for="selectPrincipio">Agregar principio activo</label>
                  <select id="selectPrincipio" v-model="idPrincipioAAgregar">
                    <option value="">Seleccione un principio activo</option>
                    <option
                        v-for="principio in principiosDisponibles"
                        :key="principio.idPrincipioActivo"
                        :value="principio.idPrincipioActivo"
                    >
                      {{ principio.nombre }}
                    </option>
                  </select>
                </div>
                <div class="acciones">
                  <button
                      type="submit"
                      class="btn-guardar"
                      :disabled="!idPrincipioAAgregar"
                  >
                    Agregar
                  </button>
                </div>
              </form>
            </template>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '../services/api';
import {
  getMedicamentos,
  crearMedicamento,
  actualizarMedicamento,
  eliminarMedicamento as eliminarMedicamentoApi,
  getPrincipiosDeMedicamento,
  agregarPrincipioAMedicamento,
  quitarPrincipioDeMedicamento
} from '../services/medicamentosService';
import { getTodosLosPrincipiosActivos } from '../services/principiosActivosService';

// Sede, inventario y medicamentos
const sedes = ref([]);
const sedeSeleccionada = ref('');
const inventarioSede = ref([]);
const medicamentos = ref([]);
const filas = ref([]);
const cargando = ref(false);
let inventarioRequestId = 0;
let medicamentosRequestId = 0;

// Filtros y paginación
const filtros = ref({ nombre: '', tipo: '' });
const pagina = ref(1);
const limit = ref(10);
const total = ref(0);
const totalPages = ref(0);

// Mensajes
const mensaje = ref('');
const esError = ref(false);
let mensajeTimer = null;

// Formulario unificado de medicamento
const editandoId = ref(null);
const form = ref({ nombre: '', tipo: '', cantidad: 0 });

// Principios activos
const medicamentoSeleccionado = ref(null);
const principiosAsociados = ref([]);
const todosLosPrincipios = ref([]);
const idPrincipioAAgregar = ref('');
const cargandoPrincipios = ref(false);
let principiosRequestId = 0;

const nombreSedeSeleccionada = computed(() => {
  const sede = sedes.value.find(s => Number(s.idSede) === Number(sedeSeleccionada.value));
  return sede ? sede.nombre : '';
});

const principiosDisponibles = computed(() => {
  const asociados = new Set(principiosAsociados.value.map(p => Number(p.idPrincipioActivo)));
  return todosLosPrincipios.value.filter(p => !asociados.has(Number(p.idPrincipioActivo)));
});

const mostrarMensaje = (texto, errorStatus) => {
  mensaje.value = texto;
  esError.value = errorStatus;
  clearTimeout(mensajeTimer);
  mensajeTimer = setTimeout(() => { mensaje.value = ''; }, 3000);
};

const cargarSedes = async () => {
  try {
    const { data } = await api.get('/sedes');
    sedes.value = Array.isArray(data) ? data : (data.sedes || []);
  } catch (error) {
    console.error('Error al cargar sedes:', error);
    mostrarMensaje('No se pudo cargar la lista de sedes', true);
  }
};

const cargarInventarioSede = async () => {
  const requestId = ++inventarioRequestId;
  if (!sedeSeleccionada.value) {
    inventarioSede.value = [];
    return;
  }
  const idSede = sedeSeleccionada.value;
  try {
    const { data } = await api.get('/inventario', {
      params: { idSede }
    });
    if (requestId !== inventarioRequestId) return;
    inventarioSede.value = Array.isArray(data) ? data : [];
  } catch (e) {
    if (requestId !== inventarioRequestId) return;
    throw e;
  }
};

const construirFilas = () => {
  const mapaInventario = new Map(
      inventarioSede.value.map(i => [Number(i.idMedicamento), i])
  );

  filas.value = medicamentos.value.map(m => {
    const inv = mapaInventario.get(Number(m.idMedicamento));
    return {
      ...m,
      cantidad: inv ? inv.cantidad : null,
      tieneInventario: !!inv,
      nuevaCantidad: inv ? inv.cantidad : 0
    };
  });
};

const cargarMedicamentos = async () => {
  const requestId = ++medicamentosRequestId;
  if (!sedeSeleccionada.value) {
    medicamentos.value = [];
    filas.value = [];
    total.value = 0;
    totalPages.value = 0;
    cargando.value = false;
    return;
  }

  cargando.value = true;
  try {
    const data = await getMedicamentos({
      page: pagina.value,
      limit: limit.value,
      nombre: filtros.value.nombre.trim() || undefined,
      tipo: filtros.value.tipo.trim() || undefined
    });
    if (requestId !== medicamentosRequestId) return;
    medicamentos.value = Array.isArray(data) ? data : (data.medicamentos || []);
    total.value = data.total || 0;
    totalPages.value = data.totalPages || 0;
    pagina.value = data.page || 1;
    construirFilas();
  } catch (e) {
    if (requestId !== medicamentosRequestId) return;
    medicamentos.value = [];
    filas.value = [];
    total.value = 0;
    totalPages.value = 0;
    mostrarMensaje(e.response?.data?.error || 'Error al cargar los medicamentos', true);
  } finally {
    if (requestId === medicamentosRequestId) {
      cargando.value = false;
    }
  }
};

const cargarTodosLosPrincipios = async () => {
  try {
    todosLosPrincipios.value = await getTodosLosPrincipiosActivos();
  } catch (e) {
    todosLosPrincipios.value = [];
    mostrarMensaje(e.response?.data?.error || 'No se pudo cargar la lista de principios activos', true);
  }
};

const alCambiarSede = async () => {
  inventarioRequestId += 1;
  medicamentosRequestId += 1;
  cargando.value = false;
  cancelarEdicion();
  pagina.value = 1;
  inventarioSede.value = [];
  medicamentos.value = [];
  filas.value = [];
  total.value = 0;
  totalPages.value = 0;

  if (!sedeSeleccionada.value) return;

  try {
    await cargarInventarioSede();
  } catch (e) {
    inventarioSede.value = [];
    mostrarMensaje(e.response?.data?.error || 'Error al cargar el inventario de la sede', true);
  }
  await cargarMedicamentos();
};

const buscar = () => {
  if (!sedeSeleccionada.value) return;
  pagina.value = 1;
  cargarMedicamentos();
};

const limpiarFiltros = () => {
  if (!sedeSeleccionada.value) return;
  filtros.value = { nombre: '', tipo: '' };
  pagina.value = 1;
  cargarMedicamentos();
};

const cambiarPagina = (nuevaPagina) => {
  if (nuevaPagina < 1 || nuevaPagina > totalPages.value) return;
  pagina.value = nuevaPagina;
  cargarMedicamentos();
};

const actualizarInventarioSede = async (idMedicamento, cantidad, existeInventario) => {
  const idSede = Number(sedeSeleccionada.value);
  if (existeInventario) {
    try {
      await api.put(`/inventario/${idSede}/${idMedicamento}`, { cantidad });
    } catch (e) {
      if (e.response?.status !== 404) throw e;
      await api.post('/inventario', { idSede, idMedicamento, cantidad });
    }
    return;
  }

  try {
    await api.post('/inventario', { idSede, idMedicamento, cantidad });
  } catch (e) {
    if (e.response?.status !== 409) throw e;
    await api.put(`/inventario/${idSede}/${idMedicamento}`, { cantidad });
  }
};

const guardarStock = async (fila) => {
  if (!sedeSeleccionada.value) return;

  const cantidad = Number(fila.nuevaCantidad);
  if (
      fila.nuevaCantidad === '' ||
      fila.nuevaCantidad === null ||
      fila.nuevaCantidad === undefined ||
      !Number.isInteger(cantidad) ||
      cantidad < 0
  ) {
    mostrarMensaje('La cantidad debe ser un entero mayor o igual a 0', true);
    return;
  }

  try {
    await actualizarInventarioSede(fila.idMedicamento, cantidad, fila.tieneInventario);
    await cargarInventarioSede();
    construirFilas();
    mostrarMensaje(`Stock de "${fila.nombre}" actualizado correctamente`, false);
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al actualizar el stock', true);
    try {
      await cargarInventarioSede();
      construirFilas();
    } catch {
      // Se mantiene el mensaje de error original
    }
  }
};

const quitarStock = async (fila) => {
  if (!sedeSeleccionada.value) return;
  if (!confirm(`¿Quitar el stock registrado de "${fila.nombre}" en esta sede?`)) return;

  try {
    await api.delete(`/inventario/${sedeSeleccionada.value}/${fila.idMedicamento}`);
    await cargarInventarioSede();
    construirFilas();
    mostrarMensaje(`Stock de "${fila.nombre}" eliminado correctamente`, false);
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al eliminar el stock', true);
    try {
      await cargarInventarioSede();
      construirFilas();
    } catch {
      // Se mantiene el mensaje de error original
    }
  }
};

const limpiarSeleccionPrincipios = () => {
  principiosRequestId += 1;
  medicamentoSeleccionado.value = null;
  principiosAsociados.value = [];
  idPrincipioAAgregar.value = '';
  cargandoPrincipios.value = false;
};

const prepararEdicion = (fila) => {
  editandoId.value = fila.idMedicamento;
  form.value = {
    nombre: fila.nombre || '',
    tipo: fila.tipo || '',
    cantidad: fila.cantidad ?? 0
  };
  seleccionarMedicamento(fila);
};

const cancelarEdicion = () => {
  editandoId.value = null;
  form.value = { nombre: '', tipo: '', cantidad: 0 };
  limpiarSeleccionPrincipios();
};

const guardarMedicamento = async () => {
  if (!sedeSeleccionada.value) return;

  const nombre = form.value.nombre.trim();
  if (!nombre) {
    mostrarMensaje('El nombre es obligatorio', true);
    return;
  }

  const cantidad = Number(form.value.cantidad);
  if (
      form.value.cantidad === '' ||
      form.value.cantidad === null ||
      form.value.cantidad === undefined ||
      !Number.isInteger(cantidad) ||
      cantidad < 0
  ) {
    mostrarMensaje('El stock debe ser un entero mayor o igual a 0', true);
    return;
  }

  const payload = {
    nombre,
    tipo: form.value.tipo.trim() || null
  };

  if (editandoId.value) {
    const idEditado = editandoId.value;
    try {
      await actualizarMedicamento(idEditado, payload);
    } catch (e) {
      mostrarMensaje(e.response?.data?.error || 'Error al guardar el medicamento', true);
      return;
    }

    const existeInventario = inventarioSede.value.some(
        i => Number(i.idMedicamento) === Number(idEditado)
    );

    let errorStock = null;
    try {
      await actualizarInventarioSede(idEditado, cantidad, existeInventario);
    } catch (e) {
      errorStock = e;
    }

    cancelarEdicion();
    await cargarInventarioSede();
    await cargarMedicamentos();

    if (errorStock) {
      mostrarMensaje(
          `Medicamento actualizado, pero no se pudo actualizar el stock: ${errorStock.response?.data?.error || 'error inesperado'}`,
          true
      );
    } else {
      mostrarMensaje('Medicamento y stock actualizados correctamente', false);
    }
    return;
  }

  let respuesta;
  try {
    respuesta = await crearMedicamento(payload);
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al guardar el medicamento', true);
    return;
  }

  const idMedicamento = respuesta?.idMedicamento;
  let errorStock = null;
  if (idMedicamento) {
    try {
      await actualizarInventarioSede(idMedicamento, cantidad, false);
    } catch (e) {
      errorStock = e;
    }
  }

  cancelarEdicion();
  await cargarInventarioSede();
  await cargarMedicamentos();

  if (errorStock) {
    mostrarMensaje(
        `Medicamento creado, pero no se pudo registrar el stock: ${errorStock.response?.data?.error || 'error inesperado'}`,
        true
    );
  } else {
    mostrarMensaje('Medicamento creado y stock registrado correctamente', false);
  }
};

const eliminarMedicamento = async (fila) => {
  if (!confirm(`¿Estás seguro de eliminar el medicamento "${fila.nombre}"?`)) return;

  try {
    await eliminarMedicamentoApi(fila.idMedicamento);
    mostrarMensaje('Medicamento eliminado correctamente', false);

    if (medicamentoSeleccionado.value?.idMedicamento === fila.idMedicamento) {
      limpiarSeleccionPrincipios();
    }
    if (editandoId.value === fila.idMedicamento) {
      cancelarEdicion();
    }

    await cargarInventarioSede();
    await cargarMedicamentos();
    if (filas.value.length === 0 && pagina.value > 1) {
      pagina.value -= 1;
      await cargarMedicamentos();
    }
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al eliminar el medicamento', true);
  }
};

const cargarPrincipiosDelSeleccionado = async () => {
  if (!medicamentoSeleccionado.value) {
    principiosAsociados.value = [];
    return;
  }

  const requestId = ++principiosRequestId;
  const idMedicamento = medicamentoSeleccionado.value.idMedicamento;
  cargandoPrincipios.value = true;
  try {
    const data = await getPrincipiosDeMedicamento(idMedicamento);
    if (requestId !== principiosRequestId) return;
    principiosAsociados.value = Array.isArray(data) ? data : (data.principios || []);
  } catch (e) {
    if (requestId !== principiosRequestId) return;
    principiosAsociados.value = [];
    mostrarMensaje(e.response?.data?.error || 'Error al cargar los principios activos del medicamento', true);
  } finally {
    if (requestId === principiosRequestId) {
      cargandoPrincipios.value = false;
    }
  }
};

const seleccionarMedicamento = async (medicamento) => {
  medicamentoSeleccionado.value = medicamento;
  idPrincipioAAgregar.value = '';
  await Promise.all([cargarPrincipiosDelSeleccionado(), cargarTodosLosPrincipios()]);
};

const agregarPrincipio = async () => {
  if (!medicamentoSeleccionado.value || !idPrincipioAAgregar.value) return;

  try {
    await agregarPrincipioAMedicamento(
        medicamentoSeleccionado.value.idMedicamento,
        Number(idPrincipioAAgregar.value)
    );
    idPrincipioAAgregar.value = '';
    mostrarMensaje('Principio activo asociado correctamente', false);
    await cargarPrincipiosDelSeleccionado();
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al asociar el principio activo', true);
  }
};

const quitarPrincipio = async (principio) => {
  if (!medicamentoSeleccionado.value) return;
  if (!confirm(`¿Quitar "${principio.nombre}" de este medicamento?`)) return;

  try {
    await quitarPrincipioDeMedicamento(
        medicamentoSeleccionado.value.idMedicamento,
        principio.idPrincipioActivo
    );
    mostrarMensaje('Principio activo quitado correctamente', false);
    await cargarPrincipiosDelSeleccionado();
  } catch (e) {
    mostrarMensaje(e.response?.data?.error || 'Error al quitar el principio activo', true);
  }
};

onMounted(async () => {
  await Promise.all([cargarSedes(), cargarTodosLosPrincipios()]);
});
</script>

<style scoped>
.admin-container { max-width: 1150px; margin: 0 auto; padding: 20px; }
.card { border: 1px solid #ddd; padding: 20px; border-radius: 8px; margin-bottom: 20px; background-color: #f9f9f9; }
.card h2, .card h3 { margin-top: 0; color: #333; }
.form-filtro { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.form-medicamento { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
.form-asociar { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; margin-top: 10px; }
.campo { display: flex; flex-direction: column; min-width: 160px; flex: 1; }
.campo-cantidad { max-width: 200px; }
.campo label { font-size: 0.9rem; font-weight: 600; color: #475569; margin-bottom: 4px; }
.campo input, .campo select { padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
.campo input:disabled { background-color: #eee; cursor: not-allowed; }
.acciones, .botones-form { display: flex; gap: 10px; margin-top: 4px; }
button { padding: 8px 14px; cursor: pointer; border: none; border-radius: 4px; font-weight: bold; }
button:disabled { background-color: #ccc; cursor: not-allowed; }
.btn-primario { background-color: #2c6e49; color: white; }
.btn-secundario { background-color: #9e9e9e; color: white; }
.btn-guardar { background-color: #4CAF50; color: white; }
.btn-cancelar { background-color: #9e9e9e; color: white; }
.btn-editar { background-color: #2196F3; color: white; padding: 5px 10px; }
.btn-eliminar { background-color: #f44336; color: white; padding: 5px 10px; }
.btn-eliminar-stock { background-color: #b45309; color: white; padding: 5px 10px; }
.btn-principios { background-color: #607d8b; color: white; padding: 5px 10px; }
.btn-pagina { background-color: #2c6e49; color: white; margin: 0 5px; }
.paginacion { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.tabla-wrapper { overflow-x: auto; }
.tabla-inventario { width: 100%; border-collapse: collapse; margin-top: 10px; }
.tabla-inventario th, .tabla-inventario td { border: 1px solid #ddd; padding: 10px; text-align: left; vertical-align: middle; }
.tabla-inventario th { background-color: #f2f2f2; }
.celda-stock { white-space: nowrap; }
.input-stock { width: 90px; padding: 6px; border: 1px solid #ccc; border-radius: 4px; }
.celda-acciones { display: flex; flex-wrap: wrap; gap: 6px; }
.fila-seleccionada { background-color: #e8f5e9; }
.vacio { text-align: center; color: #666; margin-top: 10px; padding: 16px; }
.ayuda { color: #666; font-size: 13px; }
.exito { color: green; margin-top: 10px; font-weight: bold; }
.error { color: red; margin-top: 10px; font-weight: bold; }
.principios-panel { margin-top: 20px; padding-top: 15px; border-top: 1px solid #ddd; }
.principios-panel h4 { margin: 0 0 10px; color: #333; }
.lista-principios { list-style: none; padding: 0; margin: 10px 0 0; }
.lista-principios li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #e0e0e0; }
</style>
