async function consultarAcceso(consultarFn, usuarioId, obraId) {
  const { rows } = await consultarFn(
    `SELECT
        (SELECT fecha_compra FROM compras
          WHERE usuario_id = $1 AND obra_id = $2
          ORDER BY fecha_compra ASC
          LIMIT 1) AS fecha_compra,
        (SELECT MAX(fecha_fin) FROM membresias
          WHERE usuario_id = $1 AND fecha_fin > NOW()) AS membresia_hasta`,
    [usuarioId, obraId]
  );

  const fila = rows[0];
  if (fila.fecha_compra) {
    return { tieneAcceso: true, origen: "compra", desde: fila.fecha_compra };
  }
  if (fila.membresia_hasta) {
    return { tieneAcceso: true, origen: "membresia", hasta: fila.membresia_hasta };
  }
  return { tieneAcceso: false, origen: null };
}

module.exports = { consultarAcceso };
