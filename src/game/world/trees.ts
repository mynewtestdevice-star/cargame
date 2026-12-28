import * as THREE from 'three';
import { createSeededRandom } from '../../utils/math';
import { generateTreePlacements, ROAD_CONFIG } from './roadLayout';

/**
 * Builds instanced multi-part boulevard trees (flared trunk + clustered multi-tier canopy
 * + architectural planter curb & soil bed) with per-instance scale and tint variation.
 */
export function buildBoulevardTrees(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'boulevard_trees';

  const placements = generateTreePlacements();
  const count = placements.length;
  const rand = createSeededRandom(404);

  // Planter stone borders and dark soil beds
  const planterGeo = new THREE.BoxGeometry(2.1, 0.14, 2.1);
  const planterMat = new THREE.MeshStandardMaterial({
    color: 0x7c7872,
    roughness: 0.88,
    metalness: 0.04,
  });
  const soilGeo = new THREE.BoxGeometry(1.76, 0.06, 1.76);
  const soilMat = new THREE.MeshStandardMaterial({
    color: 0x3b3127,
    roughness: 0.96,
    metalness: 0,
  });

  // Flared trunk using LatheGeometry for organic silhouette
  const trunkProfile = [
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.2, 0.45),
    new THREE.Vector2(0.16, 1.8),
    new THREE.Vector2(0.13, 3.1),
  ];
  const trunkGeo = new THREE.LatheGeometry(trunkProfile, 8);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4738,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Clustered multi-lobe foliage canopy (3 smooth organic sub-crowns per tree)
  const canopyMainGeo = new THREE.IcosahedronGeometry(1.85, 2);
  canopyMainGeo.scale(1.08, 0.84, 1.05);
  const canopySubGeo = new THREE.IcosahedronGeometry(1.3, 2);
  canopySubGeo.scale(1.14, 0.76, 1.08);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // Tinted via setColorAt per instance
    roughness: 0.86,
    metalness: 0.02,
    flatShading: false,
  });

  const planters = new THREE.InstancedMesh(planterGeo, planterMat, count);
  const soils = new THREE.InstancedMesh(soilGeo, soilMat, count);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const crownA = new THREE.InstancedMesh(canopyMainGeo, canopyMat, count);
  const crownB = new THREE.InstancedMesh(canopySubGeo, canopyMat, count);
  const crownC = new THREE.InstancedMesh(canopySubGeo, canopyMat, count);

  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crownA.castShadow = true;
  crownA.receiveShadow = true;
  crownB.castShadow = true;
  crownC.castShadow = true;
  planters.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color();
  const foliagePalette = [0x3c5d32, 0x486939, 0x36552e, 0x506e3c];

  for (let i = 0; i < count; i++) {
    const p = placements[i];
    const scale = 0.85 + rand() * 0.34;
    const rotY = rand() * Math.PI * 2;
    const sidewalkY = ROAD_CONFIG.sidewalkHeight;

    // Planter & soil
    dummy.position.set(p.x, sidewalkY + 0.06, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    planters.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, sidewalkY + 0.13, p.z);
    dummy.updateMatrix();
    soils.setMatrixAt(i, dummy.matrix);

    // Trunk seated flush in planter soil
    dummy.position.set(p.x, sidewalkY + 0.1, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.04, rotY, (rand() - 0.5) * 0.04);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    // Main foliage mass
    dummy.position.set(p.x, sidewalkY + 3.85 * scale, p.z);
    dummy.rotation.set(rand() * 0.3, rotY, rand() * 0.3);
    dummy.scale.set(scale, scale * (0.94 + rand() * 0.18), scale);
    dummy.updateMatrix();
    crownA.setMatrixAt(i, dummy.matrix);

    // Secondary lobe offset
    const angB = rotY + 1.1;
    dummy.position.set(
      p.x + Math.cos(angB) * 0.95 * scale,
      sidewalkY + 3.35 * scale,
      p.z + Math.sin(angB) * 0.95 * scale
    );
    dummy.rotation.set(rand() * 0.4, angB, rand() * 0.4);
    dummy.scale.setScalar(scale * (0.85 + rand() * 0.2));
    dummy.updateMatrix();
    crownB.setMatrixAt(i, dummy.matrix);

    // Tertiary upper lobe offset
    const angC = rotY + 3.9;
    dummy.position.set(
      p.x + Math.cos(angC) * 0.8 * scale,
      sidewalkY + 4.45 * scale,
      p.z + Math.sin(angC) * 0.8 * scale
    );
    dummy.rotation.set(rand() * 0.4, angC, rand() * 0.4);
    dummy.scale.setScalar(scale * (0.76 + rand() * 0.22));
    dummy.updateMatrix();
    crownC.setMatrixAt(i, dummy.matrix);

    // Subtle natural olive/emerald tint per instance
    baseColor.setHex(foliagePalette[i % foliagePalette.length]);
    baseColor.offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.05);
    crownA.setColorAt(i, baseColor);
    baseColor.offsetHSL(0.01, -0.02, 0.04);
    crownB.setColorAt(i, baseColor);
    baseColor.offsetHSL(-0.01, 0.02, 0.07);
    crownC.setColorAt(i, baseColor);
  }

  for (const inst of [planters, soils, trunks, crownA, crownB, crownC]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  return group;
}
