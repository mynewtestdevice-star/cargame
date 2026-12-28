import { createSeededRandom } from '../../utils/math';
import { generateBuildingLots, ROAD_CONFIG } from './roadLayout';
import {
  FLYOVER_DEF,
  getDistrictAt,
  isInWater,
  isOnAnyRoad,
  ROUNDABOUTS,
  TUNNEL_DEF,
  type DistrictId,
} from './worldNetwork';

export type BuildingArchetype =
  | 'midrise'
  | 'tower'
  | 'landmark'
  | 'hotel'
  | 'house'
  | 'apartment'
  | 'shop'
  | 'restaurant'
  | 'warehouse'
  | 'factory'
  | 'gas_station'
  | 'gazebo';

export interface WorldBuilding {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  archetype: BuildingArchetype;
  districtId: DistrictId;
  styleIndex: number;
  colorHex: number;
  hasPodium: boolean;
  rotationY: number;
  // Core Downtown landmarks stay permanently loaded
  isCore: boolean;
}

export interface WorldTree {
  x: number;
  z: number;
  scale: number;
  species: 'broadleaf' | 'pine';
  onSidewalk: boolean;
  isCore: boolean;
}

export interface WorldProp {
  x: number;
  z: number;
  rotationY: number;
  kind:
    | 'bush'
    | 'bench'
    | 'trash_bin'
    | 'bus_stop'
    | 'traffic_sign'
    | 'billboard'
    | 'container'
    | 'fence'
    | 'street_lamp';
  scale?: number;
  colorHex?: number;
  side?: -1 | 1;
}

export interface ParkingLotDef {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface WorldContentData {
  buildings: WorldBuilding[];
  trees: WorldTree[];
  props: WorldProp[];
  parkingLots: ParkingLotDef[];
}

function rectClearOfRoadsAndWater(
  x: number,
  z: number,
  width: number,
  depth: number,
  roadMargin = 2.6,
  waterMargin = 5.0
): boolean {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const samples = [
    [x, z],
    [x - hw, z - hd],
    [x + hw, z - hd],
    [x - hw, z + hd],
    [x + hw, z + hd],
    [x, z - hd],
    [x, z + hd],
    [x - hw, z],
    [x + hw, z],
  ];
  for (const [sx, sz] of samples) {
    if (isOnAnyRoad(sx, sz, roadMargin)) return false;
    if (isInWater(sx, sz, waterMargin)) return false;
    // Keep clear of North Ridge Tunnel mountain mass
    if (
      sx >= TUNNEL_DEF.xMin - 18 &&
      sx <= TUNNEL_DEF.xMax + 18 &&
      Math.abs(sz - TUNNEL_DEF.zCenter) <= 34
    ) {
      return false;
    }
    // Keep clear of Highway Flyover piers/ramps corridor
    if (
      sx >= FLYOVER_DEF.rampWestStartX - 8 &&
      sx <= FLYOVER_DEF.rampEastEndX + 8 &&
      Math.abs(sz - FLYOVER_DEF.zCenter) <= FLYOVER_DEF.halfWidth + 8
    ) {
      return false;
    }
  }
  return true;
}

function pointClearForProp(x: number, z: number, margin = 1.6): boolean {
  if (isOnAnyRoad(x, z, margin)) return false;
  if (isInWater(x, z, 2.5)) return false;
  if (
    x >= TUNNEL_DEF.xMin - 8 &&
    x <= TUNNEL_DEF.xMax + 8 &&
    Math.abs(z - TUNNEL_DEF.zCenter) <= 22
  ) {
    return false;
  }
  return true;
}

/**
 * Generates the complete deterministic layout of all 6 districts:
 * buildings, houses, apartments, warehouses, factories, gas stations, hotels,
 * shops, restaurants, park pavilions, trees, bushes, benches, bus stops, signs,
 * billboards, shipping containers, parking lots, and fences.
 */
export function generateWorldContent(): WorldContentData {
  const rand = createSeededRandom(20260704);
  const buildings: WorldBuilding[] = [];
  const trees: WorldTree[] = [];
  const props: WorldProp[] = [];
  const parkingLots: ParkingLotDef[] = [];

  // --- 1. Preserve EXACT Phase 1-3 Core Downtown Buildings Around Spawn ---
  const coreLots = generateBuildingLots();
  coreLots.forEach((lot, idx) => {
    // Skip any legacy lot that would clip into newly added Downtown ring avenues
    if (!rectClearOfRoadsAndWater(lot.x, lot.z, lot.width, lot.depth, 1.4, 2.0)) return;
    buildings.push({
      id: `dt_core_${idx}`,
      x: lot.x,
      z: lot.z,
      width: lot.width,
      depth: lot.depth,
      height: lot.height,
      archetype: lot.tier === 'midrise' && idx % 5 === 1 ? 'hotel' : lot.tier,
      districtId: 'downtown',
      styleIndex: lot.styleIndex,
      colorHex: 0xffffff,
      hasPodium: lot.hasPodium,
      rotationY: lot.rotationY,
      isCore: Math.abs(lot.z) < 220 && Math.abs(lot.x) < 110,
    });
  });

  // --- 2. Expanded Downtown Outer Ring Blocks (Shops, Restaurants, Hotels, Offices) ---
  const dtRings = [
    { xMin: -145, xMax: -102, zMin: -162, zMax: -68 },
    { xMin: 102, xMax: 145, zMin: -162, zMax: -68 },
    { xMin: -145, xMax: -102, zMin: -28, zMax: 98 },
    { xMin: 102, xMax: 145, zMin: -28, zMax: 98 },
    { xMin: -140, xMax: 140, zMin: -288, zMax: -206 },
  ];

  let bCounter = 0;
  for (const box of dtRings) {
    for (let x = box.xMin + 14; x <= box.xMax - 12; x += 28) {
      for (let z = box.zMin + 14; z <= box.zMax - 12; z += 28) {
        const w = 18 + rand() * 8;
        const d = 16 + rand() * 8;
        if (!rectClearOfRoadsAndWater(x, z, w, d, 3.2, 4)) continue;
        // Avoid overlapping core downtown lots
        if (
          buildings.some(
            (b) => Math.abs(b.x - x) < (b.width + w) * 0.52 && Math.abs(b.z - z) < (b.depth + d) * 0.52
          )
        ) {
          continue;
        }
        const roll = rand();
        const archetype: BuildingArchetype =
          roll < 0.2 ? 'hotel' : roll < 0.36 ? 'shop' : roll < 0.48 ? 'restaurant' : roll < 0.72 ? 'midrise' : 'tower';
        const height =
          archetype === 'shop' || archetype === 'restaurant'
            ? 6.5 + rand() * 4.5
            : archetype === 'hotel'
            ? 24 + rand() * 20
            : archetype === 'tower'
            ? 42 + rand() * 38
            : 18 + rand() * 18;
        buildings.push({
          id: `dt_ext_${bCounter++}`,
          x,
          z,
          width: w,
          depth: d,
          height,
          archetype,
          districtId: 'downtown',
          styleIndex: Math.floor(rand() * 4),
          colorHex: [0xded8cc, 0xc8d2dc, 0xd4c3ae, 0x9ab0c4][Math.floor(rand() * 4)],
          hasPodium: archetype === 'hotel' || archetype === 'tower' || rand() > 0.4,
          rotationY: x < 0 ? 0 : Math.PI,
          isCore: false,
        });
      }
    }
  }

  // --- 3. Westgate Residential District (Modern Houses, Apartments, Shops, Gardens) ---
  const resBlocks = [
    { xMin: -272, xMax: -182, zMin: -162, zMax: -64 },
    { xMin: -272, xMax: -182, zMin: -28, zMax: 98 },
    { xMin: -392, xMax: -310, zMin: -162, zMax: -64 },
    { xMin: -392, xMax: -310, zMin: -28, zMax: 98 },
    { xMin: -440, xMax: -424, zMin: -162, zMax: 98 },
    { xMin: -430, xMax: -185, zMin: -318, zMax: -206 },
  ];
  const housePalette = [0xe8e2d6, 0xd2d7dc, 0xd8c3b0, 0xcad6c8, 0xe5d5c5, 0xc2cbd4];

  for (const box of resBlocks) {
    for (let x = box.xMin + 10; x <= box.xMax - 8; x += 22) {
      for (let z = box.zMin + 10; z <= box.zMax - 8; z += 22) {
        const isApt = x > -275 && z < -60 && rand() > 0.45;
        const isCornerShop = z > 72 && rand() > 0.72;
        const w = isApt ? 15 + rand() * 4 : isCornerShop ? 14 : 9.5 + rand() * 3.5;
        const d = isApt ? 14 + rand() * 4 : isCornerShop ? 12 : 9.0 + rand() * 3.2;
        if (!rectClearOfRoadsAndWater(x, z, w, d, 3.0, 4)) continue;

        const archetype: BuildingArchetype = isCornerShop ? 'shop' : isApt ? 'apartment' : 'house';
        const height = isApt ? 12 + rand() * 9 : isCornerShop ? 5.8 + rand() * 1.8 : 5.4 + rand() * 2.2;
        buildings.push({
          id: `res_${bCounter++}`,
          x,
          z,
          width: w,
          depth: d,
          height,
          archetype,
          districtId: 'residential',
          styleIndex: Math.floor(rand() * 4),
          colorHex: housePalette[Math.floor(rand() * housePalette.length)],
          hasPodium: false,
          rotationY: Math.floor(rand() * 4) * (Math.PI * 0.5),
          isCore: false,
        });

        // Yard garden trees, bushes & wooden perimeter fence
        if (archetype === 'house') {
          const tx = x + (rand() > 0.5 ? w * 0.68 : -w * 0.68);
          const tz = z + (rand() - 0.5) * 6;
          if (pointClearForProp(tx, tz, 2.0)) {
            trees.push({
              x: tx,
              z: tz,
              scale: 0.68 + rand() * 0.34,
              species: rand() > 0.7 ? 'pine' : 'broadleaf',
              onSidewalk: false,
              isCore: false,
            });
          }
          if (pointClearForProp(x, z + d * 0.62, 1.5)) {
            props.push({ x, z: z + d * 0.62, rotationY: 0, kind: 'bush', scale: 0.8 + rand() * 0.4 });
          }
        }
      }
    }
  }

  // --- 4. Harbor Industrial District (Warehouses, Factories, Gas Station, Loading Containers, Parking) ---
  parkingLots.push(
    { x: -235, z: 168, width: 42, depth: 28 },
    { x: -235, z: 300, width: 46, depth: 36 },
    { x: -380, z: 298, width: 48, depth: 34 },
    { x: -110, z: 168, width: 32, depth: 26 }
  );

  // Corner Gas Station welcoming drivers heading into Industrial District
  if (rectClearOfRoadsAndWater(-192, 168, 18, 16, 2.2, 4)) {
    buildings.push({
      id: 'ind_gas_station_1',
      x: -192,
      z: 168,
      width: 18,
      depth: 16,
      height: 5.8,
      archetype: 'gas_station',
      districtId: 'industrial',
      styleIndex: 0,
      colorHex: 0xe8edf2,
      hasPodium: false,
      rotationY: Math.PI * 0.5,
      isCore: false,
    });
  }

  const indZones = [
    { xMin: -282, xMax: -186, zMin: 248, zMax: 356 },
    { xMin: -434, xMax: -332, zMin: 146, zMax: 196 },
    { xMin: -434, xMax: -332, zMin: 248, zMax: 356 },
    { xMin: -136, xMax: -46, zMin: 256, zMax: 352 },
  ];
  const indPalette = [0x8e959c, 0xa89f93, 0x7b8894, 0x9e8c7e];

  for (const zone of indZones) {
    for (let x = zone.xMin + 18; x <= zone.xMax - 14; x += 38) {
      for (let z = zone.zMin + 18; z <= zone.zMax - 14; z += 36) {
        const w = 24 + rand() * 9;
        const d = 20 + rand() * 8;
        if (!rectClearOfRoadsAndWater(x, z, w, d, 3.5, 4)) continue;
        // Skip overlap with parking aprons
        if (
          parkingLots.some(
            (p) => Math.abs(p.x - x) < (p.width + w) * 0.42 && Math.abs(p.z - z) < (p.depth + d) * 0.42
          )
        ) {
          continue;
        }
        const isFactory = rand() > 0.52;
        buildings.push({
          id: `ind_${bCounter++}`,
          x,
          z,
          width: w,
          depth: d,
          height: isFactory ? 12 + rand() * 6 : 8.5 + rand() * 3.5,
          archetype: isFactory ? 'factory' : 'warehouse',
          districtId: 'industrial',
          styleIndex: Math.floor(rand() * 4),
          colorHex: indPalette[Math.floor(rand() * indPalette.length)],
          hasPodium: false,
          rotationY: rand() > 0.5 ? 0 : Math.PI * 0.5,
          isCore: false,
        });
      }
    }
  }

  // Shipping containers neatly lined on industrial loading aprons
  const containerColors = [0xb33a3a, 0x2e6194, 0xc98a2e, 0x3b6e52];
  for (let i = 0; i < 20; i++) {
    const cx = -380 + (i % 5) * 8.2;
    const cz = 285 + Math.floor(i / 5) * 4.4;
    if (!pointClearForProp(cx, cz, 2.0)) continue;
    props.push({
      x: cx,
      z: cz,
      rotationY: 0,
      kind: 'container',
      colorHex: containerColors[i % containerColors.length],
    });
  }

  // --- 5. Meridian Park & Lake District (Gazebo, Lakeside Cafe, Dense Trees, Bushes, Benches) ---
  if (rectClearOfRoadsAndWater(236, -110, 12, 12, 3.0, 5.0)) {
    buildings.push({
      id: 'park_gazebo_1',
      x: 236,
      z: -110,
      width: 10,
      depth: 10,
      height: 6.2,
      archetype: 'gazebo',
      districtId: 'park',
      styleIndex: 0,
      colorHex: 0xe6dfd3,
      hasPodium: false,
      rotationY: 0,
      isCore: false,
    });
  }
  if (rectClearOfRoadsAndWater(228, 34, 16, 12, 3.0, 6.0)) {
    buildings.push({
      id: 'park_cafe_1',
      x: 228,
      z: 34,
      width: 16,
      depth: 12,
      height: 5.5,
      archetype: 'restaurant',
      districtId: 'park',
      styleIndex: 2,
      colorHex: 0xe4dccb,
      hasPodium: false,
      rotationY: 0,
      isCore: false,
    });
  }

  // Lush park groves surrounding Meridian Lake
  for (let i = 0; i < 95; i++) {
    const tx = 186 + rand() * 255;
    const tz = -165 + rand() * 270;
    if (!pointClearForProp(tx, tz, 4.2)) continue;
    trees.push({
      x: tx,
      z: tz,
      scale: 0.9 + rand() * 0.55,
      species: rand() > 0.72 ? 'pine' : 'broadleaf',
      onSidewalk: false,
      isCore: false,
    });
    if (i % 2 === 0 && pointClearForProp(tx + 2.5, tz - 1.5, 2.5)) {
      props.push({ x: tx + 2.5, z: tz - 1.5, rotationY: rand() * Math.PI, kind: 'bush', scale: 0.9 + rand() * 0.5 });
    }
  }

  // Park benches & trash bins along lake edges
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const bx = 320 + Math.cos(ang) * 60;
    const bz = -46 + Math.sin(ang) * 82;
    if (!pointClearForProp(bx, bz, 3.2)) continue;
    props.push({ x: bx, z: bz, rotationY: -ang + Math.PI * 0.5, kind: 'bench' });
    if (i % 3 === 0) {
      props.push({ x: bx + Math.cos(ang + 0.08) * 2.2, z: bz + Math.sin(ang + 0.08) * 2.2, rotationY: 0, kind: 'trash_bin' });
    }
  }

  // --- 6. Crestview Countryside District (Scenic Villas, Lodge, Gas Station, Forest, Fences) ---
  if (rectClearOfRoadsAndWater(220, 275, 16, 13, 3.5, 5.0)) {
    buildings.push({
      id: 'country_lodge',
      x: 220,
      z: 275,
      width: 16,
      depth: 13,
      height: 6.4,
      archetype: 'restaurant',
      districtId: 'countryside',
      styleIndex: 3,
      colorHex: 0xcab092,
      hasPodium: false,
      rotationY: Math.PI,
      isCore: false,
    });
  }
  if (rectClearOfRoadsAndWater(78, 178, 18, 16, 3.0, 4.0)) {
    buildings.push({
      id: 'country_gas_station',
      x: 78,
      z: 178,
      width: 18,
      depth: 16,
      height: 5.8,
      archetype: 'gas_station',
      districtId: 'countryside',
      styleIndex: 1,
      colorHex: 0xeef2f5,
      hasPodium: false,
      rotationY: 0,
      isCore: false,
    });
  }
  // Scattered modern countryside homes
  const countryHomes = [
    [95, 290],
    [120, 325],
    [225, 172],
    [385, 175],
    [395, 275],
    [405, 330],
    [92, 428],
    [240, 428],
  ];
  countryHomes.forEach(([hx, hz], idx) => {
    if (!rectClearOfRoadsAndWater(hx, hz, 12, 11, 3.0, 5.0)) return;
    buildings.push({
      id: `ctry_home_${idx}`,
      x: hx,
      z: hz,
      width: 11 + rand() * 3,
      depth: 10 + rand() * 2.5,
      height: 5.6 + rand() * 1.8,
      archetype: 'house',
      districtId: 'countryside',
      styleIndex: idx % 4,
      colorHex: housePalette[idx % housePalette.length],
      hasPodium: false,
      rotationY: (idx % 4) * (Math.PI * 0.5),
      isCore: false,
    });
  });

  // Rich pine & broadleaf forests across Countryside & outer valley perimeter
  for (let i = 0; i < 160; i++) {
    const tx = -490 + rand() * 980;
    const tz = -470 + rand() * 930;
    const district = getDistrictAt(tx, tz).id;
    // Concentrate extra forest density in countryside & highway hillsides (avoid cluttering downtown plaza)
    if (district === 'downtown') continue;
    if (district === 'industrial' && rand() > 0.25) continue;
    if (!pointClearForProp(tx, tz, 4.8)) continue;
    if (
      buildings.some(
        (b) => Math.abs(b.x - tx) < b.width * 0.72 && Math.abs(b.z - tz) < b.depth * 0.72
      )
    ) {
      continue;
    }
    trees.push({
      x: tx,
      z: tz,
      scale: 0.95 + rand() * 0.75,
      species: district === 'countryside' || district === 'highway' ? (rand() > 0.25 ? 'pine' : 'broadleaf') : 'broadleaf',
      onSidewalk: false,
      isCore: false,
    });
  }

  // Natural perimeter forest belt framing the entire valley horizon
  for (let i = 0; i < 120; i++) {
    const angle = (i / 120) * Math.PI * 2;
    const dist = 505 + rand() * 75;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    if (isOnAnyRoad(tx, tz, 8)) continue;
    trees.push({
      x: tx,
      z: tz,
      scale: 1.45 + rand() * 0.85,
      species: rand() > 0.35 ? 'pine' : 'broadleaf',
      onSidewalk: false,
      isCore: false,
    });
  }

  // Countryside wooden fence lines flanking scenic roads
  for (let x = 55; x <= 420; x += 28) {
    if (pointClearForProp(x, 234, 4.0)) {
      props.push({ x, z: 234, rotationY: 0, kind: 'fence' });
    }
  }

  // --- 7. Boulevard Streetlights, Bus Stops, Signs, Billboards & Urban Furniture ---
  // Streetlights along main boulevard (matches Phase 1-3 spacing around spawn!)
  for (let z = 180; z >= -310; z -= 26) {
    if (Math.abs(z - -46) < 12 || Math.abs(z - -180) < 14 || Math.abs(z - 120) < 14) continue;
    props.push({ x: -ROAD_CONFIG.halfWidth - 0.8, z, rotationY: 0, kind: 'street_lamp', side: -1 });
    props.push({ x: ROAD_CONFIG.halfWidth + 0.8, z, rotationY: 0, kind: 'street_lamp', side: 1 });
  }
  // Streetlights along cross avenues & ring roads
  for (let x = -430; x <= 430; x += 44) {
    if (Math.abs(x) < 18 || Math.abs(x - -160) < 16 || Math.abs(x - 160) < 16) continue;
    if (pointClearForProp(x, -180 - 8.2, 0.2)) {
      props.push({ x, z: -180 - 8.2, rotationY: Math.PI * 0.5, kind: 'street_lamp', side: -1 });
    }
    if (pointClearForProp(x, 120 + 8.2, 0.2)) {
      props.push({ x, z: 120 + 8.2, rotationY: -Math.PI * 0.5, kind: 'street_lamp', side: 1 });
    }
  }

  // Core boulevard trees matching Phase 1-3 vista
  for (let z = 104; z >= -214; z -= 18) {
    if (Math.abs(z - -46) < 13 || Math.abs(z - -180) < 14) continue;
    trees.push({ x: -(ROAD_CONFIG.halfWidth + 3.45), z: z + 3, scale: 0.92 + rand() * 0.25, species: 'broadleaf', onSidewalk: true, isCore: true });
    trees.push({ x: ROAD_CONFIG.halfWidth + 3.45, z: z - 3, scale: 0.92 + rand() * 0.25, species: 'broadleaf', onSidewalk: true, isCore: true });
  }

  // Bus stops along Downtown & Residential sidewalks
  const busStopCoords: Array<[number, number, number]> = [
    [11.2, -16, -Math.PI * 0.5],
    [-11.2, 34, Math.PI * 0.5],
    [-11.2, -110, Math.PI * 0.5],
    [-225, -54.5, 0],
    [-345, -37.5, Math.PI],
  ];
  for (const [bx, bz, rot] of busStopCoords) {
    if (!pointClearForProp(bx, bz, 0.4)) continue;
    props.push({ x: bx, z: bz, rotationY: rot, kind: 'bus_stop' });
  }

  // Sidewalk benches & trash bins along Meridian Blvd
  for (const bz of [48, -22, -92, -148, 86]) {
    props.push({ x: 11.4, z: bz, rotationY: -Math.PI * 0.5, kind: 'bench' });
    props.push({ x: 11.4, z: bz + 2.5, rotationY: 0, kind: 'trash_bin' });
    props.push({ x: -11.4, z: bz + 8, rotationY: Math.PI * 0.5, kind: 'bench' });
  }

  // Roadside highway & district billboards
  const billboardSpots: Array<[number, number, number]> = [
    [-280, -335, 0],
    [350, -335, Math.PI],
    [-130, 145, Math.PI * 0.25],
    [130, 145, -Math.PI * 0.25],
    [22, 198, Math.PI * 0.5],
  ];
  for (const [bx, bz, rot] of billboardSpots) {
    if (pointClearForProp(bx, bz, 4.0)) {
      props.push({ x: bx, z: bz, rotationY: rot, kind: 'billboard' });
    }
  }

  // Traffic signs near major intersections & roundabouts
  const signSpots: Array<[number, number, number]> = [
    [9.4, -30, 0],
    [-9.4, -62, Math.PI],
    [9.4, -162, 0],
    [9.4, 102, 0],
    [14, 192, -0.35],
    [-14, 248, 2.8],
    [-174, -346, Math.PI * 0.5],
    [174, -374, -Math.PI * 0.5],
  ];
  for (const [sx, sz, rot] of signSpots) {
    if (pointClearForProp(sx, sz, 0.3)) {
      props.push({ x: sx, z: sz, rotationY: rot, kind: 'traffic_sign' });
    }
  }

  // Centerpiece sculpture trees inside Roundabouts (visual landmarks!)
  for (const rb of ROUNDABOUTS) {
    trees.push({
      x: rb.x,
      z: rb.z,
      scale: 1.55,
      species: rb.id === 'park_loop_roundabout' ? 'broadleaf' : 'pine',
      onSidewalk: false,
      isCore: false,
    });
  }

  return { buildings, trees, props, parkingLots };
}
