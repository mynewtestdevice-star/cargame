import * as THREE from 'three';
import { TRAFFIC_SIGNAL_DEFS, VEHICLE_SPECS } from './trafficNetwork';
import type { SignalColor, TrafficAgentState, TrafficSignalState, VehicleCategory } from './types';

interface VehicleRig {
  root: THREE.Group;
  bodyPaint: THREE.Mesh[];
  paintMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshBasicMaterial;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  assignedCategory: VehicleCategory;
  assignedColorHex: number;
}

interface SignalHeadVisual {
  red: THREE.MeshBasicMaterial;
  yellow: THREE.MeshBasicMaterial;
  green: THREE.MeshBasicMaterial;
}

interface SignalIntersectionVisual {
  id: string;
  nsHeads: SignalHeadVisual[];
  ewHeads: SignalHeadVisual[];
  pedNsMats: THREE.MeshBasicMaterial[];
  pedEwMats: THREE.MeshBasicMaterial[];
}

const RED_ON = 0xff2b38;
const RED_OFF = 0x3b1214;
const YEL_ON = 0xffc824;
const YEL_OFF = 0x3d3010;
const GRN_ON = 0x22e078;
const GRN_OFF = 0x0f3a22;
const PED_WALK = 0xe8f9ff;
const PED_STOP = 0xdc4a38;

/**
 * Optimized Three.js renderer for the Phase 5 AI traffic system.
 * Creates visually distinct multi-part models for all 8 vehicle categories
 * (sedan, SUV, hatchback, sports, van, delivery truck, city bus, freight truck)
 * plus synchronized overhead traffic signal gantries and pedestrian crossing beacons.
 */
export class TrafficRenderer {
  public readonly group = new THREE.Group();
  private readonly rigs = new Map<number, VehicleRig>();
  private readonly signalVisuals: SignalIntersectionVisual[] = [];

  private readonly glassMat = new THREE.MeshStandardMaterial({
    color: 0x1b2633,
    roughness: 0.14,
    metalness: 0.72,
  });
  private readonly trimMat = new THREE.MeshStandardMaterial({
    color: 0x23272e,
    roughness: 0.78,
    metalness: 0.15,
  });
  private readonly tireMat = new THREE.MeshStandardMaterial({
    color: 0x181a1d,
    roughness: 0.92,
    metalness: 0.04,
  });
  private readonly rimMat = new THREE.MeshStandardMaterial({
    color: 0xbac2cc,
    roughness: 0.34,
    metalness: 0.78,
  });
  private readonly headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
  private readonly cargoBoxMat = new THREE.MeshStandardMaterial({
    color: 0xe6e9ed,
    roughness: 0.65,
    metalness: 0.08,
  });
  private readonly poleMat = new THREE.MeshStandardMaterial({
    color: 0x2c323a,
    roughness: 0.48,
    metalness: 0.7,
  });
  private readonly housingMat = new THREE.MeshStandardMaterial({
    color: 0x16191d,
    roughness: 0.6,
    metalness: 0.25,
  });

  private readonly wheelGeoCache = new Map<string, THREE.CylinderGeometry>();
  private readonly rimGeoCache = new Map<string, THREE.CylinderGeometry>();
  private readonly lensGeo = new THREE.CircleGeometry(0.16, 12);

  constructor() {
    this.group.name = 'ai_traffic_layer';
    this.buildTrafficSignals();
  }

  private getWheelGeos(radius: number): { tire: THREE.CylinderGeometry; rim: THREE.CylinderGeometry } {
    const key = radius.toFixed(2);
    let tire = this.wheelGeoCache.get(key);
    let rim = this.rimGeoCache.get(key);
    if (!tire || !rim) {
      tire = new THREE.CylinderGeometry(radius, radius, 0.24, 12);
      tire.rotateZ(Math.PI / 2);
      rim = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.26, 10);
      rim.rotateZ(Math.PI / 2);
      this.wheelGeoCache.set(key, tire);
      this.rimGeoCache.set(key, rim);
    }
    return { tire, rim };
  }

  private buildVehicleRig(category: VehicleCategory, colorHex: number): VehicleRig {
    const spec = VEHICLE_SPECS[category];
    const root = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.34,
      metalness: 0.38,
    });
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x7d171c });
    const bodyPaint: THREE.Mesh[] = [];

    const L = spec.length;
    const W = spec.width;
    const H = spec.height;
    const rW = spec.wheelRadius;
    const chassisY = rW + 0.14;

    // Lower body chassis
    const lowerH =
      category === 'bus' ? 1.4 : category === 'delivery' || category === 'truck' ? 0.65 : category === 'suv' || category === 'van' ? 0.72 : 0.54;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, lowerH, L), paintMat);
    lower.position.y = chassisY + lowerH * 0.5;
    lower.castShadow = true;
    lower.receiveShadow = true;
    root.add(lower);
    bodyPaint.push(lower);

    // Category-specific distinct upper silhouette
    if (category === 'bus') {
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, H - lowerH - 0.35, L - 0.16), paintMat);
      cabin.position.set(0, chassisY + lowerH + (H - lowerH - 0.35) * 0.5, 0);
      root.add(cabin);
      bodyPaint.push(cabin);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(W - 0.01, 0.78, L - 0.75), this.glassMat);
      windows.position.set(0, chassisY + lowerH + 0.42, -0.08);
      root.add(windows);

      const roofAC = new THREE.Mesh(new THREE.BoxGeometry(W * 0.55, 0.24, 2.2), this.cargoBoxMat);
      roofAC.position.set(0, chassisY + H - 0.24, -0.5);
      root.add(roofAC);
    } else if (category === 'delivery' || category === 'truck') {
      // Forward cab
      const cabLen = category === 'truck' ? 2.35 : 1.95;
      const cabH = category === 'truck' ? 1.95 : 1.55;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, cabH, cabLen), paintMat);
      cab.position.set(0, chassisY + lowerH + cabH * 0.5 - 0.2, -L * 0.5 + cabLen * 0.5 + 0.12);
      cab.castShadow = true;
      root.add(cab);
      bodyPaint.push(cab);

      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.65, cabLen * 0.75), this.glassMat);
      cabGlass.position.set(0, chassisY + lowerH + cabH * 0.56, -L * 0.5 + cabLen * 0.44);
      root.add(cabGlass);

      // Rear cargo box (clean neutral white/light metallic for visual contrast)
      const boxLen = L - cabLen - 0.32;
      const boxH = H - 0.72;
      const box = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, boxH, boxLen), this.cargoBoxMat);
      box.position.set(0, chassisY + lowerH + boxH * 0.5 - 0.08, L * 0.5 - boxLen * 0.5);
      box.castShadow = true;
      root.add(box);
    } else if (category === 'van') {
      const topH = H - lowerH - 0.24;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, topH, L * 0.86), paintMat);
      cabin.position.set(0, chassisY + lowerH + topH * 0.5, 0.2);
      cabin.castShadow = true;
      root.add(cabin);
      bodyPaint.push(cabin);

      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(W - 0.03, 0.58, 1.5), this.glassMat);
      frontGlass.position.set(0, chassisY + lowerH + 0.32, -L * 0.28);
      root.add(frontGlass);
    } else if (category === 'sports') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.44, L * 0.48), this.glassMat);
      top.position.set(0, chassisY + lowerH + 0.19, 0.25);
      root.add(top);

      // Subtle low rear wing spoiler
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.06, 0.28), this.trimMat);
      wing.position.set(0, chassisY + lowerH + 0.22, L * 0.44);
      root.add(wing);
    } else {
      // Sedan / SUV / Hatchback
      const cabinLen = category === 'suv' ? L * 0.72 : category === 'hatchback' ? L * 0.62 : L * 0.54;
      const cabinZ = category === 'suv' || category === 'hatchback' ? 0.32 : 0.12;
      const cabinH = category === 'suv' ? 0.66 : 0.52;

      const glassHouse = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, cabinH, cabinLen), this.glassMat);
      glassHouse.position.set(0, chassisY + lowerH + cabinH * 0.46, cabinZ);
      root.add(glassHouse);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(W - 0.24, 0.09, cabinLen - 0.18), paintMat);
      roofCap.position.set(0, chassisY + lowerH + cabinH - 0.02, cabinZ);
      root.add(roofCap);
      bodyPaint.push(roofCap);

      if (category === 'suv') {
        for (const rx of [-0.62, 0.62]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, cabinLen * 0.82), this.trimMat);
          rail.position.set(rx, chassisY + lowerH + cabinH + 0.04, cabinZ);
          root.add(rail);
        }
      }
    }

    // Bumpers, headlights (-Z front), and brake tail lights (+Z rear)
    const frontBump = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.18, 0.12), this.trimMat);
    frontBump.position.set(0, chassisY + 0.08, -L * 0.5 - 0.02);
    root.add(frontBump);

    for (const sx of [-1, 1] as const) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.08), this.headLightMat);
      hl.position.set(sx * (W * 0.36), chassisY + Math.min(0.45, lowerH * 0.68), -L * 0.5 - 0.02);
      root.add(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), brakeMat);
      tl.position.set(sx * (W * 0.36), chassisY + Math.min(0.55, lowerH * 0.72), L * 0.5 + 0.02);
      root.add(tl);
    }

    // 4 visible rotating wheels (front pair pivots for realistic steering!)
    const { tire, rim } = this.getWheelGeos(rW);
    const wheels: THREE.Object3D[] = [];
    const frontWheelPivots: THREE.Object3D[] = [];
    const halfWB = spec.wheelBase * 0.5;
    const trackX = spec.trackHalfWidth;

    const wheelPositions: Array<[number, number, boolean]> = [
      [-trackX, -halfWB, true],
      [trackX, -halfWB, true],
      [-trackX, halfWB, false],
      [trackX, halfWB, false],
    ];
    for (const [wx, wz, isFront] of wheelPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, rW, wz);
      const spinner = new THREE.Group();
      const tMesh = new THREE.Mesh(tire, this.tireMat);
      const rMesh = new THREE.Mesh(rim, this.rimMat);
      spinner.add(tMesh, rMesh);
      pivot.add(spinner);
      root.add(pivot);
      wheels.push(spinner);
      if (isFront) frontWheelPivots.push(pivot);
    }

    return {
      root,
      bodyPaint,
      paintMat,
      brakeMat,
      wheels,
      frontWheelPivots,
      assignedCategory: category,
      assignedColorHex: colorHex,
    };
  }

  private createSignalHeadVisual(facingRad: number): { group: THREE.Group; visual: SignalHeadVisual } {
    const g = new THREE.Group();
    g.rotation.y = facingRad;

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.48, 0.34), this.housingMat);
    g.add(box);

    const red = new THREE.MeshBasicMaterial({ color: RED_OFF });
    const yellow = new THREE.MeshBasicMaterial({ color: YEL_OFF });
    const green = new THREE.MeshBasicMaterial({ color: GRN_ON });

    const rLens = new THREE.Mesh(this.lensGeo, red);
    rLens.position.set(0, 0.44, 0.175);
    const yLens = new THREE.Mesh(this.lensGeo, yellow);
    yLens.position.set(0, 0, 0.175);
    const gLens = new THREE.Mesh(this.lensGeo, green);
    gLens.position.set(0, -0.44, 0.175);

    g.add(rLens, yLens, gLens);
    return { group: g, visual: { red, yellow, green } };
  }

  private buildTrafficSignals(): void {
    for (const def of TRAFFIC_SIGNAL_DEFS) {
      const root = new THREE.Group();
      root.position.set(def.x, 0, def.z);
      root.name = `traffic_signal_${def.id}`;

      const nsHeads: SignalHeadVisual[] = [];
      const ewHeads: SignalHeadVisual[] = [];
      const pedNsMats: THREE.MeshBasicMaterial[] = [];
      const pedEwMats: THREE.MeshBasicMaterial[] = [];

      // Four-corner slim mast-arm traffic poles framing the intersection clearly
      const corners: Array<{ sx: -1 | 1; sz: -1 | 1; isNS: boolean }> = [
        { sx: 1, sz: -1, isNS: true }, // faces +Z traffic heading north (-Z)
        { sx: -1, sz: 1, isNS: true }, // faces -Z traffic heading south (+Z)
        { sx: 1, sz: 1, isNS: false }, // faces +X traffic heading west (-X)
        { sx: -1, sz: -1, isNS: false }, // faces -X traffic heading east (+X)
      ];

      for (const c of corners) {
        const px = c.sx * 9.8;
        const pz = c.sz * 8.4;

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.4, 8), this.poleMat);
        pole.position.set(px, 3.2, pz);
        root.add(pole);

        if (c.isNS) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.14), this.poleMat);
          arm.position.set(px - c.sx * 2.8, 6.2, pz);
          root.add(arm);

          const head = this.createSignalHeadVisual(c.sz < 0 ? 0 : Math.PI);
          head.group.position.set(px - c.sx * 4.4, 5.45, pz);
          root.add(head.group);
          nsHeads.push(head.visual);
        } else {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.0), this.poleMat);
          arm.position.set(px, 6.2, pz - c.sz * 2.5);
          root.add(arm);

          const head = this.createSignalHeadVisual(c.sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          head.group.position.set(px, 5.45, pz - c.sz * 3.8);
          root.add(head.group);
          ewHeads.push(head.visual);
        }

        // Pedestrian walk/stop beacon box at zebra crossing corners
        if (def.hasCrosswalk) {
          const pMat = new THREE.MeshBasicMaterial({ color: PED_STOP });
          const pBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.24), this.housingMat);
          pBox.position.set(px, 2.75, pz);
          const pFace = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), pMat);
          pFace.position.set(px, 2.75, pz + (c.sz < 0 ? 0.13 : -0.13));
          if (c.sz > 0) pFace.rotation.y = Math.PI;
          root.add(pBox, pFace);
          if (c.isNS) pedNsMats.push(pMat);
          else pedEwMats.push(pMat);
        }
      }

      this.group.add(root);
      this.signalVisuals.push({
        id: def.id,
        nsHeads,
        ewHeads,
        pedNsMats,
        pedEwMats,
      });
    }
  }

  private applySignalColor(heads: SignalHeadVisual[], color: SignalColor): void {
    for (const h of heads) {
      h.red.color.setHex(color === 'red' ? RED_ON : RED_OFF);
      h.yellow.color.setHex(color === 'yellow' ? YEL_ON : YEL_OFF);
      h.green.color.setHex(color === 'green' ? GRN_ON : GRN_OFF);
    }
  }

  public sync(agents: readonly TrafficAgentState[], signals: readonly TrafficSignalState[]): void {
    // 1. Update traffic light lenses & pedestrian beacons
    const sigMap = new Map<string, TrafficSignalState>();
    for (const s of signals) sigMap.set(s.id, s);

    for (const vis of this.signalVisuals) {
      const state = sigMap.get(vis.id);
      if (!state) continue;
      this.applySignalColor(vis.nsHeads, state.nsColor);
      this.applySignalColor(vis.ewHeads, state.ewColor);
      for (const m of vis.pedNsMats) m.color.setHex(state.pedestrianNsWalk ? PED_WALK : PED_STOP);
      for (const m of vis.pedEwMats) m.color.setHex(state.pedestrianEwWalk ? PED_WALK : PED_STOP);
    }

    // 2. Sync pooled vehicle rigs (lazy build on first activation of each slot + category reuse)
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      let rig = this.rigs.get(a.id);

      if (!a.active) {
        if (rig) rig.root.visible = false;
        continue;
      }

      if (!rig || rig.assignedCategory !== a.category) {
        if (rig) {
          this.group.remove(rig.root);
          rig.paintMat.dispose();
          rig.brakeMat.dispose();
        }
        rig = this.buildVehicleRig(a.category, a.colorHex);
        this.rigs.set(a.id, rig);
        this.group.add(rig.root);
      } else if (rig.assignedColorHex !== a.colorHex) {
        rig.paintMat.color.setHex(a.colorHex);
        rig.assignedColorHex = a.colorHex;
      }

      rig.root.visible = true;
      rig.root.position.set(a.x, a.y, a.z);
      rig.root.rotation.order = 'YXZ';
      rig.root.rotation.set(a.pitchRad, a.headingRad, 0);

      // Glowing brake tail lights when braking/stopped at signal
      rig.brakeMat.color.setHex(a.isBraking ? 0xff2633 : 0x6b1418);

      // Spin all 4 wheels & pivot front wheels cleanly during turns
      for (let w = 0; w < rig.wheels.length; w++) {
        rig.wheels[w].rotation.x = -a.wheelSpinRad;
      }
      for (let p = 0; p < rig.frontWheelPivots.length; p++) {
        rig.frontWheelPivots[p].rotation.y = a.steerAngleRad;
      }
    }
  }

  public dispose(): void {
    for (const rig of this.rigs.values()) {
      rig.paintMat.dispose();
      rig.brakeMat.dispose();
    }
    this.rigs.clear();
    for (const g of this.wheelGeoCache.values()) g.dispose();
    for (const g of this.rimGeoCache.values()) g.dispose();
    this.lensGeo.dispose();
    this.glassMat.dispose();
    this.trimMat.dispose();
    this.tireMat.dispose();
    this.rimMat.dispose();
    this.headLightMat.dispose();
    this.cargoBoxMat.dispose();
    this.poleMat.dispose();
    this.housingMat.dispose();
  }
}
