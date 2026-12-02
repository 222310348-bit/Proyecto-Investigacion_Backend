-- Tipo de proyecto, clave única y catálogo de participantes.
-- Se importa una sola vez, después de 03_icono_proyecto.sql, sobre la base de pruebas (bdinvestigacion_pruebas).
-- Después se ejecuta  npm run homologar  para pasar los participantes actuales al catálogo.

-- Tipo de proyecto. Antes se deducía del inicio de la clave; ahora las claves son libres.
-- Los registros actuales se clasifican por su clave: CONACYT o CONAHCYT es externo, lo demás interno.
ALTER TABLE `proyecto`
  ADD COLUMN `TIPO` enum('interno','externo') NOT NULL DEFAULT 'interno' AFTER `CLAVE`;

UPDATE `proyecto`
  SET `TIPO` = 'externo'
  WHERE UPPER(TRIM(`CLAVE`)) LIKE 'CONACYT%' OR UPPER(TRIM(`CLAVE`)) LIKE 'CONAHCYT%';

-- Cada clave solo puede pertenecer a un proyecto.
ALTER TABLE `proyecto`
  ADD UNIQUE KEY `CLAVE` (`CLAVE`);

-- Catálogo de personas: cada participante existe una sola vez con su nombre oficial.
-- El cotejamiento utf8_general_ci no distingue acentos ni mayúsculas, así que
-- "Luevanos" y "Luévanos" no pueden registrarse como dos personas distintas.
CREATE TABLE IF NOT EXISTS `participante` (
  `ID_PARTICIPANTE` int(11) NOT NULL AUTO_INCREMENT,
  `NOMBRE` varchar(150) NOT NULL,
  PRIMARY KEY (`ID_PARTICIPANTE`),
  UNIQUE KEY `NOMBRE` (`NOMBRE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;

-- Participantes de cada proyecto. ORDEN conserva el orden en que se listan (el responsable primero).
-- Al eliminar un proyecto se borran sus relaciones; una persona con proyectos no se puede eliminar.
CREATE TABLE IF NOT EXISTS `proyecto_participante` (
  `ID_PROYECTO` int(11) NOT NULL,
  `ID_PARTICIPANTE` int(11) NOT NULL,
  `ORDEN` tinyint(3) UNSIGNED NOT NULL,
  PRIMARY KEY (`ID_PROYECTO`, `ID_PARTICIPANTE`),
  KEY `ID_PARTICIPANTE` (`ID_PARTICIPANTE`),
  CONSTRAINT `fk_pp_proyecto` FOREIGN KEY (`ID_PROYECTO`)
    REFERENCES `proyecto` (`ID_PROYECTO`) ON DELETE CASCADE,
  CONSTRAINT `fk_pp_participante` FOREIGN KEY (`ID_PARTICIPANTE`)
    REFERENCES `participante` (`ID_PARTICIPANTE`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
