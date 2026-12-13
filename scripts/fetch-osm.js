import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'data', 'warwick-slice.json');

// Bounding box around The Paddocks (CV34 4LH), Warwick, UK:
// Captures the railway line to the north, The Paddocks cul-de-sac in the center,
// and the St Johns main road & row of shops to the south.
const BBOX = {
  south: 52.2830,
  west: -1.5842,
  north: 52.2876,
  east: -1.5762,
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const METERS_PER_DEG_LAT = 111320;

function createProjector(bbox) {
  const midLatRad = (((bbox.north + bbox.south) / 2) * Math.PI) / 180;
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos(midLatRad);

  const widthMeters = Math.round((bbox.east - bbox.west) * metersPerDegLon * 10) / 10;
  const heightMeters = Math.round((bbox.north - bbox.south) * METERS_PER_DEG_LAT * 10) / 10;

  function project(lat, lon) {
    const x = Math.round((lon - bbox.west) * metersPerDegLon * 100) / 100;
    const y = Math.round((bbox.north - lat) * METERS_PER_DEG_LAT * 100) / 100;
    return [x, y];
  }

  return { project, widthMeters, heightMeters };
}

function buildOverpassQuery(bbox) {
  const bb = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  return `[out:json][timeout:25];
(
  way["building"](${bb});
  way["highway"](${bb});
  way["railway"](${bb});
  way["barrier"](${bb});
  way["leisure"="park"](${bb});
  way["landuse"~"grass|meadow|recreation_ground|village_green"](${bb});
  way["amenity"="parking"](${bb});
);
out geom;`;
}

async function fetchFromOverpass(query) {
  let lastError = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`Querying Overpass API: ${endpoint}`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'WarwickDeadPrototype/0.1',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.elements)) {
        throw new Error('Malformed Overpass response');
      }
      return data;
    } catch (err) {
      lastError = err;
      console.warn(`Endpoint failed (${endpoint}): ${err.message}`);
    }
  }
  throw lastError || new Error('All Overpass endpoints failed');
}

function classifyBuilding(tags) {
  const shop = tags.shop || '';
  const building = (tags.building || '').toLowerCase();
  const street = (tags['addr:street'] || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();

  if (
    shop ||
    building === 'retail' ||
    building === 'commercial' ||
    building === 'shop' ||
    amenity === 'restaurant' ||
    amenity === 'cafe' ||
    amenity === 'fast_food' ||
    amenity === 'pub' ||
    amenity === 'pharmacy'
  ) {
    return 'shop';
  }

  if (
    building === 'house' ||
    building === 'detached' ||
    building === 'semidetached_house' ||
    building === 'terrace' ||
    building === 'residential' ||
    building === 'apartments' ||
    building === 'bungalow' ||
    street.includes('paddocks')
  ) {
    return 'residential';
  }

  if (building === 'garage' || building === 'garages' || building === 'shed') {
    return 'other';
  }

  // Default buildings along St Johns to shop if ambiguous, otherwise residential
  if (street.includes('st john')) {
    return 'shop';
  }
  return 'residential';
}

function highwayWidth(highwayType) {
  switch (highwayType) {
    case 'primary':
    case 'trunk':
      return 9.0;
    case 'secondary':
      return 8.0;
    case 'tertiary':
      return 7.0;
    case 'residential':
    case 'unclassified':
      return 5.5;
    case 'service':
      return 4.0;
    case 'footway':
    case 'path':
    case 'pedestrian':
    case 'cycleway':
    case 'steps':
      return 2.0;
    default:
      return 4.5;
  }
}

function parseOverpassData(osmJson, bbox) {
  const { project, widthMeters, heightMeters } = createProjector(bbox);

  const nodes = new Map();
  for (const el of osmJson.elements) {
    if (el.type === 'node') {
      nodes.set(el.id, project(el.lat, el.lon));
    }
  }

  const waysById = new Map();
  for (const el of osmJson.elements) {
    if (el.type === 'way') {
      waysById.set(el.id, el);
    }
  }

  const buildings = [];
  const highways = [];
  const railways = [];
  const barriers = [];
  const areas = [];

  let nextBuildingId = 1;

  function wayToPoints(way) {
    if (!way) return [];
    if (Array.isArray(way.geometry)) {
      return way.geometry.map((g) => project(g.lat, g.lon));
    }
    if (!Array.isArray(way.nodes)) return [];
    const pts = [];
    for (const nid of way.nodes) {
      const pt = nodes.get(nid);
      if (pt) pts.push(pt);
    }
    return pts;
  }

  for (const el of osmJson.elements) {
    if (el.type !== 'way' || !el.tags) continue;
    const tags = el.tags;
    const pts = wayToPoints(el);
    if (pts.length < 2) continue;

    if (tags.building && pts.length >= 3) {
      buildings.push({
        id: nextBuildingId++,
        osmId: el.id,
        kind: classifyBuilding(tags),
        name: tags.name || '',
        street: tags['addr:street'] || '',
        housenumber: tags['addr:housenumber'] || '',
        shop: tags.shop || '',
        building: tags.building,
        polygon: pts,
      });
      continue;
    }

    if (tags.railway) {
      railways.push({
        osmId: el.id,
        railway: tags.railway,
        name: tags.name || '',
        points: pts,
      });
      continue;
    }

    if (tags.highway) {
      highways.push({
        osmId: el.id,
        highway: tags.highway,
        name: tags.name || '',
        widthMeters: highwayWidth(tags.highway),
        points: pts,
      });
      continue;
    }

    if (tags.barrier) {
      barriers.push({
        osmId: el.id,
        barrier: tags.barrier,
        points: pts,
      });
      continue;
    }

    if (
      pts.length >= 3 &&
      (tags.leisure === 'park' ||
        tags.landuse === 'grass' ||
        tags.landuse === 'meadow' ||
        tags.landuse === 'recreation_ground' ||
        tags.landuse === 'village_green')
    ) {
      areas.push({
        osmId: el.id,
        kind: tags.leisure === 'park' ? 'park' : 'grass',
        polygon: pts,
      });
      continue;
    }

    if (pts.length >= 3 && tags.amenity === 'parking') {
      areas.push({
        osmId: el.id,
        kind: 'parking',
        polygon: pts,
      });
    }
  }

  // Handle multipolygon building relations (outer ways)
  for (const el of osmJson.elements) {
    if (el.type !== 'relation' || !el.tags || !el.tags.building || !Array.isArray(el.members)) {
      continue;
    }
    const outerWays = el.members
      .filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === ''))
      .map((m) => waysById.get(m.ref))
      .filter(Boolean);

    for (const w of outerWays) {
      const pts = wayToPoints(w);
      if (pts.length >= 3) {
        buildings.push({
          id: nextBuildingId++,
          osmId: el.id,
          kind: classifyBuilding(el.tags),
          name: el.tags.name || '',
          street: el.tags['addr:street'] || '',
          housenumber: el.tags['addr:housenumber'] || '',
          shop: el.tags.shop || '',
          building: el.tags.building,
          polygon: pts,
        });
      }
    }
  }

  return {
    meta: {
      source: 'osm',
      fetchedAt: new Date().toISOString(),
      bbox,
      widthMeters,
      heightMeters,
      originLat: bbox.north,
      originLon: bbox.west,
    },
    buildings,
    highways,
    railways,
    barriers,
    areas,
  };
}

/**
 * Deterministic fallback generator representing The Paddocks (CV34 4LH),
 * northern railway embankment, and St Johns road + shops to the south.
 */
function generateFallbackSlice(bbox) {
  const { widthMeters, heightMeters } = createProjector(bbox);
  const w = Math.round(widthMeters);
  const h = Math.round(heightMeters);
  const cx = Math.round(w * 0.5);

  function rect(x, y, rw, rh) {
    return [
      [x, y],
      [x + rw, y],
      [x + rw, y + rh],
      [x, y + rh],
      [x, y],
    ];
  }

  const buildings = [];
  let bid = 1;

  // Houses lining The Paddocks cul-de-sac (west and east sides)
  const culTop = 105;
  const culBottom = h - 130;
  for (let y = culTop + 10; y < culBottom - 25; y += 28) {
    buildings.push({
      id: bid++,
      osmId: 900000 + bid,
      kind: 'residential',
      name: '',
      street: 'The Paddocks',
      housenumber: String(bid),
      shop: '',
      building: 'house',
      polygon: rect(cx - 34, y, 16, 14),
    });
    buildings.push({
      id: bid++,
      osmId: 900000 + bid,
      kind: 'residential',
      name: '',
      street: 'The Paddocks',
      housenumber: String(bid),
      shop: '',
      building: 'house',
      polygon: rect(cx + 18, y + 4, 16, 14),
    });
  }

  // Designated Home house at north head of The Paddocks cul-de-sac
  buildings.push({
    id: bid++,
    osmId: 900000 + bid,
    kind: 'residential',
    name: 'Home House',
    street: 'The Paddocks',
    housenumber: '12',
    shop: '',
    building: 'detached',
    polygon: rect(cx - 10, culTop - 22, 20, 14),
  });

  // St Johns row of retail shops along the south main road
  const stJohnsY = h - 95;
  for (let x = 55; x < w - 75; x += 28) {
    if (Math.abs(x - cx) < 22) continue; // Keep entrance to The Paddocks clear
    buildings.push({
      id: bid++,
      osmId: 900000 + bid,
      kind: 'shop',
      name: `St Johns Shop ${bid}`,
      street: 'St Johns',
      housenumber: String(bid),
      shop: 'convenience',
      building: 'retail',
      polygon: rect(x, stJohnsY + 18, 22, 16),
    });
  }

  const highways = [
    {
      osmId: 800001,
      highway: 'primary',
      name: 'St Johns',
      widthMeters: 9.0,
      points: [
        [0, stJohnsY],
        [w, stJohnsY],
      ],
    },
    {
      osmId: 800002,
      highway: 'service',
      name: 'St Johns Service Road',
      widthMeters: 4.5,
      points: [
        [40, stJohnsY + 11],
        [w - 40, stJohnsY + 11],
      ],
    },
    {
      osmId: 800003,
      highway: 'residential',
      name: 'The Paddocks',
      widthMeters: 6.0,
      points: [
        [cx, stJohnsY],
        [cx, culTop],
      ],
    },
    {
      osmId: 800004,
      highway: 'footway',
      name: 'Railway Path',
      widthMeters: 2.0,
      points: [
        [30, 72],
        [w - 30, 72],
      ],
    },
  ];

  const railways = [
    {
      osmId: 700001,
      railway: 'rail',
      name: 'Chiltern Main Line',
      points: [
        [0, 48],
        [w, 42],
      ],
    },
    {
      osmId: 700002,
      railway: 'rail',
      name: 'Chiltern Main Line',
      points: [
        [0, 52],
        [w, 46],
      ],
    },
  ];

  const barriers = [];
  for (let y = culTop + 26; y < culBottom - 20; y += 28) {
    barriers.push({
      osmId: 600000 + y,
      barrier: 'fence',
      points: [
        [cx - 46, y],
        [cx - 16, y],
      ],
    });
    barriers.push({
      osmId: 601000 + y,
      barrier: 'fence',
      points: [
        [cx + 16, y + 4],
        [cx + 46, y + 4],
      ],
    });
  }

  const areas = [
    {
      osmId: 500001,
      kind: 'parking',
      polygon: rect(cx - 10, culTop - 6, 20, 14),
    },
  ];

  return {
    meta: {
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
      bbox,
      widthMeters,
      heightMeters,
      originLat: bbox.north,
      originLon: bbox.west,
    },
    buildings,
    highways,
    railways,
    barriers,
    areas,
  };
}

async function main() {
  const forceFallback = process.argv.includes('--fallback');
  let sliceData;

  if (forceFallback) {
    console.log('Generating deterministic fallback map slice (--fallback)...');
    sliceData = generateFallbackSlice(BBOX);
  } else {
    try {
      const query = buildOverpassQuery(BBOX);
      const osmJson = await fetchFromOverpass(query);
      sliceData = parseOverpassData(osmJson, BBOX);
      if (sliceData.buildings.length < 5) {
        throw new Error(`Too few buildings returned (${sliceData.buildings.length})`);
      }
    } catch (err) {
      console.warn(`Overpass fetch failed (${err.message}). Using deterministic fallback.`);
      sliceData = generateFallbackSlice(BBOX);
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(sliceData, null, 2), 'utf8');

  const streetNames = [
    ...new Set(sliceData.highways.map((h) => h.name).filter(Boolean)),
  ];
  console.log(`Saved ${OUTPUT_PATH}`);
  console.log(
    `Source: ${sliceData.meta.source} | Size: ${sliceData.meta.widthMeters}m x ${sliceData.meta.heightMeters}m`
  );
  console.log(
    `Counts: ${sliceData.buildings.length} buildings, ${sliceData.highways.length} highways, ${sliceData.railways.length} railways, ${sliceData.barriers.length} barriers, ${sliceData.areas.length} areas`
  );
  console.log(`Named streets: ${streetNames.join(', ') || '(none)'}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
