export const OSM_POC_LAYERS = [
  { id: 'paths', label: 'Caminos, pistas y senderos' },
  { id: 'peaks', label: 'Cimas y cotas' },
  { id: 'water_lines', label: 'R\u00edos, arroyos y canales' },
  { id: 'water_areas', label: 'Lagos, humedales y embalses' },
  { id: 'geonames', label: 'Nombres geogr\u00e1ficos y localidades' },
  { id: 'shelters', label: 'Refugios y alojamientos' },
  { id: 'access', label: 'Aparcamientos y accesos' },
  { id: 'contours', label: 'Curvas de nivel (reservada, vac\u00eda)' },
] as const;

export type OsmPocLayerId = (typeof OSM_POC_LAYERS)[number]['id'];
