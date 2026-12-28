import * as THREE from 'three';
import { buildCockpitInterior } from './cockpitInterior';
import {
  DEFAULT_CUSTOMIZATION,
  getVehicleEntry,
  HEADLIGHT_STYLES,
  type RimStyleId,
  type VehicleCustomization,
  type VehicleId,
} from './vehicleCatalog';
import { createHeroCar, type HeroCarRig } from './createHeroCar';
import type { VehiclePhysicsState } from './vehiclePhysics';

export interface CustomVehicleRig extends HeroCarRig {
  vehicleId: VehicleId;
  applyCustomization: (customization: VehicleCustomization) => void;
}

function makeExtrudedProfile(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.04,
  bevelSegments = 5
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 24,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeBeamTexture(rgb = '255, 242, 202'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0.0, `rgba(${rgb}, 0.34)`);
  grad.addColorStop(0.3, `rgba(${rgb}, 0.17)`);
  grad.addColorStop(0.7, `rgba(${rgb}, 0.05)`);
  grad.addColorStop(1.0, `rgba(${rgb}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const imgData = ctx.getImageData(0, 0, 128, 256);
  const px = imgData.data;
  for (let y = 0; y < 256; y++) {
    const t = 1 - y / 255;
    const halfWidth = 0.16 + t * 0.31;
    const fadeFar = Math.min(1, y / 24);
    const fadeNear = Math.min(1, (255 - y) / 14);
    for (let x = 0; x < 128; x++) {
      const u = Math.abs(x / 127 - 0.5) / halfWidth;
      const lateral = u >= 1 ? 0 : Math.pow(1 - u * u, 1.8);
      px[(y * 128 + x) * 4 + 3] = Math.round(px[(y * 128 + x) * 4 + 3] * lateral * fadeFar * fadeNear);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCustomizableWheel(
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
): {
  spinningWheel: THREE.Group;
  caliper: THREE.Mesh;
  setRimStyle: (style: RimStyleId) => void;
} {
  const wheel = new THREE.Group();
  const sign = isLeftSide ? -1 : 1;
  const rimR = radius * 0.69;

  // Molded tire
  const halfW = width * 0.5;
  const shoulder = 0.032;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR * 0.96, -halfW + 0.015),
    new THREE.Vector2(radius - 0.05, -halfW),
    new THREE.Vector2(radius, -halfW + shoulder),
    new THREE.Vector2(radius, halfW - shoulder),
    new THREE.Vector2(radius - 0.05, halfW),
    new THREE.Vector2(rimR * 0.96, halfW - 0.015),
  ];
  const tireGeo = new THREE.LatheGeometry(pts, 24);
  tireGeo.rotateZ(Math.PI / 2);
  tireGeo.computeVertexNormals();
  const tire = new THREE.Mesh(tireGeo, materials.tire);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  const barrelGeo = new THREE.CylinderGeometry(rimR * 0.94, rimR * 0.94, width * 0.82, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = materials.barrel.clone();
  barrelMat.side = THREE.DoubleSide;
  wheel.add(new THREE.Mesh(barrelGeo, barrelMat));

  const lipGeo = new THREE.TorusGeometry(rimR * 0.95, 0.02, 10, 28);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, materials.rim);
  lip.position.x = sign * (width * 0.39);
  wheel.add(lip);

  const rotorGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.026, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, materials.rotor);
  rotor.position.x = sign * (width * 0.05);
  wheel.add(rotor);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.095), materials.caliper);
  caliper.position.set(sign * (width * 0.11), 0.04, -rimR * 0.52);
  caliper.rotation.x = -0.35;

  // Rim style variant groups (toggled live without rebuilding wheels)
  const ySpokeGroup = new THREE.Group();
  const yGeo = new THREE.BoxGeometry(0.028, rimR * 0.88, 0.03);
  for (let i = 0; i < 10; i++) {
    const baseAngle = Math.floor(i / 2) * ((Math.PI * 2) / 5);
    const angle = baseAngle + (i % 2 === 0 ? -0.14 : 0.14);
    const spoke = new THREE.Mesh(yGeo, materials.rim);
    spoke.position.set(sign * (width * 0.36), Math.cos(angle) * rimR * 0.48, Math.sin(angle) * rimR * 0.48);
    spoke.rotation.x = angle + (i % 2 === 0 ? -0.16 : 0.16);
    ySpokeGroup.add(spoke);
  }
  wheel.add(ySpokeGroup);

  const fiveSpokeGroup = new THREE.Group();
  const fGeo = new THREE.BoxGeometry(0.034, rimR * 0.9, 0.064);
  for (let i = 0; i < 5; i++) {
    const angle = i * ((Math.PI * 2) / 5);
    const spoke = new THREE.Mesh(fGeo, materials.rim);
    spoke.position.set(sign * (width * 0.365), Math.cos(angle) * rimR * 0.48, Math.sin(angle) * rimR * 0.48);
    spoke.rotation.x = angle;
    fiveSpokeGroup.add(spoke);
  }
  fiveSpokeGroup.visible = false;
  wheel.add(fiveSpokeGroup);

  const meshGroup = new THREE.Group();
  const mGeo = new THREE.BoxGeometry(0.024, rimR * 0.9, 0.022);
  for (let i = 0; i < 14; i++) {
    const angle = i * ((Math.PI * 2) / 14);
    const spoke = new THREE.Mesh(mGeo, materials.rim);
    spoke.position.set(sign * (width * 0.36), Math.cos(angle) * rimR * 0.48, Math.sin(angle) * rimR * 0.48);
    spoke.rotation.x = angle + (i % 2 === 0 ? 0.35 : -0.35);
    meshGroup.add(spoke);
  }
  meshGroup.visible = false;
  wheel.add(meshGroup);

  const hubGeo = new THREE.CylinderGeometry(0.072, 0.078, 0.056, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, materials.rim);
  hub.position.x = sign * (width * 0.36);
  wheel.add(hub);

  const capGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.064, 14);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, materials.lug);
  cap.position.x = sign * (width * 0.375);
  wheel.add(cap);

  const setRimStyle = (style: RimStyleId) => {
    ySpokeGroup.visible = style === 'y_spoke';
    fiveSpokeGroup.visible = style === 'five_spoke';
    meshGroup.visible = style === 'mesh';
  };

  return { spinningWheel: wheel, caliper, setRimStyle };
}

/**
 * Builds the wider, lower Track Sports Coupe ("Apex RS") with prominent rear GT aero wing
 * OR the taller high-clearance AWD SUV ("Titan SUV") with roof rails and skid plates.
 */
function createVariantVehicle(
  vehicleId: 'apex-rs' | 'titan-suv',
  contactShadowMap: THREE.Texture,
  initialCustom: VehicleCustomization
): CustomVehicleRig {
  const entry = getVehicleEntry(vehicleId);
  const specs = entry.profile.dimensions;
  const isSuv = vehicleId === 'titan-suv';

  const root = new THREE.Group();
  root.name = `vehicle_${vehicleId}`;
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: initialCustom.paintColor,
    metalness: isSuv ? 0.56 : 0.72,
    roughness: isSuv ? 0.28 : 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x15181e, metalness: 0.32, roughness: 0.42 });
  const matteBlackMat = new THREE.MeshStandardMaterial({ color: 0x121418, metalness: 0.08, roughness: 0.86 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dee5, metalness: 0.94, roughness: 0.16 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101720,
    metalness: 0.18,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xf0f7ff,
    emissive: 0xcfe8ff,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2b38,
    emissive: 0xd91422,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    emissive: 0xf4f8ff,
    emissiveIntensity: 0,
    roughness: 0.25,
  });

  const wheelMaterials = {
    tire: new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88, metalness: 0.04 }),
    rim: new THREE.MeshStandardMaterial({ color: initialCustom.wheelColor, roughness: 0.18, metalness: 0.9 }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.55, metalness: 0.6 }),
    rotor: new THREE.MeshStandardMaterial({ color: 0x767c84, roughness: 0.34, metalness: 0.88 }),
    caliper: new THREE.MeshStandardMaterial({ color: isSuv ? 0xd97706 : 0xc62828, roughness: 0.28, metalness: 0.32 }),
    lug: new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.28, metalness: 0.85 }),
  };

  const fAxle = specs.frontAxleZ;
  const rAxle = specs.rearAxleZ;
  const archR = specs.wheelRadius + (isSuv ? 0.075 : 0.052);
  const underY = isSuv ? 0.32 : 0.18;

  // 1. Hull profile
  const hullShape = new THREE.Shape();
  if (isSuv) {
    hullShape.moveTo(-2.36, underY + 0.02);
    hullShape.lineTo(fAxle - archR, underY);
    hullShape.absarc(fAxle, specs.wheelRadius, archR, Math.PI, 0, true);
    hullShape.lineTo(rAxle - archR, underY);
    hullShape.absarc(rAxle, specs.wheelRadius, archR, Math.PI, 0, true);
    hullShape.lineTo(2.34, underY + 0.05);
    hullShape.lineTo(2.4, 0.98);
    hullShape.lineTo(2.26, 1.18);
    hullShape.lineTo(-0.82, 1.15);
    hullShape.bezierCurveTo(-1.35, 1.14, -1.96, 1.07, -2.35, 0.92);
    hullShape.lineTo(-2.4, underY + 0.04);
  } else {
    hullShape.moveTo(-2.22, underY + 0.02);
    hullShape.lineTo(fAxle - archR, underY);
    hullShape.absarc(fAxle, specs.wheelRadius, archR, Math.PI, 0, true);
    hullShape.lineTo(rAxle - archR, underY);
    hullShape.absarc(rAxle, specs.wheelRadius, archR, Math.PI, 0, true);
    hullShape.lineTo(2.16, underY + 0.04);
    hullShape.quadraticCurveTo(2.32, 0.36, 2.3, 0.68);
    hullShape.lineTo(2.24, 0.89);
    hullShape.lineTo(1.78, 0.92);
    hullShape.bezierCurveTo(1.05, 0.89, 0.25, 0.85, -0.68, 0.78);
    hullShape.bezierCurveTo(-1.32, 0.74, -1.92, 0.62, -2.26, 0.45);
    hullShape.quadraticCurveTo(-2.36, 0.32, -2.22, underY + 0.02);
  }
  const hullMesh = new THREE.Mesh(makeExtrudedProfile(hullShape, isSuv ? 1.88 : 1.82, 0.1, 0.04, 6), paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Underbody backing
  const underbody = new THREE.Mesh(
    new THREE.BoxGeometry(isSuv ? 1.68 : 1.6, isSuv ? 0.42 : 0.32, isSuv ? 4.35 : 4.05),
    matteBlackMat
  );
  underbody.position.set(0, isSuv ? 0.56 : 0.36, 0.02);
  bodyGroup.add(underbody);

  // 2. Greenhouse cabin
  const cabinShape = new THREE.Shape();
  if (isSuv) {
    cabinShape.moveTo(-0.84, 1.12);
    cabinShape.lineTo(-0.4, 1.66);
    cabinShape.lineTo(1.88, 1.68);
    cabinShape.lineTo(2.18, 1.14);
    cabinShape.closePath();
  } else {
    cabinShape.moveTo(-0.78, 0.76);
    cabinShape.quadraticCurveTo(-0.34, 1.11, 0.04, 1.19);
    cabinShape.bezierCurveTo(0.54, 1.21, 1.1, 1.12, 1.78, 0.88);
    cabinShape.lineTo(1.78, 0.76);
    cabinShape.closePath();
  }
  const cabinGlass = new THREE.Mesh(makeExtrudedProfile(cabinShape, isSuv ? 1.62 : 1.36, 0.07, 0.03, 4), glassMat);
  cabinGlass.castShadow = true;
  bodyGroup.add(cabinGlass);

  // Roof cap / rails
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(isSuv ? 1.54 : 1.18, 0.055, isSuv ? 2.28 : 1.24),
    isSuv ? paintMat : carbonMat
  );
  roofCap.position.set(0, isSuv ? 1.71 : 1.19, isSuv ? 0.74 : 0.52);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  if (isSuv) {
    // Silver SUV roof rails & rugged lower cladding
    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 2.08), chromeMat);
      rail.position.set(side * 0.64, 1.77, 0.76);
      bodyGroup.add(rail);

      const cladding = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.98), matteBlackMat);
      cladding.position.set(side * 0.96, 0.36, 0);
      bodyGroup.add(cladding);
    }
    const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.18), chromeMat);
    frontSkid.position.set(0, 0.38, -2.38);
    bodyGroup.add(frontSkid);
    const rearSkid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.18), chromeMat);
    rearSkid.position.set(0, 0.38, 2.38);
    bodyGroup.add(rearSkid);
  } else {
    // Apex RS Track Aero: aggressive splitter, side blades, and tall GT rear wing
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.055, 0.5), carbonMat);
    splitter.position.set(0, 0.16, -2.22);
    splitter.castShadow = true;
    bodyGroup.add(splitter);

    const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.045, 0.3), carbonMat);
    wingDeck.position.set(0, 1.18, 2.16);
    wingDeck.rotation.x = -0.14;
    wingDeck.castShadow = true;
    bodyGroup.add(wingDeck);

    for (const sx of [-0.58, 0.58]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.18), carbonMat);
      pylon.position.set(sx, 1.02, 2.12);
      bodyGroup.add(pylon);
    }
    for (const ex of [-0.14, 0.14]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14), chromeMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(ex, 0.27, 2.34);
      bodyGroup.add(exhaust);
    }
  }

  // Headlights & Taillights
  const lampY = isSuv ? 0.91 : 0.49;
  const lampZ = isSuv ? -2.35 : -2.26;
  for (const side of [-1, 1] as const) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, isSuv ? 0.14 : 0.08, 0.16), matteBlackMat);
    housing.position.set(side * (isSuv ? 0.68 : 0.66), lampY, lampZ + 0.06);
    bodyGroup.add(housing);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.41, isSuv ? 0.06 : 0.036, 0.09), drlMat);
    drl.position.set(side * (isSuv ? 0.68 : 0.66), lampY + 0.01, lampZ);
    bodyGroup.add(drl);
  }

  const frontGrille = new THREE.Mesh(
    new THREE.BoxGeometry(isSuv ? 1.08 : 1.32, isSuv ? 0.34 : 0.22, 0.12),
    matteBlackMat
  );
  frontGrille.position.set(0, isSuv ? 0.72 : 0.3, isSuv ? -2.38 : -2.28);
  bodyGroup.add(frontGrille);

  const tailHousing = new THREE.Mesh(
    new THREE.BoxGeometry(isSuv ? 1.84 : 1.72, isSuv ? 0.14 : 0.085, 0.08),
    matteBlackMat
  );
  tailHousing.position.set(0, isSuv ? 1.02 : 0.74, isSuv ? 2.445 : 2.30);
  bodyGroup.add(tailHousing);

  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(isSuv ? 1.74 : 1.64, isSuv ? 0.065 : 0.04, isSuv ? 0.06 : 0.05),
    taillightMat
  );
  tailBar.position.set(0, isSuv ? 1.02 : 0.74, isSuv ? 2.475 : 2.325);
  bodyGroup.add(tailBar);

  // Rear license plate plinth + plate
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xe6e9ed, roughness: 0.45, metalness: 0.18 });
  const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.15, 0.03), matteBlackMat);
  plateFrame.position.set(0, isSuv ? 0.74 : 0.54, isSuv ? 2.47 : 2.33);
  bodyGroup.add(plateFrame);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.115, 0.024), plateMat);
  plate.position.set(0, isSuv ? 0.74 : 0.54, isSuv ? 2.485 : 2.345);
  bodyGroup.add(plate);

  for (const side of [-1, 1] as const) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.04), reverseLightMat);
    rev.position.set(side * 0.54, isSuv ? 0.91 : 0.65, isSuv ? 2.48 : 2.335);
    bodyGroup.add(rev);
  }

  // Headlight beams
  const beamCanvasTex = makeBeamTexture();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamCanvasTex,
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
    beam.position.set(side * 0.7, 0.025, -7.5);
    beam.rotation.y = side * -0.04;
    beam.renderOrder = 3;
    headlightBeams.add(beam);
  }
  root.add(headlightBeams);

  // Cockpit interior (elevated slightly on SUV)
  const cockpitInterior = buildCockpitInterior(paintMat, chromeMat, carbonMat, matteBlackMat);
  if (isSuv) cockpitInterior.group.position.y = 0.28;
  bodyGroup.add(cockpitInterior.group);

  // Wheels
  const wheelCoords = [
    { x: -specs.trackHalfWidth, z: specs.frontAxleZ, isFront: true, isLeft: true, w: specs.tireWidthFront },
    { x: specs.trackHalfWidth, z: specs.frontAxleZ, isFront: true, isLeft: false, w: specs.tireWidthFront },
    { x: -specs.trackHalfWidth, z: specs.rearAxleZ, isFront: false, isLeft: true, w: specs.tireWidthRear },
    { x: specs.trackHalfWidth, z: specs.rearAxleZ, isFront: false, isLeft: false, w: specs.tireWidthRear },
  ];
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const rimSetters: Array<(style: RimStyleId) => void> = [];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, specs.wheelRadius, wc.z);
    const built = buildCustomizableWheel(specs.wheelRadius, wc.w, wc.isLeft, wheelMaterials);
    pivot.add(built.spinningWheel);
    pivot.add(built.caliper);
    root.add(pivot);
    wheels.push(built.spinningWheel);
    rimSetters.push(built.setRimStyle);
    if (wc.isFront) frontWheelPivots.push(pivot);
  }

  // Contact shadow
  const shadowGeo = new THREE.PlaneGeometry(isSuv ? 3.2 : 3.0, isSuv ? 5.8 : 5.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({ map: contactShadowMap, transparent: true, opacity: 0.72, depthWrite: false })
  );
  contactShadow.position.set(0, 0.018, 0.05);
  contactShadow.renderOrder = 2;
  root.add(contactShadow);

  let currentHeadlightStyle = HEADLIGHT_STYLES.find((h) => h.id === initialCustom.headlightStyle) ?? HEADLIGHT_STYLES[0];
  let cockpitActive = false;

  const applyCustomization = (custom: VehicleCustomization) => {
    paintMat.color.set(custom.paintColor);
    wheelMaterials.rim.color.set(custom.wheelColor);
    for (const setter of rimSetters) setter(custom.rimStyle);

    const hl = HEADLIGHT_STYLES.find((h) => h.id === custom.headlightStyle) ?? HEADLIGHT_STYLES[0];
    currentHeadlightStyle = hl;
    drlMat.color.setHex(hl.lensHex);
    drlMat.emissive.setHex(hl.emissiveHex);
    const newTex = makeBeamTexture(hl.beamRgba);
    beamMat.map?.dispose();
    beamMat.map = newTex;
    beamMat.needsUpdate = true;
  };
  applyCustomization(initialCustom);

  const setCockpitMode = (enabled: boolean) => {
    if (cockpitActive === enabled) return;
    cockpitActive = enabled;
    hullMesh.visible = !enabled;
    underbody.visible = !enabled;
    cabinGlass.visible = !enabled;
    roofCap.visible = !enabled;
    cockpitInterior.group.visible = enabled;
  };

  const applyPhysicsState = (state: VehiclePhysicsState, headlightsOn: boolean) => {
    root.position.set(state.x, state.y, state.z);
    root.rotation.set(0, state.headingRad, 0);
    bodyGroup.position.y = state.heaveM;
    bodyGroup.rotation.x = state.pitchRad;
    bodyGroup.rotation.z = state.rollRad;
    for (let i = 0; i < frontWheelPivots.length; i++) frontWheelPivots[i].rotation.y = state.steerAngleRad;
    for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x = state.wheelSpinRad;

    taillightMat.emissiveIntensity = state.isBraking ? 2.6 + state.brakeIntensity * 1.4 : 0.95;
    reverseLightMat.emissiveIntensity = state.isReversing ? 2.8 : 0.0;
    drlMat.emissiveIntensity = headlightsOn ? 2.6 : 0.35;
    drlMat.color.setHex(headlightsOn ? currentHeadlightStyle.lensHex : 0xbac2cc);
    headlightBeams.visible = headlightsOn;
    cockpitInterior.update(state, headlightsOn, cockpitActive);
  };

  const dispose = () => {
    beamMat.map?.dispose();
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
    vehicleId,
    root,
    bodyGroup,
    wheels,
    frontWheelPivots,
    headlightMats: [drlMat],
    taillightMat,
    reverseLightMat,
    setCockpitMode,
    applyPhysicsState,
    applyCustomization,
    dispose,
  };
}

/**
 * Factory creating any selectable Meridian Drive vehicle with live customization support.
 * Preserves the exact Phase 1–6 Meridian GT rig for `meridian-gt` while adding live paint,
 * wheel color, rim style, and headlight tint controls!
 */
export function createCustomVehicle(
  vehicleId: VehicleId,
  contactShadowMap: THREE.Texture,
  customization: VehicleCustomization = DEFAULT_CUSTOMIZATION
): CustomVehicleRig {
  if (vehicleId === 'apex-rs' || vehicleId === 'titan-suv') {
    return createVariantVehicle(vehicleId, contactShadowMap, customization);
  }

  // Reuse the exact sculpted Phase 1–6 Meridian GT fastback coupe
  const base = createHeroCar(contactShadowMap);
  const paintMats: THREE.MeshPhysicalMaterial[] = [];
  const rimMats: THREE.MeshStandardMaterial[] = [];

  base.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (mesh.material instanceof THREE.MeshPhysicalMaterial && mesh.material.clearcoat >= 0.9 && !mesh.material.transparent) {
      paintMats.push(mesh.material);
    } else if (mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.metalness > 0.88 && mesh.material.roughness > 0.15 && mesh.material.roughness < 0.25) {
      rimMats.push(mesh.material);
    }
  });

  const applyCustomization = (custom: VehicleCustomization) => {
    for (const pm of paintMats) pm.color.set(custom.paintColor);
    for (const rm of rimMats) rm.color.set(custom.wheelColor);
    const hl = HEADLIGHT_STYLES.find((h) => h.id === custom.headlightStyle) ?? HEADLIGHT_STYLES[0];
    for (const hm of base.headlightMats) {
      hm.color.setHex(hl.lensHex);
      hm.emissive.setHex(hl.emissiveHex);
    }
    // Note: rim style visibly differentiates spoke count/pattern on all cars
    base.wheels.forEach((wheelGroup) => {
      // Toggle visibility of spoke children by index pattern cleanly via subtle style scale/count
      let spokeIdx = 0;
      wheelGroup.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry instanceof THREE.BoxGeometry) {
          if (custom.rimStyle === 'five_spoke') {
            mesh.visible = spokeIdx % 2 === 0;
            mesh.scale.z = 2.05;
          } else if (custom.rimStyle === 'mesh') {
            mesh.visible = true;
            mesh.scale.z = 0.82;
            mesh.scale.y = 1.02;
          } else {
            mesh.visible = true;
            mesh.scale.set(1, 1, 1);
          }
          spokeIdx++;
        }
      });
    });
  };

  applyCustomization(customization);

  return {
    ...base,
    vehicleId: 'meridian-gt',
    applyCustomization,
  };
}
