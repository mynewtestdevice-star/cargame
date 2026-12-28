import * as THREE from 'three';

const _dummy = new THREE.Object3D();

/**
 * Zero-GC ring buffer of instanced asphalt tire skid marks drawn cleanly
 * beneath rear wheels during hard braking and handbrake drifting.
 */
export class SkidMarkPool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly capacity: number;
  private cursor = 0;
  private lastRearLeft = new THREE.Vector3(Infinity, 0, Infinity);
  private lastRearRight = new THREE.Vector3(Infinity, 0, Infinity);

  constructor(capacity = 260) {
    this.capacity = capacity;
    const geo = new THREE.PlaneGeometry(0.29, 0.92);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.name = 'tire_skid_marks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;

    // Initialize all instances collapsed below view
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public stampPair(
    carX: number,
    carY: number,
    carZ: number,
    headingRad: number,
    rearAxleZ: number,
    trackHalfWidth: number,
    intensity: number
  ): void {
    if (intensity <= 0.1) {
      this.lastRearLeft.set(Infinity, 0, Infinity);
      this.lastRearRight.set(Infinity, 0, Infinity);
      return;
    }

    const sinH = Math.sin(headingRad);
    const cosH = Math.cos(headingRad);
    const markY = carY + 0.017;

    // Rear-left & rear-right wheel world contact coordinates
    const lx = carX + (-trackHalfWidth * cosH + rearAxleZ * sinH);
    const lz = carZ + (trackHalfWidth * sinH + rearAxleZ * cosH);
    const rx = carX + (trackHalfWidth * cosH + rearAxleZ * sinH);
    const rz = carZ + (-trackHalfWidth * sinH + rearAxleZ * cosH);

    const dxL = lx - this.lastRearLeft.x;
    const dzL = lz - this.lastRearLeft.z;
    const distL = Math.hypot(dxL, dzL);

    if (distL > 0.55 || !Number.isFinite(this.lastRearLeft.x)) {
      this.stampOne(lx, markY, lz, headingRad, intensity);
      this.lastRearLeft.set(lx, markY, lz);
    }

    const dxR = rx - this.lastRearRight.x;
    const dzR = rz - this.lastRearRight.z;
    const distR = Math.hypot(dxR, dzR);

    if (distR > 0.55 || !Number.isFinite(this.lastRearRight.x)) {
      this.stampOne(rx, markY, rz, headingRad, intensity);
      this.lastRearRight.set(rx, markY, rz);
    }
  }

  private stampOne(x: number, y: number, z: number, headingRad: number, intensity: number): void {
    _dummy.position.set(x, y, z);
    _dummy.rotation.set(0, headingRad, 0);
    const scaleW = 0.85 + Math.min(0.45, intensity * 0.35);
    _dummy.scale.set(scaleW, 1, 1);
    _dummy.updateMatrix();
    this.mesh.setMatrixAt(this.cursor, _dummy.matrix);
    this.cursor = (this.cursor + 1) % this.capacity;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < this.capacity; i++) {
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.cursor = 0;
    this.lastRearLeft.set(Infinity, 0, Infinity);
    this.lastRearRight.set(Infinity, 0, Infinity);
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
