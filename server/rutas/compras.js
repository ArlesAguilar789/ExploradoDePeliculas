const express = require("express");
const { sql, consultar, enTransaccion } = require("../db");
const { validarCompra, ErrorHttp, METODOS_PAGO } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");
const { consultarAcceso } = require("../servicios/acceso");
const { generarReferencia } = require("../seguridad");

const router = express.Router();

router.get("/planes", async (req, res) => {
  const { recordset } = await consultar(
    "SELECT PlanId, Nombre, Precio, DuracionDias, Descripcion FROM dbo.Planes ORDER BY DuracionDias"
  );
  res.json({
    planes: recordset.map((p) => ({
      id: p.PlanId,
      nombre: p.Nombre,
      precio: Number(p.Precio),
      duracionDias: p.DuracionDias,
      descripcion: p.Descripcion
    })),
    metodosPago: METODOS_PAGO
  });
});

router.get("/compras", requiereSesion, async (req, res) => {
  const { recordset } = await consultar(
    `SELECT c.CompraId, c.TipoCompra, c.Monto, c.MetodoPago, c.Referencia, c.FechaCompra,
            o.ObraId, o.Titulo, o.Imagen, o.Tipo,
            p.Nombre AS PlanNombre, m.FechaInicio, m.FechaFin
     FROM dbo.Compras c
     LEFT JOIN dbo.Obras o ON o.ObraId = c.ObraId
     LEFT JOIN dbo.Planes p ON p.PlanId = c.PlanId
     LEFT JOIN dbo.Membresias m ON m.CompraId = c.CompraId
     WHERE c.UsuarioId = @u
     ORDER BY c.FechaCompra DESC, c.CompraId DESC`,
    { u: [sql.Int, req.usuario.id] }
  );

  res.json(
    recordset.map((c) => ({
      id: c.CompraId,
      tipo: c.TipoCompra,
      monto: Number(c.Monto),
      metodoPago: c.MetodoPago,
      referencia: c.Referencia,
      fecha: c.FechaCompra,
      obra: c.ObraId ? { id: c.ObraId, titulo: c.Titulo, imagen: c.Imagen, tipo: c.Tipo } : null,
      plan: c.PlanNombre ? { nombre: c.PlanNombre, inicio: c.FechaInicio, fin: c.FechaFin } : null
    }))
  );
});

router.post("/compras", requiereSesion, async (req, res) => {
  const datos = validarCompra(req.body);
  const usuarioId = req.usuario.id;

  const compra = await enTransaccion(async (q) => {
    if (datos.tipo === "Individual") {
      const obra = await q("SELECT Titulo, Precio FROM dbo.Obras WITH (UPDLOCK) WHERE ObraId = @id", {
        id: [sql.Int, datos.obraId]
      });
      if (obra.recordset.length === 0) throw new ErrorHttp(404, "La obra no existe");

      const acceso = await consultarAcceso(q, usuarioId, datos.obraId);
      if (acceso.origen === "compra") {
        throw new ErrorHttp(409, "Ya compraste esta obra");
      }
      if (acceso.origen === "membresia") {
        throw new ErrorHttp(409, "Tu membresía ya incluye esta obra");
      }

      const insertada = await q(
        `INSERT INTO dbo.Compras (UsuarioId, TipoCompra, ObraId, Monto, MetodoPago, Referencia)
         OUTPUT INSERTED.CompraId, INSERTED.FechaCompra, INSERTED.Referencia, INSERTED.Monto
         VALUES (@u, N'Individual', @obraId, @monto, @metodo, @ref)`,
        {
          u: [sql.Int, usuarioId],
          obraId: [sql.Int, datos.obraId],
          monto: [sql.Decimal(8, 2), obra.recordset[0].Precio],
          metodo: [sql.NVarChar(30), datos.metodoPago],
          ref: [sql.Char(12), generarReferencia()]
        }
      );
      return { ...insertada.recordset[0], concepto: obra.recordset[0].Titulo };
    }

    const plan = await q("SELECT Nombre, Precio, DuracionDias FROM dbo.Planes WHERE PlanId = @id", {
      id: [sql.Int, datos.planId]
    });
    if (plan.recordset.length === 0) throw new ErrorHttp(404, "El plan no existe");
    const { Nombre, Precio, DuracionDias } = plan.recordset[0];

    const vigente = await q(
      `SELECT MAX(FechaFin) AS Hasta FROM dbo.Membresias WITH (UPDLOCK, HOLDLOCK)
       WHERE UsuarioId = @u AND FechaFin > SYSUTCDATETIME()`,
      { u: [sql.Int, usuarioId] }
    );
    const inicio = vigente.recordset[0].Hasta || new Date();
    const fin = new Date(new Date(inicio).getTime() + DuracionDias * 24 * 60 * 60 * 1000);

    const insertada = await q(
      `INSERT INTO dbo.Compras (UsuarioId, TipoCompra, PlanId, Monto, MetodoPago, Referencia)
       OUTPUT INSERTED.CompraId, INSERTED.FechaCompra, INSERTED.Referencia, INSERTED.Monto
       VALUES (@u, N'Membresia', @planId, @monto, @metodo, @ref)`,
      {
        u: [sql.Int, usuarioId],
        planId: [sql.Int, datos.planId],
        monto: [sql.Decimal(8, 2), Precio],
        metodo: [sql.NVarChar(30), datos.metodoPago],
        ref: [sql.Char(12), generarReferencia()]
      }
    );
    const fila = insertada.recordset[0];

    await q(
      `INSERT INTO dbo.Membresias (UsuarioId, PlanId, CompraId, FechaInicio, FechaFin)
       VALUES (@u, @planId, @compraId, @inicio, @fin)`,
      {
        u: [sql.Int, usuarioId],
        planId: [sql.Int, datos.planId],
        compraId: [sql.Int, fila.CompraId],
        inicio: [sql.DateTime2(0), new Date(inicio)],
        fin: [sql.DateTime2(0), fin]
      }
    );

    return { ...fila, concepto: "Membresía " + Nombre, vigenciaHasta: fin };
  });

  res.status(201).json({
    id: compra.CompraId,
    referencia: compra.Referencia,
    monto: Number(compra.Monto),
    fecha: compra.FechaCompra,
    concepto: compra.concepto,
    vigenciaHasta: compra.vigenciaHasta || null
  });
});

router.get("/cuenta", requiereSesion, async (req, res) => {
  const u = { u: [sql.Int, req.usuario.id] };

  const membresia = await consultar(
    `SELECT TOP 1 p.Nombre, m.FechaFin,
            (SELECT MIN(FechaInicio) FROM dbo.Membresias WHERE UsuarioId = @u AND FechaFin > SYSUTCDATETIME()) AS Desde,
            (SELECT MAX(FechaFin) FROM dbo.Membresias WHERE UsuarioId = @u) AS Hasta
     FROM dbo.Membresias m
     INNER JOIN dbo.Planes p ON p.PlanId = m.PlanId
     WHERE m.UsuarioId = @u AND m.FechaInicio <= SYSUTCDATETIME() AND m.FechaFin > SYSUTCDATETIME()
     ORDER BY m.FechaFin DESC`,
    u
  );

  const biblioteca = await consultar(
    "SELECT DISTINCT ObraId FROM dbo.Compras WHERE UsuarioId = @u AND ObraId IS NOT NULL",
    u
  );

  const resumen = await consultar(
    `SELECT
       (SELECT COUNT(*) FROM dbo.Compras WHERE UsuarioId = @u) AS TotalCompras,
       (SELECT COALESCE(SUM(Monto), 0) FROM dbo.Compras WHERE UsuarioId = @u) AS TotalGastado,
       (SELECT COUNT(*) FROM dbo.Resenas WHERE UsuarioId = @u) AS TotalResenas`,
    u
  );

  const m = membresia.recordset[0];
  const r = resumen.recordset[0];
  res.json({
    usuario: req.usuario,
    membresia: m ? { plan: m.Nombre, desde: m.Desde, hasta: m.Hasta } : null,
    biblioteca: biblioteca.recordset.map((fila) => fila.ObraId),
    totalCompras: r.TotalCompras,
    totalGastado: Number(r.TotalGastado),
    totalResenas: r.TotalResenas
  });
});

module.exports = router;
