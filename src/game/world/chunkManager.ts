import * as THREE from 'three';
import { CHUNK_SIZE, getChunkKey } from './worldNetwork';

export interface WorldChunkEntry {
  key: string;
  centerX: number;
  centerZ: number;
  root: THREE.Group;
  detailGroup: THREE.Group; // Small props/fences/benches culled sooner at medium distance
  isCore: boolean;
}

export interface ChunkViewConfig {
  highDetailRadiusM: number;
  maxVisibleRadiusM: number;
}

/**
 * Spatial chunk manager organizing buildings, foliage, and street props into 160x160m
 * chunks for distance-based LOD culling and smooth open-world performance.
 */
export class ChunkManager {
  public readonly root: THREE.Group;
  private readonly chunks = new Map<string, WorldChunkEntry>();
  private lastPlayerX = Number.POSITIVE_INFINITY;
  private lastPlayerZ = Number.POSITIVE_INFINITY;
  private config: ChunkViewConfig = {
    highDetailRadiusM: 320,
    maxVisibleRadiusM: 540,
  };

  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'world_chunks';
  }

  public getOrCreateChunk(x: number, z: number, isCore = false): WorldChunkEntry {
    const key = getChunkKey(x, z);
    let entry = this.chunks.get(key);
    if (!entry) {
      const cx = Math.floor(x / CHUNK_SIZE);
      const cz = Math.floor(z / CHUNK_SIZE);
      const chunkRoot = new THREE.Group();
      chunkRoot.name = `chunk_${key}`;
      const detailGroup = new THREE.Group();
      detailGroup.name = `chunk_detail_${key}`;
      chunkRoot.add(detailGroup);
      this.root.add(chunkRoot);
      entry = {
        key,
        centerX: (cx + 0.5) * CHUNK_SIZE,
        centerZ: (cz + 0.5) * CHUNK_SIZE,
        root: chunkRoot,
        detailGroup,
        isCore,
      };
      this.chunks.set(key, entry);
    } else if (isCore) {
      entry.isCore = true;
    }
    return entry;
  }

  public setViewConfig(config: ChunkViewConfig): void {
    this.config = config;
    // Force refresh on next update
    this.lastPlayerX = Number.POSITIVE_INFINITY;
  }

  public update(playerX: number, playerZ: number, force = false): void {
    if (!force && Math.hypot(playerX - this.lastPlayerX, playerZ - this.lastPlayerZ) < 18) {
      return;
    }
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;

    const hiSq = this.config.highDetailRadiusM * this.config.highDetailRadiusM;
    const maxSq = this.config.maxVisibleRadiusM * this.config.maxVisibleRadiusM;

    for (const chunk of this.chunks.values()) {
      if (chunk.isCore) {
        chunk.root.visible = true;
        chunk.detailGroup.visible = true;
        continue;
      }
      const dx = chunk.centerX - playerX;
      const dz = chunk.centerZ - playerZ;
      const distSq = dx * dx + dz * dz;
      const visible = distSq <= maxSq;
      chunk.root.visible = visible;
      if (visible) {
        chunk.detailGroup.visible = distSq <= hiSq;
      }
    }
  }

  public getStats(): { totalChunks: number; visibleChunks: number; highDetailChunks: number } {
    let visibleChunks = 0;
    let highDetailChunks = 0;
    for (const c of this.chunks.values()) {
      if (c.root.visible) {
        visibleChunks++;
        if (c.detailGroup.visible) highDetailChunks++;
      }
    }
    return {
      totalChunks: this.chunks.size,
      visibleChunks,
      highDetailChunks,
    };
  }
}
