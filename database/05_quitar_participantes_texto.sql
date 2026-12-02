-- Quita la columna de texto PARTICIPANTES: los participantes ya viven en el catálogo
-- (tablas participante y proyecto_participante).
-- Se importa una sola vez, después de aplicar  npm run homologar -- --aplicar
-- y con el backend actualizado, que ya no usa esta columna.

ALTER TABLE `proyecto`
  DROP COLUMN `PARTICIPANTES`;
