import * as THREE from 'three';
import { generateStreetlightPlacements, ROAD_CONFIG } from './roadLayout';

/**
 * Builds modern cantilevered urban LED streetlights, crosswalk beacons,
 * and subtle architectural bollards along the boulevard sidewalks.
 */
export function buildStreetProps(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'street_props';

  const placements = generateStreetlightPlacements();
  const sidewalkY = ROAD_CONFIG.sidewalkHeight;

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f36,
    roughness: 0.42,
    metalness: 0.78,
  });

  const fixtureMat = new THREE.MeshStandardMaterial({
    color: 0x20242a,
    roughness: 0.38,
    metalness: 0.82,
  });

  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffe4ad,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.0,
  });

  const baseGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.52, 10);
  const shaftGeo = new THREE.CylinderGeometry(0.068, 0.115, 7.6, 10);
  const armGeo = new THREE.BoxGeometry(2.15, 0.11, 0.12);
  const headGeo = new THREE.BoxGeometry(0.95, 0.12, 0.32);
  const lensGeo = new THREE.BoxGeometry(0.76, 0.03, 0.22);

  for (const p of placements) {
    const lamp = new THREE.Group();
    lamp.position.set(p.x, sidewalkY, p.z);
    // Point arm inward over the roadway
    const inwardDir = p.side === 1 ? -1 : 1;

    const base = new THREE.Mesh(baseGeo, poleMat);
    base.position.y = 0.26;
    base.castShadow = true;
    base.receiveShadow = true;
    lamp.add(base);

    const shaft = new THREE.Mesh(shaftGeo, poleMat);
    shaft.position.y = 4.05;
    shaft.castShadow = true;
    lamp.add(shaft);

    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(inwardDir * 1.02, 7.72, 0);
    arm.rotation.z = inwardDir * 0.06;
    arm.castShadow = true;
    lamp.add(arm);

    const head = new THREE.Mesh(headGeo, fixtureMat);
    head.position.set(inwardDir * 1.98, 7.78, 0);
    lamp.add(head);

    const lens = new THREE.Mesh(lensGeo, emitterMat);
    lens.position.set(inwardDir * 1.98, 7.71, 0);
    lamp.add(lens);

    group.add(lamp);
  }

  // Minimal modern pedestrian bollards protecting the intersection corners
  const bollardGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.88, 10);
  const bollardCapGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.06, 10);
  const bollardCapMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8ec,
    emissive: 0xffe0a3,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.2,
  });

  const cz = ROAD_CONFIG.crossStreetZ;
  const cornerZList = [
    cz + ROAD_CONFIG.crossStreetHalfWidth + 0.9,
    cz - ROAD_CONFIG.crossStreetHalfWidth - 0.9,
  ];

  for (const side of [-1, 1] as const) {
    for (const zPos of cornerZList) {
      for (let k = 0; k < 3; k++) {
        const bx = side * (ROAD_CONFIG.halfWidth + 0.95 + k * 1.85);
        const bollard = new THREE.Mesh(bollardGeo, poleMat);
        bollard.position.set(bx, sidewalkY + 0.44, zPos);
        bollard.castShadow = true;
        group.add(bollard);

        const cap = new THREE.Mesh(bollardCapGeo, bollardCapMat);
        cap.position.set(bx, sidewalkY + 0.8, zPos);
        group.add(cap);
      }
    }
  }

  return group;
}
