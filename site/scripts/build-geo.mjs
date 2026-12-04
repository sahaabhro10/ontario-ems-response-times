// Build site/public/data/coverage-areas.geojson from Ontario GeoHub municipal boundaries.
//
// Ambulance coverage areas follow upper-tier municipalities and territorial districts,
// plus the single-tier cities and counties that sit outside them. This script
// downloads both boundary layers (Open Government Licence – Ontario), assigns every
// polygon to a coverage area, dissolves them, simplifies, and writes one feature per
// coverage area. Run with `npm run geo`; the output is committed.
//
// Services that serve First Nations reserves are not municipalities, so they are not
// drawn (Moosonee is drawn for Weeneebayko as an approximate marker).
import { writeFileSync } from "node:fs";
import { topology } from "topojson-server";
import { merge } from "topojson-client";
import { presimplify, simplify, quantile } from "topojson-simplify";
import { geoArea } from "d3-geo";

const BASE =
  "https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open03/MapServer";
const OUT = new URL("../public/data/coverage-areas.geojson", import.meta.url);

const UPPER = {
  "COUNTY OF BRUCE": "Bruce",
  "COUNTY OF DUFFERIN": "Dufferin",
  "COUNTY OF ELGIN": "Elgin",
  "COUNTY OF ESSEX": "Essex",
  "COUNTY OF FRONTENAC": "Frontenac",
  "COUNTY OF GREY": "Grey",
  "COUNTY OF HALIBURTON": "Haliburton",
  "COUNTY OF HASTINGS": "Hastings",
  "COUNTY OF HURON": "Huron",
  "COUNTY OF LAMBTON": "Lambton",
  "COUNTY OF LANARK": "Lanark",
  "COUNTY OF LENNOX AND ADDINGTON": "Lennox and Addington",
  "COUNTY OF MIDDLESEX": "Middlesex",
  "COUNTY OF NORTHUMBERLAND": "Northumberland",
  "COUNTY OF OXFORD": "Oxford",
  "COUNTY OF PERTH": "Perth",
  "COUNTY OF PETERBOROUGH": "Peterborough",
  "COUNTY OF RENFREW": "Renfrew",
  "COUNTY OF SIMCOE": "Simcoe",
  "COUNTY OF WELLINGTON": "Wellington",
  "DISTRICT MUNICIPALITY OF MUSKOKA": "Muskoka",
  "DISTRICT OF ALGOMA": "Algoma",
  "DISTRICT OF COCHRANE": "Cochrane",
  "DISTRICT OF KENORA": "Kenora",
  "DISTRICT OF MANITOULIN": "Manitoulin-Sudbury",
  "DISTRICT OF NIPISSING": "Nipissing",
  "DISTRICT OF PARRY SOUND": "Parry Sound",
  "DISTRICT OF RAINY RIVER": "Rainy River",
  "DISTRICT OF SUDBURY": "Manitoulin-Sudbury",
  "DISTRICT OF THUNDER BAY": "Thunder Bay",
  "DISTRICT OF TIMISKAMING": "Timiskaming",
  "REGIONAL MUNICIPALITY OF DURHAM": "Durham",
  "REGIONAL MUNICIPALITY OF HALTON": "Halton",
  "REGIONAL MUNICIPALITY OF NIAGARA": "Niagara",
  "REGIONAL MUNICIPALITY OF PEEL": "Peel",
  "REGIONAL MUNICIPALITY OF WATERLOO": "Waterloo",
  "REGIONAL MUNICIPALITY OF YORK": "York",
  "UNITED COUNTIES OF LEEDS AND GRENVILLE": "Leeds and Grenville",
  "UNITED COUNTIES OF PRESCOTT AND RUSSELL": "Prescott and Russell",
  "UNITED COUNTIES OF STORMONT, DUNDAS AND GLENGARRY": "Cornwall",
};

// Single-tier municipalities outside any upper tier (separated cities and the like).
// Northern single tiers are already inside their district polygon and are skipped,
// except the cities that run their own service.
const SINGLE = {
  "CITY OF BARRIE": "Simcoe",
  "CITY OF ORILLIA": "Simcoe",
  "CITY OF BELLEVILLE": "Hastings",
  "CITY OF QUINTE WEST": "Hastings",
  "CITY OF BRANTFORD": "Brant",
  "COUNTY OF BRANT": "Brant",
  "CITY OF BROCKVILLE": "Leeds and Grenville",
  "TOWN OF GANANOQUE": "Leeds and Grenville",
  "TOWN OF PRESCOTT": "Leeds and Grenville",
  "CITY OF CORNWALL": "Cornwall",
  "CITY OF GREATER SUDBURY": "Sudbury",
  "CITY OF GUELPH": "Wellington",
  "CITY OF HAMILTON": "Hamilton",
  "CITY OF KAWARTHA LAKES": "Kawartha Lakes",
  "CITY OF KINGSTON": "Frontenac",
  "CITY OF LONDON": "Middlesex",
  "CITY OF OTTAWA": "Ottawa",
  "CITY OF PEMBROKE": "Renfrew",
  "CITY OF PETERBOROUGH": "Peterborough",
  "CITY OF SAULT STE. MARIE": "Sault Ste. Marie",
  "CITY OF ST. THOMAS": "Elgin",
  "CITY OF STRATFORD": "Perth",
  "TOWN OF ST. MARYS": "Perth",
  "CITY OF TORONTO": "Toronto",
  "CITY OF WINDSOR": "Essex",
  "TOWNSHIP OF PELEE": "Essex",
  "COUNTY OF PRINCE EDWARD": "Prince Edward",
  "HALDIMAND COUNTY": "Haldimand",
  "NORFOLK COUNTY": "Norfolk",
  "MUNICIPALITY OF CHATHAM-KENT": "Chatham-Kent",
  "TOWN OF SMITHS FALLS": "Lanark",
  "TOWN OF MOOSONEE": "Weeneebayko Area Health Authority",
};

// Map features that cover more than one reporting area.
const MEMBERS = {
  Lambton: ["Lambton (Urban)", "Lambton (Rural)"],
  Timiskaming: ["Timiskaming (Urban)", "Timiskaming (Rural)"],
};

// Drawn last so they sit on top of the district that surrounds them.
const ON_TOP = new Set([
  "Sault Ste. Marie",
  "Sudbury",
  "Weeneebayko Area Health Authority",
  "Toronto",
  "Ottawa",
  "Hamilton",
]);

async function fetchLayer(id, where) {
  const params = new URLSearchParams({
    where,
    outFields: "MUNICIPAL_NAME,MUNICIPAL_AREA_EXTENT_TYPE",
    returnGeometry: "true",
    outSR: "4326",
    maxAllowableOffset: "0.01",
    geometryPrecision: "4",
    f: "geojson",
    resultRecordCount: "2000",
  });
  const res = await fetch(`${BASE}/${id}/query?${params}`);
  if (!res.ok) throw new Error(`layer ${id}: HTTP ${res.status}`);
  const fc = await res.json();
  return fc.features.filter((f) => f.geometry && f.properties.MUNICIPAL_AREA_EXTENT_TYPE !== "Water");
}

function slug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const upper = await fetchLayer(13, "1=1");
const single = await fetchLayer(14, "UPPER_TIER_MUNICIPALITY IS NULL");

const tagged = [];
const unmatched = new Set();
for (const f of upper) {
  const area = UPPER[f.properties.MUNICIPAL_NAME];
  if (!area) unmatched.add(f.properties.MUNICIPAL_NAME);
  else tagged.push({ type: "Feature", properties: { area }, geometry: f.geometry });
}
for (const f of single) {
  const area = SINGLE[f.properties.MUNICIPAL_NAME];
  if (area) tagged.push({ type: "Feature", properties: { area }, geometry: f.geometry });
}
if (unmatched.size) throw new Error(`unmapped upper tiers: ${[...unmatched].join(", ")}`);

let topo = topology({ parts: { type: "FeatureCollection", features: tagged } }, 1e5);
topo = presimplify(topo);
topo = simplify(topo, quantile(topo, 0.92));

const byArea = new Map();
for (const g of topo.objects.parts.geometries) {
  const a = g.properties.area;
  if (!byArea.has(a)) byArea.set(a, []);
  byArea.get(a).push(g);
}

// Planar ring area in square degrees (shoelace); used only to drop specks.
function ringArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return Math.abs(a / 2);
}
// d3-geo is spherical: exterior rings must run clockwise, holes counter-clockwise,
// the opposite of RFC 7946. Otherwise a polygon fills the whole globe except itself.
function signedArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[i][0] - ring[j][0]) * (ring[i][1] + ring[j][1]);
  }
  return a / 2; // > 0 means clockwise in lon/lat
}
const orient = (ring, clockwise) => ((signedArea(ring) > 0) === clockwise ? ring : [...ring].reverse());
const MIN_AREA = 0.0015; // about 10 km² at Ontario latitudes

const round = (c) => (Array.isArray(c[0]) ? c.map(round) : [Math.round(c[0] * 1e3) / 1e3, Math.round(c[1] * 1e3) / 1e3]);

const features = [...byArea.entries()]
  .sort(([a], [b]) => Number(ON_TOP.has(a)) - Number(ON_TOP.has(b)) || a.localeCompare(b))
  .map(([area, geoms]) => {
    const geometry = merge(topo, geoms);
    const polys = geometry.coordinates.map(round).filter((p) => p[0].length >= 4);
    const big = polys.filter((p) => ringArea(p[0]) >= MIN_AREA);
    // Keep the largest polygon even for tiny areas so every area stays on the map.
    const largest = polys.reduce((m, p) => (ringArea(p[0]) > ringArea(m[0]) ? p : m), polys[0]);
    geometry.coordinates = (big.length ? big : [largest])
      .map((p) => [orient(p[0], true), ...p.slice(1).filter((h) => ringArea(h) >= MIN_AREA).map((h) => orient(h, false))])
      // Final guard: a polygon covering more than a hemisphere is inside out; flip it.
      .map((p) => (geoArea({ type: "Polygon", coordinates: p }) > 2 * Math.PI ? p.map((r) => [...r].reverse()) : p));
    return {
      type: "Feature",
      properties: { name: area, slug: slug(area), members: MEMBERS[area] ?? [area] },
      geometry,
    };
  });

const out = { type: "FeatureCollection", features };
writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${features.length} coverage areas, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
