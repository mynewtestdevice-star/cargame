import type { PhysicsWorldOptions } from './types';

/**
 * Phase 2 physics world scaffold backed by @dimforge/rapier3d-compat.
 * Kept lazy-initialized so Phase 1 pays zero WASM startup cost while
 * keeping the architecture ready for dynamic vehicle suspension and collisions.
 */
export class MeridianPhysicsWorld {
  private readonly gravityY: number;
  private readonly fixedStepSeconds: number;
  private initialized = false;
  private rapierModule: typeof import('@dimforge/rapier3d-compat') | null = null;
  private world: InstanceType<typeof import('@dimforge/rapier3d-compat').World> | null = null;

  constructor(options: PhysicsWorldOptions = {}) {
    this.gravityY = options.gravityY ?? -9.81;
    this.fixedStepSeconds = options.fixedStepSeconds ?? 1 / 60;
  }

  public get isReady(): boolean {
    return this.initialized;
  }

  public get stepSize(): number {
    return this.fixedStepSeconds;
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;
    const RAPIER = await import('@dimforge/rapier3d-compat');
    await RAPIER.init();
    this.rapierModule = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: this.gravityY, z: 0 });
    this.world.timestep = this.fixedStepSeconds;
    this.initialized = true;
  }

  public step(): void {
    if (!this.initialized || !this.world) return;
    this.world.step();
  }

  public dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.rapierModule = null;
    this.initialized = false;
  }
}
