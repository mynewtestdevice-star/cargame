import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WORLD_PALETTE } from '../../config/appConfig';
import type { ProceduralTextureSet } from '../engine/textures';
import { ChunkManager } from './chunkManager';
import { buildDistrictBuildings } from './districtBuildings';
import { buildDistrictProps } from './districtProps';
import { buildOpenWorldRoadsAndTerrain } from './roadBuilder';
import { generateWorldContent, type WorldContentData } from './worldContent';

export interface UrbanEnvironment {
  root: THREE.Group;
  sky: Sky;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  sunDirection: THREE.Vector3;
  chunkManager: ChunkManager;
  content: WorldContentData;
  disposeExtras: () => void;
}

/**
 * Builds the massive seamless 6-district open world for Meridian Drive:
 * Downtown City, Westgate Residential, Meridian Park & Lake (with bridge),
 * Meridian Expressway (with elevated flyover, ramps & illuminated mountain tunnel),
 * Harbor Industrial, and Crestview Countryside surrounded by natural mountain ridges.
 */
export function buildUrbanEnvironment(
  scene: THREE.Scene,
  textures: ProceduralTextureSet
): UrbanEnvironment {
  const root = new THREE.Group();
  root.name = 'urban_environment';

  // Physical atmospheric scattering sky dome (scaled wide for the 1.2km valley)
  const sky = new Sky();
  sky.scale.setScalar(1800);
  const skyUniforms = sky.material.uniforms;
  skyUniforms['rayleigh'].value = 2.6;
  skyUniforms['mieCoefficient'].value = 0.008;
  skyUniforms['mieDirectionalG'].value = 0.78;

  const sunDirection = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 30);
  const theta = THREE.MathUtils.degToRad(132);
  sunDirection.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunDirection);
  scene.add(sky);

  // Horizon-matched atmospheric fog hiding distant chunk boundaries naturally
  scene.fog = new THREE.Fog(0xbfd0df, 115, 420);
  scene.background = new THREE.Color(0xb8cde0);

  // Balanced lighting rig (1 key shadow-casting sun + sky/ground hemi + cool rim fill)
  const hemiLight = new THREE.HemisphereLight(0x88bef0, 0x524c44, 0.78);
  hemiLight.position.set(0, 80, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(WORLD_PALETTE.sunColor, 2.25);
  sunLight.position.copy(sunDirection).multiplyScalar(95);
  sunLight.target.position.set(0, 0, -10);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 230;
  const shadowBounds = 62;
  sunLight.shadow.camera.left = -shadowBounds;
  sunLight.shadow.camera.right = shadowBounds;
  sunLight.shadow.camera.top = shadowBounds;
  sunLight.shadow.camera.bottom = -shadowBounds;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.radius = 3;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const fillLight = new THREE.DirectionalLight(0x9bc4ec, 0.52);
  fillLight.position.set(-40, 28, 50);
  scene.add(fillLight);

  // Generate deterministic district content once (shared with CollisionWorld & ChunkManager)
  const content = generateWorldContent();
  const chunkManager = new ChunkManager();

  // Build continuous roads, roundabouts, lakes, bridge, flyover, tunnel & terrain boundaries
  const roads = buildOpenWorldRoadsAndTerrain(textures, content.parkingLots);
  root.add(roads.group);

  // Build chunked district buildings and instanced props/foliage
  buildDistrictBuildings(content.buildings, textures, chunkManager);
  const propsBuilt = buildDistrictProps(content.trees, content.props, chunkManager);
  root.add(chunkManager.root);

  scene.add(root);

  return {
    root,
    sky,
    sunLight,
    hemiLight,
    fillLight,
    sunDirection,
    chunkManager,
    content,
    disposeExtras: () => {
      roads.dispose();
      propsBuilt.dispose();
    },
  };
}
