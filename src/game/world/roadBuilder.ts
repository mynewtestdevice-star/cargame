import * as THREE from 'three';
import { WORLD_PALETTE } from '../../config/appConfig';
import type { ProceduralTextureSet } from '../engine/textures';
import { ROAD_CONFIG } from './roadLayout';
import type { ParkingLotDef } from './worldContent';
import {
  FLYOVER_DEF,
  ROAD_SEGMENTS,
  ROUNDABOUTS,
  TUNNEL_DEF,
  WATER_BODIES,
} from './worldNetwork';

function createHighwaySignTexture(top: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f5c3e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(top, 256, 58);
  ctx.fillStyle = '#d1fae5';
  ctx.font = '600 22px sans-serif';
  ctx.fillText(sub, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Renders the full open-world road network, roundabouts, parking lots, lakes,
 * lake bridge, elevated highway overpass with ramps, mountain ridge tunnel,
 * district terrain zones, and natural horizon mountain boundaries.
 */
export function buildOpenWorldRoadsAndTerrain(
  textures: ProceduralTextureSet,
  parkingLots: readonly ParkingLotDef[]
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = 'open_world_roads_terrain';
  const signTextures: THREE.Texture[] = [];

  // Shared PBR Materials
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughnessMap,
    bumpMap: textures.asphaltBumpMap,
    bumpScale: 0.016,
    roughness: 0.94,
    metalness: 0.04,
  });

  const flatAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x33373d,
    roughness: 0.92,
    metalness: 0.04,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xbab4aa,
    roughness: 0.88,
    metalness: 0.04,
  });

  const curbMat = new THREE.MeshStandardMaterial({
    color: WORLD_PALETTE.curbStone,
    roughness: 0.84,
    metalness: 0.04,
  });

  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sidewalkMap,
    bumpMap: textures.sidewalkBumpMap,
    bumpScale: 0.012,
    roughness: 0.88,
    metalness: 0.02,
  });

  const whiteLineMat = new THREE.MeshStandardMaterial({
    color: WORLD_PALETTE.laneWhite,
    roughness: 0.72,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const amberLineMat = new THREE.MeshStandardMaterial({
    color: WORLD_PALETTE.laneAmber,
    roughness: 0.68,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c6e91,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });

  const bankMat = new THREE.MeshStandardMaterial({ color: 0x9c927d, roughness: 0.94, metalness: 0.02 });
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x9ea2a6, roughness: 0.8, metalness: 0.1 });
  const guardrailMat = new THREE.MeshStandardMaterial({ color: 0x707780, roughness: 0.48, metalness: 0.7 });
  const tunnelWallMat = new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.9, metalness: 0.08 });
  const tunnelGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4ad });
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x4c6244, roughness: 0.96, metalness: 0.0 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x676b6e, roughness: 0.94, metalness: 0.04 });

  // --- 1. Base Continuous World Ground & District Color Zones ---
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ color: 0x4c5848, roughness: 0.96, metalness: 0.02 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = -0.1;
  baseGround.receiveShadow = true;
  group.add(baseGround);

  // Subtle terrain tint zones giving each district immediate visual character
  const zones: Array<{ x: number; z: number; w: number; d: number; color: number }> = [
    { x: 0, z: -60, w: 340, d: 440, color: 0x626769 }, // Downtown stone/concrete undertone
    { x: -340, z: -50, w: 330, d: 420, color: 0x4c6642 }, // Westgate lush green
    { x: 345, z: -55, w: 340, d: 420, color: 0x43693a }, // Meridian Park vibrant turf
    { x: -295, z: 300, w: 400, d: 310, color: 0x626564 }, // Harbor Industrial gravel/concrete
    { x: 230, z: 310, w: 580, d: 310, color: 0x4b6a3e }, // Crestview Countryside meadow
  ];
  for (const z of zones) {
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(z.w, z.d),
      new THREE.MeshStandardMaterial({ color: z.color, roughness: 0.96, metalness: 0.0 })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(z.x, -0.06, z.z);
    patch.receiveShadow = true;
    group.add(patch);
  }

  // --- 2. Ground-Level Road Segments, Markings, Curbs & Sidewalks ---
  const dummy = new THREE.Object3D();
  const dashMatrices: THREE.Matrix4[] = [];
  const swH = ROAD_CONFIG.sidewalkHeight;

  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const r = ROAD_SEGMENTS[i];
    if (r.kind === 'ramp' || r.kind === 'six_lane') continue; // Built below as 3D overpass structure

    const isX = r.axis === 'x';
    const wX = isX ? r.length : r.width;
    const wZ = isX ? r.width : r.length;

    // Slight layer ordering keeps overlapping intersections crisp without Z-fighting
    const yRoad = r.elevationY + (r.axis === 'x' ? 0.004 : 0.0) + (r.kind === 'bridge' ? 0.015 : 0);
    const roadMat = r.id === 'main_blvd_core' ? asphaltMat : flatAsphaltMat;

    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(wX, wZ), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(r.centerX, yRoad, r.centerZ);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    const markY = yRoad + 0.014;

    // Centerlines & shoulder lines
    if (r.hasDivider || r.width >= 12) {
      const len = r.length - 8;
      if (len > 4) {
        const lineGeo = new THREE.PlaneGeometry(isX ? len : 0.14, isX ? 0.14 : len);
        lineGeo.rotateX(-Math.PI / 2);

        for (const offset of [-0.16, 0.16]) {
          const line = new THREE.Mesh(lineGeo, amberLineMat);
          line.position.set(
            isX ? r.centerX : r.centerX + offset,
            markY,
            isX ? r.centerZ + offset : r.centerZ
          );
          group.add(line);
        }

        // Solid outer shoulder lines
        const shoulderOff = r.width * 0.5 - 0.55;
        for (const s of [-1, 1] as const) {
          const sh = new THREE.Mesh(lineGeo, whiteLineMat);
          sh.position.set(
            isX ? r.centerX : r.centerX + s * shoulderOff,
            markY,
            isX ? r.centerZ + s * shoulderOff : r.centerZ
          );
          group.add(sh);
        }
      }
    }

    // Highway concrete Jersey center divider (leaves clean gaps at intersecting N-S avenues)
    if (r.kind === 'highway' || r.kind === 'tunnel') {
      if (isX && r.kind === 'highway') {
        const gaps: Array<[number, number]> = [
          [-462, -448],
          [-168, -152],
          [152, 168],
          [448, 462],
        ];
        const segStart = r.centerX - r.length * 0.5;
        const segEnd = r.centerX + r.length * 0.5;
        let spans: Array<[number, number]> = [[segStart, segEnd]];
        for (const [g0, g1] of gaps) {
          const next: Array<[number, number]> = [];
          for (const [s0, s1] of spans) {
            if (g1 <= s0 || g0 >= s1) {
              next.push([s0, s1]);
            } else {
              if (s0 < g0) next.push([s0, g0]);
              if (g1 < s1) next.push([g1, s1]);
            }
          }
          spans = next;
        }
        for (const [s0, s1] of spans) {
          const spanLen = s1 - s0;
          if (spanLen < 2) continue;
          const div = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 0.9, 0.72), barrierMat);
          div.position.set((s0 + s1) * 0.5, 0.45, r.centerZ);
          div.receiveShadow = true;
          group.add(div);
        }
      } else {
        const divGeo = new THREE.BoxGeometry(isX ? r.length : 0.72, 0.9, isX ? 0.72 : r.length);
        const div = new THREE.Mesh(divGeo, barrierMat);
        div.position.set(r.centerX, 0.45, r.centerZ);
        div.receiveShadow = true;
        group.add(div);
      }
    }

    // Dashed lane separators collected for InstancedMesh
    if (r.width >= 10) {
      const step = 9.0;
      const start = -r.length * 0.5 + 8;
      const end = r.length * 0.5 - 8;
      const laneOffsets = r.width >= 20 ? [-7.0, -3.5, 3.5, 7.0] : r.width >= 14 ? [-3.8, 3.8] : [0];
      for (let t = start; t < end; t += step) {
        // Avoid painting dashes directly inside main downtown intersection
        const px = isX ? r.centerX + t : r.centerX;
        const pz = isX ? r.centerZ : r.centerZ + t;
        if (Math.abs(pz - -46) < 8 && Math.abs(px) < 10) continue;
        for (const lo of laneOffsets) {
          dummy.position.set(
            isX ? px : px + lo,
            markY,
            isX ? pz + lo : pz
          );
          dummy.rotation.set(0, isX ? Math.PI * 0.5 : 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dashMatrices.push(dummy.matrix.clone());
        }
      }
    }

    // Urban sidewalks & granite curbs (kept strictly off bridge/tunnel/crossings)
    if (r.hasSidewalks && r.kind !== 'bridge' && r.axis === 'z' && r.id === 'main_blvd_core') {
      const swW = ROAD_CONFIG.sidewalkWidth;
      const blocks = [
        { zStart: -170, zEnd: -54 },
        { zStart: -38, zEnd: 110 },
        { zStart: 129, zEnd: 188 },
      ];
      for (const blk of blocks) {
        const len = blk.zEnd - blk.zStart;
        const midZ = (blk.zStart + blk.zEnd) * 0.5;
        for (const side of [-1, 1] as const) {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(swW, swH, len), sidewalkMat);
          sw.position.set(side * (r.width * 0.5 + swW * 0.5), swH * 0.5, midZ);
          sw.receiveShadow = true;
          group.add(sw);

          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, swH + 0.02, len), curbMat);
          curb.position.set(side * (r.width * 0.5 + 0.14), (swH + 0.02) * 0.5, midZ);
          curb.receiveShadow = true;
          group.add(curb);
        }
      }
    } else if (r.kind === 'bridge') {
      // Meridian Lake Bridge: solid concrete deck flank, stone piers, low railings
      const bridgeLen = r.length;
      const bridgeHalfW = r.width * 0.5;
      for (const side of [-1, 1] as const) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 1.05, 0.55), curbMat);
        wall.position.set(r.centerX, 0.52, r.centerZ + side * (bridgeHalfW + 0.28));
        wall.receiveShadow = true;
        group.add(wall);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.12, 0.2), guardrailMat);
        rail.position.set(r.centerX, 1.15, r.centerZ + side * (bridgeHalfW + 0.28));
        group.add(rail);
      }
      // Stone deck piers dipping into Meridian Lake
      for (const px of [288, 320, 352]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, r.width + 1.4), concreteMat);
        pier.position.set(px, -1.1, r.centerZ);
        group.add(pier);
      }
    }
  }

  // Emit all dashed road lane markings in ONE single InstancedMesh draw call!
  if (dashMatrices.length > 0) {
    const dashGeo = new THREE.PlaneGeometry(0.15, 3.4);
    dashGeo.rotateX(-Math.PI / 2);
    const dashInst = new THREE.InstancedMesh(dashGeo, whiteLineMat, dashMatrices.length);
    for (let i = 0; i < dashMatrices.length; i++) {
      dashInst.setMatrixAt(i, dashMatrices[i]);
    }
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    group.add(dashInst);
  }

  // Clean intersection clearing pads + crosswalk stripes at main Downtown intersections
  const zebraGeo = new THREE.PlaneGeometry(0.55, 2.8);
  zebraGeo.rotateX(-Math.PI / 2);
  const zebraCrossZ = [-46, -180, 120];
  const intersectionPadMat = new THREE.MeshStandardMaterial({
    color: 0x4a4f56,
    roughness: 0.93,
    metalness: 0.04,
  });
  for (const cz of zebraCrossZ) {
    const boxW = ROAD_CONFIG.width + 0.6;
    const boxD = cz === -46 ? 13.0 : 15.0;
    const clearPad = new THREE.Mesh(new THREE.PlaneGeometry(boxW, boxD), intersectionPadMat);
    clearPad.rotation.x = -Math.PI / 2;
    clearPad.position.set(0, 0.022, cz);
    clearPad.receiveShadow = true;
    group.add(clearPad);

    const zEdge = cz === -46 ? 8.2 : 9.2;
    for (const zOff of [zEdge, -zEdge]) {
      for (let x = -6.6; x <= 6.6; x += 1.4) {
        const bar = new THREE.Mesh(zebraGeo, whiteLineMat);
        bar.position.set(x, 0.03, cz + zOff);
        group.add(bar);
      }
    }
  }

  // Sidewalks & granite curbs along primary Downtown cross street (z = -46)
  const crossSwW = 4.2;
  for (const sideX of [-1, 1] as const) {
    const segLen = 140;
    const midX = sideX * (ROAD_CONFIG.halfWidth + ROAD_CONFIG.sidewalkWidth + segLen * 0.5);
    for (const sideZ of [-1, 1] as const) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(segLen, swH, crossSwW), sidewalkMat);
      sw.position.set(midX, swH * 0.5, -46 + sideZ * (6 + crossSwW * 0.5));
      sw.receiveShadow = true;
      group.add(sw);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, swH + 0.02, 0.28), curbMat);
      curb.position.set(midX, (swH + 0.02) * 0.5, -46 + sideZ * 6.14);
      curb.receiveShadow = true;
      group.add(curb);
    }
  }

  // --- 3. Both Roundabouts (Asphalt Ring + Landscaped Monument Island) ---
  for (const rb of ROUNDABOUTS) {
    const ringGeo = new THREE.RingGeometry(rb.innerRadius - 0.5, rb.outerRadius, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, flatAsphaltMat);
    ring.position.set(rb.x, 0.008, rb.z);
    ring.receiveShadow = true;
    group.add(ring);

    // Outer dashed white circle marking
    const edgeRing = new THREE.Mesh(
      new THREE.RingGeometry(rb.outerRadius - 0.45, rb.outerRadius - 0.12, 48),
      whiteLineMat
    );
    edgeRing.rotation.x = -Math.PI / 2;
    edgeRing.position.set(rb.x, 0.018, rb.z);
    group.add(edgeRing);

    // Raised granite center curb + grass island
    const islandCurb = new THREE.Mesh(
      new THREE.CylinderGeometry(rb.innerRadius, rb.innerRadius + 0.3, 0.38, 36),
      curbMat
    );
    islandCurb.position.set(rb.x, 0.19, rb.z);
    islandCurb.receiveShadow = true;
    group.add(islandCurb);

    const islandLawn = new THREE.Mesh(
      new THREE.CylinderGeometry(rb.innerRadius - 0.45, rb.innerRadius - 0.45, 0.42, 36),
      new THREE.MeshStandardMaterial({ color: 0x456e3d, roughness: 0.96 })
    );
    islandLawn.position.set(rb.x, 0.21, rb.z);
    islandLawn.receiveShadow = true;
    group.add(islandLawn);
  }

  // --- 4. Scenic Water Bodies (Park Lake & Countryside Pond) ---
  for (const wb of WATER_BODIES) {
    const bank = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.4, 36), bankMat);
    bank.scale.set(wb.radiusX + 4.5, 1, wb.radiusZ + 4.5);
    bank.position.set(wb.x, -0.25, wb.z);
    bank.receiveShadow = true;
    group.add(bank);

    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.scale.set(wb.radiusX, wb.radiusZ, 1);
    water.position.set(wb.x, wb.surfaceY, wb.z);
    water.receiveShadow = true;
    group.add(water);
  }

  // --- 5. Elevated Six-Lane Highway Flyover & Smooth Approach Ramps (z = -360) ---
  const fy = FLYOVER_DEF.elevationY;
  const fz = FLYOVER_DEF.zCenter;
  const fw = FLYOVER_DEF.halfWidth * 2;
  const deckLen = FLYOVER_DEF.deckEndX - FLYOVER_DEF.deckStartX;
  const deckThickness = 0.88;

  // Flat main overpass deck spanning over Meridian Blvd
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(deckLen, deckThickness, fw), flatAsphaltMat);
  deckMesh.position.set(0, fy - deckThickness * 0.5, fz);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Side concrete parapets + central Jersey barrier on overpass
  for (const s of [-1, 1] as const) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.95, 0.55), barrierMat);
    parapet.position.set(0, fy + 0.47, fz + s * (FLYOVER_DEF.halfWidth - 0.25));
    group.add(parapet);
  }
  const centerDiv = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 0.9, 0.65), barrierMat);
  centerDiv.position.set(0, fy + 0.45, fz);
  group.add(centerDiv);

  // Support piers strictly OUTSIDE the Meridian Blvd lanes (clear headroom underneath!)
  for (const px of [-66, -40, -18, 18, 40, 66]) {
    for (const pzOff of [-6.8, 6.8]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, fy - 0.5, 12), concreteMat);
      pier.position.set(px, (fy - 0.5) * 0.5, fz + pzOff);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    }
  }

  // Smooth sloped West & East approach ramps (0 <-> 5.4m over 80m)
  const buildRamp = (xStart: number, xEnd: number, yStart: number, yEnd: number) => {
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const midX = (xStart + xEnd) * 0.5;
    const midY = (yStart + yEnd) * 0.5;

    const rGroup = new THREE.Group();
    rGroup.position.set(midX, midY, fz);
    rGroup.rotation.z = angle;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, fw), flatAsphaltMat);
    slab.position.y = -0.36;
    slab.receiveShadow = true;
    rGroup.add(slab);

    for (const s of [-1, 1] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.88, 0.5), barrierMat);
      wall.position.set(0, 0.42, s * (FLYOVER_DEF.halfWidth - 0.25));
      rGroup.add(wall);
    }
    const midDiv = new THREE.Mesh(new THREE.BoxGeometry(len, 0.82, 0.6), barrierMat);
    midDiv.position.y = 0.4;
    rGroup.add(midDiv);
    group.add(rGroup);

    // Solid side fill wedge underneath ramp so ramp never floats!
    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(Math.abs(dx) * 0.52, fy * 0.48, fw - 0.5),
      concreteMat
    );
    fill.position.set(yEnd > yStart ? xEnd - Math.abs(dx) * 0.26 : xStart + Math.abs(dx) * 0.26, fy * 0.24, fz);
    group.add(fill);
  };
  buildRamp(FLYOVER_DEF.rampWestStartX, FLYOVER_DEF.deckStartX, 0, fy);
  buildRamp(FLYOVER_DEF.deckEndX, FLYOVER_DEF.rampEastEndX, fy, 0);

  // Overhead green Highway Gantry Sign welcoming drivers approaching North Expressway
  const gantryTex = createHighwaySignTexture('MERIDIAN EXPRESSWAY', 'WESTGATE ◀   ·   TUNNEL & PARK ▶');
  signTextures.push(gantryTex);
  const gantryMat = new THREE.MeshBasicMaterial({ map: gantryTex });
  for (const gx of [-152, 152]) {
    const gGroup = new THREE.Group();
    gGroup.position.set(gx, 0, fz);
    for (const sz of [-12.2, 12.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 9.2, 8), guardrailMat);
      leg.position.set(0, 4.6, sz);
      gGroup.add(leg);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 25.0), guardrailMat);
    beam.position.set(0, 8.8, 0);
    gGroup.add(beam);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 11.4), gantryMat);
    panel.position.set(0, 8.4, 0);
    gGroup.add(panel);
    group.add(gGroup);
  }

  // --- 6. Illuminated North Ridge Mountain Tunnel (z = -360, x = 185..305) ---
  const tLen = TUNNEL_DEF.xMax - TUNNEL_DEF.xMin;
  const tMidX = (TUNNEL_DEF.xMin + TUNNEL_DEF.xMax) * 0.5;
  const tH = TUNNEL_DEF.interiorHeight;
  const tHW = TUNNEL_DEF.halfWidth;

  // Massive sculpted forested mountain mound arching cleanly over the tunnel
  const ridgeMound = new THREE.Mesh(
    new THREE.SphereGeometry(68, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mountainMat
  );
  ridgeMound.scale.set(1.12, 0.42, 0.64);
  ridgeMound.position.set(tMidX, tH + 0.5, TUNNEL_DEF.zCenter);
  group.add(ridgeMound);

  // Side tunnel rock buttresses flanking the concrete walls
  for (const s of [-1, 1] as const) {
    const flank = new THREE.Mesh(new THREE.BoxGeometry(tLen + 4, tH + 2.5, 16), rockMat);
    flank.position.set(tMidX, (tH + 2.5) * 0.5, TUNNEL_DEF.zCenter + s * (tHW + 8.6));
    group.add(flank);

    // Concrete interior tunnel liner wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(tLen, tH, 1.4), tunnelWallMat);
    wall.position.set(tMidX, tH * 0.5, TUNNEL_DEF.zCenter + s * (tHW + 0.7));
    group.add(wall);
  }

  // Interior ceiling slab + portal framing lintels
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(tLen + 2, 1.8, tHW * 2 + 3.0), tunnelWallMat);
  ceiling.position.set(tMidX, tH + 0.9, TUNNEL_DEF.zCenter);
  group.add(ceiling);

  for (const px of [TUNNEL_DEF.xMin, TUNNEL_DEF.xMax]) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, tHW * 2 + 3.8), concreteMat);
    lintel.position.set(px, tH + 0.6, TUNNEL_DEF.zCenter);
    group.add(lintel);
  }

  // Warm illuminated ceiling light strips guiding drivers cleanly through the tunnel
  const stripGeo = new THREE.BoxGeometry(5.5, 0.14, 0.5);
  for (let lx = TUNNEL_DEF.xMin + 10; lx <= TUNNEL_DEF.xMax - 10; lx += 16) {
    for (const lzOff of [-5.2, 5.2]) {
      const strip = new THREE.Mesh(stripGeo, tunnelGlowMat);
      strip.position.set(lx, tH - 0.1, TUNNEL_DEF.zCenter + lzOff);
      group.add(strip);
    }
  }

  // --- 7. Industrial & District Parking Lots with Painted Stall Lines ---
  for (const lot of parkingLots) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(lot.width, lot.depth), flatAsphaltMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(lot.x, 0.005, lot.z);
    pad.receiveShadow = true;
    group.add(pad);

    const stallGeo = new THREE.PlaneGeometry(0.14, 4.8);
    stallGeo.rotateX(-Math.PI / 2);
    for (let sx = -lot.width * 0.4; sx <= lot.width * 0.4; sx += 3.2) {
      const stripe = new THREE.Mesh(stallGeo, whiteLineMat);
      stripe.position.set(lot.x + sx, 0.015, lot.z - lot.depth * 0.28);
      group.add(stripe);
      const stripeB = new THREE.Mesh(stallGeo, whiteLineMat);
      stripeB.position.set(lot.x + sx, 0.015, lot.z + lot.depth * 0.28);
      group.add(stripeB);
    }
  }

  // --- 8. Sculpted Faceted Mountain Ridge Boundaries (natural scenic horizon) ---
  const peakGeo = new THREE.ConeGeometry(135, 115, 7);
  const ridgeFarMat = new THREE.MeshStandardMaterial({
    color: 0x7c8f8a,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const ridgeNearMat = new THREE.MeshStandardMaterial({
    color: 0x566c55,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const isNorthCorridor = Math.abs(Math.cos(angle)) < 0.18 && Math.sin(angle) < 0;
    const dist = 640 + (i % 3) * 55;
    const heightScale = isNorthCorridor ? 0.34 + (i % 2) * 0.1 : 0.62 + (i % 4) * 0.22;
    const radiusScale = 1.15 + (i % 3) * 0.3;
    const peak = new THREE.Mesh(peakGeo, i % 2 === 0 ? ridgeFarMat : ridgeNearMat);
    peak.position.set(Math.cos(angle) * dist, 52 * heightScale - 12, Math.sin(angle) * dist);
    peak.scale.set(radiusScale, heightScale, radiusScale * 0.9);
    peak.rotation.y = angle + (i % 5) * 0.4;
    group.add(peak);
  }

  return {
    group,
    dispose: () => {
      for (const t of signTextures) t.dispose();
    },
  };
}
