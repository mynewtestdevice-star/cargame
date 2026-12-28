import { clamp, damp } from '../../utils/math';

export type CameraModeId = 'chase' | 'cockpit' | 'cinematic' | 'low' | 'overhead';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface CameraPresetDefinition {
  id: CameraModeId;
  label: string;
  // Offset relative to vehicle anchor (local -Z is forward, +Z is rear)
  offset: Vec3Like;
  lookOffset: Vec3Like;
  baseFov: number;
  maxDistance: number;
  minDistance: number;
}

export interface CameraObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CameraObstacleCylinder {
  x: number;
  z: number;
  radius: number;
}

export interface CameraObstacles {
  buildings: readonly CameraObstacleBox[];
  cylinders: readonly CameraObstacleCylinder[];
}

export interface ChaseDynamicInput {
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  yawRateRad: number;
  slipRatio: number;
  pitchRad: number;
  rollRad: number;
  heaveM: number;
  isBraking: boolean;
  throttleActive: boolean;
}

export interface ChaseDynamicResult {
  extraDistanceM: number;
  fovOffsetDeg: number;
  lateralOffsetM: number;
  suspensionYOffsetM: number;
  longitudinalAccelOffsetM: number;
}

export interface CinematicShotDef {
  name: string;
  offset: Vec3Like;
  lookOffset: Vec3Like;
  fov: number;
  durationSec: number;
  blendSec: number;
}

export const CAMERA_PRESET_ORDER: readonly CameraModeId[] = [
  'chase',
  'cockpit',
  'cinematic',
  'low',
  'overhead',
] as const;

export const CAMERA_PRESETS: Record<CameraModeId, CameraPresetDefinition> = {
  chase: {
    id: 'chase',
    label: 'Chase',
    // Classic third-person view framing the full vehicle cleanly above the control dock
    offset: { x: 0.25, y: 2.95, z: 8.6 },
    lookOffset: { x: 0, y: 0.45, z: -5.8 },
    baseFov: 48,
    minDistance: 4.2,
    maxDistance: 20.0,
  },
  cockpit: {
    id: 'cockpit',
    label: 'Cockpit',
    // Driver eye-level position inside left-hand-drive cabin (relative to vehicle y = 0)
    offset: { x: -0.34, y: 1.135, z: 0.28 },
    lookOffset: { x: -0.34, y: 0.96, z: -12.0 },
    baseFov: 60,
    minDistance: 1.0,
    maxDistance: 1.0,
  },
  cinematic: {
    id: 'cinematic',
    label: 'Cinematic',
    // Starting shot matches exterior front 3/4 showcase; dynamically sweeps through shots
    offset: { x: 5.2, y: 1.72, z: -5.5 },
    lookOffset: { x: 0, y: 0.42, z: 0.1 },
    baseFov: 44,
    minDistance: 3.6,
    maxDistance: 20.0,
  },
  low: {
    id: 'low',
    label: 'Profile',
    // Side tracking shot framing the full coupe wheelbase, rims, and city backdrop
    offset: { x: -6.4, y: 1.48, z: 0.95 },
    lookOffset: { x: 0, y: 0.45, z: -0.25 },
    baseFov: 42,
    minDistance: 3.8,
    maxDistance: 18.0,
  },
  overhead: {
    id: 'overhead',
    label: 'Aerial',
    // Elevated urban corridor overview showing surrounding roads, intersections, and traffic lanes
    offset: { x: 10.2, y: 13.8, z: 16.2 },
    lookOffset: { x: 0, y: 0.4, z: -7.5 },
    baseFov: 48,
    minDistance: 8.5,
    maxDistance: 36.0,
  },
};

export const CINEMATIC_SHOTS: readonly CinematicShotDef[] = [
  {
    name: 'Front Three-Quarter',
    offset: { x: 5.25, y: 1.72, z: -5.55 },
    lookOffset: { x: 0, y: 0.42, z: 0.05 },
    fov: 44,
    durationSec: 5.5,
    blendSec: 1.6,
  },
  {
    name: 'Side Tracking',
    offset: { x: -5.85, y: 1.45, z: -0.8 },
    lookOffset: { x: 0, y: 0.44, z: 0.2 },
    fov: 42,
    durationSec: 5.5,
    blendSec: 1.6,
  },
  {
    name: 'Rear Cinematic',
    offset: { x: -3.2, y: 1.9, z: 7.8 },
    lookOffset: { x: 0, y: 0.55, z: -2.2 },
    fov: 46,
    durationSec: 5.5,
    blendSec: 1.6,
  },
  {
    name: 'Low Rear Sweep',
    offset: { x: 4.35, y: 1.22, z: 5.65 },
    lookOffset: { x: 0, y: 0.46, z: -1.1 },
    fov: 43,
    durationSec: 5.5,
    blendSec: 1.6,
  },
] as const;

export const HEAD_LOOK_LIMITS = {
  maxYawRad: 1.05, // ~60 degrees left/right
  minPitchRad: -0.34, // Look down slightly at gauges/wheel
  maxPitchRad: 0.42, // Look up slightly at signals/buildings
} as const;

/**
 * Adapts camera FOV and follow distance smoothly for portrait mobile screens
 * so the vehicle never feels cropped on narrow viewports.
 */
export function computeResponsiveCameraParams(
  baseFov: number,
  aspect: number
): { fov: number; distanceMultiplier: number } {
  const safeAspect = clamp(aspect, 0.4, 3.0);
  if (safeAspect >= 1.15) {
    return { fov: baseFov, distanceMultiplier: 1.0 };
  }
  const narrowFactor = clamp((1.15 - safeAspect) / 0.65, 0, 1);
  return {
    fov: baseFov + narrowFactor * 14,
    distanceMultiplier: 1.0 + narrowFactor * 0.28,
  };
}

export function clampHeadLook(
  yawRad: number,
  pitchRad: number
): { yawRad: number; pitchRad: number } {
  return {
    yawRad: clamp(yawRad, -HEAD_LOOK_LIMITS.maxYawRad, HEAD_LOOK_LIMITS.maxYawRad),
    pitchRad: clamp(pitchRad, HEAD_LOOK_LIMITS.minPitchRad, HEAD_LOOK_LIMITS.maxPitchRad),
  };
}

/**
 * Computes subtle speed, acceleration, braking, drift, and suspension camera responses
 * for the advanced Chase camera without introducing nauseating camera shake.
 */
export function computeChaseDynamicParams(input: ChaseDynamicInput): ChaseDynamicResult {
  const absSpeed = Math.abs(input.forwardSpeedMs);
  const speedRatio = clamp(absSpeed / 56, 0, 1); // 0..200 km/h

  // Pull slightly farther back at highway speed for expanded forward visibility
  const speedPullback = speedRatio * 2.15;

  // Crisp subtle acceleration lag & braking tuck
  let longitudinalAccelOffsetM = 0;
  if (input.isBraking && absSpeed > 1.0) {
    longitudinalAccelOffsetM = -0.38 * clamp(absSpeed / 20, 0.25, 1);
  } else if (input.throttleActive && input.forwardSpeedMs >= 0) {
    longitudinalAccelOffsetM = 0.34 * clamp(1 - speedRatio * 0.4, 0.4, 1);
  }

  // Subtle drift swing so the rear of the car stays centered when sliding laterally
  const driftSwing = clamp(input.slipRatio, 0, 1) * clamp(input.lateralSpeedMs / 10, -1, 1);
  const yawSwing = clamp(input.yawRateRad * 0.35, -0.55, 0.55) * clamp(absSpeed / 12, 0, 1);
  const lateralOffsetM = clamp(yawSwing + driftSwing * 0.9, -1.2, 1.2);

  // Subtle filtered suspension vertical motion
  const suspensionYOffsetM = clamp(input.heaveM * 0.45 - input.pitchRad * 1.1, -0.09, 0.09);

  // Smooth speed-dependent FOV kick
  const accelFov = input.throttleActive ? 1.2 : input.isBraking && absSpeed > 2 ? -0.9 : 0;
  const fovOffsetDeg = speedRatio * 8.5 + accelFov;

  return {
    extraDistanceM: speedPullback + longitudinalAccelOffsetM,
    fovOffsetDeg,
    lateralOffsetM,
    suspensionYOffsetM,
    longitudinalAccelOffsetM,
  };
}

function smoothStep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Evaluates a continuously blended exterior tracking shot sequence for Cinematic mode.
 * Returns smoothly interpolated offset, look target, and FOV with zero hard cuts.
 */
export function computeCinematicShot(elapsedSec: number): {
  offset: Vec3Like;
  lookOffset: Vec3Like;
  fov: number;
  shotIndex: number;
  shotName: string;
} {
  const totalDuration = CINEMATIC_SHOTS.reduce((acc, s) => acc + s.durationSec, 0);
  const wrapped = ((elapsedSec % totalDuration) + totalDuration) % totalDuration;

  let cursor = 0;
  let currentIndex = 0;
  let localTime = 0;
  for (let i = 0; i < CINEMATIC_SHOTS.length; i++) {
    const dur = CINEMATIC_SHOTS[i].durationSec;
    if (wrapped < cursor + dur) {
      currentIndex = i;
      localTime = wrapped - cursor;
      break;
    }
    cursor += dur;
  }

  const current = CINEMATIC_SHOTS[currentIndex];
  const next = CINEMATIC_SHOTS[(currentIndex + 1) % CINEMATIC_SHOTS.length];
  const holdEnd = Math.max(0.1, current.durationSec - current.blendSec);
  const blendT = localTime <= holdEnd ? 0 : smoothStep01((localTime - holdEnd) / current.blendSec);

  // Gentle breathing orbit drift during hold phase so exterior shots feel alive
  const breath = Math.sin(elapsedSec * 0.42);
  const driftX = breath * 0.35;
  const driftY = Math.cos(elapsedSec * 0.31) * 0.12;

  return {
    offset: {
      x: current.offset.x + (next.offset.x - current.offset.x) * blendT + driftX,
      y: current.offset.y + (next.offset.y - current.offset.y) * blendT + driftY,
      z: current.offset.z + (next.offset.z - current.offset.z) * blendT,
    },
    lookOffset: {
      x: current.lookOffset.x + (next.lookOffset.x - current.lookOffset.x) * blendT,
      y: current.lookOffset.y + (next.lookOffset.y - current.lookOffset.y) * blendT,
      z: current.lookOffset.z + (next.lookOffset.z - current.lookOffset.z) * blendT,
    },
    fov: current.fov + (next.fov - current.fov) * blendT,
    shotIndex: currentIndex,
    shotName: current.name,
  };
}

/**
 * 2D segment-vs-expanded-AABB intersection returning earliest hit parameter t in [0, 1].
 */
function raySegmentHitAabb2D(
  ax: number,
  az: number,
  dx: number,
  dz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): number | null {
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/**
 * 2D segment-vs-circle intersection returning earliest hit parameter t in [0, 1].
 */
function raySegmentHitCircle2D(
  ax: number,
  az: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  radius: number
): number | null {
  const fx = ax - cx;
  const fz = az - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-6) return null;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t = (-b - sqrtD) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return null;
}

/**
 * Prevents exterior cameras from clipping into buildings, streetlights, trees, or ground.
 * Pulls camera forward along the sightline from anchor to desiredPos before any hit.
 */
export function avoidCameraObstacles(
  anchor: Vec3Like,
  desiredPos: Vec3Like,
  obstacles: CameraObstacles | undefined,
  minGroundY = 0.55
): Vec3Like {
  if (!obstacles) {
    return {
      x: desiredPos.x,
      y: Math.max(minGroundY, desiredPos.y),
      z: desiredPos.z,
    };
  }

  const dx = desiredPos.x - anchor.x;
  const dz = desiredPos.z - anchor.z;
  const dist2D = Math.hypot(dx, dz);

  let earliestT = 1.0;

  // Check building AABBs expanded by comfortable camera padding
  const boxPad = 0.72;
  for (let i = 0; i < obstacles.buildings.length; i++) {
    const b = obstacles.buildings[i];
    const t = raySegmentHitAabb2D(
      anchor.x,
      anchor.z,
      dx,
      dz,
      b.minX - boxPad,
      b.maxX + boxPad,
      b.minZ - boxPad,
      b.maxZ + boxPad
    );
    if (t !== null && t < earliestT) {
      earliestT = t;
    }
  }

  // Check streetlight/tree/bollard cylinders when camera sits near pole height (< 7m)
  if (desiredPos.y < 7.0) {
    const cylPad = 0.45;
    for (let i = 0; i < obstacles.cylinders.length; i++) {
      const c = obstacles.cylinders[i];
      const t = raySegmentHitCircle2D(anchor.x, anchor.z, dx, dz, c.x, c.z, c.radius + cylPad);
      if (t !== null && t < earliestT) {
        earliestT = t;
      }
    }
  }

  if (earliestT < 1.0 && dist2D > 0.01) {
    // Keep camera slightly ahead of wall without collapsing inside car body
    const minSafeT = Math.min(earliestT, Math.max(0.24, Math.min(2.35 / dist2D, earliestT)));
    const safeT = Math.max(minSafeT, earliestT - 0.04);
    const heightBoost = (1 - safeT) * 0.65;
    return {
      x: anchor.x + dx * safeT,
      y: Math.max(minGroundY, desiredPos.y + heightBoost),
      z: anchor.z + dz * safeT,
    };
  }

  return {
    x: desiredPos.x,
    y: Math.max(minGroundY, desiredPos.y),
    z: desiredPos.z,
  };
}

export function dampVector3Components(
  current: Vec3Like,
  target: Vec3Like,
  lambda: number,
  dt: number
): Vec3Like {
  return {
    x: damp(current.x, target.x, lambda, dt),
    y: damp(current.y, target.y, lambda, dt),
    z: damp(current.z, target.z, lambda, dt),
  };
}
