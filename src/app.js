const { createApp, ref, computed, onMounted, onUnmounted, watch } = Vue;

function normalizarTexto(texto) {
  if (!texto) return "";
  return texto
    .toString()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function coincideBusqueda(item, consulta) {
  if (!consulta) return true;
  return (
    normalizarTexto(item.titulo).includes(consulta) ||
    normalizarTexto(item.director).includes(consulta) ||
    normalizarTexto(item.genero).includes(consulta)
  );
}

const app = createApp({
  components: {
    MediaCard,
    SearchBar,
    FilterToolbar,
    DetailModal,
    AuthModal,
    CheckoutModal,
    CuentaPanel
  },
  setup() {
    const catalogo = ref([]);
    const resultados = ref([]);
    const cargandoCatalogo = ref(true);
    const cargandoResultados = ref(false);
    const errorCatalogo = ref("");

    const usuario = ref(null);
    const cuenta = ref(null);
    const idsFavoritos = ref(new Set());
    const planes = ref([]);
    const metodosPago = ref([]);

    const terminoBusqueda = ref("");
    const tipoActivo = ref("Todos");
    const generoActivo = ref("Todos");
    const ordenActivo = ref("archivo");
    const idDestacadoActivo = ref(1);
    const obraSeleccionada = ref(null);
    const cargandoDetalle = ref(false);
    const iniciarTrailerEnModal = ref(false);

    const authAbierto = ref(false);
    const authModo = ref("login");
    const authMotivo = ref("");
    let accionPendiente = null;

    const productoCompra = ref(null);
    const cuentaAbierta = ref(false);
    const versionCompras = ref(0);
    const avisos = ref([]);

    function avisar(texto, tipo = "info") {
      const id = Date.now() + Math.random();
      avisos.value = [...avisos.value, { id, texto, tipo }];
      setTimeout(() => {
        avisos.value = avisos.value.filter((a) => a.id !== id);
      }, 3800);
    }

    const idsBiblioteca = computed(() => new Set(cuenta.value ? cuenta.value.biblioteca : []));
    const tieneMembresia = computed(() => Boolean(cuenta.value && cuenta.value.membresia));

    function estaEnBiblioteca(id) {
      return tieneMembresia.value || idsBiblioteca.value.has(id);
    }

    const favoritos = computed(() =>
      catalogo.value.filter((item) => idsFavoritos.value.has(item.id))
    );

    const biblioteca = computed(() =>
      catalogo.value.filter((item) => idsBiblioteca.value.has(item.id))
    );

    async function cargarCatalogo() {
      cargandoCatalogo.value = true;
      errorCatalogo.value = "";
      try {
        const [obras, datosPlanes] = await Promise.all([Api.obras(), Api.planes()]);
        catalogo.value = obras;
        resultados.value = obras;
        planes.value = datosPlanes.planes;
        metodosPago.value = datosPlanes.metodosPago;
        if (!obras.some((o) => o.id === idDestacadoActivo.value) && obras.length) {
          idDestacadoActivo.value = (obras.find((o) => o.destacado) || obras[0]).id;
        }
      } catch (e) {
        errorCatalogo.value = e.message;
      } finally {
        cargandoCatalogo.value = false;
      }
    }

    let turnoBusqueda = 0;
    let temporizadorBusqueda = null;

    function buscarEnServidor() {
      clearTimeout(temporizadorBusqueda);
      temporizadorBusqueda = setTimeout(async () => {
        const turno = ++turnoBusqueda;
        cargandoResultados.value = true;
        try {
          const datos = await Api.obras({
            q: terminoBusqueda.value.trim(),
            tipo: tipoActivo.value,
            genero: generoActivo.value,
            orden: ordenActivo.value
          });
          if (turno === turnoBusqueda) resultados.value = datos;
        } catch (e) {
          if (turno === turnoBusqueda) avisar(e.message, "error");
        } finally {
          if (turno === turnoBusqueda) cargandoResultados.value = false;
        }
      }, 220);
    }

    watch([terminoBusqueda, tipoActivo, generoActivo, ordenActivo], buscarEnServidor);

    async function cargarDatosUsuario() {
      if (!usuario.value) {
        cuenta.value = null;
        idsFavoritos.value = new Set();
        return;
      }
      try {
        const [datosCuenta, favs] = await Promise.all([Api.cuenta(), Api.favoritos()]);
        cuenta.value = datosCuenta;
        idsFavoritos.value = new Set(favs);
      } catch (e) {
        if (e.estado === 401) {
          usuario.value = null;
          cuenta.value = null;
          idsFavoritos.value = new Set();
        }
      }
    }

    async function refrescarCuenta() {
      if (!usuario.value) return;
      try {
        cuenta.value = await Api.cuenta();
      } catch {}
    }

    function pedirLogin(motivo = "", accion = null, modo = "login") {
      authMotivo.value = motivo;
      authModo.value = modo;
      accionPendiente = accion;
      authAbierto.value = true;
    }

    function cerrarAuth() {
      authAbierto.value = false;
      accionPendiente = null;
    }

    async function alAutenticar({ usuario: datos, nuevo }) {
      usuario.value = datos;
      authAbierto.value = false;
      avisar(nuevo ? "Cuenta creada. ¡Bienvenido, " + datos.nombre + "!" : "Hola de nuevo, " + datos.nombre, "ok");
      await cargarDatosUsuario();
      if (obraSeleccionada.value) recargarDetalle();
      const accion = accionPendiente;
      accionPendiente = null;
      if (accion) accion();
    }

    async function cerrarSesion() {
      try {
        await Api.cerrarSesion();
      } catch {}
      usuario.value = null;
      cuenta.value = null;
      idsFavoritos.value = new Set();
      cuentaAbierta.value = false;
      if (obraSeleccionada.value) recargarDetalle();
      avisar("Sesión cerrada");
    }

    async function alternarFavorito(id) {
      if (!usuario.value) {
        pedirLogin("Inicia sesión para guardar tus favoritos en tu cuenta.", () => alternarFavorito(id));
        return;
      }
      const anterior = idsFavoritos.value;
      const siguiente = new Set(anterior);
      const quitar = siguiente.has(id);
      quitar ? siguiente.delete(id) : siguiente.add(id);
      idsFavoritos.value = siguiente;

      try {
        const ids = quitar ? await Api.quitarFavorito(id) : await Api.agregarFavorito(id);
        idsFavoritos.value = new Set(ids);
      } catch (e) {
        idsFavoritos.value = anterior;
        avisar(e.message, "error");
      }
    }

    async function limpiarFavoritos() {
      try {
        await Api.vaciarFavoritos();
        idsFavoritos.value = new Set();
      } catch (e) {
        avisar(e.message, "error");
      }
    }

    function iniciarCompraObra(obra) {
      if (!usuario.value) {
        pedirLogin("Inicia sesión o crea una cuenta para comprar.", () => iniciarCompraObra(obra));
        return;
      }
      productoCompra.value = { tipo: "Individual", obra };
    }

    function iniciarCompraPlan(plan) {
      if (!usuario.value) {
        pedirLogin("Crea una cuenta para suscribirte.", () => iniciarCompraPlan(plan), "registro");
        return;
      }
      productoCompra.value = { tipo: "Membresia", plan };
    }

    function abrirPlanes() {
      if (!usuario.value) {
        pedirLogin("Crea una cuenta para elegir una membresía.", abrirPlanes, "registro");
        return;
      }
      cuentaAbierta.value = true;
    }

    async function alComprar() {
      versionCompras.value += 1;
      await refrescarCuenta();
      if (obraSeleccionada.value) recargarDetalle();
    }

    function actualizarResumenResenas(obraId, resumen) {
      const aplicar = (lista) => {
        const item = lista.find((o) => o.id === obraId);
        if (item) {
          item.promedioResenas = resumen.promedio;
          item.totalResenas = resumen.total;
        }
      };
      aplicar(catalogo.value);
      aplicar(resultados.value);
    }

    function alActualizarResenas(resumen) {
      if (!obraSeleccionada.value) return;
      obraSeleccionada.value = { ...obraSeleccionada.value, resenas: resumen };
      actualizarResumenResenas(obraSeleccionada.value.id, resumen);
      refrescarCuenta();
      avisar("Tu reseña quedó guardada", "ok");
    }

    const obrasDestacadas = computed(() => catalogo.value.filter((item) => item.destacado));

    const contenidoDestacado = computed(() => {
      return (
        catalogo.value.find((item) => item.id === idDestacadoActivo.value) ||
        obrasDestacadas.value[0] ||
        catalogo.value[0] ||
        null
      );
    });

    const busquedaActiva = computed(() => normalizarTexto(terminoBusqueda.value).length > 0);

    const hayFiltrosActivos = computed(() => {
      return (
        busquedaActiva.value ||
        tipoActivo.value !== "Todos" ||
        generoActivo.value !== "Todos" ||
        ordenActivo.value !== "archivo"
      );
    });

    const conteoPorTipo = computed(() => {
      const consulta = normalizarTexto(terminoBusqueda.value);
      const base = catalogo.value.filter(
        (item) =>
          (generoActivo.value === "Todos" || item.genero === generoActivo.value) &&
          coincideBusqueda(item, consulta)
      );

      return {
        todos: base.length,
        peliculas: base.filter((item) => item.tipo === "Película").length,
        series: base.filter((item) => item.tipo === "Serie").length
      };
    });

    const generosDisponibles = computed(() => {
      const consulta = normalizarTexto(terminoBusqueda.value);
      const mapaConteo = new Map();
      catalogo.value.forEach((item) => {
        if (!mapaConteo.has(item.genero)) mapaConteo.set(item.genero, 0);
      });

      catalogo.value
        .filter(
          (item) =>
            (tipoActivo.value === "Todos" || item.tipo === tipoActivo.value) &&
            coincideBusqueda(item, consulta)
        )
        .forEach((item) => {
          mapaConteo.set(item.genero, mapaConteo.get(item.genero) + 1);
        });

      return Array.from(mapaConteo.entries())
        .map(([nombre, cantidad]) => ({ nombre, cantidad }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    });

    const catalogoFiltrado = computed(() => resultados.value);

    const tituloSeccionActiva = computed(() => {
      const partes = [];
      if (tipoActivo.value === "Película") {
        partes.push("Películas");
      } else if (tipoActivo.value === "Serie") {
        partes.push("Series");
      } else {
        partes.push("Catálogo");
      }

      if (generoActivo.value !== "Todos") {
        partes.push("de " + generoActivo.value.toLowerCase());
      }

      if (busquedaActiva.value) {
        partes.push('para "' + terminoBusqueda.value.trim() + '"');
      }

      return partes.join(" ");
    });

    const totalPeliculas = computed(
      () => catalogo.value.filter((item) => item.tipo === "Película").length
    );

    const totalSeries = computed(
      () => catalogo.value.filter((item) => item.tipo === "Serie").length
    );

    const obrasRelacionadas = computed(() => {
      if (!obraSeleccionada.value) return [];
      return catalogo.value
        .filter(
          (item) =>
            item.genero === obraSeleccionada.value.genero &&
            item.id !== obraSeleccionada.value.id
        )
        .slice(0, 4);
    });

    const indiceObraSeleccionada = computed(() => {
      if (!obraSeleccionada.value) return -1;
      return catalogoFiltrado.value.findIndex((item) => item.id === obraSeleccionada.value.id);
    });

    const tieneObraAnterior = computed(() => indiceObraSeleccionada.value > 0);

    const tieneObraSiguiente = computed(
      () =>
        indiceObraSeleccionada.value !== -1 &&
        indiceObraSeleccionada.value < catalogoFiltrado.value.length - 1
    );

    function seleccionarDestacado(id) {
      idDestacadoActivo.value = id;
    }

    function cambiarTipo(nuevoTipo) {
      tipoActivo.value = nuevoTipo;
    }

    function cambiarGenero(nuevoGenero) {
      if (generoActivo.value === nuevoGenero && nuevoGenero !== "Todos") {
        generoActivo.value = "Todos";
      } else {
        generoActivo.value = nuevoGenero;
      }
    }

    function cambiarOrden(nuevoOrden) {
      ordenActivo.value = nuevoOrden;
    }

    function limpiarBusqueda() {
      terminoBusqueda.value = "";
    }

    function irSeccion(id) {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }

    function abrirCuentaMovil() {
      if (usuario.value) cuentaAbierta.value = true;
      else pedirLogin();
    }

    function restablecerFiltros() {
      terminoBusqueda.value = "";
      tipoActivo.value = "Todos";
      generoActivo.value = "Todos";
      ordenActivo.value = "archivo";
    }

    async function recargarDetalle() {
      if (!obraSeleccionada.value) return;
      const id = obraSeleccionada.value.id;
      cargandoDetalle.value = true;
      try {
        const detalle = await Api.obra(id);
        if (obraSeleccionada.value && obraSeleccionada.value.id === id) {
          obraSeleccionada.value = detalle;
          actualizarResumenResenas(id, detalle.resenas);
        }
      } catch (e) {
        avisar(e.message, "error");
      } finally {
        cargandoDetalle.value = false;
      }
    }

    function abrirDetalle(item, autoReproducir = false) {
      iniciarTrailerEnModal.value = Boolean(autoReproducir);
      obraSeleccionada.value = item;
      recargarDetalle();
    }

    function abrirDetallePorId(id) {
      const item = catalogo.value.find((o) => o.id === id);
      if (item) {
        cuentaAbierta.value = false;
        abrirDetalle(item);
      }
    }

    function cerrarDetalle() {
      obraSeleccionada.value = null;
      iniciarTrailerEnModal.value = false;
    }

    function irObraAnterior() {
      if (tieneObraAnterior.value) {
        abrirDetalle(catalogoFiltrado.value[indiceObraSeleccionada.value - 1]);
      }
    }

    function irObraSiguiente() {
      if (tieneObraSiguiente.value) {
        abrirDetalle(catalogoFiltrado.value[indiceObraSeleccionada.value + 1]);
      }
    }

    function manejarTeclado(evento) {
      if (evento.key === "Escape") {
        if (productoCompra.value) return (productoCompra.value = null);
        if (authAbierto.value) return cerrarAuth();
        if (cuentaAbierta.value) return (cuentaAbierta.value = false);
      }
      if (!obraSeleccionada.value || productoCompra.value || authAbierto.value) return;
      const escribiendo = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement && document.activeElement.tagName);
      if (evento.key === "Escape") {
        cerrarDetalle();
      } else if (escribiendo) {
        return;
      } else if (evento.key === "ArrowLeft") {
        irObraAnterior();
      } else if (evento.key === "ArrowRight") {
        irObraSiguiente();
      }
    }

    const hayCapaAbierta = computed(
      () => Boolean(obraSeleccionada.value || authAbierto.value || productoCompra.value || cuentaAbierta.value)
    );

    watch(hayCapaAbierta, (abierta) => {
      document.body.style.overflow = abierta ? "hidden" : "";
    });

    onMounted(async () => {
      window.addEventListener("keydown", manejarTeclado);
      const sesion = Api.sesionActual().catch(() => ({ usuario: null }));
      await cargarCatalogo();
      usuario.value = (await sesion).usuario;
      await cargarDatosUsuario();
    });

    onUnmounted(() => {
      window.removeEventListener("keydown", manejarTeclado);
    });

    return {
      catalogo,
      cargandoCatalogo,
      cargandoResultados,
      errorCatalogo,
      cargarCatalogo,
      usuario,
      cuenta,
      planes,
      metodosPago,
      favoritos,
      biblioteca,
      idsFavoritos,
      estaEnBiblioteca,
      tieneMembresia,
      alternarFavorito,
      limpiarFavoritos,
      terminoBusqueda,
      tipoActivo,
      generoActivo,
      ordenActivo,
      idDestacadoActivo,
      obraSeleccionada,
      cargandoDetalle,
      iniciarTrailerEnModal,
      obrasDestacadas,
      contenidoDestacado,
      busquedaActiva,
      hayFiltrosActivos,
      conteoPorTipo,
      generosDisponibles,
      catalogoFiltrado,
      tituloSeccionActiva,
      totalPeliculas,
      totalSeries,
      obrasRelacionadas,
      tieneObraAnterior,
      tieneObraSiguiente,
      seleccionarDestacado,
      cambiarTipo,
      cambiarGenero,
      cambiarOrden,
      limpiarBusqueda,
      restablecerFiltros,
      irSeccion,
      abrirCuentaMovil,
      abrirDetalle,
      abrirDetallePorId,
      cerrarDetalle,
      irObraAnterior,
      irObraSiguiente,
      authAbierto,
      authModo,
      authMotivo,
      pedirLogin,
      cerrarAuth,
      alAutenticar,
      cerrarSesion,
      productoCompra,
      iniciarCompraObra,
      iniciarCompraPlan,
      abrirPlanes,
      alComprar,
      cuentaAbierta,
      versionCompras,
      alActualizarResenas,
      avisos
    };
  }
});

app.mount("#app");
