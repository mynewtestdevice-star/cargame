import * as THREE from 'three';
import { createSeededRandom } from '../../utils/math';
import type { ChunkManager } from './chunkManager';
import { ROAD_CONFIG } from './roadLayout';
import type { WorldProp, WorldTree } from './worldContent';
import { getChunkKey } from './worldNetwork';

function createBillboardTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e1724';
  ctx.fillRect(0, 0, 512, 192);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, 192);
  ctx.fillRect(0, 174, 512, 18);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 48px sans-serif';
  ctx.fillText(title, 44, 92);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px sans-serif';
  ctx.fillText(subtitle, 44, 138);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Populates world chunks with instanced broadleaf & pine trees, bushes, streetlights,
 * benches, trash bins, bus stops, traffic signs, billboards, containers, and fences.
 */
export function buildDistrictProps(
  trees: readonly WorldTree[],
  props: readonly WorldProp[],
  chunkManager: ChunkManager
): { dispose: () => void } {
  const rand = createSeededRandom(20260808);
  const disposables: THREE.Texture[] = [];

  // Shared geometries & materials
  const trunkProfile = [
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.2, 0.45),
    new THREE.Vector2(0.16, 1.8),
    new THREE.Vector2(0.13, 3.1),
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkProfile, 8);
  const canopyMainGeo = new THREE.IcosahedronGeometry(1.52, 0);
  canopyMainGeo.scale(1.12, 0.88, 1.05);
  const canopyLobeGeo = new THREE.DodecahedronGeometry(1.08, 0);
  canopyLobeGeo.scale(1.08, 0.84, 1.04);
  const pineLowerGeo = new THREE.ConeGeometry(2.1, 3.4, 8);
  const pineUpperGeo = new THREE.ConeGeometry(1.45, 2.8, 8);
  const bushGeo = new THREE.DodecahedronGeometry(0.92, 0);
  bushGeo.scale(1.25, 0.65, 1.05);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b392b, roughness: 0.95, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });

  // Group trees by chunk so distant chunks cull cleanly in batches
  const treesByChunk = new Map<string, WorldTree[]>();
  for (const t of trees) {
    const key = getChunkKey(t.x, t.z);
    let list = treesByChunk.get(key);
    if (!list) {
      list = [];
      treesByChunk.set(key, list);
    }
    list.push(t);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const leafPalette = [0x3b6334, 0x4a753d, 0x33592d, 0x578044];
  const pinePalette = [0x294734, 0x315239, 0x223d2d, 0x3b5c3f];

  for (const list of treesByChunk.values()) {
    const sample = list[0];
    const chunk = chunkManager.getOrCreateChunk(sample.x, sample.z, list.some((t) => t.isCore));

    const broadleaf = list.filter((t) => t.species === 'broadleaf');
    const pines = list.filter((t) => t.species === 'pine');

    if (broadleaf.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, broadleaf.length);
      const crowns = new THREE.InstancedMesh(canopyMainGeo, leafMat, broadleaf.length);
      const lobes = new THREE.InstancedMesh(canopyLobeGeo, leafMat, broadleaf.length * 2);
      const isCoreChunk = chunk.isCore;
      trunks.castShadow = isCoreChunk;
      crowns.castShadow = isCoreChunk;
      lobes.castShadow = isCoreChunk;
      crowns.receiveShadow = true;
      lobes.receiveShadow = true;

      for (let i = 0; i < broadleaf.length; i++) {
        const t = broadleaf[i];
        const baseY = t.onSidewalk ? ROAD_CONFIG.sidewalkHeight : 0;
        const rot = rand() * Math.PI * 2;
        dummy.position.set(t.x, baseY, t.z);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, baseY + 3.65 * t.scale, t.z);
        dummy.rotation.set(rand() * 0.3, rot, rand() * 0.25);
        dummy.scale.set(t.scale, t.scale * (0.94 + rand() * 0.16), t.scale);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);

        color.setHex(leafPalette[i % leafPalette.length]);
        color.offsetHSL((rand() - 0.5) * 0.025, 0.04, (rand() - 0.5) * 0.06);
        crowns.setColorAt(i, color);

        // Two staggered secondary canopy lobes create a lush asymmetric natural silhouette
        const angA = rot + 0.4;
        dummy.position.set(
          t.x + Math.cos(angA) * 0.88 * t.scale,
          baseY + 3.32 * t.scale,
          t.z + Math.sin(angA) * 0.88 * t.scale
        );
        dummy.rotation.set(0.2, angA, -0.18);
        dummy.scale.setScalar(t.scale * (0.9 + rand() * 0.18));
        dummy.updateMatrix();
        lobes.setMatrixAt(i * 2, dummy.matrix);
        const lobeColA = color.clone().offsetHSL(0.015, 0.02, -0.05);
        lobes.setColorAt(i * 2, lobeColA);

        const angB = rot + 3.45;
        dummy.position.set(
          t.x + Math.cos(angB) * 0.72 * t.scale,
          baseY + 4.45 * t.scale,
          t.z + Math.sin(angB) * 0.72 * t.scale
        );
        dummy.rotation.set(-0.22, angB, 0.2);
        dummy.scale.setScalar(t.scale * (0.82 + rand() * 0.2));
        dummy.updateMatrix();
        lobes.setMatrixAt(i * 2 + 1, dummy.matrix);
        const lobeColB = color.clone().offsetHSL(-0.01, 0.03, 0.06);
        lobes.setColorAt(i * 2 + 1, lobeColB);
      }
      for (const inst of [trunks, crowns, lobes]) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        chunk.root.add(inst);
      }
    }

    if (pines.length > 0) {
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length);
      const lower = new THREE.InstancedMesh(pineLowerGeo, pineMat, pines.length);
      const upper = new THREE.InstancedMesh(pineUpperGeo, pineMat, pines.length);

      for (let i = 0; i < pines.length; i++) {
        const t = pines[i];
        const baseY = t.onSidewalk ? ROAD_CONFIG.sidewalkHeight : 0;
        dummy.position.set(t.x, baseY, t.z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(t.scale * 0.85, t.scale * 1.15, t.scale * 0.85);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, baseY + 3.2 * t.scale, t.z);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        lower.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, baseY + 5.1 * t.scale, t.z);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        upper.setMatrixAt(i, dummy.matrix);

        color.setHex(pinePalette[i % pinePalette.length]);
        lower.setColorAt(i, color);
        color.offsetHSL(0, 0, 0.04);
        upper.setColorAt(i, color);
      }
      for (const inst of [trunks, lower, upper]) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        chunk.root.add(inst);
      }
    }
  }

  // --- Shared Prop Geometries & Materials ---
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.42, metalness: 0.78 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffe4ad, emissiveIntensity: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c593c, roughness: 0.88, metalness: 0.04 });
  const metalGreyMat = new THREE.MeshStandardMaterial({ color: 0x565d66, roughness: 0.52, metalness: 0.55 });
  const busGlassMat = new THREE.MeshStandardMaterial({ color: 0x7fa0bd, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.6 });
  const signFaceMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.42, metalness: 0.15 });
  const containerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.35 });

  const poleGeo = new THREE.CylinderGeometry(0.068, 0.12, 7.6, 8);
  const armGeo = new THREE.BoxGeometry(2.15, 0.11, 0.12);
  const lampGeo = new THREE.BoxGeometry(0.86, 0.1, 0.28);
  const benchSeatGeo = new THREE.BoxGeometry(1.75, 0.12, 0.54);
  const benchBackGeo = new THREE.BoxGeometry(1.75, 0.46, 0.08);
  const binGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.78, 10);
  const fenceGeo = new THREE.BoxGeometry(12.0, 1.05, 0.14);
  const containerGeo = new THREE.BoxGeometry(6.8, 2.55, 2.55);

  const billboardTextures = [
    createBillboardTexture('MERIDIAN HARBOR', 'Express Logistics · Exit 2', '#3b82c4'),
    createBillboardTexture('CRESTVIEW RIDGE', 'Scenic Valley Route · East', '#2ea885'),
    createBillboardTexture('WESTGATE PARK', 'Modern Living · Ahead', '#d8a33a'),
  ];
  disposables.push(...billboardTextures);

  // Batch bushes by chunk via InstancedMesh
  const bushesByChunk = new Map<string, WorldProp[]>();
  const containersByChunk = new Map<string, WorldProp[]>();

  let billboardIdx = 0;

  for (const p of props) {
    const chunk = chunkManager.getOrCreateChunk(p.x, p.z);

    if (p.kind === 'bush') {
      const list = bushesByChunk.get(chunk.key) ?? [];
      list.push(p);
      bushesByChunk.set(chunk.key, list);
      continue;
    }

    if (p.kind === 'container') {
      const list = containersByChunk.get(chunk.key) ?? [];
      list.push(p);
      containersByChunk.set(chunk.key, list);
      continue;
    }

    if (p.kind === 'street_lamp') {
      const g = new THREE.Group();
      const baseY = Math.abs(p.x) < 12 ? ROAD_CONFIG.sidewalkHeight : 0.1;
      g.position.set(p.x, baseY, p.z);
      g.rotation.y = p.rotationY;
      const inward = p.side === 1 ? -1 : 1;

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 3.8;
      g.add(pole);

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(inward * 1.02, 7.55, 0);
      g.add(arm);

      const head = new THREE.Mesh(lampGeo, lampHeadMat);
      head.position.set(inward * 1.9, 7.46, 0);
      g.add(head);

      chunk.detailGroup.add(g);
      continue;
    }

    if (p.kind === 'bench') {
      const g = new THREE.Group();
      g.position.set(p.x, 0.16, p.z);
      g.rotation.y = p.rotationY;
      const seat = new THREE.Mesh(benchSeatGeo, woodMat);
      seat.position.y = 0.45;
      const back = new THREE.Mesh(benchBackGeo, woodMat);
      back.position.set(0, 0.72, -0.22);
      g.add(seat, back);
      chunk.detailGroup.add(g);
      continue;
    }

    if (p.kind === 'trash_bin') {
      const bin = new THREE.Mesh(binGeo, metalGreyMat);
      bin.position.set(p.x, 0.55, p.z);
      chunk.detailGroup.add(bin);
      continue;
    }

    if (p.kind === 'bus_stop') {
      const g = new THREE.Group();
      g.position.set(p.x, ROAD_CONFIG.sidewalkHeight, p.z);
      g.rotation.y = p.rotationY;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.85), poleMat);
      roof.position.y = 2.65;
      const backPanel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.3, 0.08), busGlassMat);
      backPanel.position.set(0, 1.35, -0.82);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.46), woodMat);
      seat.position.set(0, 0.52, -0.45);
      for (const lx of [-1.7, 1.7]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.65, 0.1), poleMat);
        post.position.set(lx, 1.32, -0.8);
        g.add(post);
      }
      g.add(roof, backPanel, seat);
      chunk.detailGroup.add(g);
      continue;
    }

    if (p.kind === 'traffic_sign') {
      const g = new THREE.Group();
      g.position.set(p.x, 0.14, p.z);
      g.rotation.y = p.rotationY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.0, 8), metalGreyMat);
      post.position.y = 1.5;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.06), signFaceMat);
      sign.position.y = 2.8;
      g.add(post, sign);
      chunk.detailGroup.add(g);
      continue;
    }

    if (p.kind === 'billboard') {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rotationY;
      for (const sx of [-3.2, 3.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.2, 8), poleMat);
        post.position.set(sx, 4.1, 0);
        g.add(post);
      }
      const backing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.1, 0.35), poleMat);
      backing.position.y = 9.2;
      const faceTex = billboardTextures[billboardIdx++ % billboardTextures.length];
      const faceMat = new THREE.MeshBasicMaterial({ map: faceTex });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(10.3, 3.85), faceMat);
      front.position.set(0, 9.2, 0.19);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(10.3, 3.85), faceMat);
      back.position.set(0, 9.2, -0.19);
      back.rotation.y = Math.PI;
      g.add(backing, front, back);
      chunk.root.add(g);
      continue;
    }

    if (p.kind === 'fence') {
      const fence = new THREE.Mesh(fenceGeo, woodMat);
      fence.position.set(p.x, 0.55, p.z);
      fence.rotation.y = p.rotationY;
      chunk.detailGroup.add(fence);
    }
  }

  // Emit instanced bushes per chunk
  for (const [key, list] of bushesByChunk) {
    const sample = list[0];
    const chunk = chunkManager.getOrCreateChunk(sample.x, sample.z);
    const inst = new THREE.InstancedMesh(bushGeo, leafMat, list.length);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const s = b.scale ?? 1;
      dummy.position.set(b.x, 0.42 * s, b.z);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      color.setHex(leafPalette[i % leafPalette.length]);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    chunk.detailGroup.add(inst);
    void key;
  }

  // Emit instanced shipping containers per chunk
  for (const list of containersByChunk.values()) {
    const sample = list[0];
    const chunk = chunkManager.getOrCreateChunk(sample.x, sample.z);
    const inst = new THREE.InstancedMesh(containerGeo, containerMat, list.length);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      dummy.position.set(c.x, 1.32, c.z);
      dummy.rotation.set(0, c.rotationY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      color.setHex(c.colorHex ?? 0x2e6194);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    chunk.root.add(inst);
  }

  return {
    dispose: () => {
      for (const tex of disposables) tex.dispose();
    },
  };
}
