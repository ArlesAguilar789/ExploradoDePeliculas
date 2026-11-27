const EtiquetasPuntuacion = ["", "Muy mala", "Mala", "Regular", "Buena", "Excelente"];

const ResenasPanel = {
  name: "ResenasPanel",
  props: {
    obraId: {
      type: Number,
      required: true
    },
    resenas: {
      type: Object,
      default: null
    },
    usuario: {
      type: Object,
      default: null
    }
  },
  emits: ["actualizado", "pedir-login"],
  data() {
    return {
      etiquetas: EtiquetasPuntuacion,
      puntuacion: 0,
      hover: 0,
      comentario: "",
      editando: false,
      guardando: false,
      error: "",
      errores: {}
    };
  },
  computed: {
    miResena() {
      return this.resenas ? this.resenas.lista.find((r) => r.esMia) || null : null;
    },
    otras() {
      return this.resenas ? this.resenas.lista.filter((r) => !r.esMia) : [];
    },
    promedioTexto() {
      return this.resenas && this.resenas.promedio !== null
        ? this.resenas.promedio.toFixed(1)
        : "—";
    },
    veredicto() {
      if (!this.resenas || this.resenas.promedio === null) return "Sin calificar todavía";
      return EtiquetasPuntuacion[Math.round(this.resenas.promedio)];
    },
    mostrarFormulario() {
      return this.usuario && (!this.miResena || this.editando);
    },
    estrellaVisible() {
      return this.hover || this.puntuacion;
    }
  },
  watch: {
    obraId: {
      immediate: true,
      handler() {
        this.reiniciar();
      }
    }
  },
  methods: {
    formatearFecha,
    reiniciar() {
      this.puntuacion = 0;
      this.hover = 0;
      this.comentario = "";
      this.editando = false;
      this.error = "";
      this.errores = {};
    },
    porcentaje(cantidad) {
      if (!this.resenas || !this.resenas.total) return 0;
      return Math.round((cantidad / this.resenas.total) * 100);
    },
    empezarEdicion() {
      this.puntuacion = this.miResena.puntuacion;
      this.comentario = this.miResena.comentario;
      this.editando = true;
    },
    async guardar() {
      this.error = "";
      this.errores = {};
      this.guardando = true;
      try {
        const resumen = await Api.guardarResena(this.obraId, {
          puntuacion: this.puntuacion,
          comentario: this.comentario
        });
        this.reiniciar();
        this.$emit("actualizado", resumen);
      } catch (e) {
        if (e.estado === 401) this.$emit("pedir-login");
        this.error = e.message;
        this.errores = e.campos || {};
      } finally {
        this.guardando = false;
      }
    },
    async eliminar() {
      this.guardando = true;
      try {
        const resumen = await Api.borrarResena(this.obraId);
        this.reiniciar();
        this.$emit("actualizado", resumen);
      } catch (e) {
        this.error = e.message;
      } finally {
        this.guardando = false;
      }
    }
  },
  template: `
    <div class="reviews-block">
      <div class="reviews-head">
        <h3 class="modal-section-label">Reseñas de la comunidad</h3>
      </div>

      <div class="reviews-summary">
        <div class="reviews-score">
          <span class="reviews-score-num">{{ promedioTexto }}</span>
          <span class="reviews-stars" :style="{ '--valor': resenas && resenas.promedio ? resenas.promedio : 0 }" aria-hidden="true"></span>
          <span class="reviews-verdict">{{ veredicto }}</span>
          <span class="reviews-count">{{ resenas ? resenas.total : 0 }} {{ resenas && resenas.total === 1 ? 'reseña' : 'reseñas' }}</span>
        </div>
        <div class="reviews-bars">
          <div v-for="n in [5,4,3,2,1]" :key="n" class="reviews-bar-row">
            <span>{{ n }}★</span>
            <span class="reviews-bar"><i :style="{ width: porcentaje(resenas ? resenas.distribucion[n-1] : 0) + '%' }"></i></span>
            <span class="reviews-bar-count">{{ resenas ? resenas.distribucion[n-1] : 0 }}</span>
          </div>
        </div>
      </div>

      <div v-if="!usuario" class="reviews-cta">
        <span>¿Ya la viste? Cuéntale a los demás qué te pareció.</span>
        <button type="button" class="trailer-ctrl-btn" @click="$emit('pedir-login')">Inicia sesión para reseñar</button>
      </div>

      <div v-else-if="miResena && !editando" class="review-item review-mine">
        <div class="review-meta">
          <strong>Tu reseña</strong>
          <span class="review-stars">{{ '★'.repeat(miResena.puntuacion) }}<em>{{ '★'.repeat(5 - miResena.puntuacion) }}</em></span>
          <span class="review-date">{{ formatearFecha(miResena.fecha) }}{{ miResena.editada ? ' · editada' : '' }}</span>
        </div>
        <p class="review-text">{{ miResena.comentario }}</p>
        <div class="review-actions">
          <button type="button" class="trailer-ctrl-btn" @click="empezarEdicion">Editar</button>
          <button type="button" class="trailer-ctrl-btn" :disabled="guardando" @click="eliminar">Eliminar</button>
        </div>
      </div>

      <form v-if="mostrarFormulario" class="review-form" @submit.prevent="guardar" novalidate>
        <div class="review-star-picker" @mouseleave="hover = 0" role="radiogroup" aria-label="Calificación">
          <button
            v-for="n in 5"
            :key="n"
            type="button"
            role="radio"
            :aria-checked="puntuacion === n"
            :aria-label="n + ' estrellas'"
            :class="{ 'is-on': n <= estrellaVisible }"
            @mouseenter="hover = n"
            @click="puntuacion = n"
          >★</button>
          <span class="review-star-label">{{ estrellaVisible ? etiquetas[estrellaVisible] : 'Elige tu calificación' }}</span>
        </div>
        <small v-if="errores.puntuacion" class="field-error">{{ errores.puntuacion }}</small>

        <textarea
          v-model="comentario"
          class="review-textarea"
          maxlength="1000"
          rows="3"
          placeholder="¿Qué te gustó? ¿Qué no? Evita spoilers."
        ></textarea>
        <div class="review-form-foot">
          <small v-if="errores.comentario" class="field-error">{{ errores.comentario }}</small>
          <small v-else-if="error" class="field-error">{{ error }}</small>
          <span class="review-counter">{{ comentario.length }}/1000</span>
        </div>

        <div class="review-actions">
          <button v-if="editando" type="button" class="trailer-ctrl-btn" @click="reiniciar">Cancelar</button>
          <button type="submit" class="hero-play-btn" :disabled="guardando">
            {{ guardando ? 'Guardando…' : (editando ? 'Actualizar reseña' : 'Publicar reseña') }}
          </button>
        </div>
      </form>

      <ul v-if="otras.length" class="review-list">
        <li v-for="r in otras" :key="r.id" class="review-item">
          <div class="review-meta">
            <span class="review-avatar">{{ r.autor.charAt(0).toUpperCase() }}</span>
            <strong>{{ r.autor }}</strong>
            <span class="review-stars">{{ '★'.repeat(r.puntuacion) }}<em>{{ '★'.repeat(5 - r.puntuacion) }}</em></span>
            <span class="review-date">{{ formatearFecha(r.fecha) }}{{ r.editada ? ' · editada' : '' }}</span>
          </div>
          <p class="review-text">{{ r.comentario }}</p>
        </li>
      </ul>
      <p v-else-if="resenas && resenas.total === 0" class="reviews-empty">Nadie ha reseñado esta obra todavía. Sé el primero.</p>
    </div>
  `
};
