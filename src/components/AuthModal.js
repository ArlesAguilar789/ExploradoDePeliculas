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
      codigo: "",
      codigoDemo: "",
      modoDemo: false,
      canjeEnRed: false,
      correoDisponible: false,
      cargandoRecuperacion: false,
      aviso: "",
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
    esRecuperacion() {
      return this.modo === "recuperar";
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
    correo() {
      this.codigoDemo = "";
      this.codigo = "";
    },
    abierto(valor) {
      if (valor) {
        this.modo = this.modoInicial;
        this.modoDemo = false;
      this.canjeEnRed = false;
        this.codigo = "";
        this.codigoDemo = "";
        this.aviso = "";
        this.mostrarContrasena = false;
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
      this.modoDemo = false;
      this.canjeEnRed = false;
      this.modo = modo;
      this.codigoDemo = "";
      this.codigo = "";
      this.contrasena = "";
      this.aviso = "";
      this.mostrarContrasena = false;
      this.error = "";
      this.errores = {};
    },
    async abrirRecuperacion() {

      this.cambiarModo("recuperar");
      this.cargandoRecuperacion = true;
      this.correoDisponible = false;
      try {
        const opciones = await Api.opcionesRecuperacion();
        if (!this.abierto || !this.esRecuperacion) return;
        this.correoDisponible = opciones.correoDisponible;
        this.modoDemo = opciones.demo;
        this.canjeEnRed = opciones.canjeEnRed;
      } catch (error) {
        if (this.esRecuperacion) this.error = error.message;
      } finally {
        this.cargandoRecuperacion = false;
      }
    },
    async pedirCodigoDemo() {
      if (this.enviando) return;
      const correo = this.correo;
      this.codigoDemo = "";
      this.codigo = "";
      this.error = "";
      this.enviando = true;
      try {
        const respuesta = await Api.solicitarCodigoDemo({ correo });
        if (this.abierto && this.esRecuperacion && this.modoDemo && this.correo === correo) {
          this.codigoDemo = respuesta.codigo;
        }
      } catch (error) {
        if (this.esRecuperacion && this.modoDemo && this.correo === correo) this.error = error.message;
      } finally {
        this.enviando = false;
      }
    },
    usarCorreoReal() {
      this.modoDemo = false;
      this.canjeEnRed = false;
      this.codigoDemo = "";
      this.codigo = "";

      this.error = "";
    },
    async pedirCodigoPorCorreo() {
      if (this.enviando) return;
      this.error = "";
      this.aviso = "";
      this.enviando = true;
      try {
        await Api.solicitarRecuperacion({ correo: this.correo });
        this.aviso = "Si existe una cuenta con ese correo, recibirás un código de un solo uso.";
      } catch (error) {
        this.error = error.message;
      } finally {
        this.enviando = false;
      }
    },
    async enviar() {
      if (this.enviando || this.cargandoRecuperacion) return;
      this.error = "";
      this.errores = {};
      this.enviando = true;
      try {
        if (this.esRecuperacion) {
          const recuperar = this.modoDemo || this.canjeEnRed ? Api.recuperarContrasenaDemo : Api.recuperarContrasena;
          await recuperar({
            correo: this.correo, codigo: this.codigo, contrasena: this.contrasena
          });
          this.cambiarModo("login");
          this.aviso = "Contraseña actualizada. Inicia sesión con tu nueva contraseña.";
          return;
        }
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
          {{ esRecuperacion ? 'Recuperar contraseña' : esRegistro ? 'Crea tu cuenta' : 'Bienvenido de vuelta' }}
        </h2>
        <p class="auth-subtitle">
          {{ esRecuperacion ? 'Escribe el código de recuperación y elige una nueva contraseña.' : motivo || (esRegistro
            ? 'Guarda favoritos, deja reseñas y arma tu biblioteca desde cualquier dispositivo.'
            : 'Entra para ver tu biblioteca, tus compras y tus reseñas.') }}
        </p>

        <div v-if="!esRecuperacion" class="auth-tabs" role="tablist">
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

          <div v-if="esRecuperacion && modoDemo">
            <button type="button" class="hero-detail-btn" :disabled="enviando || !correo.trim()" @click="pedirCodigoDemo">Generar código de prueba</button>
            <p v-if="codigoDemo" class="checkout-note" role="status">Código de prueba: <strong>{{ codigoDemo }}</strong></p>
            <p class="checkout-note">El código caduca en 10 minutos. Al usarlo se actualiza la contraseña de esta cuenta local.</p>
            <button v-if="correoDisponible" type="button" class="hero-detail-btn" @click="usarCorreoReal">Recuperar por correo</button>
          </div>
          <p v-if="esRecuperacion && canjeEnRed" class="checkout-note">
            Genera el código de prueba en la PC y escríbelo aquí para cambiar tu contraseña.
          </p>
          <button v-if="esRecuperacion && canjeEnRed && correoDisponible" type="button" class="hero-detail-btn"
            @click="usarCorreoReal">Recuperar por correo</button>
          <button v-if="esRecuperacion && !modoDemo && !canjeEnRed && correoDisponible" type="button" class="hero-detail-btn"
            :disabled="enviando" @click="pedirCodigoPorCorreo">Enviar código por correo</button>
          <p v-if="esRecuperacion && !modoDemo && !canjeEnRed && !correoDisponible && !cargandoRecuperacion" class="checkout-note">
            El envío de códigos por correo todavía no está configurado.
          </p>

          <label v-if="esRecuperacion" class="auth-field">
            <span>Código de recuperación</span>
            <input v-model.trim="codigo" type="password" maxlength="43" autocomplete="off" required>
          </label>

          <label class="auth-field" :class="{ 'has-error': errores.contrasena }">
            <span>{{ esRecuperacion ? 'Nueva contraseña' : 'Contraseña' }}</span>
            <div class="auth-password">
              <input
                v-model="contrasena"
                :type="mostrarContrasena ? 'text' : 'password'"
                :autocomplete="esRegistro || esRecuperacion ? 'new-password' : 'current-password'"
                maxlength="72"
                :placeholder="esRegistro || esRecuperacion ? 'Mínimo 8 caracteres, con letras y números' : 'Tu contraseña'"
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

          <p v-if="aviso" class="auth-subtitle" role="status">{{ aviso }}</p>
          <p v-if="error && !Object.keys(errores).length" class="auth-error" role="alert">{{ error }}</p>

          <button type="submit" class="auth-submit" :disabled="enviando || cargandoRecuperacion || (esRecuperacion && (modoDemo ? !codigoDemo : !canjeEnRed && !correoDisponible))">
            {{ enviando ? 'Un momento…' : (esRecuperacion ? 'Cambiar contraseña' : esRegistro ? 'Crear cuenta' : 'Entrar') }}
          </button>
        </form>

        <p v-if="modo === 'login'" class="auth-switch">
          <button type="button" @click="abrirRecuperacion">¿Olvidaste tu contraseña?</button>
        </p>
        <p class="auth-switch">
          <template v-if="esRecuperacion"><button type="button" @click="cambiarModo('login')">Volver a iniciar sesión</button></template>
          <template v-else-if="esRegistro">¿Ya tienes cuenta? <button type="button" @click="cambiarModo('login')">Inicia sesión</button></template>
          <template v-else>¿Aún no tienes cuenta? <button type="button" @click="cambiarModo('registro')">Regístrate gratis</button></template>
        </p>
      </div>
    </div>
  `
};
