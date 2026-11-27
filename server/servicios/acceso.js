const { sql } = require("../db");

async function consultarAcceso(consultarFn, usuarioId, obraId) {
  const { recordset } = await consultarFn(
    `SELECT
        (SELECT TOP 1 FechaCompra FROM dbo.Compras
          WHERE UsuarioId = @usuarioId AND ObraId = @obraId
          ORDER BY FechaCompra) AS FechaCompra,
        (SELECT MAX(FechaFin) FROM dbo.Membresias
          WHERE UsuarioId = @usuarioId AND FechaFin > SYSUTCDATETIME()) AS MembresiaHasta`,
    {
      usuarioId: [sql.Int, usuarioId],
      obraId: [sql.Int, obraId]
    }
  );

  const fila = recordset[0];
  if (fila.FechaCompra) {
    return { tieneAcceso: true, origen: "compra", desde: fila.FechaCompra };
  }
  if (fila.MembresiaHasta) {
    return { tieneAcceso: true, origen: "membresia", hasta: fila.MembresiaHasta };
  }
  return { tieneAcceso: false, origen: null };
}

module.exports = { consultarAcceso };
