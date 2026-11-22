import { useEffect, useRef, useState } from 'react';
import { addProtocol, AttributionControl, Map as MapLibreMap, NavigationControl, type ExpressionSpecification } from 'maplibre-gl';
import { FileSource, PMTiles, Protocol } from 'pmtiles';
import 'maplibre-gl/dist/maplibre-gl.css';
import './osmPoc.css';
import { OSM_POC_LAYERS, type OsmPocLayerId } from './osmPocLayers';

const PROTOCOL = new Protocol();
const PROTOCOL_NAME = 'pmtiles';
let protocolRegistered = false;

class LocalFileSource extends FileSource {
  private readonly key = 'selected-local-file';

  getKey(): string {
    return this.key;
  }
}

function ensureProtocol(): void {
  if (!protocolRegistered) {
    addProtocol(PROTOCOL_NAME, PROTOCOL.tile);
    protocolRegistered = true;
  }
}

export function OsmPocPage() {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const archiveRef = useRef<PMTiles | null>(null);
  const [status, setStatus] = useState('Selecciona el PMTiles local para empezar.');
  const [mapReady, setMapReady] = useState(false);
  const [nameLanguage, setNameLanguage] = useState('ca');
  const [enabledLayers, setEnabledLayers] = useState<Record<OsmPocLayerId, boolean>>({
    paths: true, peaks: true, water_lines: true, water_areas: true, geonames: true, shelters: true, access: true, contours: true,
  });

  useEffect(() => {
    if (!mapElement.current) return;
    const map = new MapLibreMap({
      container: mapElement.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'neutral-background', type: 'background', paint: { 'background-color': '#e8e5dc' } }],
        // Text uses MapLibre's local TinySDF fallback; this style has no remote glyph or sprite URLs.
      },
      center: [1.47875, 42.5743],
      zoom: 13,
      minZoom: 9,
      maxZoom: 16,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    mapRef.current = map;
    mapElement.current.setAttribute('data-zoom', map.getZoom().toFixed(2));
    map.on('zoom', () => mapElement.current?.setAttribute('data-zoom', map.getZoom().toFixed(2)));
    map.once('load', () => setMapReady(true));
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new AttributionControl({ compact: true, customAttribution: '© OpenStreetMap contributors · ODbL' }));
    return () => {
      map.remove();
      mapRef.current = null;
      archiveRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getSource('osm-poc')) return;
    for (const layer of OSM_POC_LAYERS) {
      for (const styleLayerId of styleIdsForLogicalLayer(layer.id)) {
        if (map.getLayer(styleLayerId)) map.setLayoutProperty(styleLayerId, 'visibility', enabledLayers[layer.id] ? 'visible' : 'none');
      }
    }
  }, [enabledLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    applyLabelLanguage(map, nameLanguage);
  }, [nameLanguage]);

  async function openFile(file?: File): Promise<void> {
    const map = mapRef.current;
    if (!file || !map) return;
    ensureProtocol();
    if (map.getSource('osm-poc')) {
      for (const layer of OSM_POC_LAYERS) {
        for (const id of styleIdsForLogicalLayer(layer.id)) if (map.getLayer(id)) map.removeLayer(id);
      }
      map.removeSource('osm-poc');
    }
    const source = new LocalFileSource(file);
    const archive = new PMTiles(source);
    archiveRef.current = archive;
    PROTOCOL.add(archive);
    setStatus(`Leyendo ${file.name}…`);
    try {
      const header = await archive.getHeader();
      const url = `${PROTOCOL_NAME}://${source.getKey()}`;
      map.addSource('osm-poc', { type: 'vector', url, minzoom: header.minZoom, maxzoom: header.maxZoom, attribution: '© OpenStreetMap contributors · ODbL' });
      addPoCLayers(map);
      applyLabelLanguage(map, nameLanguage);
      for (const layer of OSM_POC_LAYERS) {
        if (!enabledLayers[layer.id]) {
          for (const id of styleIdsForLogicalLayer(layer.id)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
        }
      }
      map.jumpTo({ center: [1.47875, 42.5743], zoom: 13 });
      const metadata = await archive.getMetadata() as { vector_layers?: Array<{ id: string }> };
      const layerNames = Array.isArray(metadata.vector_layers) ? metadata.vector_layers.map((layer) => layer.id) : [];
      setStatus(`PMTiles listo · zoom ${header.minZoom}–${header.maxZoom} · capas: ${layerNames.join(', ') || 'sin metadatos'}`);
    } catch (error) {
      setStatus(`No se pudo abrir el archivo: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return (
    <main className="osm-poc">
      <aside className="osm-poc-panel">
        <a className="osm-poc-back" href="./">← Volver a BuscaPics</a>
        <h1>PoC cartográfica OSM</h1>
        <p className="osm-poc-status" role="status">{status}</p>
        <label className="osm-poc-file">Abrir PMTiles local<input type="file" accept=".pmtiles,application/octet-stream" disabled={!mapReady} onChange={(event) => void openFile(event.currentTarget.files?.[0])} /></label>
        <label className="osm-poc-language">Idioma de nombres<select value={nameLanguage} onChange={(event) => setNameLanguage(event.currentTarget.value)}><option value="auto">Automático (ca → nombre → es/fr/oc/en)</option><option value="ca">Català</option><option value="es">Español</option><option value="fr">Français</option><option value="oc">Occitan</option><option value="en">English</option></select></label>
        <fieldset><legend>Capas</legend>
          {OSM_POC_LAYERS.map((layer) => <label className="osm-poc-toggle" key={layer.id}><input type="checkbox" checked={enabledLayers[layer.id]} onChange={(event) => setEnabledLayers((current) => ({ ...current, [layer.id]: event.currentTarget.checked }))} />{layer.label}</label>)}
        </fieldset>
        <p className="osm-poc-license">Datos © OpenStreetMap contributors, disponibles bajo ODbL. Atribución visible en el mapa. PoC limitada a la caja de Medacorba y al extracto documentado.</p>
      </aside>
      <div className="osm-poc-map" ref={mapElement} aria-label="Mapa de prueba OSM" />
    </main>
  );
}

function addPoCLayers(map: MapLibreMap): void {
  const line = (id: string, sourceLayer: string, filter: ExpressionSpecification, color: string | ExpressionSpecification, width: ExpressionSpecification, dash?: number[]) => map.addLayer({
    id, type: 'line', source: 'osm-poc', 'source-layer': sourceLayer, filter,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width, ...(dash ? { 'line-dasharray': dash } : {}) },
  });
  const point = (id: string, sourceLayer: string, filter: ExpressionSpecification, color: string, radius: number, minzoom = 0) => map.addLayer({
    id, type: 'circle', source: 'osm-poc', 'source-layer': sourceLayer, filter, minzoom,
    paint: { 'circle-color': color, 'circle-radius': radius, 'circle-stroke-color': '#fffdf7', 'circle-stroke-width': 1.5 },
  });
  const symbol = (id: string, sourceLayer: string, filter: ExpressionSpecification, text: ExpressionSpecification, size: ExpressionSpecification, color: string, sortKey: ExpressionSpecification, minzoom = 0) => map.addLayer({
    id, type: 'symbol', source: 'osm-poc', 'source-layer': sourceLayer, filter, minzoom,
    layout: {
      'text-field': text, 'text-font': ['Open Sans Regular'], 'text-size': size,
      'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.7,
      'text-allow-overlap': false, 'text-ignore-placement': false,
      'icon-allow-overlap': false, 'icon-ignore-placement': false,
      'symbol-sort-key': sortKey,
    },
    paint: { 'text-color': color, 'text-halo-color': '#f7f6f0', 'text-halo-width': 1.6 },
  });
  const badge = (id: string, sourceLayer: string, filter: ExpressionSpecification, text: string, color: string, sortKey: number) => map.addLayer({
    id, type: 'symbol', source: 'osm-poc', 'source-layer': sourceLayer, filter,
    layout: { 'text-field': text, 'text-font': ['Open Sans Regular'], 'text-size': 12, 'text-anchor': 'center', 'text-allow-overlap': true, 'text-ignore-placement': true, 'symbol-sort-key': sortKey },
    paint: { 'text-color': color },
  });
  const hasLineGeometry: ExpressionSpecification = ['==', ['geometry-type'], 'LineString'];
  const hasPolygonGeometry: ExpressionSpecification = ['==', ['geometry-type'], 'Polygon'];
  const get = (key: string): ExpressionSpecification => ['get', key];
  const inValues = (key: string, values: string[]): ExpressionSpecification => ['in', get(key), ['literal', values]];
  const notValues = (key: string, values: string[]): ExpressionSpecification => ['!', inValues(key, values)];
  const waterCategory: ExpressionSpecification = ['match', get('waterway'), ['river', 'canal', 'fairway'], 0, ['stream', 'tidal_channel', 'wadi'], 1, 2];
  const zoomWidth = (start: number, middle: number, end: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 9, start, 13, middle, 16, end];
  const waterName = nameExpression('ca');
  const nameByLanguage = (language: string): ExpressionSpecification => nameExpression(language);
  const namedPoint: ExpressionSpecification = ['all', ['==', ['geometry-type'], 'Point'], ['has', 'name']];
  const peakElevation: ExpressionSpecification = ['to-number', get('ele'), 0];
  const majorPeak: ExpressionSpecification = ['>=', peakElevation, 2800];
  const secondaryPeak: ExpressionSpecification = ['<', peakElevation, 2800];
  const peakPriority: ExpressionSpecification = ['-', 10000, peakElevation];
  const locations = inValues('place', ['city', 'town', 'village', 'hamlet', 'suburb', 'locality']);
  const landforms = inValues('natural', ['saddle', 'valley', 'ridge', 'mountain_range', 'cape']);
  const greenAreas: ExpressionSpecification = ['any', ['==', get('leisure'), 'nature_reserve'], inValues('landuse', ['forest', 'wood'])];
  const administrative: ExpressionSpecification = ['all', ['==', get('boundary'), 'administrative'], ['has', 'admin_level']];

  // Roads and tracks receive a light casing so their hierarchy stays legible on the warm background.
  const roadClasses = ['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified'];
  const accessClasses = ['service'];
  const roadFilter = inValues('highway', roadClasses);
  const trackFilter: ExpressionSpecification = ['==', get('highway'), 'track'];
  const serviceFilter = inValues('highway', accessClasses);
  const trailFilter = inValues('highway', ['path', 'footway', 'bridleway']);
  const ferrataFilter: ExpressionSpecification = ['==', get('highway'), 'via_ferrata'];
  const stepsFilter: ExpressionSpecification = ['==', get('highway'), 'steps'];
  const pathCasing: ExpressionSpecification = ['any', roadFilter, trackFilter, serviceFilter];
  line('paths-casing', 'paths', pathCasing, '#fbf6e9', zoomWidth(1, 2.6, 5.2));
  line('paths-roads', 'paths', roadFilter, ['match', get('highway'), 'primary', '#a66c43', 'secondary', '#b88452', 'tertiary', '#c79b6a', '#d4ad7c'], zoomWidth(0.7, 1.5, 3.2));
  line('paths-tracks', 'paths', trackFilter, ['match', get('tracktype'), 'grade1', '#a8794e', 'grade2', '#b18a5f', 'grade3', '#bd9b70', '#c5aa82'], ['interpolate', ['linear'], ['zoom'], 9, 0.55, 13, 1.35, 16, ['match', get('tracktype'), 'grade1', 3.2, 'grade2', 2.8, 'grade3', 2.4, 2.1]]);
  line('paths-service', 'paths', serviceFilter, '#9b846c', zoomWidth(0.45, 1, 1.9), [1.5, 1]);
  line('paths-trails', 'paths', trailFilter, '#785b3c', ['interpolate', ['linear'], ['zoom'], 9, 0.3, 13, 0.8, 16, 1.65], [1.1, 1.5]);
  line('paths-steps', 'paths', stepsFilter, '#80684e', ['interpolate', ['linear'], ['zoom'], 9, 0.35, 13, 0.75, 16, 1.35], [0.65, 1]);
  line('paths-ferrata', 'paths', ferrataFilter, '#b95d39', ['interpolate', ['linear'], ['zoom'], 9, 0.45, 13, 1.1, 16, 2], [0.55, 1.35]);

  map.addLayer({ id: 'water-areas-fill', type: 'fill', source: 'osm-poc', 'source-layer': 'water_areas', filter: hasPolygonGeometry, paint: { 'fill-color': '#8fc6dc', 'fill-opacity': 0.82 } });
  line('water-courses', 'water_lines', ['all', hasLineGeometry, notValues('waterway', ['ditch', 'drain'])], ['match', waterCategory, 0, '#3987ae', 1, '#579dbb', '#76b0c7'], ['interpolate', ['linear'], ['zoom'], 9, 0.45, 13, ['match', waterCategory, 0, 1.8, 1, 1.35, 0.95], 16, ['match', waterCategory, 0, 3.4, 1, 2.4, 1.6]]);
  line('water-channels', 'water_lines', ['all', hasLineGeometry, inValues('waterway', ['ditch', 'drain'])], '#76b0c7', zoomWidth(0.35, 0.7, 1.3), [1, 1.2]);
  symbol('water-area-labels', 'water_areas', ['all', hasPolygonGeometry, ['has', 'name']], waterName, zoomWidth(9, 10.5, 12), '#356e89', ['literal', 15]);
  symbol('water-course-labels', 'water_lines', ['all', hasLineGeometry, ['has', 'name']], waterName, zoomWidth(9, 10, 11), '#356e89', ['literal', 13]);

  point('peaks-points', 'peaks', ['all', ['==', ['geometry-type'], 'Point'], secondaryPeak], '#a63232', 4.5, 12);
  symbol('peaks-major-icons', 'peaks', ['all', ['==', ['geometry-type'], 'Point'], majorPeak], ['literal', '▲'], zoomWidth(10, 13, 17), '#a63232', peakPriority, 9);
  symbol('peaks-secondary-icons', 'peaks', ['all', ['==', ['geometry-type'], 'Point'], secondaryPeak], ['literal', '▲'], zoomWidth(10, 13, 17), '#a63232', peakPriority, 12);
  symbol('peaks-labels-major', 'peaks', ['all', ['==', ['geometry-type'], 'Point'], ['has', 'name'], majorPeak], nameWithElevation('ca'), zoomWidth(9, 10, 12), '#6f2826', peakPriority, 9);
  symbol('peaks-labels-secondary', 'peaks', ['all', ['==', ['geometry-type'], 'Point'], ['has', 'name'], secondaryPeak], nameWithElevation('ca'), zoomWidth(9, 10, 12), '#6f2826', peakPriority, 12);

  symbol('geonames-locations', 'geonames', ['all', namedPoint, locations], nameByLanguage('ca'), ['interpolate', ['linear'], ['zoom'], 9, 10, 13, 11.5, 16, 13], '#27363a', ['case', ['in', get('place'), ['literal', ['city', 'town']]], 2, ['in', get('place'), ['literal', ['village', 'suburb']]], 4, 7]);
  symbol('geonames-landforms', 'geonames', ['all', namedPoint, landforms], nameByLanguage('ca'), zoomWidth(9, 10, 11), '#596257', ['literal', 8]);
  symbol('geonames-green-areas', 'geonames', ['all', namedPoint, greenAreas], nameByLanguage('ca'), zoomWidth(9, 9.5, 10.5), '#61735d', ['literal', 10]);
  symbol('geonames-administrative', 'geonames', ['all', namedPoint, administrative], nameByLanguage('ca'), zoomWidth(8, 9, 10), '#72756e', ['literal', 12]);
  symbol('geonames-minor', 'geonames', ['all', namedPoint, ['!', locations], ['!', landforms], ['!', greenAreas], ['!', administrative], notValues('natural', ['peak', 'water', 'wetland'])], nameByLanguage('ca'), zoomWidth(8, 9, 10), '#626b68', ['literal', 18]);

  const refuge: ExpressionSpecification = ['any', inValues('tourism', ['alpine_hut', 'wilderness_hut']), ['==', get('amenity'), 'shelter']];
  const lodging: ExpressionSpecification = inValues('tourism', ['chalet', 'guest_house', 'hotel', 'hostel']);
  const shelterPoint: ExpressionSpecification = ['==', ['geometry-type'], 'Point'];
  point('shelters-refuge-marker', 'shelters', ['all', shelterPoint, refuge], '#714788', 8);
  badge('shelters-refuge-icon', 'shelters', ['all', shelterPoint, refuge], 'H', '#fff', 3);
  symbol('shelters-refuge-labels', 'shelters', ['all', shelterPoint, refuge, ['has', 'name']], nameByLanguage('ca'), zoomWidth(10, 10, 11), '#59416a', ['literal', 5]);
  point('shelters-lodging-marker', 'shelters', ['all', shelterPoint, lodging], '#8c718f', 5, 14);
  symbol('shelters-lodging-labels', 'shelters', ['all', shelterPoint, lodging, ['has', 'name']], nameByLanguage('ca'), zoomWidth(11, 10, 10), '#675a6a', ['literal', 14], 14);

  const parking: ExpressionSpecification = ['==', get('amenity'), 'parking'];
  const trailhead: ExpressionSpecification = ['all', inValues('highway', ['trailhead', 'services']), ['!=', get('highway'), 'bus_stop'], ['!=', get('amenity'), 'bus_station']];
  const accessPoint: ExpressionSpecification = ['==', ['geometry-type'], 'Point'];
  point('access-parking-marker', 'access', ['all', accessPoint, parking], '#316b83', 8, 13);
  badge('access-parking-icon', 'access', ['all', accessPoint, parking], 'P', '#fff', 2);
  symbol('access-parking-labels', 'access', ['all', accessPoint, parking, ['has', 'name']], nameByLanguage('ca'), zoomWidth(12, 11, 11), '#365f70', ['literal', 6], 14);
  point('access-trailhead-marker', 'access', ['all', accessPoint, trailhead], '#b77c20', 5.5);
  symbol('access-trailhead-labels', 'access', ['all', accessPoint, trailhead, ['has', 'name']], nameByLanguage('ca'), zoomWidth(13, 11, 10), '#805d25', ['literal', 14]);

  map.moveLayer('water-areas-fill', 'paths-casing');
  map.moveLayer('water-courses', 'paths-casing');
  map.moveLayer('water-channels', 'paths-casing');
}

function styleIdsForLogicalLayer(id: OsmPocLayerId): string[] {
  const styleIds: Record<OsmPocLayerId, string[]> = {
    paths: ['paths-casing', 'paths-roads', 'paths-tracks', 'paths-service', 'paths-trails', 'paths-steps', 'paths-ferrata'],
    peaks: ['peaks-points', 'peaks-major-icons', 'peaks-secondary-icons', 'peaks-labels-major', 'peaks-labels-secondary'],
    water_lines: ['water-courses', 'water-channels', 'water-course-labels'],
    water_areas: ['water-areas-fill', 'water-area-labels'],
    geonames: ['geonames-locations', 'geonames-landforms', 'geonames-green-areas', 'geonames-administrative', 'geonames-minor'],
    shelters: ['shelters-refuge-marker', 'shelters-refuge-icon', 'shelters-refuge-labels', 'shelters-lodging-marker', 'shelters-lodging-labels'],
    access: ['access-parking-marker', 'access-parking-icon', 'access-parking-labels', 'access-trailhead-marker', 'access-trailhead-labels'], contours: [],
  };
  return styleIds[id];
}

function applyLabelLanguage(map: MapLibreMap, language: string): void {
  const expression = nameExpression(language);
  for (const id of ['peaks-labels-major', 'peaks-labels-secondary']) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', nameWithElevation(language));
  const namedLabelLayers = ['geonames-locations', 'geonames-landforms', 'geonames-green-areas', 'geonames-administrative', 'geonames-minor', 'shelters-refuge-labels', 'shelters-lodging-labels', 'access-parking-labels', 'access-trailhead-labels'];
  for (const id of namedLabelLayers) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', expression);
  const waterLabels = nameExpression(language);
  for (const id of ['water-area-labels', 'water-course-labels']) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', waterLabels);
}

function nameExpression(language: string): ExpressionSpecification {
  const tags = language === 'auto'
    ? ['name:ca', 'name', 'name:es', 'name:fr', 'name:oc', 'name:en']
    : [`name:${language}`, 'name', 'name:ca', 'name:es', 'name:fr', 'name:oc', 'name:en'];
  return ['coalesce', ...tags.map((tag) => ['get', tag])] as ExpressionSpecification;
}

function nameWithElevation(language: string): ExpressionSpecification {
  const name = nameExpression(language);
  return ['case', ['has', 'ele'], ['concat', name, '\n', ['to-string', ['get', 'ele']], ' m'], name];
}

