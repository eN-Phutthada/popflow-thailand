#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

if (typeof process.loadEnvFile === 'function') {
  for (const envFile of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), envFile);
    if (fs.existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  }
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const geoserverBase =
  process.env.GEOSERVER_INTERNAL_URL ?? 'http://localhost:8080/geoserver';
const authUser = process.env.GEOSERVER_ADMIN_USER ?? 'admin';
const authPass = process.env.GEOSERVER_ADMIN_PASSWORD;
if (!dryRun && !authPass) {
  throw new Error(
    'GEOSERVER_ADMIN_PASSWORD environment variable is required to sync SLD styles.',
  );
}
const AUTH = authPass
  ? 'Basic ' + Buffer.from(`${authUser}:${authPass}`).toString('base64')
  : '';
const STYLES_BASE = `${geoserverBase}/rest/workspaces/geonext/styles`;

const geoserverTsPath = path.resolve(
  process.cwd(),
  'app/utils/geoserverUrls.ts',
);
const sourceText = fs.readFileSync(geoserverTsPath, 'utf8');

function extractStops(name, expectedLength) {
  const re = new RegExp(`export const ${name}\\s*=\\s*\\[([\\s\\S]*?)\\];`);
  const match = sourceText.match(re);
  if (!match) {
    throw new Error(`Could not find ${name} in ${geoserverTsPath}`);
  }
  const values = match[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);
  if (values.some((n) => !Number.isFinite(n))) {
    throw new Error(`Invalid numeric value in ${name}: ${match[1]}`);
  }
  if (expectedLength && values.length !== expectedLength) {
    throw new Error(
      `${name} expected ${expectedLength} stops, got ${values.length}`,
    );
  }
  return values;
}

const POP_STOPS = extractStops('FIXED_POPULATION_STOPS', 8);
const HOTSPOT_STOPS = extractStops('FIXED_HOTSPOT_STOPS', 7);
const ENTRY_EXIT_STOPS = extractStops('FIXED_ENTRY_EXIT_STOPS', 7);
const TRAVEL_STOPS = extractStops('FIXED_TRAVEL_STOPS', 5);

console.log('Synced stops from app/utils/geoserver.ts:');
console.log('  FIXED_POPULATION_STOPS:', POP_STOPS);
console.log('  FIXED_HOTSPOT_STOPS:   ', HOTSPOT_STOPS);
console.log('  FIXED_ENTRY_EXIT_STOPS:', ENTRY_EXIT_STOPS);
console.log('  FIXED_TRAVEL_STOPS:    ', TRAVEL_STOPS);

const POP_COLORS = [
  '#f0f9ff',
  '#bae6fd',
  '#7dd3fc',
  '#38bdf8',
  '#2563eb',
  '#4f46e5',
  '#6d28d9',
  '#4c1d95',
];
const POP_OPACITIES = [0.24, 0.34, 0.42, 0.48, 0.54, 0.60, 0.65, 0.72];

const HOTSPOT_COLORS = [
  '#bae6fd',
  '#93c5fd',
  '#60a5fa',
  '#3b82f6',
  '#6366f1',
  '#6d28d9',
  '#4c1d95',
];
const HOTSPOT_OPACITIES = [0.28, 0.36, 0.44, 0.52, 0.58, 0.64, 0.68];
const HOTSPOT_STROKE_OPACITIES = [0.0, 0.05, 0.12, 0.20, 0.30, 0.45, 0.60];
const HOTSPOT_MID_SIZE_STOPS = [...HOTSPOT_STOPS, 150000, 300000];
const HOTSPOT_PIXEL_SIZES_MID = [1.5, 2.0, 2.8, 4.2, 7.0, 12.0, 22.0, 36.0, 48.0];
const HOTSPOT_FAR_SIZE_STOPS = [...HOTSPOT_STOPS, 150000, 300000];
const HOTSPOT_PIXEL_SIZES_FAR = [1.5, 2.0, 2.8, 4.2, 6.5, 10.0, 15.0, 26.0, 36.7];
const HOTSPOT_METER_SIZE_STOPS = [...HOTSPOT_STOPS, 150000, 300000];
const HOTSPOT_METER_SIZES = [12, 12, 17, 29.4, 53.7, 103.9, 260, 420, 560];

const ENTRY_EXIT_COLORS = [
  '#c2410c',
  '#f97316',
  '#fbbf24',
  '#f8fafc',
  '#6ee7b7',
  '#10b981',
  '#047857',
];

const TRAVEL_COLORS = ['#38bdf8', '#3b82f6', '#a855f7', '#f43f5e', '#e11d48'];

function sumWeightedExpr(items) {
  let expr = items[0];
  for (let i = 1; i < items.length; i += 1) {
    expr = `<ogc:Add>${expr}${items[i]}</ogc:Add>`;
  }
  return expr;
}

function envMul(envName, propName) {
  return `<ogc:Mul><ogc:Function name="env"><ogc:Literal>${envName}</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function><ogc:PropertyName>${propName}</ogc:PropertyName></ogc:Mul>`;
}

// Constant 100.0 denominators guarantee zero division-by-zero exceptions in GeoServer,
// even for subdistricts where unique_visitor = 0 (has_data = false).
const GENDER_RATIO_EXPR = `<ogc:Div>${sumWeightedExpr([
  envMul('m', 'male_percent'),
  envMul('f', 'female_percent'),
])}<ogc:Literal>100.0</ogc:Literal></ogc:Div>`;

const AGE_RATIO_EXPR = `<ogc:Div>${sumWeightedExpr([
  envMul('a1', 'age_lessthan_18_percent'),
  envMul('a2', 'age_18to25_percent'),
  envMul('a3', 'age_26to35_percent'),
  envMul('a4', 'age_36to45_percent'),
  envMul('a5', 'age_46to60_percent'),
  envMul('a6', 'age_morethan_60_percent'),
])}<ogc:Literal>100.0</ogc:Literal></ogc:Div>`;

const AFF_RATIO_EXPR = `<ogc:Div>${sumWeightedExpr([
  envMul('af1', 'affordability_veryhigh_percent'),
  envMul('af2', 'affordability_high_percent'),
  envMul('af3', 'affordability_medium_percent'),
  envMul('af4', 'affordability_low_percent'),
])}<ogc:Literal>100.0</ogc:Literal></ogc:Div>`;

const COMBINED_RATIO_EXPR = `<ogc:Mul>${GENDER_RATIO_EXPR}<ogc:Mul>${AGE_RATIO_EXPR}${AFF_RATIO_EXPR}</ogc:Mul></ogc:Mul>`;

const FILTERED_POP_EXPR = `<ogc:Mul><ogc:PropertyName>population</ogc:PropertyName>${COMBINED_RATIO_EXPR}</ogc:Mul>`;

const NET_FLOW_EXPR = `<ogc:Mul><ogc:Sub><ogc:PropertyName>daily_entry</ogc:PropertyName><ogc:PropertyName>daily_exit</ogc:PropertyName></ogc:Sub>${COMBINED_RATIO_EXPR}</ogc:Mul>`;

const SCALED_DENSITY_EXPR = `
  <ogc:Mul>
    <ogc:PropertyName>density</ogc:PropertyName>
    <ogc:Function name="env"><ogc:Literal>scale</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
  </ogc:Mul>
`;

const SCALED_COMMUTERS_EXPR = `
  <ogc:Mul>
    <ogc:PropertyName>commuters</ogc:PropertyName>
    <ogc:Function name="env"><ogc:Literal>scale</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
  </ogc:Mul>
`;

function buildCategorizePairs(stops, values) {
  return stops
    .map((stop, i) =>
      i === 0
        ? `                  <ogc:Literal>${values[0]}</ogc:Literal>`
        : `                  <ogc:Literal>${stop}</ogc:Literal><ogc:Literal>${values[i]}</ogc:Literal>`,
    )
    .join('\n');
}

function buildInterpolatePairs(stops, values) {
  return stops
    .map(
      (stop, i) =>
        `                      <ogc:Literal>${stop}</ogc:Literal><ogc:Literal>${values[i]}</ogc:Literal>`,
    )
    .join('\n');
}

function buildHotspotSymbolizer(pixelMode = 'meter') {
  const isPixel = pixelMode !== 'meter';
  const sizeStops =
    pixelMode === 'far'
      ? HOTSPOT_FAR_SIZE_STOPS
      : isPixel
        ? HOTSPOT_MID_SIZE_STOPS
        : HOTSPOT_METER_SIZE_STOPS;
  const sizeValues =
    pixelMode === 'far'
      ? HOTSPOT_PIXEL_SIZES_FAR
      : isPixel
        ? HOTSPOT_PIXEL_SIZES_MID
        : HOTSPOT_METER_SIZES;
  const sizeExpr = `                <ogc:Function name="Interpolate">
                  ${SCALED_DENSITY_EXPR}
${buildInterpolatePairs(sizeStops, sizeValues)}
                  <ogc:Literal>numeric</ogc:Literal>
                </ogc:Function>`;

  const strokeBlock = isPixel
    ? ''
    : `
                <sld:Stroke>
                  <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
                  <sld:CssParameter name="stroke-opacity">
                    <ogc:Function name="Interpolate">
                      ${SCALED_DENSITY_EXPR}
${buildInterpolatePairs(HOTSPOT_STOPS, HOTSPOT_STROKE_OPACITIES)}
                      <ogc:Literal>numeric</ogc:Literal>
                    </ogc:Function>
                  </sld:CssParameter>
                  <sld:CssParameter name="stroke-width">1.4</sld:CssParameter>
                </sld:Stroke>`;

  return `          <sld:PointSymbolizer${isPixel ? '' : ' uom="http://www.opengeospatial.org/se/units/metre"'}>
            <sld:Graphic>
              <sld:Mark>
                <sld:WellKnownName>circle</sld:WellKnownName>
                <sld:Fill>
                  <sld:CssParameter name="fill">
                    <ogc:Function name="Interpolate">
                      ${SCALED_DENSITY_EXPR}
${buildInterpolatePairs(HOTSPOT_STOPS, HOTSPOT_COLORS)}
                      <ogc:Literal>color</ogc:Literal>
                    </ogc:Function>
                  </sld:CssParameter>
                  <sld:CssParameter name="fill-opacity">
                    <ogc:Function name="Interpolate">
                      ${SCALED_DENSITY_EXPR}
${buildInterpolatePairs(HOTSPOT_STOPS, HOTSPOT_OPACITIES)}
                      <ogc:Literal>numeric</ogc:Literal>
                    </ogc:Function>
                  </sld:CssParameter>
                </sld:Fill>${strokeBlock}
              </sld:Mark>
              <sld:Size>
${sizeExpr}
              </sld:Size>
            </sld:Graphic>
          </sld:PointSymbolizer>`;
}

function buildTravelRule(name, minScale, maxScale, casingWidths, innerWidths) {
  const scaleTags = [
    minScale !== null ? `          <sld:MinScaleDenominator>${minScale}</sld:MinScaleDenominator>` : '',
    maxScale !== null ? `          <sld:MaxScaleDenominator>${maxScale}</sld:MaxScaleDenominator>` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `        <sld:Rule>
          <sld:Name>${name}</sld:Name>
${scaleTags}
          <sld:LineSymbolizer>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#0f172a</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.83</sld:CssParameter>
              <sld:CssParameter name="stroke-linecap">round</sld:CssParameter>
              <sld:CssParameter name="stroke-linejoin">round</sld:CssParameter>
              <sld:CssParameter name="stroke-width">
                <ogc:Function name="Interpolate">
                  ${SCALED_COMMUTERS_EXPR}
${buildInterpolatePairs(TRAVEL_STOPS, casingWidths)}
                  <ogc:Literal>numeric</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
            </sld:Stroke>
            <sld:PerpendicularOffset>2.5</sld:PerpendicularOffset>
          </sld:LineSymbolizer>
          <sld:LineSymbolizer>
            <sld:Stroke>
              <sld:CssParameter name="stroke">
                <ogc:Function name="Interpolate">
                  ${SCALED_COMMUTERS_EXPR}
${buildInterpolatePairs(TRAVEL_STOPS, TRAVEL_COLORS)}
                  <ogc:Literal>color</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.94</sld:CssParameter>
              <sld:CssParameter name="stroke-linecap">round</sld:CssParameter>
              <sld:CssParameter name="stroke-linejoin">round</sld:CssParameter>
              <sld:CssParameter name="stroke-width">
                <ogc:Function name="Interpolate">
                  ${SCALED_COMMUTERS_EXPR}
${buildInterpolatePairs(TRAVEL_STOPS, innerWidths)}
                  <ogc:Literal>numeric</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
            </sld:Stroke>
            <sld:PerpendicularOffset>2.5</sld:PerpendicularOffset>
          </sld:LineSymbolizer>
        </sld:Rule>`;
}

const LANG_IS_TH_FILTER = `          <ogc:Filter>
            <ogc:PropertyIsNotEqualTo>
              <ogc:Function name="env">
                <ogc:Literal>lang</ogc:Literal>
                <ogc:Literal>th</ogc:Literal>
              </ogc:Function>
              <ogc:Literal>en</ogc:Literal>
            </ogc:PropertyIsNotEqualTo>
          </ogc:Filter>`;

const LANG_IS_EN_FILTER = `          <ogc:Filter>
            <ogc:PropertyIsEqualTo>
              <ogc:Function name="env">
                <ogc:Literal>lang</ogc:Literal>
                <ogc:Literal>th</ogc:Literal>
              </ogc:Function>
              <ogc:Literal>en</ogc:Literal>
            </ogc:PropertyIsEqualTo>
          </ogc:Filter>`;

const STYLES = {
  districts_density_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>districts_density_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>districts_density_style</sld:Name>
      <sld:Title>Subdistricts Migration &amp; Population Density (Mobility DB)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>has_data_fill</sld:Name>
          <ogc:Filter>
            <ogc:PropertyIsEqualTo>
              <ogc:PropertyName>has_data</ogc:PropertyName>
              <ogc:Literal>true</ogc:Literal>
            </ogc:PropertyIsEqualTo>
          </ogc:Filter>
          <sld:PolygonSymbolizer>
            <sld:Fill>
              <sld:CssParameter name="fill">
                <ogc:Function name="Categorize">
                  ${FILTERED_POP_EXPR}
${buildCategorizePairs(POP_STOPS, POP_COLORS)}
                  <ogc:Literal>preceding</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
              <sld:CssParameter name="fill-opacity">
                <ogc:Function name="Categorize">
                  ${FILTERED_POP_EXPR}
${buildCategorizePairs(POP_STOPS, POP_OPACITIES)}
                  <ogc:Literal>preceding</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
            </sld:Fill>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.90</sld:CssParameter>
              <sld:CssParameter name="stroke-width">0.9</sld:CssParameter>
            </sld:Stroke>
          </sld:PolygonSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  population_hotspots_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>population_hotspots_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>population_hotspots_style</sld:Name>
      <sld:Title>Mobility Density Grid Circles (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>suppressed_under_30</sld:Name>
          <sld:MaxScaleDenominator>20000</sld:MaxScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsEqualTo>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>0</ogc:Literal>
            </ogc:PropertyIsEqualTo>
          </ogc:Filter>
          <sld:PointSymbolizer uom="http://www.opengeospatial.org/se/units/metre">
            <sld:Graphic>
              <sld:Mark>
                <sld:WellKnownName>circle</sld:WellKnownName>
                <sld:Fill>
                  <sld:CssParameter name="fill">#cbd5e1</sld:CssParameter>
                  <sld:CssParameter name="fill-opacity">0.48</sld:CssParameter>
                </sld:Fill>
                <sld:Stroke>
                  <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
                  <sld:CssParameter name="stroke-opacity">0.55</sld:CssParameter>
                  <sld:CssParameter name="stroke-width">1.0</sld:CssParameter>
                </sld:Stroke>
              </sld:Mark>
              <sld:Size>8</sld:Size>
            </sld:Graphic>
          </sld:PointSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>all_density_zoomed_in</sld:Name>
          <sld:MaxScaleDenominator>20000</sld:MaxScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThan>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>0</ogc:Literal>
            </ogc:PropertyIsGreaterThan>
          </ogc:Filter>
${buildHotspotSymbolizer('meter')}
        </sld:Rule>
        <sld:Rule>
          <sld:Name>all_density_mid_zoom</sld:Name>
          <sld:MinScaleDenominator>20000</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>60000</sld:MaxScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThanOrEqualTo>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>${HOTSPOT_STOPS[2]}</ogc:Literal>
            </ogc:PropertyIsGreaterThanOrEqualTo>
          </ogc:Filter>
${buildHotspotSymbolizer('mid')}
        </sld:Rule>
        <sld:Rule>
          <sld:Name>all_density_zoomed_out</sld:Name>
          <sld:MinScaleDenominator>60000</sld:MinScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThanOrEqualTo>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>${HOTSPOT_STOPS[2]}</ogc:Literal>
            </ogc:PropertyIsGreaterThanOrEqualTo>
          </ogc:Filter>
${buildHotspotSymbolizer('far')}
        </sld:Rule>
        <sld:VendorOption name="sortBy">density A</sld:VendorOption>
      </sld:FeatureTypeStyle>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>hotspot_labels_zoomed_in_mid</sld:Name>
          <sld:MinScaleDenominator>15000</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>20000</sld:MaxScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThanOrEqualTo>
              ${SCALED_DENSITY_EXPR}
              <ogc:Literal>10000</ogc:Literal>
            </ogc:PropertyIsGreaterThanOrEqualTo>
          </ogc:Filter>
          <sld:TextSymbolizer>
            <sld:Label>
              <ogc:Function name="numberFormat">
                <ogc:Literal>#,###</ogc:Literal>
                ${SCALED_DENSITY_EXPR}
              </ogc:Function>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Plus Jakarta Sans</sld:CssParameter>
              <sld:CssParameter name="font-family">IBM Plex Sans Thai</sld:CssParameter>
              <sld:CssParameter name="font-family">SansSerif</sld:CssParameter>
              <sld:CssParameter name="font-size">13</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>2.2</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#09090b</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#ffffff</sld:CssParameter>
            </sld:Fill>
            <sld:Priority>
              <ogc:PropertyName>density</ogc:PropertyName>
            </sld:Priority>
            <sld:VendorOption name="spaceAround">28</sld:VendorOption>
            <sld:VendorOption name="partials">false</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>hotspot_labels_zoomed_in_close</sld:Name>
          <sld:MaxScaleDenominator>15000</sld:MaxScaleDenominator>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThanOrEqualTo>
              ${SCALED_DENSITY_EXPR}
              <ogc:Literal>10000</ogc:Literal>
            </ogc:PropertyIsGreaterThanOrEqualTo>
          </ogc:Filter>
          <sld:TextSymbolizer>
            <sld:Label>
              <ogc:Function name="numberFormat">
                <ogc:Literal>#,###</ogc:Literal>
                ${SCALED_DENSITY_EXPR}
              </ogc:Function>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Plus Jakarta Sans</sld:CssParameter>
              <sld:CssParameter name="font-family">IBM Plex Sans Thai</sld:CssParameter>
              <sld:CssParameter name="font-family">SansSerif</sld:CssParameter>
              <sld:CssParameter name="font-size">17</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>2.6</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#09090b</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.94</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#ffffff</sld:CssParameter>
            </sld:Fill>
            <sld:Priority>
              <ogc:PropertyName>density</ogc:PropertyName>
            </sld:Priority>
            <sld:VendorOption name="spaceAround">36</sld:VendorOption>
            <sld:VendorOption name="partials">false</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  districts_entry_exit_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>districts_entry_exit_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>districts_entry_exit_style</sld:Name>
      <sld:Title>Subdistricts Net Entry/Exit Flow (Mobility DB)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>net_flow_fill</sld:Name>
          <ogc:Filter>
            <ogc:PropertyIsEqualTo>
              <ogc:PropertyName>has_data</ogc:PropertyName>
              <ogc:Literal>true</ogc:Literal>
            </ogc:PropertyIsEqualTo>
          </ogc:Filter>
          <sld:PolygonSymbolizer>
            <sld:Fill>
              <sld:CssParameter name="fill">
                <ogc:Function name="Interpolate">
                  ${NET_FLOW_EXPR}
${buildInterpolatePairs(ENTRY_EXIT_STOPS, ENTRY_EXIT_COLORS)}
                  <ogc:Literal>color</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
              <sld:CssParameter name="fill-opacity">0.54</sld:CssParameter>
            </sld:Fill>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.90</sld:CssParameter>
              <sld:CssParameter name="stroke-width">0.9</sld:CssParameter>
            </sld:Stroke>
          </sld:PolygonSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  travel_corridors_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>travel_corridors_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>travel_corridors_style</sld:Name>
      <sld:Title>Mobility OD Trips Corridors (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
${buildTravelRule('zoom_out', 150000, null, [2.2, 3.0, 3.8, 4.5, 5.2], [1.2, 1.8, 2.4, 3.0, 3.6])}
${buildTravelRule('zoom_mid', 70000, 150000, [3.5, 4.5, 5.5, 6.5, 7.5], [2.2, 3.0, 3.8, 4.5, 5.2])}
${buildTravelRule('zoom_in', null, 70000, [5.5, 6.8, 8.2, 9.5, 11.0], [3.6, 4.8, 5.8, 6.8, 8.0])}
        <sld:VendorOption name="sortBy">commuters A</sld:VendorOption>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  thailand_provinces_labels_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>thailand_provinces_labels_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>thailand_provinces_labels_style</sld:Name>
      <sld:Title>Thailand Provinces Borders and Bilingual Labels (512 tileSize)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Name>name</sld:Name>
        <sld:Rule>
          <sld:Name>province_border_always</sld:Name>
          <sld:LineSymbolizer>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#0f172a</sld:CssParameter>
              <sld:CssParameter name="stroke-linejoin">round</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.55</sld:CssParameter>
              <sld:CssParameter name="stroke-width">2.8</sld:CssParameter>
            </sld:Stroke>
          </sld:LineSymbolizer>
          <sld:LineSymbolizer>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#f8fafc</sld:CssParameter>
              <sld:CssParameter name="stroke-linejoin">round</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.94</sld:CssParameter>
              <sld:CssParameter name="stroke-width">1.5</sld:CssParameter>
            </sld:Stroke>
          </sld:LineSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>label_rule_th</sld:Name>
${LANG_IS_TH_FILTER}
          <sld:MinScaleDenominator>400000.0</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>1.5E7</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:PropertyName>pro_th</ogc:PropertyName>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Noto Sans Thai Bold</sld:CssParameter>
              <sld:CssParameter name="font-size">12</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>2.0</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#ffffff</sld:CssParameter>
            </sld:Fill>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">90</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>label_rule_en</sld:Name>
${LANG_IS_EN_FILTER}
          <sld:MinScaleDenominator>400000.0</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>1.5E7</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:PropertyName>pro_en</ogc:PropertyName>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Plus Jakarta Sans</sld:CssParameter>
              <sld:CssParameter name="font-family">SansSerif</sld:CssParameter>
              <sld:CssParameter name="font-size">12</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>2.0</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#ffffff</sld:CssParameter>
            </sld:Fill>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">110</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  districts_labels_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>districts_labels_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>districts_labels_style</sld:Name>
      <sld:Title>Districts Bilingual Labels (512 tileSize)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Name>name</sld:Name>
        <sld:Rule>
          <sld:Name>label_rule_th</sld:Name>
${LANG_IS_TH_FILTER}
          <sld:MinScaleDenominator>200000.0</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>1200000.0</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:PropertyName>amp_th</ogc:PropertyName>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Noto Sans Thai Bold</sld:CssParameter>
              <sld:CssParameter name="font-size">11</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>1.8</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#f8fafc</sld:CssParameter>
            </sld:Fill>
            <sld:Priority>
              <ogc:PropertyName>population</ogc:PropertyName>
            </sld:Priority>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">90</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>label_rule_en</sld:Name>
${LANG_IS_EN_FILTER}
          <sld:MinScaleDenominator>200000.0</sld:MinScaleDenominator>
          <sld:MaxScaleDenominator>1200000.0</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:Function name="strCapitalize">
                <ogc:Function name="strToLowerCase">
                  <ogc:PropertyName>amp_en</ogc:PropertyName>
                </ogc:Function>
              </ogc:Function>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Plus Jakarta Sans</sld:CssParameter>
              <sld:CssParameter name="font-family">SansSerif</sld:CssParameter>
              <sld:CssParameter name="font-size">11</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>1.8</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#f8fafc</sld:CssParameter>
            </sld:Fill>
            <sld:Priority>
              <ogc:PropertyName>population</ogc:PropertyName>
            </sld:Priority>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">110</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,

  thailand_subdistricts_labels_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>thailand_subdistricts_labels_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>thailand_subdistricts_labels_style</sld:Name>
      <sld:Title>Thailand Subdistricts Bilingual Labels (512 tileSize)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Name>name</sld:Name>
        <sld:Rule>
          <sld:Name>label_rule_th</sld:Name>
${LANG_IS_TH_FILTER}
          <sld:MaxScaleDenominator>200000.0</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:PropertyName>tam_th</ogc:PropertyName>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Noto Sans Thai Regular</sld:CssParameter>
              <sld:CssParameter name="font-size">9.5</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>1.5</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#e2e8f0</sld:CssParameter>
            </sld:Fill>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">90</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
        <sld:Rule>
          <sld:Name>label_rule_en</sld:Name>
${LANG_IS_EN_FILTER}
          <sld:MaxScaleDenominator>200000.0</sld:MaxScaleDenominator>
          <sld:TextSymbolizer>
            <sld:Geometry>
              <ogc:Function name="interiorPoint">
                <ogc:PropertyName>geom</ogc:PropertyName>
              </ogc:Function>
            </sld:Geometry>
            <sld:Label>
              <ogc:Function name="strCapitalize">
                <ogc:Function name="strToLowerCase">
                  <ogc:PropertyName>tam_en</ogc:PropertyName>
                </ogc:Function>
              </ogc:Function>
            </sld:Label>
            <sld:Font>
              <sld:CssParameter name="font-family">Plus Jakarta Sans</sld:CssParameter>
              <sld:CssParameter name="font-family">SansSerif</sld:CssParameter>
              <sld:CssParameter name="font-size">9.5</sld:CssParameter>
              <sld:CssParameter name="font-style">normal</sld:CssParameter>
              <sld:CssParameter name="font-weight">bold</sld:CssParameter>
            </sld:Font>
            <sld:LabelPlacement>
              <sld:PointPlacement>
                <sld:AnchorPoint>
                  <sld:AnchorPointX>0.5</sld:AnchorPointX>
                  <sld:AnchorPointY>0.5</sld:AnchorPointY>
                </sld:AnchorPoint>
              </sld:PointPlacement>
            </sld:LabelPlacement>
            <sld:Halo>
              <sld:Radius>1.6</sld:Radius>
              <sld:Fill>
                <sld:CssParameter name="fill">#0f172a</sld:CssParameter>
                <sld:CssParameter name="fill-opacity">0.92</sld:CssParameter>
              </sld:Fill>
            </sld:Halo>
            <sld:Fill>
              <sld:CssParameter name="fill">#f1f5f9</sld:CssParameter>
            </sld:Fill>
            <sld:VendorOption name="conflictResolution">true</sld:VendorOption>
            <sld:VendorOption name="autoWrap">110</sld:VendorOption>
            <sld:VendorOption name="spaceAround">6</sld:VendorOption>
            <sld:VendorOption name="partials">true</sld:VendorOption>
            <sld:VendorOption name="group">yes</sld:VendorOption>
          </sld:TextSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </sld:NamedLayer>
</sld:StyledLayerDescriptor>`,
};

if (dryRun) {
  console.log('Dry-run OK: generated', Object.keys(STYLES).join(', '));
  process.exit(0);
}

for (const [name, sld] of Object.entries(STYLES)) {
  const res = await fetch(`${STYLES_BASE}/${name}`, {
    method: 'PUT',
    headers: { Authorization: AUTH, 'Content-Type': 'application/vnd.ogc.sld+xml' },
    body: sld,
  });
  console.log(`PUT ${name}: ${res.status}`);
  if (!res.ok) {
    console.error(await res.text());
    process.exit(1);
  }
}

const checks = [
  [
    'districts_density_style',
    'geonext:mobility_migration',
    '&viewparams=province:CHIANG+MAI;month:Oct-25;migration:present&bbox=10980000,2080000,11060000,2160000',
  ],
  [
    'districts_entry_exit_style',
    'geonext:mobility_migration',
    '&viewparams=province:CHIANG+MAI;month:Oct-25;migration:present&bbox=10980000,2080000,11060000,2160000',
  ],
  [
    'population_hotspots_style',
    'geonext:mobility_density_grid',
    '&viewparams=province:LAMPHUN;month:202510;hour:8&bbox=10980000,2050000,11080000,2140000',
  ],
  [
    'travel_corridors_style',
    'geonext:mobility_od_trips',
    '&viewparams=province:CHIANG+MAI;trip_date:2025-09-01;hour:8&bbox=10980000,2080000,11060000,2160000',
  ],
  [
    '',
    'geonext:labels',
    "&buffer=128&env=lang:th&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=11005000,2122000,11028000,2145000",
  ],
  [
    '',
    'geonext:labels',
    "&buffer=128&env=lang:en&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=11005000,2122000,11028000,2145000",
  ],
  [
    '',
    'geonext:labels',
    "&buffer=128&env=lang:th&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=10960000,2060000,11060000,2160000",
  ],
  [
    '',
    'geonext:labels',
    "&buffer=128&env=lang:en&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=10960000,2060000,11060000,2160000",
  ],
];

const labelBuffers = new Map();

for (const [style, layer, extra] of checks) {
  const stylesParam = style ? `geonext:${style}` : '';
  const u = `${geoserverBase}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=${layer}&styles=${stylesParam}&srs=EPSG:3857&width=512&height=512&format=image/png&transparent=true${extra}`;
  const r = await fetch(u);
  const b = await r.arrayBuffer();
  const label = style || `${layer} (${extra.slice(extra.indexOf('env='))})`;
  console.log(`GetMap ${label}: ${r.status} ${r.headers.get('content-type')} ${b.byteLength} bytes`);
  if (!r.ok || !r.headers.get('content-type')?.includes('image/png')) {
    console.error(new TextDecoder().decode(b));
    process.exit(1);
  }
  if (layer === 'geonext:labels') {
    labelBuffers.set(extra, Buffer.from(b));
  }
}

for (const bbox of [
  '11005000,2122000,11028000,2145000',
  '10960000,2060000,11060000,2160000',
]) {
  const thBuf = labelBuffers.get(
    `&buffer=128&env=lang:th&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=${bbox}`,
  );
  const enBuf = labelBuffers.get(
    `&buffer=128&env=lang:en&cql_filter=pro_code%3D'50'%3Bpro_code%3D'50'%3Bpro_code%3D'50'&bbox=${bbox}`,
  );
  if (!thBuf || !enBuf || thBuf.equals(enBuf)) {
    console.error(`Expected distinct TH vs EN label PNG for bbox=${bbox}`);
    process.exit(1);
  }
  console.log(`Verified distinct TH (${thBuf.byteLength}B) vs EN (${enBuf.byteLength}B) labels for bbox=${bbox}`);
}

try {
  execFileSync('docker', [
    'exec',
    'geonext-nginx-cache',
    'sh',
    '-c',
    'rm -rf /var/cache/nginx/geoserver/[0-9a-f]',
  ]);
} catch {
  // Ignore if nginx container is not running
}
