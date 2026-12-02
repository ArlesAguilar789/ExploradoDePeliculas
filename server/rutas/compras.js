const express = require("express");
const { consultar, enTransaccion } = require("../db");
const { validarCompra, ErrorHttp, METODOS_PAGO } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");
const { consultarAcceso } = require("../servicios/acceso");
const { generarReferencia } = require("../seguridad");

const router = express.Router();

router.get("/planes", async (req, res) => {
  const { rows } = await consultar(
    "SELECT plan_id, nombre, precio, duracion_dias, descripcion FROM planes ORDER BY duracion_dias"
  );
  res.json({
    planes: rows.map((p) => ({
      id: p.plan_id,
      nombre: p.nombre,
      precio: Number(p.precio),
      duracionDias: p.duracion_dias,
      descripcion: p.descripcion
    })),
    metodosPago: METODOS_PAGO
  });
});

router.get("/compras", requiereSesion, async (req, res) => {
  const { rows } = await consultar(
    `SELECT c.compra_id, c.tipo_compra, c.monto, c.metodo_pago, c.referencia, c.fecha_compra,
            o.obra_id, o.titulo, o.imagen, o.tipo,
            p.nombre AS plan_nombre, m.fecha_inicio, m.fecha_fin
     FROM compras c
     LEFT JOIN obras o ON o.obra_id = c.obra_id
     LEFT JOIN planes p ON p.plan_id = c.plan_id
     LEFT JOIN membresias m ON m.compra_id = c.compra_id
     WHERE c.usuario_id = $1
     ORDER BY c.fecha_compra DESC, c.compra_id DESC`,
    [req.usuario.id]
  );

  res.json(
    rows.map((c) => ({
      id: c.compra_id,
      tipo: c.tipo_compra,
      monto: Number(c.monto),
      metodoPago: c.metodo_pago,
      referencia: c.referencia.trim(),
      fecha: c.fecha_compra,
      obra: c.obra_id ? { id: c.obra_id, titulo: c.titulo, imagen: c.imagen, tipo: c.tipo } : null,
      plan: c.plan_nombre ? { nombre: c.plan_nombre, inicio: c.fecha_inicio, fin: c.fecha_fin } : null
    }))
  );
});

router.post("/compras", requiereSesion, async (req, res) => {
  const datos = validarCompra(req.body);
  const usuarioId = req.usuario.id;

  const compra = await enTransaccion(async (q) => {
    await q("SELECT usuario_id FROM usuarios WHERE usuario_id = $1 FOR UPDATE", [usuarioId]);

    if (datos.tipo === "Individual") {
      const obra = await q(
        "SELECT titulo, precio FROM obras WHERE obra_id = $1",
        [datos.obraId]
      );
      if (obra.rows.length === 0) throw new ErrorHttp(404, "La obra no existe");

      const acceso = await consultarAcceso(q, usuarioId, datos.obraId);
      if (acceso.origen === "compra") {
        throw new ErrorHttp(409, "Ya compraste esta obra");
      }
      if (acceso.origen === "membresia") {
        throw new ErrorHttp(409, "Tu membresía ya incluye esta obra");
      }

      const insertada = await q(
        `INSERT INTO compras (usuario_id, tipo_compra, obra_id, monto, metodo_pago, referencia)
         VALUES ($1, 'Individual', $2, $3, $4, $5)
         RETURNING compra_id, fecha_compra, referencia, monto`,
        [usuarioId, datos.obraId, obra.rows[0].precio, datos.metodoPago, generarReferencia()]
      );
      return { ...insertada.rows[0], concepto: obra.rows[0].titulo };
    }

    const plan = await q(
      "SELECT nombre, precio, duracion_dias FROM planes WHERE plan_id = $1",
      [datos.planId]
    );
    if (plan.rows.length === 0) throw new ErrorHttp(404, "El plan no existe");
    const { nombre, precio, duracion_dias: duracionDias } = plan.rows[0];

    const vigente = await q(
      `SELECT MAX(fecha_fin) AS hasta FROM membresias
       WHERE usuario_id = $1 AND fecha_fin > NOW()`,
      [usuarioId]
    );
    const inicio = vigente.rows[0].hasta ? new Date(vigente.rows[0].hasta) : new Date();
    const fin = new Date(inicio.getTime() + duracionDias * 24 * 60 * 60 * 1000);

    const insertada = await q(
      `INSERT INTO compras (usuario_id, tipo_compra, plan_id, monto, metodo_pago, referencia)
       VALUES ($1, 'Membresia', $2, $3, $4, $5)
       RETURNING compra_id, fecha_compra, referencia, monto`,
      [usuarioId, datos.planId, precio, datos.metodoPago, generarReferencia()]
    );
    const fila = insertada.rows[0];

    await q(
      `INSERT INTO membresias (usuario_id, plan_id, compra_id, fecha_inicio, fecha_fin)
       VALUES ($1, $2, $3, $4, $5)`,
      [usuarioId, datos.planId, fila.compra_id, inicio, fin]
    );

    return { ...fila, concepto: "Membresía " + nombre, vigenciaHasta: fin };
  });

  res.status(201).json({
    id: compra.compra_id,
    referencia: compra.referencia.trim(),
    monto: Number(compra.monto),
    fecha: compra.fecha_compra,
    concepto: compra.concepto,
    vigenciaHasta: compra.vigenciaHasta || null
  });
});

router.get("/cuenta", requiereSesion, async (req, res) => {
  const uid = [req.usuario.id];

  const membresia = await consultar(
    `SELECT p.nombre,
            (SELECT MIN(fecha_inicio) FROM membresias WHERE usuario_id = $1 AND fecha_fin > NOW()) AS desde,
            (SELECT MAX(fecha_fin) FROM membresias WHERE usuario_id = $1 AND fecha_fin > NOW()) AS hasta
     FROM membresias m
     INNER JOIN planes p ON p.plan_id = m.plan_id
     WHERE m.usuario_id = $1 AND m.fecha_inicio <= NOW() AND m.fecha_fin > NOW()
     ORDER BY m.fecha_fin DESC
     LIMIT 1`,
    uid
  );

  const biblioteca = await consultar(
    "SELECT DISTINCT obra_id FROM compras WHERE usuario_id = $1 AND obra_id IS NOT NULL",
    uid
  );

  const resumen = await consultar(
    `SELECT
       (SELECT COUNT(*)::INT FROM compras WHERE usuario_id = $1) AS total_compras,
       (SELECT COALESCE(SUM(monto), 0) FROM compras WHERE usuario_id = $1) AS total_gastado,
       (SELECT COUNT(*)::INT FROM resenas WHERE usuario_id = $1) AS total_resenas`,
    uid
  );

  const m = membresia.rows[0];
  const r = resumen.rows[0];
  res.json({
    usuario: req.usuario,
    membresia: m ? { plan: m.nombre, desde: m.desde, hasta: m.hasta } : null,
    biblioteca: biblioteca.rows.map((fila) => fila.obra_id),
    totalCompras: r.total_compras,
    totalGastado: Number(r.total_gastado),
    totalResenas: r.total_resenas
  });
});

module.exports = router;
