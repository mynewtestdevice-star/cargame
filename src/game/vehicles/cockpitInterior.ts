import * as THREE from 'three';
import type { VehiclePhysicsState } from './vehiclePhysics';

export interface CockpitInteriorRig {
  group: THREE.Group;
  steeringWheel: THREE.Group;
  update: (state: VehiclePhysicsState, headlightsOn: boolean, active: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the optimized first-person cockpit interior for Meridian GT:
 * sculpted sapphire hood visible ahead, matte leather dashboard, properly raked
 * A-pillars framing the windshield, headliner, rearview mirror, angled center
 * infotainment screen, unoccluded live digital gauge cluster, and a rotating
 * 3-spoke sport steering wheel with crimson 12-o'clock stripe.
 */
export function buildCockpitInterior(
  paintMat: THREE.MeshPhysicalMaterial,
  chromeMat: THREE.MeshStandardMaterial,
  carbonMat: THREE.MeshStandardMaterial,
  matteBlackMat: THREE.MeshStandardMaterial
): CockpitInteriorRig {
  const group = new THREE.Group();
  group.name = 'cockpit_interior';
  group.visible = false;

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d22,
    roughness: 0.78,
    metalness: 0.06,
  });

  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x14161a,
    roughness: 0.92,
    metalness: 0.02,
  });

  const stitchMat = new THREE.MeshStandardMaterial({
    color: 0x3b82c4,
    roughness: 0.55,
    metalness: 0.1,
  });

  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xd92638,
    roughness: 0.38,
    metalness: 0.1,
  });

  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.05,
    metalness: 0.0,
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7288,
    roughness: 0.12,
    metalness: 0.88,
  });

  // --- 1. Sculpted Exterior Hood & Fender Shoulders Visible Through Windshield ---
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-2.22, 0.58);
  hoodShape.bezierCurveTo(-1.86, 0.74, -1.25, 0.845, -0.68, 0.865);
  hoodShape.lineTo(-0.68, 0.66);
  hoodShape.lineTo(-2.22, 0.44);
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 1.68,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.025,
    bevelSegments: 4,
    curveSegments: 24,
  });
  hoodGeo.translate(0, 0, -0.84);
  hoodGeo.rotateY(-Math.PI / 2);
  hoodGeo.computeVertexNormals();

  const hoodMesh = new THREE.Mesh(hoodGeo, paintMat);
  hoodMesh.receiveShadow = true;
  group.add(hoodMesh);

  // Flush sculpted hood character creases sloping downward toward front nose
  const ridgeGeo = new THREE.BoxGeometry(0.06, 0.014, 1.08);
  for (const side of [-1, 1] as const) {
    const ridge = new THREE.Mesh(ridgeGeo, paintMat);
    ridge.position.set(side * 0.54, 0.822, -1.34);
    ridge.rotation.x = -0.145; // Slopes DOWN toward -Z front nose
    group.add(ridge);
  }

  // Windshield wiper blades tucked low at base of windshield
  for (const wx of [-0.26, 0.24]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.012, 0.018), matteBlackMat);
    wiper.position.set(wx, 0.875, -0.71);
    wiper.rotation.y = 0.05;
    group.add(wiper);
  }

  // --- 2. Dashboard, Cowl, Center Console & Door Cards ---
  // Front driver-facing surface sits cleanly at z = -0.36
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.22, 0.4), leatherMat);
  dashBase.position.set(0, 0.72, -0.56);
  group.add(dashBase);

  const dashTopPad = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.032, 0.4), alcantaraMat);
  dashTopPad.position.set(0, 0.836, -0.56);
  group.add(dashTopPad);

  // Blue Meridian accent trim strip spanning cleanly across the dashboard fascia
  const dashAccent = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.009, 0.014), stitchMat);
  dashAccent.position.set(0, 0.79, -0.354);
  group.add(dashAccent);

  // Lower footwell & center console tunnel
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 1.15), alcantaraMat);
  floorPan.position.set(0, 0.48, -0.15);
  group.add(floorPan);

  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.88), leatherMat);
  centerConsole.position.set(0, 0.6, -0.02);
  group.add(centerConsole);

  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.018, 0.56), carbonMat);
  consoleTop.position.set(0, 0.735, -0.04);
  group.add(consoleTop);

  // Gear selector toggle stub
  const shifter = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.06, 0.06), chromeMat);
  shifter.position.set(0, 0.77, -0.1);
  shifter.rotation.x = -0.2;
  group.add(shifter);

  // Side door cards & armrests framing peripheral vision
  const doorCardGeo = new THREE.BoxGeometry(0.09, 0.44, 1.05);
  const doorSillGeo = new THREE.BoxGeometry(0.11, 0.052, 1.06);
  for (const side of [-1, 1] as const) {
    const card = new THREE.Mesh(doorCardGeo, leatherMat);
    card.position.set(side * 0.71, 0.68, -0.18);
    group.add(card);

    const sill = new THREE.Mesh(doorSillGeo, alcantaraMat);
    sill.position.set(side * 0.7, 0.855, -0.18);
    group.add(sill);

    // Side air vents seated flush in front of dashBase (z = -0.354)
    const ventRing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.044, 0.016), chromeMat);
    ventRing.position.set(side * 0.58, 0.785, -0.352);
    group.add(ventRing);
    const ventInner = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.028, 0.018), matteBlackMat);
    ventInner.position.set(side * 0.58, 0.785, -0.348);
    group.add(ventInner);
  }

  // --- 3. Driver Digital Instrument Cluster (Unoccluded Live CanvasTexture) ---
  const binnacleBack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.115, 0.12), alcantaraMat);
  binnacleBack.position.set(-0.34, 0.892, -0.42);
  group.add(binnacleBack);

  const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.022, 0.15), alcantaraMat);
  binnacleHood.position.set(-0.34, 0.952, -0.415);
  binnacleHood.rotation.x = 0.05;
  group.add(binnacleHood);

  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 256;
  clusterCanvas.height = 96;
  const clusterCtx = clusterCanvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;

  const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex });
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.315, 0.1), clusterMat);
  // Seated clearly proud of binnacleBack (-0.42 + 0.06 = -0.36) and dashBase (-0.36)
  clusterScreen.position.set(-0.34, 0.895, -0.352);
  clusterScreen.rotation.x = -0.06;
  group.add(clusterScreen);

  // --- 4. Center Infotainment Display (Clean Minimalist Route Map, Angled to Driver) ---
  const navCanvas = document.createElement('canvas');
  navCanvas.width = 256;
  navCanvas.height = 128;
  const nctx = navCanvas.getContext('2d')!;
  nctx.fillStyle = '#0c121a';
  nctx.fillRect(0, 0, 256, 128);
  nctx.strokeStyle = '#1e2c3d';
  nctx.lineWidth = 2;
  for (let gx = 24; gx < 256; gx += 42) {
    nctx.beginPath();
    nctx.moveTo(gx, 0);
    nctx.lineTo(gx, 128);
    nctx.stroke();
  }
  for (let gy = 20; gy < 128; gy += 34) {
    nctx.beginPath();
    nctx.moveTo(0, gy);
    nctx.lineTo(256, gy);
    nctx.stroke();
  }
  nctx.strokeStyle = '#3b82c4';
  nctx.lineWidth = 6;
  nctx.beginPath();
  nctx.moveTo(128, 128);
  nctx.lineTo(128, 14);
  nctx.stroke();
  nctx.fillStyle = '#60a5fa';
  nctx.beginPath();
  nctx.moveTo(128, 86);
  nctx.lineTo(121, 102);
  nctx.lineTo(135, 102);
  nctx.closePath();
  nctx.fill();
  nctx.fillStyle = '#a3b8d0';
  nctx.font = '600 12px sans-serif';
  nctx.fillText('MERIDIAN BLVD', 14, 22);
  const navTex = new THREE.CanvasTexture(navCanvas);
  navTex.colorSpace = THREE.SRGBColorSpace;

  const navGroup = new THREE.Group();
  navGroup.position.set(0.055, 0.895, -0.355);
  navGroup.rotation.y = -0.15;
  navGroup.rotation.x = -0.08;
  group.add(navGroup);

  const navBezel = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.132, 0.022), matteBlackMat);
  navGroup.add(navBezel);

  const navScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.254, 0.112),
    new THREE.MeshBasicMaterial({ map: navTex })
  );
  navScreen.position.z = 0.0125;
  navGroup.add(navScreen);

  // --- 5. Rotating 3-Spoke Sport Steering Wheel ---
  const columnMount = new THREE.Group();
  columnMount.position.set(-0.34, 0.802, -0.18);
  columnMount.rotation.x = -0.22; // Tilted slightly toward driver
  group.add(columnMount);

  const columnShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.04, 0.22, 16),
    matteBlackMat
  );
  columnShaft.rotation.x = Math.PI / 2;
  columnShaft.position.z = -0.11;
  columnMount.add(columnShaft);

  // Fixed steering column stalks behind wheel
  const stalkGeo = new THREE.BoxGeometry(0.085, 0.013, 0.013);
  for (const side of [-1, 1] as const) {
    const stalk = new THREE.Mesh(stalkGeo, matteBlackMat);
    stalk.position.set(side * 0.072, 0.012, -0.035);
    stalk.rotation.z = side * 0.16;
    columnMount.add(stalk);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'cockpit_steering_wheel';
  columnMount.add(steeringWheel);

  const wheelRadius = 0.125;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius, 0.0145, 14, 42),
    leatherMat
  );
  steeringWheel.add(rim);

  // Refined crimson 12-o'clock motorsport centering stripe
  const centerStripe = new THREE.Mesh(
    new THREE.TorusGeometry(wheelRadius, 0.0156, 12, 8, 0.14),
    crimsonMat
  );
  centerStripe.rotation.z = Math.PI * 0.5 - 0.07;
  steeringWheel.add(centerStripe);

  // Brushed alloy 3-spoke core (left, right, bottom)
  const sideSpokeGeo = new THREE.BoxGeometry(0.1, 0.022, 0.015);
  for (const side of [-1, 1] as const) {
    const spoke = new THREE.Mesh(sideSpokeGeo, chromeMat);
    spoke.position.set(side * 0.065, -0.01, -0.004);
    spoke.rotation.z = side * -0.1;
    steeringWheel.add(spoke);
  }
  const bottomSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.098, 0.015), chromeMat);
  bottomSpoke.position.set(0, -0.07, -0.004);
  steeringWheel.add(bottomSpoke);

  // Central airbag hub + Meridian emblem badge
  const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.03, 24), alcantaraMat);
  hubBoss.rotation.x = Math.PI / 2;
  steeringWheel.add(hubBoss);

  const hubEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.008, 0.006), chromeMat);
  hubEmblem.position.set(0, 0.002, 0.017);
  steeringWheel.add(hubEmblem);

  // --- 6. Properly Raked A-Pillars, Roof Header, Headliner, Rearview Mirror & Windshield ---
  // Spans cleanly from dash corner (±0.68, 0.84, -0.72) UP and BACK to header (±0.62, 1.28, -0.02)
  const rakeAngleX = Math.atan2(0.7, 0.44); // +1.009 rad tilts +Y backward toward +Z!
  const pillarLength = Math.hypot(0.7, 0.44) + 0.04;
  const pillarGeo = new THREE.BoxGeometry(0.054, pillarLength, 0.062);

  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(pillarGeo, alcantaraMat);
    pillar.position.set(side * 0.65, 1.06, -0.37);
    pillar.rotation.order = 'ZYX';
    pillar.rotation.x = rakeAngleX;
    pillar.rotation.z = side * 0.072; // Lean subtly inward toward roof header
    group.add(pillar);
  }

  // Roof header beam capping the top of both A-pillars
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.068, 0.16), alcantaraMat);
  roofHeader.position.set(0, 1.29, -0.01);
  group.add(roofHeader);

  // Subtle headliner ceiling panel overhead
  const headliner = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.98), alcantaraMat);
  headliner.rotation.x = Math.PI / 2;
  headliner.position.set(0, 1.3, 0.44);
  group.add(headliner);

  // Rearview mirror centered on windshield header
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.065, 8), matteBlackMat);
  mirrorStem.position.set(0, 1.245, -0.06);
  mirrorStem.rotation.x = 0.25;
  group.add(mirrorStem);

  const mirrorBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.02), matteBlackMat);
  mirrorBody.position.set(0, 1.215, -0.048);
  group.add(mirrorBody);

  const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.165, 0.032), mirrorGlassMat);
  mirrorFace.position.set(0, 1.215, -0.036);
  group.add(mirrorFace);

  // Ultra-clear subtle tinted windshield glass matching exact A-pillar slope
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.32, pillarLength - 0.04), windshieldMat);
  windshield.position.set(0, 1.06, -0.37);
  windshield.rotation.x = rakeAngleX;
  group.add(windshield);

  // Live digital gauge renderer (throttled & only runs when Cockpit mode is active)
  let lastDrawTime = 0;
  let lastClusterKey = '';

  const drawCluster = (
    speedKmh: number,
    rpm: number,
    gear: string,
    forwardGearIndex: number,
    headlightsOn: boolean
  ) => {
    const rpmRatio = Math.max(0, Math.min(1, rpm / 7600));
    const gearText = gear === 'D' ? `D${forwardGearIndex}` : gear;

    clusterCtx.fillStyle = '#070b11';
    clusterCtx.fillRect(0, 0, 256, 96);

    // Sleek RPM bar across top
    const barX = 20;
    const barY = 12;
    const barW = 216;
    const barH = 12;
    clusterCtx.fillStyle = '#182230';
    clusterCtx.fillRect(barX, barY, barW, barH);
    const fillW = Math.round(barW * rpmRatio);
    clusterCtx.fillStyle = rpmRatio > 0.85 ? '#ef4444' : '#3b82c4';
    clusterCtx.fillRect(barX, barY, fillW, barH);

    // Crisp digital speed readout positioned cleanly above steering wheel top stripe
    clusterCtx.fillStyle = '#f8fafc';
    clusterCtx.font = '700 38px sans-serif';
    clusterCtx.textAlign = 'center';
    clusterCtx.fillText(String(speedKmh), 124, 58);

    clusterCtx.fillStyle = '#94a3b8';
    clusterCtx.font = '600 11px sans-serif';
    clusterCtx.fillText('KM/H', 124, 72);

    // Active gear indicator on right
    clusterCtx.fillStyle =
      gear === 'R' ? '#f59e0b' : gear === 'D' ? '#60a5fa' : '#e2e8f0';
    clusterCtx.font = '700 28px sans-serif';
    clusterCtx.textAlign = 'right';
    clusterCtx.fillText(gearText, 234, 68);

    // Headlight indicator dot on left
    if (headlightsOn) {
      clusterCtx.fillStyle = '#34d399';
      clusterCtx.beginPath();
      clusterCtx.arc(34, 56, 6, 0, Math.PI * 2);
      clusterCtx.fill();
      clusterCtx.fillStyle = '#94a3b8';
      clusterCtx.font = '600 10px sans-serif';
      clusterCtx.textAlign = 'left';
      clusterCtx.fillText('HL', 46, 60);
    }

    clusterTex.needsUpdate = true;
  };

  drawCluster(0, 820, 'P', 1, true);

  const update = (state: VehiclePhysicsState, headlightsOn: boolean, active: boolean) => {
    group.visible = active;
    if (!active) return;

    // Spin steering wheel proportionally to front wheel steering (+steer = CCW/left)
    steeringWheel.rotation.z = state.steerAngleRad * 2.4;

    const now = performance.now();
    if (now - lastDrawTime < 90) return;

    const speedKmh = Math.round(Math.abs(state.forwardSpeedMs) * 3.6);
    const rpmBucket = Math.round(state.rpm / 140);
    const key = `${speedKmh}|${state.gear}|${state.forwardGearIndex}|${rpmBucket}|${headlightsOn}`;
    if (key === lastClusterKey) return;

    lastClusterKey = key;
    lastDrawTime = now;
    drawCluster(speedKmh, state.rpm, state.gear, state.forwardGearIndex, headlightsOn);
  };

  const dispose = () => {
    clusterTex.dispose();
    navTex.dispose();
    leatherMat.dispose();
    alcantaraMat.dispose();
    stitchMat.dispose();
    crimsonMat.dispose();
    windshieldMat.dispose();
    mirrorGlassMat.dispose();
  };

  return { group, steeringWheel, update, dispose };
}
