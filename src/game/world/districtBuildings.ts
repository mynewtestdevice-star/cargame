import * as THREE from 'three';
import type { ProceduralTextureSet } from '../engine/textures';
import type { ChunkManager } from './chunkManager';
import type { WorldBuilding } from './worldContent';

/**
 * Populates spatial world chunks with diverse architectural archetypes across
 * all 6 districts while reusing shared geometries and cached PBR materials.
 */
export function buildDistrictBuildings(
  buildings: readonly WorldBuilding[],
  textures: ProceduralTextureSet,
  chunkManager: ChunkManager
): void {
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const coneGeo = new THREE.ConeGeometry(0.76, 1, 4);
  coneGeo.rotateY(Math.PI * 0.25);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

  // Shared PBR material palette
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.72, metalness: 0.15 });
  const storefrontGlassMat = new THREE.MeshStandardMaterial({ color: 0x5c7c96, roughness: 0.12, metalness: 0.85 });
  const warmGlassMat = new THREE.MeshStandardMaterial({ color: 0x99b3c6, roughness: 0.18, metalness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x595e66, roughness: 0.5, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.9, metalness: 0.05 });
  const slateRoofMat = new THREE.MeshStandardMaterial({ color: 0x3d444d, roughness: 0.82, metalness: 0.08 });
  const terracottaRoofMat = new THREE.MeshStandardMaterial({ color: 0x8f5642, roughness: 0.88, metalness: 0.02 });
  const penthouseMat = new THREE.MeshStandardMaterial({ color: 0x868a8f, roughness: 0.78, metalness: 0.12 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: 0xbcb6ac, roughness: 0.86, metalness: 0.02 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5a3b, roughness: 0.86, metalness: 0.04 });
  const garageDoorMat = new THREE.MeshStandardMaterial({ color: 0xc8cdd2, roughness: 0.58, metalness: 0.25 });
  const rollUpMat = new THREE.MeshStandardMaterial({ color: 0x6e757d, roughness: 0.62, metalness: 0.45 });
  const awningMats = [
    new THREE.MeshStandardMaterial({ color: 0x9c3232, roughness: 0.7, metalness: 0.06 }),
    new THREE.MeshStandardMaterial({ color: 0x265985, roughness: 0.7, metalness: 0.06 }),
    new THREE.MeshStandardMaterial({ color: 0x2f684e, roughness: 0.7, metalness: 0.06 }),
  ];
  const gasBrandMat = new THREE.MeshStandardMaterial({ color: 0x1e5ea8, roughness: 0.36, metalness: 0.22 });
  const gasGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff1d6,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  // Cache facade materials keyed by (styleIndex, repX, repY) so we never clone hundreds of textures!
  const facadeMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getFacadeMat = (styleIndex: number, width: number, height: number): THREE.MeshStandardMaterial => {
    const si = Math.abs(styleIndex) % textures.facadeMaps.length;
    const repX = Math.max(1, Math.min(6, Math.round(width / 12)));
    const repY = Math.max(1, Math.min(8, Math.round(height / 18)));
    const key = `${si}_${repX}_${repY}`;
    let mat = facadeMatCache.get(key);
    if (!mat) {
      const map = textures.facadeMaps[si].clone();
      map.repeat.set(repX, repY);
      map.needsUpdate = true;
      const roughMap = textures.facadeRoughnessMaps[si].clone();
      roughMap.repeat.set(repX, repY);
      roughMap.needsUpdate = true;
      mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map,
        roughnessMap: roughMap,
        roughness: 1.0,
        metalness: si === 1 ? 0.35 : 0.12,
      });
      facadeMatCache.set(key, mat);
    }
    return mat;
  };

  // Cache tinted stucco/steel materials for houses, apartments, warehouses
  const solidMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getSolidMat = (hex: number, roughness = 0.82, metalness = 0.08): THREE.MeshStandardMaterial => {
    const key = `${hex}_${roughness}_${metalness}`;
    let mat = solidMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
      solidMatCache.set(key, mat);
    }
    return mat;
  };

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const chunk = chunkManager.getOrCreateChunk(b.x, b.z, b.isCore);
    const group = new THREE.Group();
    group.position.set(b.x, 0, b.z);
    group.rotation.y = b.rotationY;

    const cast = b.isCore && b.archetype !== 'tower' && b.archetype !== 'landmark';

    if (b.archetype === 'house') {
      const wallMat = getSolidMat(b.colorHex, 0.88, 0.02);
      const roof = b.styleIndex % 2 === 0 ? slateRoofMat : terracottaRoofMat;

      // Ground pad
      const pad = new THREE.Mesh(boxGeo, plazaMat);
      pad.scale.set(b.width + 1.8, 0.14, b.depth + 1.8);
      pad.position.y = 0.07;
      pad.receiveShadow = true;
      group.add(pad);

      // Main residential volume
      const body = new THREE.Mesh(boxGeo, wallMat);
      body.scale.set(b.width, b.height, b.depth);
      body.position.y = b.height * 0.5 + 0.12;
      body.receiveShadow = true;
      group.add(body);

      // Pitched architectural roof pyramid
      const roofH = 2.4;
      const cap = new THREE.Mesh(coneGeo, roof);
      cap.scale.set(b.width * 1.06, roofH, b.depth * 1.06);
      cap.position.y = b.height + roofH * 0.5 + 0.06;
      group.add(cap);

      // Garage door + front glazed windows
      const garage = new THREE.Mesh(boxGeo, garageDoorMat);
      garage.scale.set(b.width * 0.36, 2.5, 0.18);
      garage.position.set(-b.width * 0.22, 1.38, b.depth * 0.5 + 0.04);
      group.add(garage);

      const frontWin = new THREE.Mesh(boxGeo, warmGlassMat);
      frontWin.scale.set(b.width * 0.32, 1.5, 0.16);
      frontWin.position.set(b.width * 0.22, 2.3, b.depth * 0.5 + 0.04);
      group.add(frontWin);

      // Subtle front porch overhang
      const porch = new THREE.Mesh(boxGeo, trimMat);
      porch.scale.set(b.width * 0.42, 0.22, 1.6);
      porch.position.set(b.width * 0.22, 3.35, b.depth * 0.5 + 0.72);
      group.add(porch);

      chunk.root.add(group);
      continue;
    }

    if (b.archetype === 'apartment') {
      const facadeMat = getFacadeMat(b.styleIndex, b.width, b.height);
      const pad = new THREE.Mesh(boxGeo, plazaMat);
      pad.scale.set(b.width + 2.0, 0.16, b.depth + 2.0);
      pad.position.y = 0.08;
      pad.receiveShadow = true;
      group.add(pad);

      const shaft = new THREE.Mesh(boxGeo, [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat]);
      shaft.scale.set(b.width, b.height, b.depth);
      shaft.position.y = b.height * 0.5 + 0.14;
      shaft.receiveShadow = true;
      group.add(shaft);

      // Subtle balcony ribbon bands on mid-rise residential blocks
      const floors = Math.max(2, Math.floor(b.height / 4.2));
      for (let f = 1; f < floors; f++) {
        const band = new THREE.Mesh(boxGeo, trimMat);
        band.scale.set(b.width + 0.55, 0.28, b.depth + 0.55);
        band.position.y = f * 4.2 + 0.14;
        group.add(band);
      }

      const parapet = new THREE.Mesh(boxGeo, trimMat);
      parapet.scale.set(b.width + 0.4, 0.55, b.depth + 0.4);
      parapet.position.y = b.height + 0.35;
      group.add(parapet);

      chunk.root.add(group);
      continue;
    }

    if (b.archetype === 'shop' || b.archetype === 'restaurant') {
      const wallMat = getSolidMat(b.colorHex, 0.8, 0.06);
      const awningMat = awningMats[b.styleIndex % awningMats.length];

      const pad = new THREE.Mesh(boxGeo, plazaMat);
      pad.scale.set(b.width + 2.2, 0.16, b.depth + 2.2);
      pad.position.y = 0.08;
      pad.receiveShadow = true;
      group.add(pad);

      const body = new THREE.Mesh(boxGeo, wallMat);
      body.scale.set(b.width, b.height, b.depth);
      body.position.y = b.height * 0.5 + 0.14;
      body.receiveShadow = true;
      group.add(body);

      const glassBand = new THREE.Mesh(boxGeo, storefrontGlassMat);
      glassBand.scale.set(b.width * 0.84, 2.8, b.depth + 0.16);
      glassBand.position.y = 1.65;
      group.add(glassBand);

      const awning = new THREE.Mesh(boxGeo, awningMat);
      awning.scale.set(b.width * 0.9, 0.45, 1.8);
      awning.position.set(0, 3.35, b.depth * 0.5 + 0.82);
      awning.rotation.x = 0.18;
      group.add(awning);

      const trim = new THREE.Mesh(boxGeo, trimMat);
      trim.scale.set(b.width + 0.45, 0.5, b.depth + 0.45);
      trim.position.y = b.height + 0.35;
      group.add(trim);

      chunk.root.add(group);
      continue;
    }

    if (b.archetype === 'warehouse' || b.archetype === 'factory') {
      const steelMat = getSolidMat(b.colorHex, 0.56, 0.44);
      const pad = new THREE.Mesh(boxGeo, plazaMat);
      pad.scale.set(b.width + 3.0, 0.16, b.depth + 3.0);
      pad.position.y = 0.08;
      pad.receiveShadow = true;
      group.add(pad);

      const hall = new THREE.Mesh(boxGeo, steelMat);
      hall.scale.set(b.width, b.height, b.depth);
      hall.position.y = b.height * 0.5 + 0.14;
      hall.receiveShadow = true;
      group.add(hall);

      const roof = new THREE.Mesh(boxGeo, slateRoofMat);
      roof.scale.set(b.width + 0.6, 0.48, b.depth + 0.6);
      roof.position.y = b.height + 0.32;
      group.add(roof);

      // Roll-up loading bay doors along front face
      const bayCount = Math.max(2, Math.floor(b.width / 8));
      for (let k = 0; k < bayCount; k++) {
        const bx = -b.width * 0.35 + (k / Math.max(1, bayCount - 1)) * b.width * 0.7;
        const door = new THREE.Mesh(boxGeo, rollUpMat);
        door.scale.set(3.8, 4.1, 0.18);
        door.position.set(bx, 2.2, b.depth * 0.5 + 0.05);
        group.add(door);
      }

      if (b.archetype === 'factory') {
        // Twin industrial smokestacks + rooftop exhaust housing
        for (const sx of [-b.width * 0.25, -b.width * 0.08]) {
          const stack = new THREE.Mesh(cylGeo, trimMat);
          stack.scale.set(1.5, 9.5, 1.5);
          stack.position.set(sx, b.height + 4.9, -b.depth * 0.22);
          group.add(stack);
        }
      }

      chunk.root.add(group);
      continue;
    }

    if (b.archetype === 'gas_station') {
      const pad = new THREE.Mesh(boxGeo, plazaMat);
      pad.scale.set(b.width + 4, 0.14, b.depth + 4);
      pad.position.y = 0.07;
      pad.receiveShadow = true;
      group.add(pad);

      // Canopy roof on slender columns
      const canopy = new THREE.Mesh(boxGeo, gasBrandMat);
      canopy.scale.set(b.width * 0.88, 0.85, b.depth * 0.65);
      canopy.position.set(0, 5.2, 1.8);
      group.add(canopy);

      const glowTrim = new THREE.Mesh(boxGeo, gasGlowMat);
      glowTrim.scale.set(b.width * 0.89, 0.2, b.depth * 0.66);
      glowTrim.position.set(0, 4.78, 1.8);
      group.add(glowTrim);

      for (const px of [-b.width * 0.34, b.width * 0.34]) {
        const col = new THREE.Mesh(cylGeo, garageDoorMat);
        col.scale.set(0.45, 5.0, 0.45);
        col.position.set(px, 2.5, 1.8);
        group.add(col);
      }

      // Fuel pump islands
      for (const ix of [-3.2, 3.2]) {
        const pump = new THREE.Mesh(boxGeo, getSolidMat(0xcbd2da, 0.4, 0.3));
        pump.scale.set(1.1, 1.6, 0.7);
        pump.position.set(ix, 0.9, 1.8);
        group.add(pump);
      }

      // Convenience kiosk behind canopy
      const kiosk = new THREE.Mesh(boxGeo, getSolidMat(0xe6eaee, 0.78, 0.08));
      kiosk.scale.set(b.width * 0.78, 3.8, 4.8);
      kiosk.position.set(0, 1.98, -b.depth * 0.34);
      group.add(kiosk);

      chunk.root.add(group);
      continue;
    }

    if (b.archetype === 'gazebo') {
      const deck = new THREE.Mesh(cylGeo, woodMat);
      deck.scale.set(b.width, 0.42, b.depth);
      deck.position.y = 0.21;
      deck.receiveShadow = true;
      group.add(deck);

      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const post = new THREE.Mesh(cylGeo, getSolidMat(0xe8e2d8, 0.6, 0.1));
        post.scale.set(0.28, 3.8, 0.28);
        post.position.set(Math.cos(a) * b.width * 0.4, 2.2, Math.sin(a) * b.depth * 0.4);
        group.add(post);
      }

      const dome = new THREE.Mesh(new THREE.ConeGeometry(b.width * 0.56, 2.4, 6), slateRoofMat);
      dome.position.y = 5.2;
      group.add(dome);

      chunk.root.add(group);
      continue;
    }

    // --- Commercial / Downtown Archetypes: midrise, tower, landmark, hotel ---
    const towerMat = getFacadeMat(b.styleIndex, b.width, b.height);
    const plaza = new THREE.Mesh(boxGeo, plazaMat);
    plaza.scale.set(b.width + 2.4, 0.18, b.depth + 2.4);
    plaza.position.y = 0.09;
    plaza.receiveShadow = true;
    group.add(plaza);

    const podiumHeight = b.hasPodium ? 4.8 : 0;
    const towerW = b.hasPodium ? b.width * 0.9 : b.width;
    const towerD = b.hasPodium ? b.depth * 0.9 : b.depth;
    const mainH = Math.max(4, b.height - podiumHeight);

    if (b.hasPodium) {
      const podium = new THREE.Mesh(boxGeo, podiumMat);
      podium.scale.set(b.width, podiumHeight, b.depth);
      podium.position.y = podiumHeight * 0.5 + 0.16;
      podium.castShadow = cast;
      podium.receiveShadow = true;
      group.add(podium);

      const lobby = new THREE.Mesh(boxGeo, storefrontGlassMat);
      lobby.scale.set(b.width + 0.18, 3.1, b.depth + 0.18);
      lobby.position.y = 1.78;
      group.add(lobby);

      const canopy = new THREE.Mesh(boxGeo, trimMat);
      canopy.scale.set(b.width + 1.0, 0.36, b.depth + 1.0);
      canopy.position.y = podiumHeight + 0.12;
      group.add(canopy);
    }

    const shaft = new THREE.Mesh(boxGeo, [towerMat, towerMat, roofMat, roofMat, towerMat, towerMat]);
    shaft.scale.set(towerW, mainH, towerD);
    shaft.position.y = podiumHeight + mainH * 0.5 + 0.16;
    shaft.castShadow = cast;
    shaft.receiveShadow = true;
    group.add(shaft);

    const topY = podiumHeight + mainH + 0.16;
    const parapet = new THREE.Mesh(boxGeo, trimMat);
    parapet.scale.set(towerW + 0.55, 0.72, towerD + 0.55);
    parapet.position.y = topY + 0.25;
    group.add(parapet);

    if (b.archetype === 'hotel') {
      const hotelSign = new THREE.Mesh(boxGeo, gasBrandMat);
      hotelSign.scale.set(towerW * 0.48, 1.3, 0.35);
      hotelSign.position.set(0, podiumHeight + 1.4, b.depth * 0.5 + 0.25);
      group.add(hotelSign);
    }

    if (b.archetype === 'landmark' || b.archetype === 'tower') {
      const upperH = b.archetype === 'landmark' ? 16 : 6.5;
      const upper = new THREE.Mesh(boxGeo, towerMat);
      upper.scale.set(towerW * 0.64, upperH, towerD * 0.64);
      upper.position.y = topY + upperH * 0.5;
      group.add(upper);

      const crown = new THREE.Mesh(boxGeo, trimMat);
      crown.scale.set(towerW * 0.68, 0.65, towerD * 0.68);
      crown.position.y = topY + upperH + 0.25;
      group.add(crown);
    } else {
      const mech = new THREE.Mesh(boxGeo, penthouseMat);
      mech.scale.set(towerW * 0.42, 2.2, towerD * 0.42);
      mech.position.set(0.6, topY + 1.1, -0.4);
      group.add(mech);
    }

    chunk.root.add(group);
  }
}
