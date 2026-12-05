-- Ejecutar sobre una base Big Cinema existente. No reinicia sus tablas.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS recuperacion_hash CHAR(64),
  ADD COLUMN IF NOT EXISTS recuperacion_expira TIMESTAMPTZ;
