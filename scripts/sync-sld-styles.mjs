#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const geoserverBase =
  process.env.GEOSERVER_INTERNAL_URL ?? 'http://localhost:8080/geoserver';
const authUser = process.env.GEOSERVER_ADMIN_USER ?? 'admin';
const authPass = process.env.GEOSERVER_ADMIN_PASSWORD ?? 'myawesomegeoserver';
const AUTH = 'Basic ' + Buffer.from(`${authUser}:${authPass}`).toString('base64');
const STYLES_BASE = `${geoserverBase}/rest/workspaces/geonext/styles`;

const geoserverTsPath = path.resolve(process.cwd(), 'app/utils/geoserver.ts');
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
  '#e0f2fe',
  '#93c5fd',
  '#60a5fa',
  '#3b82f6',
  '#6366f1',
  '#6d28d9',
  '#4c1d95',
];
const HOTSPOT_OPACITIES = [0.42, 0.49, 0.58, 0.67, 0.76, 0.85, 0.90];
const HOTSPOT_SIZES = [320, 560, 900, 1300, 1800, 2450, 2700];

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

const FILTERED_POP_EXPR = `
  <ogc:Mul>
    <ogc:Add>
      <ogc:Mul>
        <ogc:Function name="env"><ogc:Literal>m</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
        <ogc:PropertyName>male_count</ogc:PropertyName>
      </ogc:Mul>
      <ogc:Mul>
        <ogc:Function name="env"><ogc:Literal>f</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
        <ogc:PropertyName>female_count</ogc:PropertyName>
      </ogc:Mul>
    </ogc:Add>
    <ogc:Div>
      <ogc:Add>
        <ogc:Mul>
          <ogc:Function name="env"><ogc:Literal>a0</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
          <ogc:PropertyName>age_0_14_count</ogc:PropertyName>
        </ogc:Mul>
        <ogc:Add>
          <ogc:Mul>
            <ogc:Function name="env"><ogc:Literal>a15</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
            <ogc:PropertyName>age_15_24_count</ogc:PropertyName>
          </ogc:Mul>
          <ogc:Add>
            <ogc:Mul>
              <ogc:Function name="env"><ogc:Literal>a25</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
              <ogc:PropertyName>age_25_59_count</ogc:PropertyName>
            </ogc:Mul>
            <ogc:Mul>
              <ogc:Function name="env"><ogc:Literal>a60</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
              <ogc:PropertyName>age_60_plus_count</ogc:PropertyName>
            </ogc:Mul>
          </ogc:Add>
        </ogc:Add>
      </ogc:Add>
      <ogc:PropertyName>population</ogc:PropertyName>
    </ogc:Div>
  </ogc:Mul>
`;

const NET_FLOW_EXPR = `
  <ogc:Mul>
    <ogc:Sub>
      <ogc:PropertyName>daily_entry</ogc:PropertyName>
      <ogc:PropertyName>daily_exit</ogc:PropertyName>
    </ogc:Sub>
    <ogc:Div>
      <ogc:Mul>
        <ogc:Add>
          <ogc:Mul>
            <ogc:Function name="env"><ogc:Literal>m</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
            <ogc:PropertyName>male_count</ogc:PropertyName>
          </ogc:Mul>
          <ogc:Mul>
            <ogc:Function name="env"><ogc:Literal>f</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
            <ogc:PropertyName>female_count</ogc:PropertyName>
          </ogc:Mul>
        </ogc:Add>
        <ogc:Add>
          <ogc:Mul>
            <ogc:Function name="env"><ogc:Literal>a0</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
            <ogc:PropertyName>age_0_14_count</ogc:PropertyName>
          </ogc:Mul>
          <ogc:Add>
            <ogc:Mul>
              <ogc:Function name="env"><ogc:Literal>a15</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
              <ogc:PropertyName>age_15_24_count</ogc:PropertyName>
            </ogc:Mul>
            <ogc:Add>
              <ogc:Mul>
                <ogc:Function name="env"><ogc:Literal>a25</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
                <ogc:PropertyName>age_25_59_count</ogc:PropertyName>
              </ogc:Mul>
              <ogc:Mul>
                <ogc:Function name="env"><ogc:Literal>a60</ogc:Literal><ogc:Literal>1</ogc:Literal></ogc:Function>
                <ogc:PropertyName>age_60_plus_count</ogc:PropertyName>
              </ogc:Mul>
            </ogc:Add>
          </ogc:Add>
        </ogc:Add>
      </ogc:Mul>
      <ogc:Mul>
        <ogc:PropertyName>population</ogc:PropertyName>
        <ogc:PropertyName>population</ogc:PropertyName>
      </ogc:Mul>
    </ogc:Div>
  </ogc:Mul>
`;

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

function buildHotspotSymbolizer() {
  return `          <sld:PointSymbolizer uom="http://www.opengeospatial.org/se/units/metre">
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
                </sld:Fill>
                <sld:Stroke>
                  <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
                  <sld:CssParameter name="stroke-opacity">0.80</sld:CssParameter>
                  <sld:CssParameter name="stroke-width">35</sld:CssParameter>
                </sld:Stroke>
              </sld:Mark>
              <sld:Size>
                <ogc:Function name="Interpolate">
                  ${SCALED_DENSITY_EXPR}
${buildInterpolatePairs(HOTSPOT_STOPS, HOTSPOT_SIZES)}
                  <ogc:Literal>numeric</ogc:Literal>
                </ogc:Function>
              </sld:Size>
            </sld:Graphic>
          </sld:PointSymbolizer>`;
}

function buildTravelRule(name, minScale, maxScale, casingWidths, innerWidths, offsetPerLane) {
  const scaleTags = [
    minScale !== null ? `          <sld:MinScaleDenominator>${minScale}</sld:MinScaleDenominator>` : '',
    maxScale !== null ? `          <sld:MaxScaleDenominator>${maxScale}</sld:MaxScaleDenominator>` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const offsetTag = offsetPerLane
    ? `            <sld:PerpendicularOffset>
              <ogc:Mul>
                <ogc:PropertyName>lane_index</ogc:PropertyName>
                <ogc:Literal>${offsetPerLane}</ogc:Literal>
              </ogc:Mul>
            </sld:PerpendicularOffset>`
    : '';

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
${offsetTag}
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
${offsetTag}
          </sld:LineSymbolizer>
        </sld:Rule>`;
}

const STYLES = {
  districts_density_style: `<?xml version="1.0" encoding="UTF-8"?>
<sld:StyledLayerDescriptor xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" version="1.0.0">
  <sld:NamedLayer>
    <sld:Name>districts_density_style</sld:Name>
    <sld:UserStyle>
      <sld:Name>districts_density_style</sld:Name>
      <sld:Title>Districts Population Density (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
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
              <sld:CssParameter name="stroke-width">1.1</sld:CssParameter>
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
      <sld:Title>Population Density Circles (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>low_mid_density</sld:Name>
          <ogc:Filter>
            <ogc:PropertyIsLessThan>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>${HOTSPOT_STOPS[3]}</ogc:Literal>
            </ogc:PropertyIsLessThan>
          </ogc:Filter>
${buildHotspotSymbolizer()}
        </sld:Rule>
      </sld:FeatureTypeStyle>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:Name>high_density_on_top</sld:Name>
          <ogc:Filter>
            <ogc:PropertyIsGreaterThanOrEqualTo>
              <ogc:PropertyName>density</ogc:PropertyName>
              <ogc:Literal>${HOTSPOT_STOPS[3]}</ogc:Literal>
            </ogc:PropertyIsGreaterThanOrEqualTo>
          </ogc:Filter>
${buildHotspotSymbolizer()}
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
      <sld:Title>Districts Net Entry/Exit Flow (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:PolygonSymbolizer>
            <sld:Fill>
              <sld:CssParameter name="fill">
                <ogc:Function name="Interpolate">
                  ${NET_FLOW_EXPR}
${buildInterpolatePairs(ENTRY_EXIT_STOPS, ENTRY_EXIT_COLORS)}
                  <ogc:Literal>color</ogc:Literal>
                </ogc:Function>
              </sld:CssParameter>
              <sld:CssParameter name="fill-opacity">0.48</sld:CssParameter>
            </sld:Fill>
            <sld:Stroke>
              <sld:CssParameter name="stroke">#ffffff</sld:CssParameter>
              <sld:CssParameter name="stroke-opacity">0.90</sld:CssParameter>
              <sld:CssParameter name="stroke-width">1.1</sld:CssParameter>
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
      <sld:Title>Travel Corridors Data Viz (Synced)</sld:Title>
      <sld:FeatureTypeStyle>
${buildTravelRule('zoom_out', 150000, null, [2.2, 3.0, 3.8, 4.5, 5.2], [1.2, 1.8, 2.4, 3.0, 3.6], 0)}
${buildTravelRule('zoom_mid', 70000, 150000, [3.5, 4.5, 5.5, 6.5, 7.5], [2.2, 3.0, 3.8, 4.5, 5.2], 3)}
${buildTravelRule('zoom_in', null, 70000, [5.5, 6.8, 8.2, 9.5, 11.0], [3.6, 4.8, 5.8, 6.8, 8.0], 6)}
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
  ['districts_density_style', 'geonext:districts_population_web'],
  ['districts_entry_exit_style', 'geonext:districts_population_web'],
  ['population_hotspots_style', 'geonext:population_hotspots'],
  ['travel_corridors_style', 'geonext:travel_corridors'],
];

for (const [style, layer] of checks) {
  const u = `${geoserverBase}/geonext/wms?service=WMS&version=1.1.1&request=GetMap&layers=${layer}&styles=geonext:${style}&srs=EPSG:3857&width=512&height=512&format=image/png&transparent=true&cql_filter=pro_code%3D%2710%27&bbox=11153693,1526274,11231964,1604545`;
  const r = await fetch(u);
  const b = await r.arrayBuffer();
  console.log(`GetMap ${style}: ${r.status} ${r.headers.get('content-type')} ${b.byteLength} bytes`);
  if (!r.ok || !r.headers.get('content-type')?.includes('image/png')) {
    process.exit(1);
  }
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
