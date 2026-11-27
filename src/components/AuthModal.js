const AuthModal = {
  name: "AuthModal",
  props: {
    abierto: {
      type: Boolean,
      default: false
    },
    modoInicial: {
      type: String,
      default: "login"
    },
    motivo: {
      type: String,
      default: ""
    }
  },
  emits: ["cerrar", "autenticado"],
  data() {
    return {
      modo: "login",
      nombre: "",
      correo: "",
      contrasena: "",
      mostrarContrasena: false,
      enviando: false,
      error: "",
      errores: {}
    };
  },
  computed: {
    esRegistro() {
      return this.modo === "registro";
    },
    fuerza() {
      const c = this.contrasena;
      if (!c) return 0;
      let puntos = 0;
      if (c.length >= 8) puntos++;
      if (c.length >= 12) puntos++;
      if (/[A-Z]/.test(c) && /[a-z]/.test(c)) puntos++;
      if (/\d/.test(c) && /[^A-Za-z0-9]/.test(c)) puntos++;
      return puntos;
    },
    etiquetaFuerza() {
      return ["", "Débil", "Aceptable", "Buena", "Muy segura"][this.fuerza];
    }
  },
  watch: {
    abierto(valor) {
      if (valor) {
        this.modo = this.modoInicial;
        this.error = "";
        this.errores = {};
        this.contrasena = "";
        this.$nextTick(() => {
          const campo = this.$el && this.$el.querySelector && this.$el.querySelector("input");
          if (campo) campo.focus();
        });
      }
    }
  },
  methods: {
    cambiarModo(modo) {
      this.modo = modo;
      this.error = "";
      this.errores = {};
    },
    async enviar() {
      this.error = "";
      this.errores = {};
      this.enviando = true;
      try {
        const respuesta = this.esRegistro
          ? await Api.registrar({ nombre: this.nombre, correo: this.correo, contrasena: this.contrasena })
          : await Api.iniciarSesion({ correo: this.correo, contrasena: this.contrasena });
        this.contrasena = "";
        this.$emit("autenticado", { usuario: respuesta.usuario, nuevo: this.esRegistro });
      } catch (e) {
        this.error = e.message;
        this.errores = e.campos || {};
      } finally {
        this.enviando = false;
      }
    }
  },
  template: `
    <div v-if="abierto" class="modal-backdrop auth-backdrop" @click.self="$emit('cerrar')">
      <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" class="auth-close" aria-label="Cerrar" @click="$emit('cerrar')">×</button>

        <div class="auth-brand">
          <span class="brand-indicator"></span>
          <span class="brand-title">Big Cinema</span>
        </div>

        <h2 id="auth-title" class="auth-title">
          {{ esRegistro ? 'Crea tu cuenta' : 'Bienvenido de vuelta' }}
        </h2>
        <p class="auth-subtitle">
          {{ motivo || (esRegistro
            ? 'Guarda favoritos, deja reseñas y arma tu biblioteca desde cualquier dispositivo.'
            : 'Entra para ver tu biblioteca, tus compras y tus reseñas.') }}
        </p>

        <div class="auth-tabs" role="tablist">
          <button type="button" role="tab" :class="{ 'is-active': !esRegistro }" :aria-selected="!esRegistro" @click="cambiarModo('login')">Iniciar sesión</button>
          <button type="button" role="tab" :class="{ 'is-active': esRegistro }" :aria-selected="esRegistro" @click="cambiarModo('registro')">Registrarme</button>
        </div>

        <form class="auth-form" @submit.prevent="enviar" novalidate>
          <label v-if="esRegistro" class="auth-field" :class="{ 'has-error': errores.nombre }">
            <span>Nombre</span>
            <input v-model="nombre" type="text" autocomplete="name" maxlength="80" placeholder="Cómo quieres que te llamemos" required>
            <small v-if="errores.nombre">{{ errores.nombre }}</small>
          </label>

          <label class="auth-field" :class="{ 'has-error': errores.correo }">
            <span>Correo electrónico</span>
            <input v-model="correo" type="email" autocomplete="email" maxlength="120" placeholder="tu@correo.com" required>
            <small v-if="errores.correo">{{ errores.correo }}</small>
          </label>

          <label class="auth-field" :class="{ 'has-error': errores.contrasena }">
            <span>Contraseña</span>
            <div class="auth-password">
              <input
                v-model="contrasena"
                :type="mostrarContrasena ? 'text' : 'password'"
                :autocomplete="esRegistro ? 'new-password' : 'current-password'"
                maxlength="72"
                :placeholder="esRegistro ? 'Mínimo 8 caracteres, con letras y números' : 'Tu contraseña'"
                required
              >
              <button type="button" class="auth-toggle-pass" @click="mostrarContrasena = !mostrarContrasena">
                {{ mostrarContrasena ? 'Ocultar' : 'Mostrar' }}
              </button>
            </div>
            <small v-if="errores.contrasena">{{ errores.contrasena }}</small>
            <div v-if="esRegistro && contrasena" class="auth-strength" :data-nivel="fuerza">
              <span class="auth-strength-bar"><i v-for="n in 4" :key="n" :class="{ on: n <= fuerza }"></i></span>
              <span>{{ etiquetaFuerza }}</span>
            </div>
          </label>

          <p v-if="error && !Object.keys(errores).length" class="auth-error" role="alert">{{ error }}</p>

          <button type="submit" class="auth-submit" :disabled="enviando">
            {{ enviando ? 'Un momento…' : (esRegistro ? 'Crear cuenta' : 'Entrar') }}
          </button>
        </form>

        <p class="auth-switch">
          <template v-if="esRegistro">¿Ya tienes cuenta? <button type="button" @click="cambiarModo('login')">Inicia sesión</button></template>
          <template v-else>¿Aún no tienes cuenta? <button type="button" @click="cambiarModo('registro')">Regístrate gratis</button></template>
        </p>
      </div>
    </div>
  `
};
