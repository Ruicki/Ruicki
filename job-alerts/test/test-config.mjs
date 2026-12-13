// Configuración para las pruebas: la normal, pero con Reddit activado para cubrirlo.
import base from '../config.mjs';

export default {
  ...base,
  sources: { ...base.sources, reddit: { ...base.sources.reddit, enabled: true } },
};
