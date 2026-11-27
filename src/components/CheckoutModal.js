const CheckoutModal = {
  name: "CheckoutModal",
  props: {
    producto: {
      type: Object,
      default: null
    },
    metodosPago: {
      type: Array,
      default: () => []
    }
  },
  emits: ["cerrar", "comprado"],
  data() {
    return {
      metodo: "",
      procesando: false,
      error: "",
      recibo: null
    };
  },
  computed: {
    esMembresia() {
      return this.producto && this.producto.tipo === "Membresia";
    },
    concepto() {
      if (!this.producto) return "";
      return this.esMembresia
        ? "Membresía " + this.producto.plan.nombre
        : this.producto.obra.titulo;
    },
    detalle() {
      if (!this.producto) return "";
      return this.esMembresia
        ? this.producto.plan.descripcion
        : this.producto.obra.tipo + " · " + this.producto.obra.anio + " · acceso permanente";
    },
    monto() {
      if (!this.producto) return 0;
      return this.esMembresia ? this.producto.plan.precio : this.producto.obra.precio;
    }
  },
  watch: {
    producto(valor) {
      if (valor) {
        this.metodo = this.metodosPago[0] || "";
        this.error = "";
        this.recibo = null;
        this.procesando = false;
      }
    }
  },
  methods: {
    formatearPrecio,
    formatearFecha,
    async confirmar() {
      this.error = "";
      this.procesando = true;
      try {
        const cuerpo = this.esMembresia
          ? { tipo: "Membresia", planId: this.producto.plan.id, metodoPago: this.metodo }
          : { tipo: "Individual", obraId: this.producto.obra.id, metodoPago: this.metodo };
        await new Promise((r) => setTimeout(r, 650));
        this.recibo = await Api.comprar(cuerpo);
        this.$emit("comprado", this.recibo);
      } catch (e) {
        this.error = e.message;
      } finally {
        this.procesando = false;
      }
    }
  },
  template: `
    <div v-if="producto" class="modal-backdrop checkout-backdrop" @click.self="$emit('cerrar')">
      <div class="checkout-card" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <button type="button" class="auth-close" aria-label="Cerrar" @click="$emit('cerrar')">×</button>

        <template v-if="!recibo">
          <span class="modal-section-label">Compra simulada</span>
          <h2 id="checkout-title" class="checkout-title">Confirmar pedido</h2>

          <div class="checkout-summary">
            <img v-if="!esMembresia" :src="producto.obra.imagen" :alt="producto.obra.titulo" class="checkout-thumb">
            <div v-else class="checkout-plan-badge">{{ producto.plan.nombre }}</div>
            <div class="checkout-summary-text">
              <strong>{{ concepto }}</strong>
              <span>{{ detalle }}</span>
            </div>
            <span class="checkout-amount">{{ formatearPrecio(monto) }}</span>
          </div>

          <fieldset class="checkout-methods">
            <legend>Método de pago</legend>
            <label v-for="m in metodosPago" :key="m" class="checkout-method" :class="{ 'is-active': metodo === m }">
              <input type="radio" name="metodo" :value="m" v-model="metodo">
              <span>{{ m }}</span>
            </label>
          </fieldset>

          <p class="checkout-note">No se realiza ningún cargo real. La operación solo queda registrada en tu historial.</p>
          <p v-if="error" class="auth-error" role="alert">{{ error }}</p>

          <div class="checkout-actions">
            <button type="button" class="hero-detail-btn" @click="$emit('cerrar')">Cancelar</button>
            <button type="button" class="hero-play-btn" :disabled="procesando || !metodo" @click="confirmar">
              {{ procesando ? 'Procesando…' : 'Pagar ' + formatearPrecio(monto) }}
            </button>
          </div>
        </template>

        <div v-else class="checkout-success">
          <div class="checkout-check">✓</div>
          <h2 class="checkout-title">¡Listo!</h2>
          <p>{{ recibo.concepto }} ya está en tu cuenta.</p>
          <dl class="checkout-receipt">
            <div><dt>Referencia</dt><dd>{{ recibo.referencia }}</dd></div>
            <div><dt>Total</dt><dd>{{ formatearPrecio(recibo.monto) }}</dd></div>
            <div><dt>Fecha</dt><dd>{{ formatearFecha(recibo.fecha, true) }}</dd></div>
            <div v-if="recibo.vigenciaHasta"><dt>Vigente hasta</dt><dd>{{ formatearFecha(recibo.vigenciaHasta) }}</dd></div>
          </dl>
          <button type="button" class="hero-play-btn" @click="$emit('cerrar')">Continuar</button>
        </div>
      </div>
    </div>
  `
};
