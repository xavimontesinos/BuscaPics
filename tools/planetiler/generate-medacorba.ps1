$ErrorActionPreference = 'Stop'
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Push-Location $projectRoot
try {
  $launcher = '.\data\osm-poc\runtime\planetiler.exe'
  $inputFile = 'data/osm-poc/input/andorra-latest.osm.pbf'
  if (-not (Test-Path $launcher)) { throw 'Planetiler Windows launcher not found. Download the official bundled-runtime release first.' }
  if (-not (Test-Path $inputFile)) { throw 'Andorra OSM PBF not found at the documented ignored data path.' }

  & $launcher generate-custom `
    --schema=tools/planetiler/medacorba.yml `
    --osm-path=$inputFile `
    --bounds=1.4176,42.5293,1.5399,42.6193 `
    --minzoom=9 `
    --maxzoom=16 `
    --render-maxzoom=16 `
    --output=data/osm-poc/output/medacorba.pmtiles `
    --force
  if ($LASTEXITCODE -ne 0) { throw "Planetiler exited with code $LASTEXITCODE." }
}
finally {
  Pop-Location
}
