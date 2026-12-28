import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Check, X } from 'lucide-react';
import { detectSoftwareWebGL } from '../../game/engine/softwareGl';
import { createCustomVehicle, type CustomVehicleRig } from '../../game/vehicles/createVehicleVariants';
import {
  getVehicleEntry,
  HEADLIGHT_STYLES,
  PAINT_SWATCHES,
  RIM_STYLES,
  VEHICLE_CATALOG,
  WHEEL_COLOR_SWATCHES,
  type HeadlightStyleId,
  type RimStyleId,
  type VehicleCustomization,
  type VehicleId,
} from '../../game/vehicles/vehicleCatalog';

interface GarageModalProps {
  visible: boolean;
  activeVehicleId: VehicleId;
  activeCustomization: VehicleCustomization;
  onApply: (vehicleId: VehicleId, customization: VehicleCustomization) => void;
  onClose: () => void;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const STAT_BARS: Array<{ key: 'maxSpeed' | 'acceleration' | 'handling' | 'braking'; label: string }> = [
  { key: 'maxSpeed', label: 'Top Speed' },
  { key: 'acceleration', label: 'Acceleration' },
  { key: 'handling', label: 'Handling' },
  { key: 'braking', label: 'Braking' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  visible,
  activeVehicleId,
  activeCustomization,
  onApply,
  onClose,
}) => {
  const previewHostRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<VehicleId>(activeVehicleId);
  const [custom, setCustom] = useState<VehicleCustomization>(activeCustomization);

  const rigRef = useRef<CustomVehicleRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const shadowTexRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    if (visible) {
      setSelectedId(activeVehicleId);
      setCustom(activeCustomization);
    }
  }, [visible, activeVehicleId, activeCustomization]);

  // Mount isolated 3D rotating vehicle showroom preview
  useEffect(() => {
    if (!visible) return;
    const host = previewHostRef.current;
    if (!host) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(1, host.clientWidth || 480);
    const height = Math.max(1, host.clientHeight || 300);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1621);
    scene.fog = new THREE.Fog(0x0f1621, 10, 26);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xcbe2ff, 0x1a2230, 1.0);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(5, 7, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6eb5ff, 1.0);
    rim.position.set(-5, 3, -5);
    scene.add(rim);

    // Showroom turntable floor disc
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 0.14, 48),
      new THREE.MeshStandardMaterial({ color: 0x18212d, roughness: 0.35, metalness: 0.45 })
    );
    floor.position.y = -0.07;
    scene.add(floor);

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(3.85, 3.92, 48),
      new THREE.MeshBasicMaterial({ color: 0x3b82c4, side: THREE.DoubleSide })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.005;
    scene.add(floorRing);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(4.8, 2.05, 5.1);
    camera.lookAt(0, 0.68, 0);

    const shadowTex = makeContactShadowTexture();
    shadowTexRef.current = shadowTex;

    const initialRig = createCustomVehicle(selectedId, shadowTex, custom);
    scene.add(initialRig.root);
    rigRef.current = initialRig;

    let disposed = false;
    let frameId = 0;
    let angle = -0.6;
    let lastTime = performance.now();

    const renderFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      angle += dt * 0.42;
      if (rigRef.current) {
        rigRef.current.root.rotation.y = angle;
      }
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(renderFrame, 90);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(renderFrame, 90);
        }
      } else {
        frameId = requestAnimationFrame(renderFrame);
      }
    };
    renderFrame();

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      rigRef.current?.dispose();
      rigRef.current = null;
      shadowTexRef.current?.dispose();
      shadowTexRef.current = null;
      envTarget.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [visible]);

  // Swap 3D vehicle preview when selected vehicle changes
  useEffect(() => {
    const scene = sceneRef.current;
    const shadowTex = shadowTexRef.current;
    if (!visible || !scene || !shadowTex) return;
    if (rigRef.current?.vehicleId === selectedId) {
      rigRef.current.applyCustomization(custom);
      return;
    }
    const prevRotY = rigRef.current?.root.rotation.y ?? -0.6;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const nextRig = createCustomVehicle(selectedId, shadowTex, custom);
    nextRig.root.rotation.y = prevRotY;
    scene.add(nextRig.root);
    rigRef.current = nextRig;
  }, [visible, selectedId, custom]);

  if (!visible) return null;

  const entry = getVehicleEntry(selectedId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="garage-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-5xl rounded-2xl bg-[#0b1017] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
          <div className="flex flex-col">
            <h2
              id="garage-title"
              className="font-display text-lg font-semibold tracking-[0.16em] uppercase text-white"
            >
              Vehicle Garage
            </h2>
            <span className="text-xs text-zinc-400">Select a vehicle and customize paint, wheels, and lighting.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close garage"
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-100 border border-white/12 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto">
          {/* 3D Preview + Vehicle Switcher */}
          <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-white/10">
            <div
              ref={previewHostRef}
              data-testid="garage-preview-canvas"
              className="relative w-full h-[220px] sm:h-[300px] lg:h-[360px] bg-[#0f1621]"
            />

            {/* Vehicle Selector Row */}
            <div className="grid grid-cols-3 gap-2 p-3 bg-[#090e15] border-t border-white/10">
              {VEHICLE_CATALOG.map((veh) => {
                const active = veh.id === selectedId;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedId(veh.id);
                      setCustom((prev) => ({ ...prev, paintColor: veh.defaultPaint }));
                    }}
                    className={`flex flex-col items-start gap-0.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1c3d63]/70 border-[#5aa6ee] text-white'
                        : 'bg-white/4 hover:bg-white/8 border-white/10 text-zinc-300'
                    }`}
                  >
                    <span className="font-display text-xs sm:text-sm font-semibold">{veh.name}</span>
                    <span className="text-[10.5px] text-zinc-400">{veh.category}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Stats + Customization */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-4 justify-between">
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex items-baseline justify-between">
                  <h3 className="font-display text-xl font-semibold text-white">{entry.name}</h3>
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#5aa6ee]">
                    {entry.category}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">{entry.description}</p>
              </div>

              {/* Performance Stat Bars */}
              <div className="flex flex-col gap-2 py-3 border-y border-white/10">
                {STAT_BARS.map((sb) => {
                  const val = entry.stats[sb.key];
                  return (
                    <div key={sb.key} className="flex items-center gap-3">
                      <span className="text-[11px] text-zinc-400 w-24 shrink-0">{sb.label}</span>
                      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#3b82c4]"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-medium tabular-nums text-zinc-200 w-7 text-right">
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Body Paint */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-zinc-300">Body Paint</span>
                <div className="flex flex-wrap gap-2">
                  {PAINT_SWATCHES.map((sw) => {
                    const active = custom.paintColor.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        aria-label={`Paint ${sw.label}`}
                        title={sw.label}
                        onClick={() => setCustom((prev) => ({ ...prev, paintColor: sw.hex }))}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          active ? 'border-white scale-110' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Wheel Color */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-zinc-300">Wheel Finish</span>
                <div className="flex flex-wrap gap-2">
                  {WHEEL_COLOR_SWATCHES.map((sw) => {
                    const active = custom.wheelColor.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        aria-label={`Wheel finish ${sw.label}`}
                        title={sw.label}
                        onClick={() => setCustom((prev) => ({ ...prev, wheelColor: sw.hex }))}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                          active ? 'border-white scale-110' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Rim Style & Headlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-zinc-300">Rim Style</span>
                  <div className="flex gap-1 bg-black/35 p-0.5 rounded-lg">
                    {RIM_STYLES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setCustom((prev) => ({ ...prev, rimStyle: r.id as RimStyleId }))}
                        className={`flex-1 px-1.5 py-1.5 text-[10.5px] font-medium rounded-md cursor-pointer ${
                          custom.rimStyle === r.id ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-zinc-300">Headlights</span>
                  <div className="flex gap-1 bg-black/35 p-0.5 rounded-lg">
                    {HEADLIGHT_STYLES.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() =>
                          setCustom((prev) => ({ ...prev, headlightStyle: h.id as HeadlightStyleId }))
                        }
                        className={`flex-1 px-1.5 py-1.5 text-[10.5px] font-medium rounded-md cursor-pointer ${
                          custom.headlightStyle === h.id ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {h.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApply(selectedId, custom)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563a1] hover:bg-[#2f73b8] text-white font-display text-sm font-semibold tracking-[0.06em] uppercase cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Apply & Drive</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
