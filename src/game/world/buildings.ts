import * as THREE from 'three';
import type { ProceduralTextureSet } from '../engine/textures';
import { generateBuildingLots, type BuildingLot } from './roadLayout';

/**
 * Builds composite modern urban buildings with grounded podiums, main glass/masonry
 * curtain towers, cornice parapets, and rooftop mechanical penthouses.
 */
export function buildModernBuildings(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'urban_buildings';

  const lots = generateBuildingLots();

  const podiumMaterial = new THREE.MeshStandardMaterial({
    color: 0x3b4047,
    roughness: 0.72,
    metalness: 0.15,
  });

  const storefrontGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c96,
    roughness: 0.12,
    metalness: 0.85,
  });

  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x595e66,
    roughness: 0.5,
    metalness: 0.35,
  });

  const roofMaterial = new THREE.MeshStandardMaterial({
    color: 0x6f7378,
    roughness: 0.9,
    metalness: 0.05,
  });

  const penthouseMaterial = new THREE.MeshStandardMaterial({
    color: 0x868a8f,
    roughness: 0.78,
    metalness: 0.12,
  });

  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xbcb6ac,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Base facade materials per style
  const baseFacadeMaterials = textures.facadeMaps.map((map, idx) => {
    const roughMap = textures.facadeRoughnessMaps[idx];
    return { map, roughMap };
  });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  lots.forEach((lot: BuildingLot, i: number) => {
    const building = new THREE.Group();
    building.name = `building_${i}`;
    building.position.set(lot.x, 0, lot.z);
    building.rotation.y = lot.rotationY;

    const style = baseFacadeMaterials[lot.styleIndex % baseFacadeMaterials.length];
    const repX = Math.max(1, Math.round(lot.width / 12));
    const repY = Math.max(1, Math.round(lot.height / 18));

    const facadeMap = style.map.clone();
    facadeMap.repeat.set(repX, repY);
    facadeMap.needsUpdate = true;

    const roughMap = style.roughMap.clone();
    roughMap.repeat.set(repX, repY);
    roughMap.needsUpdate = true;

    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: facadeMap,
      roughnessMap: roughMap,
      roughness: 1.0,
      metalness: lot.styleIndex === 1 ? 0.35 : 0.12,
    });

    const cast = lot.tier !== 'tower';

    // Subtle paved plaza plinth seated flush on ground (eliminates floating corners)
    const plazaMesh = new THREE.Mesh(boxGeo, plazaMat);
    plazaMesh.scale.set(lot.width + 2.4, 0.18, lot.depth + 2.4);
    plazaMesh.position.y = 0.09;
    plazaMesh.receiveShadow = true;
    building.add(plazaMesh);

    const podiumHeight = lot.hasPodium ? 4.8 : 0;
    const towerWidth = lot.hasPodium ? lot.width * 0.9 : lot.width;
    const towerDepth = lot.hasPodium ? lot.depth * 0.9 : lot.depth;
    const mainHeight = lot.height - podiumHeight;

    if (lot.hasPodium) {
      // Ground-floor podium core
      const podium = new THREE.Mesh(boxGeo, podiumMaterial);
      podium.scale.set(lot.width, podiumHeight, lot.depth);
      podium.position.y = podiumHeight * 0.5 + 0.16;
      podium.castShadow = cast;
      podium.receiveShadow = true;
      building.add(podium);

      // Ground-floor glazed lobby band
      const lobbyGlass = new THREE.Mesh(boxGeo, storefrontGlassMat);
      lobbyGlass.scale.set(lot.width + 0.18, 3.1, lot.depth + 0.18);
      lobbyGlass.position.y = 1.78;
      building.add(lobbyGlass);

      // Podium canopy overhang
      const canopy = new THREE.Mesh(boxGeo, trimMaterial);
      canopy.scale.set(lot.width + 1.0, 0.36, lot.depth + 1.0);
      canopy.position.y = podiumHeight + 0.12;
      canopy.castShadow = cast;
      building.add(canopy);
    }

    // Main tower shaft
    const shaft = new THREE.Mesh(boxGeo, [
      towerMat,
      towerMat,
      roofMaterial,
      roofMaterial,
      towerMat,
      towerMat,
    ]);
    shaft.scale.set(towerWidth, mainHeight, towerDepth);
    shaft.position.y = podiumHeight + mainHeight * 0.5 + 0.16;
    shaft.castShadow = cast;
    shaft.receiveShadow = true;
    building.add(shaft);

    // Architectural roofline parapet cornice
    const topY = podiumHeight + mainHeight + 0.16;
    const parapet = new THREE.Mesh(boxGeo, trimMaterial);
    parapet.scale.set(towerWidth + 0.55, 0.72, towerDepth + 0.55);
    parapet.position.y = topY + 0.25;
    building.add(parapet);

    // Rooftop stepped setback / mechanical penthouse
    if (lot.tier === 'landmark' || lot.tier === 'tower') {
      const upperHeight = lot.tier === 'landmark' ? 16 : 6.5;
      const upper = new THREE.Mesh(boxGeo, towerMat);
      upper.scale.set(towerWidth * 0.64, upperHeight, towerDepth * 0.64);
      upper.position.y = topY + upperHeight * 0.5;
      building.add(upper);

      const crown = new THREE.Mesh(boxGeo, trimMaterial);
      crown.scale.set(towerWidth * 0.68, 0.65, towerDepth * 0.68);
      crown.position.y = topY + upperHeight + 0.25;
      building.add(crown);
    } else {
      const mech = new THREE.Mesh(boxGeo, penthouseMaterial);
      mech.scale.set(towerWidth * 0.42, 2.2, towerDepth * 0.42);
      mech.position.set(0.6, topY + 1.1, -0.4);
      building.add(mech);
    }

    group.add(building);
  });

  return group;
}
