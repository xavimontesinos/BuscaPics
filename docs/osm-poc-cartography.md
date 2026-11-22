# OSM map styling PoC

## Diagnosis

The long blue triangles were not malformed water polygons. They came from OSM
ways `532554947` (`Riu d'Arinsal`) and `371478741` (`Riu Pollos`), both tagged
`waterway=river`. A temporary Planetiler profile exported the original tags and
showed line geometry for both ways. The MapLibre style sent those line features
to a fill layer as well as to a line layer. The fill renderer closed the line
and made the triangular shapes. No source geometry was removed.

## Changes

- Planetiler now emits `water_lines` and `water_areas` separately. The profile
  retains `natural`, `water`, `waterway`, and `landuse` on both layers.
- Rivers, streams, canals, ditches, drains, tidal channels, fairways, and wadis
  are line features. Lakes, ponds, wetlands, reservoirs, and legacy riverbank
  areas are polygon features.
- MapLibre checks geometry type before drawing water. Its line and area layers
  have separate visibility controls.
- Paths retain `highway`, `surface`, `tracktype`, `smoothness`, `sac_scale`,
  `trail_visibility`, `access`, `foot`, `bicycle`, and `via_ferrata_scale`.
  Roads, tracks, service access, trails, steps, and via ferratas have separate
  zoom-dependent styles. Track type affects track width.
- Labels use separate priorities for places, landforms, natural areas,
  administrative areas, peaks, water, refuges, lodging, parking, and trailheads.
  MapLibre collision placement stays enabled. Language variants are selected
  with `coalesce`; names from different languages are never joined together.
- Peaks above 2800 m appear before zoom 12; other peaks appear from zoom 12.
  Mountain markers and labels include elevation where available. Alpine huts
  and shelters use an `H` badge; other lodging appears from zoom 14. Parking
  uses a centered `P` badge from zoom 13. Bus stops and bus stations are
  excluded.

## Data and scope

The source remains the local Geofabrik Andorra OSM extract. The output bounds
remain `1.4176,42.5293,1.5399,42.6193`; zooms remain 9 through 16. OSM data is
available under ODbL 1.0 and the map keeps visible attribution. No elevation,
Worker, GPS, orientation, visibility, or summit-catalog files were changed.
Contours remain empty. Local PMTiles and screenshots are generated artifacts
and remain under the ignored `data/osm-poc` directory.

## Validation

- Planetiler profile validation: passed.
- Regenerated PMTiles: 1,289,974 bytes, 643 addressed tiles, zooms 9-16, and
  original bounds. All tiles were read for the water geometry audit.
- Water audit across zooms 9-16: 2,965 line feature instances in `water_lines`,
  466 polygon feature instances in `water_areas`, and zero geometry-type
  mismatches. Twelve distinct OSM relations were emitted as polygon features.
- The zoom 16 path audit found `tracktype` grades 1-5 and 1,051 occurrences of
  `surface`. It found no `highway=via_ferrata` features in this extract.
- Offline Edge check: the local PMTiles opened after HTTP and HTTPS requests
  were blocked. Captures were made at zoom 13 and 16:
  `data/osm-poc/screenshots/medacorba-offline-after-z13.png` and
  `data/osm-poc/screenshots/medacorba-offline-after-z16.png`.
- The earlier comparison captures remain at
  `data/osm-poc/screenshots/medacorba-offline-z13.png` and
  `data/osm-poc/screenshots/medacorba-offline-z16.png`.
- `npm.cmd test`: passed, 167 tests. `npm.cmd run build`: passed.
  `git diff --check`: passed.

The PMTiles and screenshots remain in the ignored `data/osm-poc` folder; they
are local review artifacts and are not tracked by Git.

Planetiler also reported 64 multipolygon missing-way input errors while reading
the extract. The emitted water layers have valid geometry types, but complete
coverage for every damaged or clipped source relation cannot be guaranteed.
