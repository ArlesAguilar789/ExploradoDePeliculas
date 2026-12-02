const CuentaPanel = {
  name: "CuentaPanel",
  props: {
    abierto: {
      type: Boolean,
      default: false
    },
    cuenta: {
      type: Object,
      default: null
    },
    planes: {
      type: Array,
      default: () => []
    },
    version: {
      type: Number,
      default: 0
    }
  },
  emits: ["cerrar", "comprar-plan", "seleccionar-obra", "cerrar-sesion"],
  data() {
    return {
      pestana: "resumen",
      compras: [],
      cargando: false,
      error: ""
    };
  },
  computed: {
    iniciales() {
      if (!this.cuenta) return "";
      return this.cuenta.usuario.nombre
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join("");
    },
    diasRestantes() {
      if (!this.cuenta || !this.cuenta.membresia) return 0;
      const ms = new Date(this.cuenta.membresia.hasta) - Date.now();
      return Math.max(0, Math.ceil(ms / 86400000));
    }
  },
  watch: {
    abierto(valor) {
      if (valor) {
        this.pestana = "resumen";
        this.cargarCompras();
      }
    },
    version() {
      if (this.abierto) this.cargarCompras();
    }
  },
  methods: {
    formatearPrecio,
    formatearFecha,
    async cargarCompras() {
      this.cargando = true;
      this.error = "";
      try {
        this.compras = await Api.historialCompras();
      } catch (e) {
        this.error = e.message;
      } finally {
        this.cargando = false;
      }
    }
  },
  template: `
    <div v-if="abierto && cuenta" class="drawer-backdrop" @click.self="$emit('cerrar')">
      <aside class="account-drawer" role="dialog" aria-modal="true" aria-label="Mi cuenta">
        <header class="account-head">
          <div class="account-avatar">{{ iniciales }}</div>
          <div class="account-id">
            <strong>{{ cuenta.usuario.nombre }}</strong>
            <span>{{ cuenta.usuario.correo }}</span>
          </div>
          <button type="button" class="auth-close" aria-label="Cerrar" @click="$emit('cerrar')">×</button>
        </header>

        <nav class="account-tabs">
          <button type="button" :class="{ 'is-active': pestana === 'resumen' }" @click="pestana = 'resumen'">Resumen</button>
          <button type="button" :class="{ 'is-active': pestana === 'historial' }" @click="pestana = 'historial'">
            Historial <span class="type-tab-count">{{ compras.length }}</span>
          </button>
        </nav>

        <section v-if="pestana === 'resumen'" class="account-body">
          <div class="membership-card" :class="{ 'is-active': cuenta.membresia }">
            <template v-if="cuenta.membresia">
              <span class="modal-section-label">Membresía activa</span>
              <strong class="membership-plan">Plan {{ cuenta.membresia.plan }}</strong>
              <span>Vigente hasta el {{ formatearFecha(cuenta.membresia.hasta) }} · {{ diasRestantes }} días restantes</span>
            </template>
            <template v-else>
              <span class="modal-section-label">Sin membresía</span>
              <strong class="membership-plan">Todo el catálogo, un solo pago</strong>
              <span>Elige un plan para desbloquear todas las películas y series del archivo.</span>
            </template>
          </div>

          <div class="plan-grid">
            <div v-for="plan in planes" :key="plan.id" class="plan-card">
              <span class="plan-name">{{ plan.nombre }}</span>
              <span class="plan-price">{{ formatearPrecio(plan.precio) }}</span>
              <span class="plan-desc">{{ plan.descripcion }}</span>
              <button type="button" class="hero-play-btn" @click="$emit('comprar-plan', plan)">
                {{ cuenta.membresia ? 'Extender' : 'Suscribirme' }}
              </button>
            </div>
          </div>

          <div class="account-stats">
            <div><strong>{{ cuenta.biblioteca.length }}</strong><span>obras compradas</span></div>
            <div><strong>{{ cuenta.totalResenas }}</strong><span>reseñas escritas</span></div>
            <div><strong>{{ formatearPrecio(cuenta.totalGastado) }}</strong><span>en compras simuladas</span></div>
          </div>

          <p class="account-since">Miembro desde {{ formatearFecha(cuenta.usuario.fechaRegistro) }}</p>
          <button type="button" class="clear-favorites-btn account-logout" @click="$emit('cerrar-sesion')">Cerrar sesión</button>
        </section>

        <section v-else class="account-body">
          <p v-if="cargando" class="account-empty">Cargando historial…</p>
          <p v-else-if="error" class="auth-error">{{ error }}</p>
          <p v-else-if="compras.length === 0" class="account-empty">Aún no has hecho compras.</p>
          <ul v-else class="history-list">
            <li v-for="c in compras" :key="c.id" class="history-item">
              <img v-if="c.obra" :src="c.obra.imagen" :alt="c.obra.titulo" class="history-thumb" @click="$emit('seleccionar-obra', c.obra.id)">
              <div v-else class="history-thumb history-thumb-plan">{{ c.plan.nombre.charAt(0) }}</div>
              <div class="history-info">
                <strong>{{ c.obra ? c.obra.titulo : 'Membresía ' + c.plan.nombre }}</strong>
                <span>{{ formatearFecha(c.fecha, true) }} · {{ c.metodoPago }}</span>
                <span v-if="c.plan" class="history-extra">Del {{ formatearFecha(c.plan.inicio) }} al {{ formatearFecha(c.plan.fin) }}</span>
                <span class="history-ref">Ref. {{ c.referencia }}</span>
              </div>
              <span class="history-amount">{{ formatearPrecio(c.monto) }}</span>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  `
};
