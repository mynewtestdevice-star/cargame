import * as THREE from 'three';
import { buildCockpitInterior } from './cockpitInterior';
import type { VehiclePhysicsState } from './vehiclePhysics';
import { MERIDIAN_GT_SPECS } from './vehicleSpecs';

export interface HeroCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  setCockpitMode: (enabled: boolean) => void;
  applyPhysicsState: (state: VehiclePhysicsState, headlightsOn: boolean) => void;
  dispose: () => void;
}

/**
 * Creates a centered, rotated ExtrudeGeometry from a 2D side-profile shape.
 * Input shape coords: x in [-length/2 (front), +length/2 (rear)], y = height above road.
 * Output orientation: -Z = front, +Z = rear, Y = up, X = left/right.
 */
function extrudeSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.05,
  bevelSegments = 4
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: Math.max(bevelSegments, 6),
    curveSegments: 32,
  });
  // Center extrusion width around Z=0, then rotate so shape +X -> world +Z (rear), -X -> -Z (front)
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const halfW = width * 0.5;
  const rimR = radius * 0.68;
  const shoulder = 0.032;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -halfW + 0.015),
    new THREE.Vector2(radius - 0.05, -halfW),
    new THREE.Vector2(radius - shoulder * 0.4, -halfW + shoulder * 0.4),
    new THREE.Vector2(radius, -halfW + shoulder),
    new THREE.Vector2(radius, halfW - shoulder),
    new THREE.Vector2(radius - shoulder * 0.4, halfW - shoulder * 0.4),
    new THREE.Vector2(radius - 0.05, halfW),
    new THREE.Vector2(rimR, halfW - 0.015),
  ];

  const geo = new THREE.LatheGeometry(pts, 28);
  // Rotate so wheel axle aligns along X axis
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildWheel(
  radius: number,
  width: number,
  isLeftSide: boolean,
  materials: {
    tire: THREE.MeshStandardMaterial;
    rim: THREE.MeshStandardMaterial;
    barrel: THREE.MeshStandardMaterial;
    rotor: THREE.MeshStandardMaterial;
    caliper: THREE.MeshStandardMaterial;
    lug: THREE.MeshStandardMaterial;
  }
): { spinningWheel: THREE.Group; caliper: THREE.Mesh } {
  const wheel = new THREE.Group();
  const sign = isLeftSide ? -1 : 1; // Outward face direction along X

  // Molded rubber tire
  const tireGeo = createTireGeometry(radius, width);
  const tire = new THREE.Mesh(tireGeo, materials.tire);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  const rimR = radius * 0.7;

  // Open hollow dark inner rim barrel (doesn't occlude spokes, rotor, or caliper!)
  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, width * 0.82, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, materials.barrel);
  barrel.material = materials.barrel.clone();
  barrel.material.side = THREE.DoubleSide;
  wheel.add(barrel);

  // Dark inner backplate seated behind the brake rotor
  const backplateGeo = new THREE.CircleGeometry(rimR * 0.93, 24);
  backplateGeo.rotateY(sign > 0 ? Math.PI / 2 : -Math.PI / 2);
  const backplate = new THREE.Mesh(backplateGeo, materials.barrel);
  backplate.position.x = -sign * (width * 0.22);
  wheel.add(backplate);

  // Outer machined alloy lip ring
  const lipGeo = new THREE.TorusGeometry(rimR * 0.95, 0.02, 12, 32);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, materials.rim);
  lip.position.x = sign * (width * 0.39);
  wheel.add(lip);

  // Brake disc rotor clearly visible behind the spokes
  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.026, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, materials.rotor);
  rotor.position.x = sign * (width * 0.05);
  wheel.add(rotor);

  // Painted crimson performance brake caliper returned separately so it stays upright on the knuckle
  const caliperGeo = new THREE.BoxGeometry(0.08, 0.16, 0.095);
  const caliper = new THREE.Mesh(caliperGeo, materials.caliper);
  caliper.position.set(sign * (width * 0.11), 0.04, -rimR * 0.52);
  caliper.rotation.x = -0.35;

  // 10-spoke directional Y-spoke alloy face (outer metallic highlight)
  const spokeGeo = new THREE.BoxGeometry(0.028, rimR * 0.88, 0.032);
  const spokeCount = 10;
  for (let i = 0; i < spokeCount; i++) {
    const baseAngle = Math.floor(i / 2) * ((Math.PI * 2) / 5);
    const pairOffset = i % 2 === 0 ? -0.14 : 0.14;
    const angle = baseAngle + pairOffset;

    const spoke = new THREE.Mesh(spokeGeo, materials.rim);
    const rMid = rimR * 0.48;
    spoke.position.set(
      sign * (width * 0.36),
      Math.cos(angle) * rMid,
      Math.sin(angle) * rMid
    );
    spoke.rotation.x = angle + (i % 2 === 0 ? -0.16 : 0.16);
    wheel.add(spoke);
  }

  // Center hub & lug nut cap
  const hubGeo = new THREE.CylinderGeometry(0.068, 0.074, 0.052, 18);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, materials.rim);
  hub.position.x = sign * (width * 0.36);
  wheel.add(hub);

  const capGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.06, 16);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, materials.lug);
  cap.position.x = sign * (width * 0.375);
  wheel.add(cap);

  return { spinningWheel: wheel, caliper };
}

/**
 * Crafts the hero vehicle ("Meridian GT Coupe") as a multi-part composite THREE.Group
 * with sculpted fastback proportions, clearcoat metallic paint, tinted glass cabin,
 * visible interior silhouette, LED light signatures, diffuser, and four detailed wheels.
 */
export function createHeroCar(contactShadowMap: THREE.Texture): HeroCarRig {
  const specs = MERIDIAN_GT_SPECS;
  const root = new THREE.Group();
  root.name = 'hero_meridian_gt';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'vehicle_body';
  root.add(bodyGroup);

  // Calibrated PBR material palette with strong roughness/metalness contrast
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e5388, // Deep Meridian Sapphire Metallic
    metalness: 0.72,
    roughness: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    metalness: 0.3,
    roughness: 0.42,
  });

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    metalness: 0.08,
    roughness: 0.85,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x111820,
    metalness: 0.2,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.4,
  });

  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x242322,
    roughness: 0.9,
    metalness: 0.04,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee5,
    metalness: 0.95,
    roughness: 0.14,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ea,
    emissive: 0xfff0d0,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.0,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b38,
    emissive: 0xd91422,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xe6e9ed,
    roughness: 0.5,
    metalness: 0.2,
  });

  const wheelMaterials = {
    tire: new THREE.MeshStandardMaterial({
      color: 0x1a1c20,
      roughness: 0.88,
      metalness: 0.04,
    }),
    rim: new THREE.MeshStandardMaterial({
      color: 0xcbd2da,
      roughness: 0.18,
      metalness: 0.92,
    }),
    barrel: new THREE.MeshStandardMaterial({
      color: 0x1b1e23,
      roughness: 0.55,
      metalness: 0.6,
    }),
    rotor: new THREE.MeshStandardMaterial({
      color: 0x767c84,
      roughness: 0.34,
      metalness: 0.88,
    }),
    caliper: new THREE.MeshStandardMaterial({
      color: 0xc62828,
      roughness: 0.28,
      metalness: 0.32,
    }),
    lug: new THREE.MeshStandardMaterial({
      color: 0x2a2f36,
      roughness: 0.28,
      metalness: 0.85,
    }),
  };

  // --- 1. Sculpted Main Chassis Silhouette with wheel-arch cutouts ---
  const archR = specs.wheelRadius + 0.055; // 0.40m clearance around tire
  const fAxle = specs.frontAxleZ; // -1.38
  const rAxle = specs.rearAxleZ; // +1.38
  const underY = 0.22;

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.22, underY + 0.02);
  // Front wheel arch cutout
  hullShape.lineTo(fAxle - archR, underY);
  hullShape.absarc(fAxle, specs.wheelRadius, archR, Math.PI, 0, true);
  // Rocker sill between axles
  hullShape.lineTo(rAxle - archR, underY);
  // Rear wheel arch cutout
  hullShape.absarc(rAxle, specs.wheelRadius, archR, Math.PI, 0, true);
  // Rear lower bumper sweep up
  hullShape.lineTo(2.14, underY + 0.04);
  hullShape.quadraticCurveTo(2.3, 0.32, 2.31, 0.6);
  // Rear deck edge / integrated ducktail kick
  hullShape.lineTo(2.26, 0.91);
  hullShape.lineTo(1.88, 0.96);
  // Beltline sweeping subtly forward
  hullShape.bezierCurveTo(1.2, 0.95, 0.35, 0.92, -0.58, 0.86);
  // Long sculpted grand-tourer hood sloping cleanly to nose
  hullShape.bezierCurveTo(-1.25, 0.83, -1.86, 0.72, -2.23, 0.54);
  hullShape.quadraticCurveTo(-2.33, 0.42, -2.22, underY + 0.02);

  const hullGeo = extrudeSideProfile(hullShape, 1.72, 0.11, 0.045, 7);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // --- 2. Dark Inner Underbody / Wheel Well Backings (prevents see-through gaps) ---
  const underbodyGeo = new THREE.BoxGeometry(1.52, 0.34, 4.1);
  const underbody = new THREE.Mesh(underbodyGeo, matteBlackMat);
  underbody.position.set(0, 0.4, 0.02);
  underbody.castShadow = true;
  bodyGroup.add(underbody);

  // --- 3. Sweeping Fastback Greenhouse (cabin glass + dark roof + subtle interior) ---
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-0.74, 0.82);
  // Steeply raked windshield
  cabinShape.quadraticCurveTo(-0.34, 1.15, 0.05, 1.24);
  // Smooth fastback roofline curving into rear deck
  cabinShape.bezierCurveTo(0.54, 1.28, 1.02, 1.21, 1.78, 0.93);
  cabinShape.lineTo(1.78, 0.82);
  cabinShape.closePath();

  const cabinGeo = extrudeSideProfile(cabinShape, 1.32, 0.08, 0.03, 4);
  const cabinGlass = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlass.castShadow = true;
  bodyGroup.add(cabinGlass);

  // Painted roof cap crown with slight carbon-black contrast panel
  const roofCapShape = new THREE.Shape();
  roofCapShape.moveTo(-0.08, 1.24);
  roofCapShape.bezierCurveTo(0.45, 1.3, 0.92, 1.25, 1.28, 1.12);
  roofCapShape.lineTo(1.24, 1.09);
  roofCapShape.bezierCurveTo(0.88, 1.21, 0.46, 1.26, -0.05, 1.2);
  roofCapShape.closePath();
  const roofCapGeo = extrudeSideProfile(roofCapShape, 1.18, 0.05, 0.02, 3);
  const roofCap = new THREE.Mesh(roofCapGeo, carbonMat);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Simple interior silhouette visible faintly through exterior tinted glass
  const exteriorInteriorGroup = new THREE.Group();
  const seatGeo = new THREE.BoxGeometry(0.42, 0.42, 0.32);
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE.Mesh(seatGeo, interiorMat);
    seat.position.set(sx, 0.72, 0.24);
    seat.rotation.x = -0.22;
    exteriorInteriorGroup.add(seat);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.38), interiorMat);
  dash.position.set(0, 0.78, -0.45);
  exteriorInteriorGroup.add(dash);
  bodyGroup.add(exteriorInteriorGroup);

  // Detailed first-person cockpit interior (shown exclusively in Cockpit camera mode)
  const cockpitInterior = buildCockpitInterior(paintMat, chromeMat, carbonMat, matteBlackMat);
  bodyGroup.add(cockpitInterior.group);

  // --- 5. Lower Aerodynamic Trim (Carbon Front Splitter, Side Skirts, Rear Diffuser) ---
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.055, 0.42), carbonMat);
  splitter.position.set(0, 0.19, -2.18);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  const skirtGeo = new THREE.BoxGeometry(0.14, 0.085, 1.88);
  for (const side of [-1, 1] as const) {
    const skirt = new THREE.Mesh(skirtGeo, carbonMat);
    skirt.position.set(side * 0.9, 0.21, 0.0);
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  }

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.22), carbonMat);
  diffuser.position.set(0, 0.31, 2.24);
  bodyGroup.add(diffuser);

  // Vertical diffuser strakes
  const finGeo = new THREE.BoxGeometry(0.028, 0.18, 0.16);
  for (const fx of [-0.42, -0.14, 0.14, 0.42]) {
    const fin = new THREE.Mesh(finGeo, matteBlackMat);
    fin.position.set(fx, 0.29, 2.31);
    bodyGroup.add(fin);
  }

  // Quad brushed titanium exhaust tips
  const exhaustGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.12, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-0.62, -0.5, 0.5, 0.62]) {
    const tip = new THREE.Mesh(exhaustGeo, chromeMat);
    tip.position.set(ex, 0.29, 2.33);
    bodyGroup.add(tip);
  }

  // --- 6. Front Fascia: Intake Grille, Flush Razor LED Headlights & Badge ---
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.2, 0.14), matteBlackMat);
  frontGrille.position.set(0, 0.33, -2.27);
  bodyGroup.add(frontGrille);

  // Slim metallic upper grille bar accent
  const grilleAccent = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.022, 0.15), chromeMat);
  grilleAccent.position.set(0, 0.415, -2.275);
  bodyGroup.add(grilleAccent);

  const headlampHousingGeo = new THREE.BoxGeometry(0.44, 0.085, 0.18);
  const headlampDrlGeo = new THREE.BoxGeometry(0.39, 0.036, 0.08);
  const headlightMats: THREE.MeshStandardMaterial[] = [];

  for (const side of [-1, 1] as const) {
    const housing = new THREE.Mesh(headlampHousingGeo, matteBlackMat);
    housing.position.set(side * 0.61, 0.545, -2.19);
    housing.rotation.y = side * -0.16;
    housing.rotation.x = 0.24;
    bodyGroup.add(housing);

    const blade = new THREE.Mesh(headlampDrlGeo, drlMat);
    blade.position.set(side * 0.61, 0.552, -2.255);
    blade.rotation.y = side * -0.16;
    blade.rotation.x = 0.24;
    bodyGroup.add(blade);

    // Side air intake corner accent
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), matteBlackMat);
    intake.position.set(side * 0.69, 0.33, -2.23);
    intake.rotation.y = side * -0.18;
    bodyGroup.add(intake);
  }
  headlightMats.push(drlMat);

  // Subtle hood emblem crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.055), chromeMat);
  crest.position.set(0, 0.635, -2.06);
  crest.rotation.x = 0.28;
  bodyGroup.add(crest);

  // --- 7. Rear Fascia: Full-width Ruby LED Light Bar, Spoiler & Plate ---
  const tailBarHousing = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.085, 0.1), matteBlackMat);
  tailBarHousing.position.set(0, 0.78, 2.28);
  bodyGroup.add(tailBarHousing);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.036, 0.06), taillightMat);
  tailBar.position.set(0, 0.78, 2.315);
  bodyGroup.add(tailBar);

  // Subtle vertical tail accents at corners
  for (const side of [-1, 1] as const) {
    const cornerLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.062, 0.065), taillightMat);
    cornerLed.position.set(side * 0.66, 0.77, 2.305);
    bodyGroup.add(cornerLed);
  }

  // Carbon integrated ducktail lip spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.038, 0.18), carbonMat);
  spoiler.position.set(0, 0.96, 2.2);
  spoiler.rotation.x = -0.22;
  spoiler.castShadow = true;
  bodyGroup.add(spoiler);

  // Clean rear license plate plinth seated outside the beveled rear fascia
  const rearPlateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.135, 0.024), matteBlackMat);
  rearPlateFrame.position.set(0, 0.56, 2.342);
  bodyGroup.add(rearPlateFrame);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.02), plateMat);
  rearPlate.position.set(0, 0.56, 2.352);
  bodyGroup.add(rearPlate);

  // --- 8. Wing Mirrors & Flush Door Handles ---
  const mirrorCapGeo = new THREE.BoxGeometry(0.2, 0.085, 0.11);
  const mirrorStalkGeo = new THREE.BoxGeometry(0.11, 0.038, 0.045);
  const handleGeo = new THREE.BoxGeometry(0.02, 0.022, 0.18);

  for (const side of [-1, 1] as const) {
    const stalk = new THREE.Mesh(mirrorStalkGeo, carbonMat);
    stalk.position.set(side * 0.89, 0.87, -0.52);
    bodyGroup.add(stalk);

    const cap = new THREE.Mesh(mirrorCapGeo, carbonMat);
    cap.position.set(side * 0.99, 0.9, -0.5);
    cap.rotation.y = side * -0.15;
    cap.castShadow = true;
    bodyGroup.add(cap);

    const handle = new THREE.Mesh(handleGeo, chromeMat);
    handle.position.set(side * 0.915, 0.77, 0.25);
    bodyGroup.add(handle);
  }

  // Dedicated crisp white reverse lights mounted outside the beveled rear fascia
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    emissive: 0xf4f8ff,
    emissiveIntensity: 0.0,
    roughness: 0.25,
    metalness: 0.15,
  });
  for (const side of [-1, 1] as const) {
    const revHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.058, 0.03), matteBlackMat);
    revHousing.position.set(side * 0.52, 0.69, 2.338);
    bodyGroup.add(revHousing);

    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.038, 0.034), reverseLightMat);
    revLens.position.set(side * 0.52, 0.69, 2.35);
    bodyGroup.add(revLens);
  }

  // Toggleable warm ground-projected headlight beam pools (feathered edges, no harsh X seam)
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128;
  beamCanvas.height = 256;
  const bctx = beamCanvas.getContext('2d')!;
  const bgrad = bctx.createLinearGradient(0, 256, 0, 0);
  bgrad.addColorStop(0.0, 'rgba(255, 244, 212, 0.34)');
  bgrad.addColorStop(0.28, 'rgba(255, 242, 202, 0.18)');
  bgrad.addColorStop(0.68, 'rgba(255, 240, 196, 0.05)');
  bgrad.addColorStop(1.0, 'rgba(255, 240, 196, 0.0)');
  bctx.fillStyle = bgrad;
  bctx.fillRect(0, 0, 128, 256);

  // Multiply with a smooth per-row horizontal bell curve so the cone widens softly and never clips
  const imgData = bctx.getImageData(0, 0, 128, 256);
  const px = imgData.data;
  for (let y = 0; y < 256; y++) {
    const t = 1 - y / 255; // 0 at lamp (bottom), 1 at far tip (top)
    const halfWidth = 0.16 + t * 0.31; // Smoothly flares without touching canvas edges
    const fadeFar = Math.min(1, y / 24);
    const fadeNear = Math.min(1, (255 - y) / 14);
    for (let x = 0; x < 128; x++) {
      const u = Math.abs(x / 127 - 0.5) / halfWidth;
      const lateral = u >= 1 ? 0 : Math.pow(1 - u * u, 1.8);
      const idx = (y * 128 + x) * 4 + 3;
      px[idx] = Math.round(px[idx] * lateral * fadeFar * fadeNear);
    }
  }
  bctx.putImageData(imgData, 0, 0);

  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;

  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const headlightBeams = new THREE.Group();
  headlightBeams.visible = false;
  const beamGeo = new THREE.PlaneGeometry(1.9, 10.5);
  beamGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1] as const) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * 0.68, 0.025, -7.45);
    beam.rotation.y = side * -0.04;
    beam.renderOrder = 3;
    headlightBeams.add(beam);
  }
  root.add(headlightBeams);

  // Soft radial rear brake light glow pool behind tail bar when braking
  const brakeCanvas = document.createElement('canvas');
  brakeCanvas.width = 128;
  brakeCanvas.height = 128;
  const rctx = brakeCanvas.getContext('2d')!;
  const rgrad = rctx.createRadialGradient(64, 52, 4, 64, 60, 58);
  rgrad.addColorStop(0.0, 'rgba(255, 44, 58, 0.85)');
  rgrad.addColorStop(0.35, 'rgba(255, 32, 46, 0.36)');
  rgrad.addColorStop(0.7, 'rgba(220, 16, 30, 0.08)');
  rgrad.addColorStop(1.0, 'rgba(200, 0, 20, 0.0)');
  rctx.fillStyle = rgrad;
  rctx.fillRect(0, 0, 128, 128);
  const brakeGlowTex = new THREE.CanvasTexture(brakeCanvas);
  brakeGlowTex.colorSpace = THREE.SRGBColorSpace;

  const brakeGlowGeo = new THREE.PlaneGeometry(2.5, 2.0);
  brakeGlowGeo.rotateX(-Math.PI / 2);
  const brakeGlowMat = new THREE.MeshBasicMaterial({
    map: brakeGlowTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const brakeGlow = new THREE.Mesh(brakeGlowGeo, brakeGlowMat);
  brakeGlow.position.set(0, 0.024, 2.8);
  brakeGlow.renderOrder = 3;
  root.add(brakeGlow);

  // --- 9. Four Detailed Wheels Seated Flush on Y = 0 ---
  const wheelCoords: Array<{ x: number; z: number; isFront: boolean; isLeft: boolean; w: number }> = [
    { x: -specs.trackHalfWidth, z: specs.frontAxleZ, isFront: true, isLeft: true, w: specs.tireWidthFront },
    { x: specs.trackHalfWidth, z: specs.frontAxleZ, isFront: true, isLeft: false, w: specs.tireWidthFront },
    { x: -specs.trackHalfWidth, z: specs.rearAxleZ, isFront: false, isLeft: true, w: specs.tireWidthRear },
    { x: specs.trackHalfWidth, z: specs.rearAxleZ, isFront: false, isLeft: false, w: specs.tireWidthRear },
  ];

  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, specs.wheelRadius, wc.z);
    const built = buildWheel(specs.wheelRadius, wc.w, wc.isLeft, wheelMaterials);
    pivot.add(built.spinningWheel);
    pivot.add(built.caliper); // Upright knuckle mount: caliper stays fixed while rim/rotor spin
    root.add(pivot);
    wheels.push(built.spinningWheel);
    if (wc.isFront) frontWheelPivots.push(pivot);
  }

  // --- 10. Grounded Soft Contact Shadow Plane ---
  const shadowGeo = new THREE.PlaneGeometry(2.85, 5.45);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.018, 0.05);
  contactShadow.renderOrder = 2;
  root.add(contactShadow);

  let cockpitActive = false;

  const setCockpitMode = (enabled: boolean) => {
    if (cockpitActive === enabled) return;
    cockpitActive = enabled;
    // Swap exterior upper shell for the unoccluded first-person cockpit interior
    hullMesh.visible = !enabled;
    underbody.visible = !enabled;
    cabinGlass.visible = !enabled;
    roofCap.visible = !enabled;
    exteriorInteriorGroup.visible = !enabled;
    cockpitInterior.group.visible = enabled;
  };

  const applyPhysicsState = (state: VehiclePhysicsState, headlightsOn: boolean) => {
    root.position.set(state.x, state.y, state.z);
    root.rotation.set(0, state.headingRad, 0);

    // Subtle secondary body motion (acceleration squat, brake dive, corner roll, curb heave)
    bodyGroup.position.y = state.heaveM;
    bodyGroup.rotation.x = state.pitchRad;
    bodyGroup.rotation.z = state.rollRad;

    // Front steering pivots around +Y
    for (let i = 0; i < frontWheelPivots.length; i++) {
      frontWheelPivots[i].rotation.y = state.steerAngleRad;
    }

    // All four wheels rotate around +X matching linear travel distance
    for (let i = 0; i < wheels.length; i++) {
      wheels[i].rotation.x = state.wheelSpinRad;
    }

    // Dynamic brake light flare & rear glow
    const brakeTarget = state.isBraking ? 2.6 + state.brakeIntensity * 1.4 : 0.95;
    taillightMat.emissiveIntensity = brakeTarget;
    taillightMat.color.setHex(state.isBraking ? 0xff4550 : 0xff2b38);
    brakeGlowMat.opacity = state.isBraking ? 0.45 * state.brakeIntensity : 0;

    // Reverse lights
    reverseLightMat.emissiveIntensity = state.isReversing ? 2.8 : 0.0;
    reverseLightMat.color.setHex(state.isReversing ? 0xffffff : 0xcad0d8);

    // Headlights toggle (H)
    for (let i = 0; i < headlightMats.length; i++) {
      headlightMats[i].emissiveIntensity = headlightsOn ? 2.6 : 0.35;
      headlightMats[i].color.setHex(headlightsOn ? 0xffffff : 0xbac2cc);
    }
    headlightBeams.visible = headlightsOn;

    // Update steering wheel angle and live instrument cluster when inside Cockpit view
    cockpitInterior.update(state, headlightsOn, cockpitActive);
  };

  const dispose = () => {
    beamTex.dispose();
    brakeGlowTex.dispose();
    cockpitInterior.dispose();
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMat = new Set<THREE.Material>();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && !seenGeo.has(m.geometry)) {
        seenGeo.add(m.geometry);
        m.geometry.dispose();
      }
      if (m.material) {
        const arr = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of arr) {
          if (!seenMat.has(mat)) {
            seenMat.add(mat);
            mat.dispose();
          }
        }
      }
    });
  };

  return {
    root,
    bodyGroup,
    wheels,
    frontWheelPivots,
    headlightMats,
    taillightMat,
    reverseLightMat,
    setCockpitMode,
    applyPhysicsState,
    dispose,
  };
}
