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
      pago: {},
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
    metodo() {
      this.pago = {};
      this.error = "";
    },
    producto(valor) {
      if (valor) {
        this.metodo = this.metodosPago[0] || "";
        this.pago = {};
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
      if (this.procesando) return;
      this.error = "";
      this.procesando = true;
      try {
        const cuerpo = this.esMembresia
          ? { tipo: "Membresia", planId: this.producto.plan.id, metodoPago: this.metodo }
          : { tipo: "Individual", obraId: this.producto.obra.id, metodoPago: this.metodo };
        cuerpo.pagoSimulado = this.pago;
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

          <form class="auth-form" @submit.prevent="confirmar" autocomplete="off">
            <fieldset class="checkout-methods" :disabled="procesando">
              <legend>Método de pago</legend>
              <label v-for="m in metodosPago" :key="m" class="checkout-method" :class="{ 'is-active': metodo === m }">
                <input type="radio" name="metodo" :value="m" v-model="metodo">
                <span>{{ m }}</span>
              </label>
            </fieldset>

            <div v-if="metodo === 'Tarjeta de prueba'" class="auth-form">
              <p class="checkout-note">Datos de prueba: 4242 4242 4242 4242 · 12/99 · 123</p>
              <label class="auth-field"><span>Número de tarjeta de prueba</span>
                <input v-model.trim="pago.numero" inputmode="numeric" maxlength="19" pattern="4242 ?4242 ?4242 ?4242" title="Usa el número de tarjeta de prueba indicado" autocomplete="off" required>
              </label>
              <label class="auth-field"><span>Vencimiento de prueba</span>
                <input v-model.trim="pago.vencimiento" placeholder="MM/AA" maxlength="5" pattern="12/99" title="Usa 12/99 como vencimiento de prueba" autocomplete="off" required>
              </label>
              <label class="auth-field"><span>CVV de prueba</span>
                <input v-model.trim="pago.cvv" inputmode="numeric" maxlength="3" pattern="123" title="Usa 123 como CVV de prueba" autocomplete="off" required>
              </label>
            </div>
            <label v-else-if="metodo === 'PayPal simulado'" class="auth-field">
              <span>Correo de prueba de PayPal</span>
              <input v-model.trim="pago.correo" type="email" placeholder="demo@example.test" maxlength="120" autocomplete="off" required>
            </label>
            <label v-else-if="metodo === 'Saldo de regalo'" class="auth-field">
              <span>Código de saldo de prueba</span>
              <input v-model.trim="pago.codigo" placeholder="CINE-DEMO" maxlength="20" autocomplete="off" required>
            </label>

            <p class="checkout-note">Usa únicamente los datos de prueba indicados. No se realiza ningún cargo real.</p>
            <p v-if="error" class="auth-error" role="alert">{{ error }}</p>

            <div class="checkout-actions">
              <button type="button" class="hero-detail-btn" @click="$emit('cerrar')">Cancelar</button>
              <button type="submit" class="hero-play-btn" :disabled="procesando || !metodo">
                {{ procesando ? 'Procesando…' : 'Pagar ' + formatearPrecio(monto) }}
              </button>
            </div>
          </form>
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
