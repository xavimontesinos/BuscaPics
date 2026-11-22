import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../src/poc/OsmPocPage.tsx', import.meta.url), 'utf8');
const schema = await readFile(new URL('../tools/planetiler/medacorba.yml', import.meta.url), 'utf8');
const main = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');

test('OSM PoC uses local FileSource PMTiles protocol and no external tile resources', () => {
  assert.match(page, /class LocalFileSource extends FileSource/);
  assert.match(page, /new PMTiles\(source\)/);
  assert.match(page, /addProtocol\(PROTOCOL_NAME, PROTOCOL\.tile\)/);
  assert.doesNotMatch(page, /glyphs\s*:|sprite\s*:|https?:\/\//);
});

test('OSM PoC keeps independent logical layers and preserves multilingual names', () => {
  for (const layer of ['paths', 'peaks', 'water_lines', 'water_areas', 'geonames', 'shelters', 'access', 'contours']) {
    assert.match(schema, new RegExp(`id: ${layer}\\b`));
  }
  for (const language of ['ca', 'es', 'fr', 'oc', 'en']) assert.match(schema, new RegExp(`name:${language}`));
  assert.match(schema, /features: \[\]/);
  assert.match(page, /nameLanguage/);
});

test('water line and area source layers are separated and styled by geometry', () => {
  assert.match(schema, /id: water_lines[\s\S]*?geometry: line/);
  assert.match(schema, /id: water_areas[\s\S]*?geometry: polygon/);
  for (const tag of ['natural', 'water', 'waterway', 'landuse']) assert.match(schema, new RegExp(`key: ${tag}\\b`));
  assert.match(page, /'source-layer': 'water_areas'[\s\S]*?filter: hasPolygonGeometry/);
  assert.match(page, /line\('water-courses', 'water_lines',[\s\S]*?hasLineGeometry/);
  assert.doesNotMatch(page, /fill\([^\n]*water_lines/);
});

test('OSM PoC styles paths, labels, peaks, refuges, and parking separately', () => {
  for (const layerId of ['paths-roads', 'paths-tracks', 'paths-trails', 'paths-steps', 'paths-ferrata', 'geonames-locations', 'geonames-landforms', 'geonames-green-areas', 'peaks-major-icons', 'peaks-secondary-icons', 'shelters-refuge-icon', 'access-parking-icon']) {
    assert.match(page, new RegExp(layerId));
  }
  assert.match(page, /amenity.*bus_station/);
  assert.match(page, /highway.*bus_stop/);
  assert.match(page, /'text-allow-overlap': false/);
  assert.match(page, /symbol-sort-key/);
});

test('OSM PoC route loads separately from the main app and retains the approved zoom range', () => {
  assert.match(main, /isOsmPocRoute/);
  assert.match(page, /minZoom: 9/);
  assert.match(page, /maxZoom: 16/);
  assert.match(schema, /minzoom: 9/);
  assert.match(schema, /maxzoom: 16/);
});
