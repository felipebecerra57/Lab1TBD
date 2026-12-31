<template>
  <div class="login-wrapper">
    <div class="login-card">
      <div class="login-header">
        <h2>🐾 Veterinaria TBD</h2>
        <p>Crear cuenta de tutor</p>
      </div>

      <form @submit.prevent="registrar" class="login-form">
        <div class="form-group">
          <label for="email">Correo electrónico</label>
          <input id="email" type="email" v-model="form.email" maxlength="100" required />
        </div>
        <div class="form-group">
          <label for="rut">RUT</label>
          <input id="rut" type="text" v-model="form.rut" maxlength="20" placeholder="12.345.678-9" required />
        </div>
        <div class="form-group">
          <label for="telefono">Teléfono</label>
          <input id="telefono" type="tel" v-model="form.telefono" maxlength="20" placeholder="+56912345678" required />
        </div>
        <div class="form-group">
          <label for="password">Contraseña</label>
          <input id="password" type="password" v-model="form.password" minlength="6" required />
        </div>
        <div class="form-group">
          <label for="confirmacion">Repite la contraseña</label>
          <input id="confirmacion" type="password" v-model="form.confirmacion" minlength="6" required />
        </div>

        <button type="submit" class="btn-login" :disabled="enviando">
          {{ enviando ? 'Creando cuenta...' : 'Crear cuenta' }}
        </button>
      </form>

      <p class="enlace-registro">
        ¿Ya tienes cuenta? <router-link to="/login">Inicia sesión</router-link>
      </p>
      <p v-if="error" class="error-message">{{ error }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import api from '../services/api';

const router = useRouter();
const form = reactive({ email: '', rut: '', telefono: '', password: '', confirmacion: '' });
const error = ref('');
const enviando = ref(false);

async function registrar() {
  error.value = '';
  if (form.password !== form.confirmacion) {
    error.value = 'Las contraseñas no coinciden.';
    return;
  }
  enviando.value = true;
  try {
    const { confirmacion, ...datos } = form;
    await api.post('/auth/register', datos);
    router.push({ path: '/login', query: { registrado: '1' } });
  } catch (e) {
    error.value = e.response?.data?.error || 'No se pudo crear la cuenta.';
  } finally {
    enviando.value = false;
  }
}
</script>

<style scoped>
/* Contenedor que ocupa toda la pantalla para centrar la tarjeta */
.login-wrapper {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background-color: #f5f7fa;
}

/* Tarjeta principal del formulario */
.login-card {
  background: white;
  padding: 2.5rem;
  border-radius: 8px;
  box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
  width: 100%;
  max-width: 400px;
}

/* Encabezado del login */
.login-header {
  text-align: center;
  margin-bottom: 2rem;
  color: #2c3e50;
}

.login-header h2 {
  margin: 0;
  font-size: 1.8rem;
  font-weight: 700;
}

.login-header p {
  margin: 0.5rem 0 0;
  color: #7f8c8d;
  font-size: 0.95rem;
}

/* Estructura del formulario */
.login-form {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.form-group label {
  font-weight: 600;
  color: #2c3e50;
  font-size: 0.9rem;
}

/* Campos de texto */
.form-group input {
  padding: 0.75rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 1rem;
  transition: border-color 0.3s, box-shadow 0.3s;
}

.form-group input:focus {
  outline: none;
  border-color: #42b983;
  box-shadow: 0 0 0 3px rgba(66, 185, 131, 0.15);
}

.enlace-registro, .exito-message {
  text-align: center;
  margin: 1rem 0 0;
  font-size: 0.9rem;
}

.exito-message {
  color: #1e7a50;
}

/* Botón principal (mismo verde que el Navbar) */
.btn-login {
  background-color: #42b983;
  color: white;
  border: none;
  padding: 0.75rem;
  font-size: 1rem;
  font-weight: bold;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.3s;
  margin-top: 0.5rem;
}

.btn-login:hover {
  background-color: #3aa876;
}

/* Mensaje de error */
.error-message {
  color: #e74c3c;
  background-color: #fdeaea;
  padding: 0.75rem;
  border-radius: 4px;
  text-align: center;
  margin-top: 1.5rem;
  font-weight: 500;
  font-size: 0.9rem;
  border: 1px solid #fad2d2;
}
</style>