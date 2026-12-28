import { clamp, createSeededRandom } from '../../utils/math';
import {
  buildTrafficGraph,
  evaluateSignalState,
  getEdgePoseAtDist,
  VEHICLE_CATEGORY_ORDER,
  VEHICLE_SPECS,
  type TrafficGraph,
} from './trafficNetwork';
import {
  TRAFFIC_DENSITY_PRESETS,
  type LaneEdge,
  type PlayerTrafficView,
  type TrafficAgentState,
  type TrafficDensity,
  type TrafficLane,
  type TrafficSignalState,
  type TurnArcState,
  type VehicleCategory,
} from './types';

export interface TrafficCollisionResult {
  collided: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  impactSpeedMs: number;
}

const MAX_POOL_SIZE = 38;
const SPATIAL_CELL_M = 32;
const SPAWN_MIN_DIST_M = 46;
const SPAWN_MAX_DIST_M = 235;
const DESPAWN_DIST_M = 310;
const INTERSECTION_STOP_MARGIN_M = 9.5;
const INTERSECTION_BOX_RADIUS_M = 11.5;

function normalizeAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function quadBezierPoint(
  p0: number,
  p1: number,
  p2: number,
  t: number
): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

function quadBezierDeriv(
  p0: number,
  p1: number,
  p2: number,
  t: number
): number {
  return 2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1);
}

/**
 * Pure TypeScript intelligent AI traffic simulation engine.
 * Features:
 * - Object-pooled fleet covering all 8 vehicle categories with realistic variation
 * - Right-hand lane-following over Phase 4's connected road graph + highway flyover/tunnel
 * - Synchronized traffic signals & pedestrian crossing beacons
 * - IDM-style car following, yellow-light handling, and intersection conflict reservation
 * - Player vehicle detection, braking/yielding, and mutual collision impulse response
 * - Spatial hash partitioning & distance-based LOD update throttling
 */
export class TrafficSystem {
  private readonly legacyLanes: TrafficLane[];
  private readonly graph: TrafficGraph;
  private readonly pool: TrafficAgentState[] = [];
  private readonly signals = new Map<string, TrafficSignalState>();
  private readonly intersectionOccupancy = new Map<string, number>();
  private readonly spatialGrid = new Map<string, number[]>();
  private readonly rand = createSeededRandom(20261228);

  private density: TrafficDensity = 'medium';
  private isMobile = false;
  private simTimeSec = 0;
  private tickCounter = 0;
  private spawnCooldownSec = 0;
  private totalWeight = 0;

  constructor(lanes: TrafficLane[] = [], initialDensity: TrafficDensity = 'medium', isMobile = false) {
    this.legacyLanes = lanes;
    this.graph = buildTrafficGraph();
    this.density = initialDensity;
    this.isMobile = isMobile;

    for (const cat of VEHICLE_CATEGORY_ORDER) {
      this.totalWeight += VEHICLE_SPECS[cat].spawnWeight;
    }

    // Initialize synchronized signal state map
    for (const def of this.graph.signals) {
      this.signals.set(def.id, evaluateSignalState(def, 0));
    }

    // Pre-allocate object pool (zero runtime allocations on spawn/despawn)
    const fallbackEdgeId = this.graph.edgeList[0]?.id ?? '';
    for (let i = 0; i < MAX_POOL_SIZE; i++) {
      this.pool.push({
        id: i,
        active: false,
        category: 'sedan',
        colorHex: 0xcbd5e1,
        length: 4.5,
        width: 1.88,
        height: 1.44,
        wheelRadius: 0.34,
        wheelBase: 2.75,
        trackHalfWidth: 0.84,
        edgeId: fallbackEdgeId,
        edgeDistM: 0,
        x: 0,
        y: 0,
        z: 0,
        headingRad: 0,
        pitchRad: 0,
        speedMs: 0,
        targetSpeedMs: 12,
        desiredSpeedFactor: 1,
        steerAngleRad: 0,
        wheelSpinRad: 0,
        isBraking: false,
        waitingForSignal: false,
        waitingForVehicle: false,
        waitingForPedestrian: false,
        stuckTimerSec: 0,
        turnArc: null,
        activeSignalId: null,
        lastUpdateAccum: 0,
        updateTier: 0,
      });
    }
  }

  public getLanes(): readonly TrafficLane[] {
    return this.legacyLanes;
  }

  public getGraph(): TrafficGraph {
    return this.graph;
  }

  public getAgents(): readonly TrafficAgentState[] {
    return this.pool;
  }

  public getActiveAgents(): TrafficAgentState[] {
    const out: TrafficAgentState[] = [];
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) out.push(this.pool[i]);
    }
    return out;
  }

  public getSignals(): TrafficSignalState[] {
    return Array.from(this.signals.values());
  }

  public getSignalById(id: string): TrafficSignalState | undefined {
    return this.signals.get(id);
  }

  public getDensity(): TrafficDensity {
    return this.density;
  }

  public setMobileTier(isMobile: boolean): void {
    this.isMobile = isMobile;
  }

  public getTargetVehicleCount(): number {
    const preset = TRAFFIC_DENSITY_PRESETS[this.density];
    return this.isMobile ? preset.mobileMaxVehicles : preset.desktopMaxVehicles;
  }

  public setDensity(density: TrafficDensity, player?: PlayerTrafficView): void {
    this.density = density;
    const cap = this.getTargetVehicleCount();

    if (cap === 0) {
      this.clear();
      return;
    }

    // Deactivate furthest agents immediately if lowering density
    const active = this.getActiveAgents();
    if (active.length > cap) {
      if (player) {
        active.sort(
          (a, b) =>
            Math.hypot(b.x - player.x, b.z - player.z) -
            Math.hypot(a.x - player.x, a.z - player.z)
        );
      }
      let toDrop = active.length - cap;
      for (let i = 0; i < active.length && toDrop > 0; i++) {
        this.deactivateAgent(active[i]);
        toDrop--;
      }
    } else if (player && active.length < cap) {
      // Top up smoothly without popping right on top of the player
      this.populateNearPlayer(player, cap - active.length);
    }
  }

  public getStats(): {
    activeCount: number;
    maxCount: number;
    density: TrafficDensity;
    brakingCount: number;
  } {
    let activeCount = 0;
    let brakingCount = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) {
        activeCount++;
        if (this.pool[i].isBraking) brakingCount++;
      }
    }
    return {
      activeCount,
      maxCount: this.getTargetVehicleCount(),
      density: this.density,
      brakingCount,
    };
  }

  /**
   * Seeds an initial living showcase around spawn so the avenue feels alive on frame 1
   * (strictly keeping a safe buffer clear of the player's car at (2.2, 10)).
   */
  public seedInitialTraffic(player: PlayerTrafficView): void {
    this.clear();
    const target = this.getTargetVehicleCount();
    if (target <= 0) return;

    // Hand-picked showcase vehicles cruising smoothly down Meridian Blvd & cross avenue
    const presets: Array<{
      roadId: string;
      dir: 1 | -1;
      laneIndex: number;
      coordApprox: number;
      cat: VehicleCategory;
    }> = [
      { roadId: 'main_blvd_core', dir: -1, laneIndex: 1, coordApprox: -18, cat: 'suv' },
      { roadId: 'main_blvd_core', dir: 1, laneIndex: 0, coordApprox: -28, cat: 'sedan' },
      { roadId: 'main_blvd_core', dir: 1, laneIndex: 1, coordApprox: -74, cat: 'bus' },
      { roadId: 'main_blvd_core', dir: -1, laneIndex: 0, coordApprox: -92, cat: 'sports' },
      { roadId: 'cross_west_downtown', dir: 1, laneIndex: 0, coordApprox: -48, cat: 'delivery' },
      { roadId: 'cross_east_downtown', dir: -1, laneIndex: 0, coordApprox: 48, cat: 'hatchback' },
      { roadId: 'hwy_west_flat', dir: 1, laneIndex: 0, coordApprox: -220, cat: 'truck' },
      { roadId: 'hwy_east_flat', dir: -1, laneIndex: 0, coordApprox: 380, cat: 'sports' },
    ];

    let placed = 0;
    for (const p of presets) {
      if (placed >= target) break;
      const matchingEdge = this.graph.edgeList.find(
        (e) =>
          e.roadId === p.roadId &&
          e.dir === p.dir &&
          e.laneIndex === p.laneIndex &&
          p.coordApprox >= Math.min(e.startCoord, e.endCoord) + 6 &&
          p.coordApprox <= Math.max(e.startCoord, e.endCoord) - 6
      );
      if (!matchingEdge) continue;
      const distM = Math.abs(p.coordApprox - matchingEdge.startCoord);
      const pose = getEdgePoseAtDist(matchingEdge, distM);
      if (Math.hypot(pose.x - player.x, pose.z - player.z) < 18) continue;

      const agent = this.acquireFreeAgent();
      if (!agent) break;
      this.configureAgentOnEdge(agent, matchingEdge, distM, p.cat, matchingEdge.speedLimitMs * 0.72);
      placed++;
    }

    if (placed < target) {
      this.populateNearPlayer(player, target - placed);
    }
  }

  /**
   * Forces a deterministic vehicle spawn on a specific edge (used by tests & scripted scenarios).
   */
  public spawnOnEdge(
    edgeId: string,
    distM: number,
    category: VehicleCategory = 'sedan',
    speedMs?: number
  ): TrafficAgentState | null {
    const edge = this.graph.edges.get(edgeId);
    if (!edge) return null;
    const agent = this.acquireFreeAgent();
    if (!agent) return null;
    const clampedDist = clamp(distM, 0, Math.max(0, edge.length - 0.1));
    this.configureAgentOnEdge(
      agent,
      edge,
      clampedDist,
      category,
      speedMs ?? edge.speedLimitMs * 0.75
    );
    return agent;
  }

  public advanceSignals(dtSec: number): void {
    this.simTimeSec += dtSec;
    for (const def of this.graph.signals) {
      this.signals.set(def.id, evaluateSignalState(def, this.simTimeSec));
    }
  }

  public setSignalTimeForTest(simTimeSec: number): void {
    this.simTimeSec = simTimeSec;
    for (const def of this.graph.signals) {
      this.signals.set(def.id, evaluateSignalState(def, this.simTimeSec));
    }
  }

  public update(dt: number, player?: PlayerTrafficView): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    if (clampedDt <= 0) return;

    this.tickCounter++;
    this.advanceSignals(clampedDt);

    const targetCount = this.getTargetVehicleCount();
    if (targetCount === 0) {
      this.clear();
      return;
    }

    // Recycle distant vehicles and maintain target population near player
    let activeCount = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const a = this.pool[i];
      if (!a.active) continue;
      if (player) {
        const distToPlayer = Math.hypot(a.x - player.x, a.z - player.z);
        if (distToPlayer > DESPAWN_DIST_M) {
          this.deactivateAgent(a);
          continue;
        }
        a.updateTier = distToPlayer < 160 ? 0 : distToPlayer < 310 ? 1 : 2;
      } else {
        a.updateTier = 0;
      }
      activeCount++;
    }

    if (player && activeCount < targetCount) {
      this.spawnCooldownSec -= clampedDt;
      if (this.spawnCooldownSec <= 0) {
        this.populateNearPlayer(player, Math.min(2, targetCount - activeCount));
        this.spawnCooldownSec = 0.55;
      }
    }

    // Rebuild lightweight spatial hash grid for O(N) leader & conflict lookups
    this.rebuildSpatialGrid();

    // Update each active vehicle according to its LOD tier
    for (let i = 0; i < this.pool.length; i++) {
      const agent = this.pool[i];
      if (!agent.active) continue;

      agent.lastUpdateAccum += clampedDt;
      if (agent.updateTier === 1 && (this.tickCounter + agent.id) % 2 !== 0) continue;
      if (agent.updateTier === 2 && (this.tickCounter + agent.id) % 4 !== 0) continue;

      const stepDt = Math.min(agent.lastUpdateAccum, 0.1);
      agent.lastUpdateAccum = 0;
      this.stepAgent(agent, stepDt, player);
    }
  }

  /**
   * Resolves player-to-AI vehicle collision with realistic bumper deflection
   * and immediately alerts the struck AI vehicle to brake cleanly.
   */
  public resolvePlayerCollision(
    px: number,
    pz: number,
    py: number,
    pvx: number,
    pvz: number,
    playerRadius: number
  ): TrafficCollisionResult {
    let rx = px;
    let rz = pz;
    let rvx = pvx;
    let rvz = pvz;
    let collided = false;
    let impactSpeedMs = 0;

    for (let i = 0; i < this.pool.length; i++) {
      const a = this.pool[i];
      if (!a.active) continue;
      if (Math.abs(a.y - py) > 2.4) continue;

      // Bounding circle radius proportional to vehicle dimensions
      const aRadius = Math.min(a.length * 0.44, Math.max(a.width * 0.62, 1.35));
      const dx = rx - a.x;
      const dz = rz - a.z;
      const minDist = playerRadius + aRadius;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        // Player takes primary separation share so AI doesn't snap into sidewalks/buildings
        rx += nx * overlap * 0.72;
        rz += nz * overlap * 0.72;
        a.x -= nx * overlap * 0.28;
        a.z -= nz * overlap * 0.28;

        // Approximate AI velocity vector (local -Z is forward)
        const afx = -Math.sin(a.headingRad);
        const afz = -Math.cos(a.headingRad);
        const avx = afx * a.speedMs;
        const avz = afz * a.speedMs;

        const rvxDiff = rvx - avx;
        const rvzDiff = rvz - avz;
        const vn = rvxDiff * nx + rvzDiff * nz;

        if (vn < 0) {
          impactSpeedMs = Math.max(impactSpeedMs, -vn);
          const restitution = 0.28;
          rvx -= (1 + restitution) * vn * nx * 0.65;
          rvz -= (1 + restitution) * vn * nz * 0.65;
          rvx *= 0.88;
          rvz *= 0.88;

          // AI immediately slams brakes after contact
          a.speedMs = Math.max(0, a.speedMs * 0.45);
          a.isBraking = true;
          a.waitingForVehicle = true;
        }
        collided = true;
      }
    }

    return {
      collided,
      x: rx,
      z: rz,
      vx: rvx,
      vz: rvz,
      impactSpeedMs,
    };
  }

  public clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.deactivateAgent(this.pool[i]);
    }
    this.intersectionOccupancy.clear();
    this.spatialGrid.clear();
  }

  private deactivateAgent(agent: TrafficAgentState): void {
    if (agent.activeSignalId) {
      if (this.intersectionOccupancy.get(agent.activeSignalId) === agent.id) {
        this.intersectionOccupancy.delete(agent.activeSignalId);
      }
      agent.activeSignalId = null;
    }
    agent.active = false;
    agent.turnArc = null;
    agent.speedMs = 0;
    agent.isBraking = false;
    agent.waitingForSignal = false;
    agent.waitingForVehicle = false;
    agent.waitingForPedestrian = false;
    agent.stuckTimerSec = 0;
  }

  private acquireFreeAgent(): TrafficAgentState | null {
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) return this.pool[i];
    }
    return null;
  }

  private pickCategory(): VehicleCategory {
    let r = this.rand() * this.totalWeight;
    for (const cat of VEHICLE_CATEGORY_ORDER) {
      r -= VEHICLE_SPECS[cat].spawnWeight;
      if (r <= 0) return cat;
    }
    return 'sedan';
  }

  private configureAgentOnEdge(
    agent: TrafficAgentState,
    edge: LaneEdge,
    distM: number,
    category: VehicleCategory,
    initialSpeedMs: number
  ): void {
    const spec = VEHICLE_SPECS[category];
    const pose = getEdgePoseAtDist(edge, distM);
    const colorHex = spec.palette[Math.floor(this.rand() * spec.palette.length)];

    agent.active = true;
    agent.category = category;
    agent.colorHex = colorHex;
    agent.length = spec.length;
    agent.width = spec.width;
    agent.height = spec.height;
    agent.wheelRadius = spec.wheelRadius;
    agent.wheelBase = spec.wheelBase;
    agent.trackHalfWidth = spec.trackHalfWidth;
    agent.edgeId = edge.id;
    agent.edgeDistM = distM;
    agent.x = pose.x;
    agent.y = pose.y;
    agent.z = pose.z;
    agent.headingRad = pose.headingRad;
    agent.pitchRad = pose.pitchRad;
    agent.speedMs = Math.min(initialSpeedMs, spec.maxSpeedMs);
    agent.targetSpeedMs = agent.speedMs;
    agent.desiredSpeedFactor = 0.86 + this.rand() * 0.24; // Natural driver personality variance
    agent.steerAngleRad = 0;
    agent.wheelSpinRad = this.rand() * Math.PI * 2;
    agent.isBraking = false;
    agent.waitingForSignal = false;
    agent.waitingForVehicle = false;
    agent.waitingForPedestrian = false;
    agent.stuckTimerSec = 0;
    agent.turnArc = null;
    agent.activeSignalId = null;
    agent.lastUpdateAccum = 0;
    agent.updateTier = 0;
  }

  private populateNearPlayer(player: PlayerTrafficView, count: number): void {
    if (this.graph.edgeList.length === 0) return;
    let spawned = 0;
    let attempts = 0;

    while (spawned < count && attempts < count * 16) {
      attempts++;
      const edge = this.graph.edgeList[Math.floor(this.rand() * this.graph.edgeList.length)];
      if (edge.length < 18) continue;

      const distM = 6 + this.rand() * (edge.length - 12);
      const pose = getEdgePoseAtDist(edge, distM);
      const distToPlayer = Math.hypot(pose.x - player.x, pose.z - player.z);
      if (distToPlayer < SPAWN_MIN_DIST_M || distToPlayer > SPAWN_MAX_DIST_M) continue;

      // Avoid spawning right inside the player's immediate forward lane corridor
      const pfx = -Math.sin(player.headingRad);
      const pfz = -Math.cos(player.headingRad);
      const dx = pose.x - player.x;
      const dz = pose.z - player.z;
      const forwardDot = dx * pfx + dz * pfz;
      if (forwardDot > 0 && forwardDot < 56 && Math.hypot(dx - pfx * forwardDot, dz - pfz * forwardDot) < 6) {
        continue;
      }

      // Avoid overlapping any active traffic vehicle
      let clear = true;
      for (let i = 0; i < this.pool.length; i++) {
        const other = this.pool[i];
        if (!other.active) continue;
        if (Math.abs(other.y - pose.y) > 2.2) continue;
        if (Math.hypot(other.x - pose.x, other.z - pose.z) < 12.5) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;

      const agent = this.acquireFreeAgent();
      if (!agent) return;
      const cat = this.pickCategory();
      this.configureAgentOnEdge(agent, edge, distM, cat, edge.speedLimitMs * (0.65 + this.rand() * 0.2));
      spawned++;
    }
  }

  private getCellKey(x: number, z: number): string {
    return `${Math.floor(x / SPATIAL_CELL_M)},${Math.floor(z / SPATIAL_CELL_M)}`;
  }

  private rebuildSpatialGrid(): void {
    this.spatialGrid.clear();
    for (let i = 0; i < this.pool.length; i++) {
      const a = this.pool[i];
      if (!a.active) continue;
      const key = this.getCellKey(a.x, a.z);
      let bucket = this.spatialGrid.get(key);
      if (!bucket) {
        bucket = [];
        this.spatialGrid.set(key, bucket);
      }
      bucket.push(i);
    }
  }

  private findNearestObstacleAhead(
    agent: TrafficAgentState,
    player?: PlayerTrafficView
  ): { gapM: number; leadSpeedMs: number } | null {
    const fx = -Math.sin(agent.headingRad);
    const fz = -Math.cos(agent.headingRad);
    const lookAheadM = 28 + agent.speedMs * 1.4;

    let bestGap = Infinity;
    let bestSpeed = 0;

    // 1. Check nearby AI vehicles via spatial hash (3x3 neighborhood)
    const cx = Math.floor(agent.x / SPATIAL_CELL_M);
    const cz = Math.floor(agent.z / SPATIAL_CELL_M);
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        const bucket = this.spatialGrid.get(`${cx + gx},${cz + gz}`);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const otherIdx = bucket[k];
          if (otherIdx === agent.id) continue;
          const other = this.pool[otherIdx];
          if (!other.active) continue;
          if (Math.abs(other.y - agent.y) > 2.2) continue;

          const dx = other.x - agent.x;
          const dz = other.z - agent.z;
          const along = dx * fx + dz * fz;
          if (along <= 0 || along > lookAheadM) continue;

          const lateral = Math.abs(-fz * dx + fx * dz);
          const halfCombinedW = (agent.width + other.width) * 0.54 + 0.55;
          if (lateral > halfCombinedW) continue;

          const ofx = -Math.sin(other.headingRad);
          const ofz = -Math.cos(other.headingRad);
          const align = fx * ofx + fz * ofz;
          // Ignore opposing-lane traffic unless practically dead-ahead inside a turn
          if (align < -0.25 && lateral > halfCombinedW * 0.65) continue;

          const bumperGap = Math.max(0, along - (agent.length + other.length) * 0.5);
          if (bumperGap < bestGap) {
            bestGap = bumperGap;
            bestSpeed = align > 0.3 ? other.speedMs : 0;
          }
        }
      }
    }

    // 2. Check player vehicle directly so AI yields, stops, and reacts to player braking
    if (player && Math.abs(player.y - agent.y) <= 2.3) {
      const dx = player.x - agent.x;
      const dz = player.z - agent.z;
      const along = dx * fx + dz * fz;
      if (along > 0 && along <= lookAheadM + 4) {
        const lateral = Math.abs(-fz * dx + fx * dz);
        const halfCombinedW = agent.width * 0.55 + player.radius + 0.5;
        if (lateral <= halfCombinedW) {
          const bumperGap = Math.max(0, along - agent.length * 0.5 - player.radius - 0.6);
          if (bumperGap < bestGap) {
            bestGap = bumperGap;
            const pSpeedAlong = player.vx * fx + player.vz * fz;
            bestSpeed = Math.max(0, pSpeedAlong);
          }
        }
      }
    }

    return bestGap < Infinity ? { gapM: bestGap, leadSpeedMs: bestSpeed } : null;
  }

  private stepAgent(agent: TrafficAgentState, dt: number, player?: PlayerTrafficView): void {
    const spec = VEHICLE_SPECS[agent.category];
    const edge = this.graph.edges.get(agent.edgeId);
    if (!edge) {
      this.deactivateAgent(agent);
      return;
    }

    const baseCruise = Math.min(spec.maxSpeedMs, edge.speedLimitMs * agent.desiredSpeedFactor);
    let desiredSpeed = agent.turnArc ? Math.min(baseCruise, 8.8) : baseCruise;
    let hardStopDist: number | null = null;
    agent.waitingForSignal = false;
    agent.waitingForPedestrian = false;
    agent.waitingForVehicle = false;

    // --- 1. Signal & Pedestrian Crossing Compliance (approaching exit of current edge) ---
    if (!agent.turnArc && edge.exitSignalId) {
      const sig = this.signals.get(edge.exitSignalId);
      if (sig) {
        const distToEnd = edge.length - agent.edgeDistM;
        const stopDist = distToEnd - INTERSECTION_STOP_MARGIN_M;
        const axisColor = edge.axis === 'z' ? sig.nsColor : sig.ewColor;
        const pedBlocking =
          sig.hasCrosswalk &&
          (edge.axis === 'z' ? sig.pedestrianEwWalk : sig.pedestrianNsWalk);

        const stoppingDistNeeded = (agent.speedMs * agent.speedMs) / (2 * spec.comfortBrakeMs2);

        if (axisColor === 'red' || pedBlocking) {
          if (stopDist >= -1.8 && stopDist < 42) {
            hardStopDist = Math.max(0, stopDist);
            agent.waitingForSignal = axisColor === 'red';
            agent.waitingForPedestrian = pedBlocking;
          }
        } else if (axisColor === 'yellow') {
          // Sensible yellow-light decision: stop if comfortably before stop line, otherwise clear intersection
          if (stopDist > Math.max(2.5, stoppingDistNeeded * 0.85) && stopDist < 42) {
            hardStopDist = Math.max(0, stopDist);
            agent.waitingForSignal = true;
          }
        }

        // Intersection conflict reservation check when entering box
        if (stopDist <= 2.5 && stopDist >= -INTERSECTION_BOX_RADIUS_M) {
          const holder = this.intersectionOccupancy.get(sig.id);
          if (holder !== undefined && holder !== agent.id) {
            const holderAgent = this.pool[holder];
            if (holderAgent?.active && Math.hypot(holderAgent.x - sig.x, holderAgent.z - sig.z) < INTERSECTION_BOX_RADIUS_M) {
              if (Math.abs(normalizeAngleDiff(holderAgent.headingRad, agent.headingRad)) > 0.7) {
                hardStopDist = Math.max(0, stopDist);
                agent.waitingForSignal = true;
              }
            } else {
              this.intersectionOccupancy.delete(sig.id);
            }
          }
        }
      }
    }

    // --- 2. IDM-style Car Following & Braking ---
    let accelCmd = spec.accelMs2 * (1 - Math.pow(Math.max(0, agent.speedMs) / Math.max(1, desiredSpeed), 4));

    const obstacle = this.findNearestObstacleAhead(agent, player);
    if (obstacle) {
      const desiredGap = spec.minFollowGapM + agent.speedMs * spec.headwaySec;
      const approachingRate = agent.speedMs - obstacle.leadSpeedMs;
      const dynamicTerm =
        Math.max(0, agent.speedMs * approachingRate) /
        (2 * Math.sqrt(spec.accelMs2 * spec.comfortBrakeMs2));
      const sStar = desiredGap + dynamicTerm;

      if (obstacle.gapM < sStar) {
        agent.waitingForVehicle = true;
        const ratio = sStar / Math.max(0.35, obstacle.gapM);
        accelCmd = Math.min(accelCmd, -spec.comfortBrakeMs2 * Math.min(2.6, ratio * ratio - 1 + 0.35));
      }
      if (obstacle.gapM < spec.minFollowGapM * 0.72) {
        accelCmd = -spec.maxBrakeMs2;
        if (obstacle.leadSpeedMs < 0.5) desiredSpeed = 0;
      }
    }

    if (hardStopDist !== null) {
      if (hardStopDist < 0.75) {
        accelCmd = -spec.maxBrakeMs2;
      } else {
        const reqDecel = (agent.speedMs * agent.speedMs) / (2 * hardStopDist);
        accelCmd = Math.min(accelCmd, -Math.min(spec.maxBrakeMs2, Math.max(reqDecel * 1.12, 1.8)));
      }
      if (hardStopDist < 1.2 && agent.speedMs < 1.2) {
        agent.speedMs = 0;
        accelCmd = 0;
      }
    }

    // Smooth velocity integration & brake indicator
    const prevSpeed = agent.speedMs;
    agent.speedMs = clamp(agent.speedMs + accelCmd * dt, 0, Math.max(desiredSpeed, spec.maxSpeedMs));
    agent.targetSpeedMs = desiredSpeed;
    agent.isBraking = accelCmd < -1.1 || (agent.speedMs < 0.25 && (agent.waitingForSignal || agent.waitingForVehicle));
    if (agent.speedMs > prevSpeed + 0.05 && accelCmd > 0.2) {
      agent.isBraking = false;
    }

    const moveDist = agent.speedMs * dt;
    agent.wheelSpinRad += moveDist / Math.max(0.2, agent.wheelRadius);

    // --- 3. Move along either quadratic Bézier turn arc OR directed lane edge ---
    if (agent.turnArc) {
      const arc = agent.turnArc;
      arc.progressM += moveDist;
      const t = clamp(arc.progressM / Math.max(0.1, arc.length), 0, 1);

      agent.x = quadBezierPoint(arc.p0x, arc.p1x, arc.p2x, t);
      agent.z = quadBezierPoint(arc.p0z, arc.p1z, arc.p2z, t);
      agent.y = quadBezierPoint(arc.p0y, arc.p1y, arc.p2y, t);

      const dx = quadBezierDeriv(arc.p0x, arc.p1x, arc.p2x, t);
      const dz = quadBezierDeriv(arc.p0z, arc.p1z, arc.p2z, t);
      const desiredHeading = Math.atan2(-dx, -dz);
      const turnDelta = normalizeAngleDiff(desiredHeading, agent.headingRad);
      agent.headingRad = desiredHeading;
      agent.steerAngleRad = clamp(turnDelta * 5.0, -0.52, 0.52);
      agent.pitchRad = 0;

      if (t >= 1) {
        const nextEdge = this.graph.edges.get(arc.targetEdgeId);
        if (agent.activeSignalId) {
          if (this.intersectionOccupancy.get(agent.activeSignalId) === agent.id) {
            this.intersectionOccupancy.delete(agent.activeSignalId);
          }
          agent.activeSignalId = null;
        }
        agent.turnArc = null;
        if (nextEdge) {
          agent.edgeId = nextEdge.id;
          agent.edgeDistM = Math.min(arc.targetStartOffset, nextEdge.length - 0.5);
        } else {
          this.deactivateAgent(agent);
        }
      }
    } else {
      agent.edgeDistM += moveDist;
      agent.steerAngleRad *= Math.max(0, 1 - dt * 8);

      // Claim intersection reservation just as vehicle enters signalized junction
      if (edge.exitSignalId && edge.length - agent.edgeDistM < INTERSECTION_STOP_MARGIN_M) {
        if (!this.intersectionOccupancy.has(edge.exitSignalId)) {
          this.intersectionOccupancy.set(edge.exitSignalId, agent.id);
          agent.activeSignalId = edge.exitSignalId;
        }
      }

      if (agent.edgeDistM >= edge.length) {
        this.transitionToNextEdge(agent, edge, agent.edgeDistM - edge.length);
      } else {
        const pose = getEdgePoseAtDist(edge, agent.edgeDistM);
        agent.x = pose.x;
        agent.y = pose.y;
        agent.z = pose.z;
        agent.headingRad = pose.headingRad;
        agent.pitchRad = pose.pitchRad;
      }
    }

    // --- 4. Stuck Detection & Safe Recovery ---
    if (agent.speedMs < 0.15 && !agent.waitingForSignal && !agent.waitingForPedestrian) {
      agent.stuckTimerSec += dt;
      if (agent.stuckTimerSec > 4.5) {
        // Safely recycle stuck vehicle (or nudge cleanly forward if unblocked out of view)
        const distPlayer = player ? Math.hypot(agent.x - player.x, agent.z - player.z) : 999;
        if (distPlayer > 40) {
          this.deactivateAgent(agent);
        } else {
          // Give gentle nudge after conflict resolves
          agent.stuckTimerSec = 2.0;
          agent.speedMs = 1.8;
        }
      }
    } else {
      agent.stuckTimerSec = 0;
    }
  }

  private transitionToNextEdge(agent: TrafficAgentState, fromEdge: LaneEdge, overshootM: number): void {
    if (fromEdge.nextEdgeIds.length === 0) {
      // Smoothly loop back / recycle at world perimeter edge
      this.deactivateAgent(agent);
      return;
    }

    // Weighted selection: prefer straight-through (~65%) with realistic left/right turns (~35%)
    const straightOptions = fromEdge.nextEdgeIds.filter((nid) => {
      const ne = this.graph.edges.get(nid);
      return ne && ne.axis === fromEdge.axis && ne.dir === fromEdge.dir;
    });
    const turnOptions = fromEdge.nextEdgeIds.filter((nid) => {
      const ne = this.graph.edges.get(nid);
      return ne && ne.axis !== fromEdge.axis;
    });

    let nextId: string;
    if (straightOptions.length > 0 && (turnOptions.length === 0 || this.rand() < 0.66)) {
      nextId = straightOptions[Math.floor(this.rand() * straightOptions.length)];
    } else if (turnOptions.length > 0) {
      nextId = turnOptions[Math.floor(this.rand() * turnOptions.length)];
    } else {
      nextId = fromEdge.nextEdgeIds[Math.floor(this.rand() * fromEdge.nextEdgeIds.length)];
    }

    const nextEdge = this.graph.edges.get(nextId);
    if (!nextEdge) {
      this.deactivateAgent(agent);
      return;
    }

    if (fromEdge.axis === nextEdge.axis && fromEdge.dir === nextEdge.dir) {
      // Straight transition across intersection/ramp seamlessly
      if (agent.activeSignalId && this.intersectionOccupancy.get(agent.activeSignalId) === agent.id) {
        this.intersectionOccupancy.delete(agent.activeSignalId);
        agent.activeSignalId = null;
      }
      agent.edgeId = nextEdge.id;
      agent.edgeDistM = clamp(overshootM, 0, Math.max(0, nextEdge.length - 0.2));
      const pose = getEdgePoseAtDist(nextEdge, agent.edgeDistM);
      agent.x = pose.x;
      agent.y = pose.y;
      agent.z = pose.z;
      agent.headingRad = pose.headingRad;
      agent.pitchRad = pose.pitchRad;
    } else {
      // Smooth quadratic Bézier turn arc onto the perpendicular road lane
      const p0 = getEdgePoseAtDist(fromEdge, fromEdge.length);
      const startOff = Math.min(2.0, nextEdge.length * 0.15);
      const p2 = getEdgePoseAtDist(nextEdge, startOff);
      const ctrlX = fromEdge.axis === 'z' ? p0.x : p2.x;
      const ctrlZ = fromEdge.axis === 'z' ? p2.z : p0.z;
      const chordLen =
        Math.hypot(ctrlX - p0.x, ctrlZ - p0.z) + Math.hypot(p2.x - ctrlX, p2.z - ctrlZ);

      const arc: TurnArcState = {
        targetEdgeId: nextEdge.id,
        targetStartOffset: startOff,
        p0x: p0.x,
        p0z: p0.z,
        p0y: p0.y,
        p1x: ctrlX,
        p1z: ctrlZ,
        p1y: (p0.y + p2.y) * 0.5,
        p2x: p2.x,
        p2z: p2.z,
        p2y: p2.y,
        length: Math.max(4.0, chordLen * 0.92),
        progressM: Math.max(0, overshootM),
      };
      agent.turnArc = arc;
    }
  }
}
