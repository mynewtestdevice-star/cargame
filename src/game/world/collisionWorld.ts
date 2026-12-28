import { clamp } from '../../utils/math';
import type { WorldCollisionResult } from '../vehicles/vehiclePhysics';
import type { WorldContentData } from './worldContent';
import {
  FLYOVER_DEF,
  getSurfaceHeightAt,
  isInWater,
  OPEN_WORLD_BOUNDS,
  ROUNDABOUTS,
  TUNNEL_DEF,
  WATER_BODIES,
} from './worldNetwork';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Spatial collision world constructed directly from the open-world road network
 * and generated district content so obstacles, roundabouts, lakes, tunnel walls,
 * bridge piers, and elevated highway ramps match the 3D scene accurately.
 */
export class CollisionWorld {
  public readonly buildings: BoxCollider[];
  public readonly cylinders: CircleCollider[];
  public readonly bounds: WorldBounds;

  constructor(content?: WorldContentData) {
    this.buildings = [];
    this.cylinders = [];

    if (content) {
      for (const b of content.buildings) {
        // Gas stations have open drive-through canopy lanes; only collide with convenience kiosk
        if (b.archetype === 'gas_station') {
          this.buildings.push({
            minX: b.x - b.width * 0.35,
            maxX: b.x + b.width * 0.35,
            minZ: b.z - b.depth * 0.35,
            maxZ: b.z + b.depth * 0.35,
          });
          continue;
        }
        const halfX = (b.rotationY === Math.PI * 0.5 || b.rotationY === -Math.PI * 0.5 ? b.depth : b.width) * 0.5;
        const halfZ = (b.rotationY === Math.PI * 0.5 || b.rotationY === -Math.PI * 0.5 ? b.width : b.depth) * 0.5;
        this.buildings.push({
          minX: b.x - halfX - 0.35,
          maxX: b.x + halfX + 0.35,
          minZ: b.z - halfZ - 0.35,
          maxZ: b.z + halfZ + 0.35,
        });
      }

      for (const t of content.trees) {
        this.cylinders.push({ x: t.x, z: t.z, radius: 0.42 * Math.min(1.3, t.scale) });
      }
      for (const p of content.props) {
        if (p.kind === 'street_lamp') {
          this.cylinders.push({ x: p.x, z: p.z, radius: 0.28 });
        } else if (p.kind === 'container') {
          this.buildings.push({
            minX: p.x - 3.4,
            maxX: p.x + 3.4,
            minZ: p.z - 1.3,
            maxZ: p.z + 1.3,
          });
        }
      }
    }

    // Highway overpass support piers strictly outside Meridian Blvd roadway
    for (const px of [-66, -40, -18, 18, 40, 66]) {
      for (const pzOff of [-6.8, 6.8]) {
        this.cylinders.push({
          x: px,
          z: FLYOVER_DEF.zCenter + pzOff,
          radius: 1.05,
        });
      }
    }

    // Roundabout landscaped central monument islands
    for (const rb of ROUNDABOUTS) {
      this.cylinders.push({
        x: rb.x,
        z: rb.z,
        radius: rb.innerRadius - 0.2,
      });
    }

    // Tunnel flanking solid rock/concrete walls
    for (const side of [-1, 1] as const) {
      const zMid = TUNNEL_DEF.zCenter + side * (TUNNEL_DEF.halfWidth + 2.5);
      this.buildings.push({
        minX: TUNNEL_DEF.xMin,
        maxX: TUNNEL_DEF.xMax,
        minZ: zMid - 2.5,
        maxZ: zMid + 2.5,
      });
    }

    this.bounds = {
      minX: OPEN_WORLD_BOUNDS.minX,
      maxX: OPEN_WORLD_BOUNDS.maxX,
      minZ: OPEN_WORLD_BOUNDS.minZ,
      maxZ: OPEN_WORLD_BOUNDS.maxZ,
    };
  }

  public groundHeightAt(
    x: number,
    z: number,
    currentY = 0
  ): { y: number; onSidewalk: boolean; onElevatedDeck: boolean } {
    return getSurfaceHeightAt(x, z, currentY);
  }

  /**
   * Resolves vehicle collisions against world boundaries, building AABBs,
   * tree/lamp/pier/roundabout cylinders, lake shores, bridge/overpass guardrails,
   * and tunnel walls.
   */
  public resolve(
    x: number,
    z: number,
    vx: number,
    vz: number,
    vehicleRadius: number,
    _headingRad: number,
    currentY = 0
  ): WorldCollisionResult {
    let px = x;
    let pz = z;
    let rvx = vx;
    let rvz = vz;
    let collided = false;
    let impactSpeedMs = 0;

    // 1. World perimeter natural boundary clamping
    if (px - vehicleRadius < this.bounds.minX) {
      px = this.bounds.minX + vehicleRadius;
      if (rvx < 0) {
        impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvx));
        rvx = -rvx * 0.25;
      }
      collided = true;
    } else if (px + vehicleRadius > this.bounds.maxX) {
      px = this.bounds.maxX - vehicleRadius;
      if (rvx > 0) {
        impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvx));
        rvx = -rvx * 0.25;
      }
      collided = true;
    }

    if (pz - vehicleRadius < this.bounds.minZ) {
      pz = this.bounds.minZ + vehicleRadius;
      if (rvz < 0) {
        impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvz));
        rvz = -rvz * 0.25;
      }
      collided = true;
    } else if (pz + vehicleRadius > this.bounds.maxZ) {
      pz = this.bounds.maxZ - vehicleRadius;
      if (rvz > 0) {
        impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvz));
        rvz = -rvz * 0.25;
      }
      collided = true;
    }

    const ground = this.groundHeightAt(px, pz, currentY);

    // 2. Elevated Highway Overpass side guardrails (prevents driving off upper deck)
    if (
      ground.onElevatedDeck &&
      px >= FLYOVER_DEF.rampWestStartX &&
      px <= FLYOVER_DEF.rampEastEndX
    ) {
      const zMinGuard = FLYOVER_DEF.zCenter - FLYOVER_DEF.halfWidth + 0.8 + vehicleRadius;
      const zMaxGuard = FLYOVER_DEF.zCenter + FLYOVER_DEF.halfWidth - 0.8 - vehicleRadius;
      if (pz < zMinGuard) {
        pz = zMinGuard;
        if (rvz < 0) {
          impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvz));
          rvz = -rvz * 0.22;
        }
        collided = true;
      } else if (pz > zMaxGuard) {
        pz = zMaxGuard;
        if (rvz > 0) {
          impactSpeedMs = Math.max(impactSpeedMs, Math.abs(rvz));
          rvz = -rvz * 0.22;
        }
        collided = true;
      }
      return {
        x: px,
        z: pz,
        vx: rvx,
        vz: rvz,
        collided,
        impactSpeedMs,
        groundY: ground.y,
        onSidewalk: false,
      };
    }

    // 3. Meridian Lake Bridge side balustrades (keeps car safely on bridge deck over water)
    if (px >= 266 && px <= 374 && Math.abs(pz - -46) <= 6.2) {
      const bridgeMinZ = -46 - 5.7 + vehicleRadius;
      const bridgeMaxZ = -46 + 5.7 - vehicleRadius;
      if (pz < bridgeMinZ) {
        pz = bridgeMinZ;
        if (rvz < 0) rvz = -rvz * 0.2;
        collided = true;
      } else if (pz > bridgeMaxZ) {
        pz = bridgeMaxZ;
        if (rvz > 0) rvz = -rvz * 0.2;
        collided = true;
      }
    } else if (isInWater(px, pz, 0.2)) {
      // Soft shoreline pushback keeps car safely on land around Park Lake & Countryside Pond
      for (const wb of WATER_BODIES) {
        const dx = px - wb.x;
        const dz = pz - wb.z;
        const nx = dx / wb.radiusX;
        const nz = dz / wb.radiusZ;
        const ellDist = Math.hypot(nx, nz);
        if (ellDist < 1.0 && ellDist > 0.001) {
          const push = 1.04 / ellDist;
          px = wb.x + dx * push;
          pz = wb.z + dz * push;
          rvx *= -0.2;
          rvz *= -0.2;
          collided = true;
        }
      }
    }

    // 4. Solid Building AABBs (only collide at ground level)
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const closestX = clamp(px, b.minX, b.maxX);
      const closestZ = clamp(pz, b.minZ, b.maxZ);
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < vehicleRadius * vehicleRadius) {
        collided = true;
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = vehicleRadius - dist;
          px += nx * overlap;
          pz += nz * overlap;

          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            impactSpeedMs = Math.max(impactSpeedMs, -vn);
            rvx -= 1.22 * vn * nx;
            rvz -= 1.22 * vn * nz;
            rvx *= 0.86;
            rvz *= 0.86;
          }
        } else {
          const penLeft = Math.abs(px - b.minX);
          const penRight = Math.abs(b.maxX - px);
          const penTop = Math.abs(pz - b.minZ);
          const penBottom = Math.abs(b.maxZ - pz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) {
            px = b.minX - vehicleRadius;
            rvx = -Math.abs(rvx) * 0.2;
          } else if (minPen === penRight) {
            px = b.maxX + vehicleRadius;
            rvx = Math.abs(rvx) * 0.2;
          } else if (minPen === penTop) {
            pz = b.minZ - vehicleRadius;
            rvz = -Math.abs(rvz) * 0.2;
          } else {
            pz = b.maxZ + vehicleRadius;
            rvz = Math.abs(rvz) * 0.2;
          }
          rvx *= 0.5;
          rvz *= 0.5;
        }
      }
    }

    // 5. Cylinders (trees, streetlights, roundabout islands, overpass piers)
    for (let i = 0; i < this.cylinders.length; i++) {
      const c = this.cylinders[i];
      const dx = px - c.x;
      const dz = pz - c.z;
      const minDist = vehicleRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        px += nx * overlap;
        pz += nz * overlap;

        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          impactSpeedMs = Math.max(impactSpeedMs, -vn);
          rvx -= 1.25 * vn * nx;
          rvz -= 1.25 * vn * nz;
          rvx *= 0.82;
          rvz *= 0.82;
        }
        collided = true;
      }
    }

    const finalGround = this.groundHeightAt(px, pz, currentY);
    return {
      x: px,
      z: pz,
      vx: rvx,
      vz: rvz,
      collided,
      impactSpeedMs,
      groundY: finalGround.y,
      onSidewalk: finalGround.onSidewalk,
    };
  }
}
