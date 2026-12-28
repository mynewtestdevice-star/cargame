import { createSeededRandom } from '../../utils/math';

export const ROAD_CONFIG = {
  length: 560,
  zMin: -300,
  zMax: 260,
  width: 16.0, // x from -8.0 to +8.0
  halfWidth: 8.0,
  laneWidth: 3.6,
  dividerHalfWidth: 0.4,
  sidewalkWidth: 6.2,
  sidewalkHeight: 0.16,
  curbWidth: 0.28,
  crossStreetZ: -46,
  crossStreetWidth: 12.0,
  crossStreetHalfWidth: 6.0,
  crossStreetSidewalkWidth: 4.8,
  crossStreetExtentX: 180,
  heroSpawnX: 2.2,
  heroSpawnZ: 10,
} as const;

export const MAIN_LANE_CENTERS = {
  southboundOuter: -5.8,
  southboundInner: -2.2,
  northboundInner: 2.2,
  northboundOuter: 5.8,
} as const;

export interface BuildingLot {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  styleIndex: number;
  tier: 'midrise' | 'tower' | 'landmark';
  hasPodium: boolean;
  rotationY: number;
}

export interface PropPlacement {
  x: number;
  z: number;
  side: -1 | 1; // -1 west, +1 east
}

export function isInsideCrossStreet(z: number, padding = 0): boolean {
  const half = ROAD_CONFIG.crossStreetHalfWidth + ROAD_CONFIG.crossStreetSidewalkWidth + padding;
  return Math.abs(z - ROAD_CONFIG.crossStreetZ) < half;
}

/**
 * Returns true if the world point lies inside the drivable main or cross roadway.
 */
export function isOnRoadway(x: number, z: number, margin = 0): boolean {
  const onMain =
    Math.abs(x) < ROAD_CONFIG.halfWidth + margin &&
    z >= ROAD_CONFIG.zMin &&
    z <= ROAD_CONFIG.zMax;
  const onCross =
    Math.abs(z - ROAD_CONFIG.crossStreetZ) < ROAD_CONFIG.crossStreetHalfWidth + margin &&
    Math.abs(x) <= ROAD_CONFIG.crossStreetExtentX;
  return onMain || onCross;
}

export function generateStreetlightPlacements(): PropPlacement[] {
  const placements: PropPlacement[] = [];
  const offsetX = ROAD_CONFIG.halfWidth + 0.78;
  const spacing = 24;

  for (let z = 110; z >= -220; z -= spacing) {
    if (isInsideCrossStreet(z, 2.0)) continue;
    placements.push({ x: -offsetX, z, side: -1 });
    placements.push({ x: offsetX, z, side: 1 });
  }
  return placements;
}

export function generateTreePlacements(): PropPlacement[] {
  const placements: PropPlacement[] = [];
  const offsetX = ROAD_CONFIG.halfWidth + 3.45;
  const spacing = 18;

  for (let z = 104; z >= -214; z -= spacing) {
    if (isInsideCrossStreet(z, 2.5)) continue;
    // Offset slightly from lampposts for clear sightlines
    placements.push({ x: -offsetX, z: z + 3, side: -1 });
    placements.push({ x: offsetX, z: z - 3, side: 1 });
  }

  // Secondary cross-street boulevard trees for rich intersection framing
  const crossZOffsets = [
    ROAD_CONFIG.crossStreetZ - ROAD_CONFIG.crossStreetHalfWidth - 2.6,
    ROAD_CONFIG.crossStreetZ + ROAD_CONFIG.crossStreetHalfWidth + 2.6,
  ];
  for (const cz of crossZOffsets) {
    for (const side of [-1, 1] as const) {
      for (let dist = 24; dist <= 96; dist += 22) {
        placements.push({ x: side * dist, z: cz, side });
      }
    }
  }

  return placements;
}

/**
 * Generates deterministic urban building lots flanking both sides of the boulevard,
 * plus a second background skyline tier and north-end horizon landmark towers.
 */
export function generateBuildingLots(): BuildingLot[] {
  const rand = createSeededRandom(20260419);
  const lots: BuildingLot[] = [];

  const innerFrontX = ROAD_CONFIG.halfWidth + ROAD_CONFIG.sidewalkWidth + 3.0; // 17.2m setback
  const crossClearHalf = ROAD_CONFIG.crossStreetHalfWidth + ROAD_CONFIG.crossStreetSidewalkWidth + 3.5;

  // Front row flanking the main boulevard (south & north blocks)
  for (const side of [-1, 1] as const) {
    const blocks: Array<{ startZ: number; endZ: number }> = [
      { startZ: 96, endZ: ROAD_CONFIG.crossStreetZ + crossClearHalf + 4 }, // South block
      { startZ: ROAD_CONFIG.crossStreetZ - crossClearHalf - 4, endZ: -210 }, // North block
    ];

    for (const block of blocks) {
      let zCursor = block.startZ;
      let idx = 0;
      while (zCursor - 18 > block.endZ) {
        const depth = 17 + rand() * 9;
        const width = 18 + rand() * 8;
        const centerZ = zCursor - depth * 0.5;
        const distFromSpawn = Math.abs(centerZ - ROAD_CONFIG.heroSpawnZ);

        // Vary height tastefully: mid-rises closer to spawn so sky breathes, taller towers further north
        const isNorth = centerZ < ROAD_CONFIG.crossStreetZ;
        const baseHeight = isNorth ? 26 + rand() * 44 : 18 + rand() * 24;
        const height = distFromSpawn < 18 ? Math.min(baseHeight, 28) : baseHeight;

        const x = side * (innerFrontX + width * 0.5);
        lots.push({
          x,
          z: centerZ,
          width,
          depth,
          height,
          styleIndex: Math.floor(rand() * 4),
          tier: height > 44 ? 'tower' : 'midrise',
          hasPodium: idx % 2 === 0 || height > 30,
          rotationY: side === 1 ? Math.PI : 0,
        });

        zCursor -= depth + (3.6 + rand() * 3.8);
        idx++;
      }
    }
  }

  // Second skyline ring (gives genuine big-city parallax depth)
  for (const side of [-1, 1] as const) {
    for (let z = 80; z >= -230; z -= 34) {
      if (Math.abs(z - ROAD_CONFIG.crossStreetZ) < 18) continue;
      const width = 22 + rand() * 14;
      const depth = 22 + rand() * 14;
      const height = 42 + rand() * 68;
      const x = side * (58 + rand() * 26);
      lots.push({
        x,
        z: z + (rand() - 0.5) * 8,
        width,
        depth,
        height,
        styleIndex: Math.floor(rand() * 4),
        tier: 'tower',
        hasPodium: false,
        rotationY: 0,
      });
    }
  }

  // Framing skyline landmarks at the north end of the avenue vista
  lots.push(
    {
      x: -26,
      z: -232,
      width: 24,
      depth: 22,
      height: 108,
      styleIndex: 1,
      tier: 'landmark',
      hasPodium: true,
      rotationY: 0,
    },
    {
      x: 26,
      z: -242,
      width: 22,
      depth: 22,
      height: 92,
      styleIndex: 0,
      tier: 'landmark',
      hasPodium: true,
      rotationY: 0,
    },
    {
      x: -28,
      z: -270,
      width: 26,
      depth: 24,
      height: 132,
      styleIndex: 1,
      tier: 'landmark',
      hasPodium: false,
      rotationY: 0,
    }
  );

  return lots;
}
