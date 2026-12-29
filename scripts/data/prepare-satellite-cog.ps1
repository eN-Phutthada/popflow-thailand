param(
  [Parameter(Mandatory = $true)]
  [string]$InputTif,

  [Parameter(Mandatory = $true)]
  [string]$OutputCogTif,

  [int]$Quality = 82
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command gdal_translate -ErrorAction SilentlyContinue)) {
  Write-Error "gdal_translate not found. Install GDAL (e.g. OSGeo4W or Conda) first."
}

Write-Host "Converting $InputTif -> $OutputCogTif (COG, JPEG Q=$Quality)..."
gdal_translate `
  -of COG `
  -co COMPRESS=JPEG `
  -co QUALITY=$Quality `
  -co PHOTOMETRIC=YCBCR `
  -co TILING_SCHEME=GoogleMapsCompatible `
  -co OVERVIEWS=AUTO `
  $InputTif `
  $OutputCogTif

if ($LASTEXITCODE -ne 0) {
  throw "gdal_translate failed with exit code $LASTEXITCODE"
}

Write-Host "Done: $OutputCogTif"
