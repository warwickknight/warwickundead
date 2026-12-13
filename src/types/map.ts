export type BuildingKind = 'residential' | 'shop' | 'other';

export interface MapBBox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface SliceMeta {
  source: 'osm' | 'fallback';
  fetchedAt: string;
  bbox: MapBBox;
  widthMeters: number;
  heightMeters: number;
  originLat: number;
  originLon: number;
}

export interface OsmBuilding {
  id: number;
  osmId: number;
  kind: BuildingKind;
  name: string;
  street: string;
  housenumber: string;
  shop: string;
  building: string;
  polygon: [number, number][];
}

export interface OsmHighway {
  osmId: number;
  highway: string;
  name: string;
  widthMeters: number;
  points: [number, number][];
}

export interface OsmRailway {
  osmId: number;
  railway: string;
  name: string;
  points: [number, number][];
}

export interface OsmBarrier {
  osmId: number;
  barrier: string;
  points: [number, number][];
}

export interface OsmArea {
  osmId: number;
  kind: 'grass' | 'park' | 'parking' | 'paved';
  polygon: [number, number][];
}

export interface WarwickSliceData {
  meta: SliceMeta;
  buildings: OsmBuilding[];
  highways: OsmHighway[];
  railways: OsmRailway[];
  barriers: OsmBarrier[];
  areas: OsmArea[];
}

export interface BuildingInfo {
  id: number;
  kind: BuildingKind;
  name: string;
  street: string;
  housenumber: string;
  shop: string;
  minCx: number;
  maxCx: number;
  minCy: number;
  maxCy: number;
  centerX: number;
  centerY: number;
  roofAlpha: number; // 1 = opaque roof, 0 = faded cutaway (used in M2+)
}

export interface StreetLabel {
  name: string;
  x: number;
  y: number;
}
