import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Fuel, Minus, Navigation, Plus, Trash2, X } from 'lucide-react';
import {
  formatDistance,
  formatEta,
  GAS_STATIONS,
  type GpsPoint,
  type GpsRoute,
} from '../../game/navigation/gpsRouter';
import {
  DISTRICTS,
  OPEN_WORLD_BOUNDS,
  ROAD_SEGMENTS,
  ROUNDABOUTS,
  WATER_BODIES,
} from '../../game/world/worldNetwork';

interface WorldMapModalProps {
  visible: boolean;
  playerX: number;
  playerZ: number;
  headingRad: number;
  gpsRoute: GpsRoute | null;
  onSetDestination: (point: GpsPoint, label?: string) => void;
  onClearDestination: () => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  visible,
  playerX,
  playerZ,
  headingRad,
  gpsRoute,
  onSetDestination,
  onClearDestination,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [camX, setCamX] = useState(0);
  const [camZ, setCamZ] = useState(-30);
  const [zoom, setZoom] = useState(0.58); // px per world meter
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; baseCamX: number; baseCamZ: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    baseCamX: 0,
    baseCamZ: 0,
  });

  useEffect(() => {
    if (visible) {
      setCamX(playerX * 0.35);
      setCamZ(playerZ * 0.35 - 20);
    }
  }, [visible, playerX, playerZ]);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const render = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const toScreen = (wx: number, wz: number) => ({
        x: cx + (wx - camX) * zoom,
        y: cy + (wz - camZ) * zoom,
      });

      ctx.fillStyle = '#090e15';
      ctx.fillRect(0, 0, w, h);

      // Outer world boundary frame
      const bMin = toScreen(OPEN_WORLD_BOUNDS.minX, OPEN_WORLD_BOUNDS.minZ);
      const bMax = toScreen(OPEN_WORLD_BOUNDS.maxX, OPEN_WORLD_BOUNDS.maxZ);
      ctx.fillStyle = '#111a24';
      ctx.fillRect(bMin.x, bMin.y, bMax.x - bMin.x, bMax.y - bMin.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bMin.x, bMin.y, bMax.x - bMin.x, bMax.y - bMin.y);

      // District zones
      for (const d of DISTRICTS) {
        const p1 = toScreen(d.bounds.minX, d.bounds.minZ);
        const p2 = toScreen(d.bounds.maxX, d.bounds.maxZ);
        ctx.fillStyle =
          d.id === 'park'
            ? 'rgba(46, 168, 133, 0.16)'
            : d.id === 'countryside'
            ? 'rgba(95, 160, 94, 0.12)'
            : d.id === 'industrial'
            ? 'rgba(201, 122, 64, 0.10)'
            : d.id === 'highway'
            ? 'rgba(216, 163, 58, 0.08)'
            : 'rgba(148, 163, 184, 0.06)';
        ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      }

      // Water lakes
      for (const wb of WATER_BODIES) {
        const p = toScreen(wb.x, wb.z);
        ctx.fillStyle = '#1d5d8c';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, wb.radiusX * zoom, wb.radiusZ * zoom, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Road segments
      for (const r of ROAD_SEGMENTS) {
        const p = toScreen(r.centerX, r.centerZ);
        const wPx = Math.max(2.5, r.width * zoom);
        const lenPx = r.length * zoom;
        ctx.fillStyle =
          r.kind === 'highway' || r.kind === 'six_lane' || r.kind === 'ramp'
            ? '#7c8896'
            : r.kind === 'bridge'
            ? '#9aa8b8'
            : r.kind === 'tunnel'
            ? '#525f70'
            : '#475361';
        if (r.axis === 'x') {
          ctx.fillRect(p.x - lenPx * 0.5, p.y - wPx * 0.5, lenPx, wPx);
        } else {
          ctx.fillRect(p.x - wPx * 0.5, p.y - lenPx * 0.5, wPx, lenPx);
        }
      }

      // Roundabouts
      for (const rb of ROUNDABOUTS) {
        const p = toScreen(rb.x, rb.z);
        ctx.fillStyle = '#475361';
        ctx.beginPath();
        ctx.arc(p.x, p.y, rb.outerRadius * zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#193528';
        ctx.beginPath();
        ctx.arc(p.x, p.y, rb.innerRadius * zoom, 0, Math.PI * 2);
        ctx.fill();
      }

      // District labels
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 11px sans-serif';
      for (const d of DISTRICTS) {
        const labelZ = d.id === 'park' ? d.center.z - 84 : d.center.z;
        const cp = toScreen(d.center.x, labelZ);
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillText(d.name.toUpperCase(), cp.x + 1, cp.y + 1);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(d.name.toUpperCase(), cp.x, cp.y);
      }

      // Gas stations
      for (const gs of GAS_STATIONS) {
        const gp = toScreen(gs.x, gs.z);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(gp.x, gp.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090e15';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#090e15';
        ctx.font = '700 8px sans-serif';
        ctx.fillText('F', gp.x, gp.y + 0.5);
      }

      // Active GPS route
      if (gpsRoute && gpsRoute.waypoints.length >= 2) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        gpsRoute.waypoints.forEach((pt, i) => {
          const sp = toScreen(pt.x, pt.z);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();

        const dp = toScreen(gpsRoute.destination.x, gpsRoute.destination.z);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Player position chevron
      const pp = toScreen(playerX, playerZ);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(-headingRad);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(container);
    return () => ro.disconnect();
  }, [visible, camX, camZ, zoom, playerX, playerZ, headingRad, gpsRoute]);

  if (!visible) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      baseCamX: camX,
      baseCamZ: camZ,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 6) dragRef.current.moved = true;
    setCamX(Math.max(-520, Math.min(520, dragRef.current.baseCamX - dx / zoom)));
    setCamZ(Math.max(-480, Math.min(480, dragRef.current.baseCamZ - dy / zoom)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!wasClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = camX + (e.clientX - rect.left - rect.width * 0.5) / zoom;
    const wz = camZ + (e.clientY - rect.top - rect.height * 0.5) / zoom;
    onSetDestination({
      x: Math.max(OPEN_WORLD_BOUNDS.minX + 20, Math.min(OPEN_WORLD_BOUNDS.maxX - 20, wx)),
      z: Math.max(OPEN_WORLD_BOUNDS.minZ + 20, Math.min(OPEN_WORLD_BOUNDS.maxZ - 20, wz)),
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY > 0 ? 0.88 : 1.14;
    setZoom((z) => Math.max(0.32, Math.min(1.6, z * factor)));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="world-map-title"
      className="fixed inset-0 z-50 flex flex-col bg-[#080d14]/96 p-3 sm:p-5"
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-3 pb-3">
        <div className="flex flex-col">
          <h2
            id="world-map-title"
            className="font-display text-lg font-semibold tracking-[0.16em] uppercase text-white"
          >
            World Map & GPS
          </h2>
          <span className="text-xs text-zinc-400">
            Click or tap anywhere to set a road-following GPS destination. Drag to pan, scroll to zoom.
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close world map"
          className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/8 hover:bg-white/15 border border-white/14 text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main interactive map canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-white/14">
        <canvas
          ref={canvasRef}
          data-testid="world-map-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          className="w-full h-full touch-none cursor-crosshair block"
        />

        {/* Quick zoom & recenter buttons */}
        <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCamX(playerX);
              setCamZ(playerZ);
            }}
            aria-label="Center map on player"
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#0b1017]/90 border border-white/16 text-zinc-100 hover:bg-[#131b26] cursor-pointer"
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, z * 1.2))}
            aria-label="Zoom in world map"
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#0b1017]/90 border border-white/16 text-zinc-100 hover:bg-[#131b26] cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.32, z * 0.82))}
            aria-label="Zoom out world map"
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-[#0b1017]/90 border border-white/16 text-zinc-100 hover:bg-[#131b26] cursor-pointer"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Active route readout card */}
        {gpsRoute && (
          <div
            data-testid="world-map-route-card"
            className="absolute left-3 top-3 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[#0b1017]/92 border border-[#38bdf8]/45 shadow-lg"
          >
            <Navigation className="w-4 h-4 text-[#38bdf8] shrink-0" aria-hidden="true" />
            <div className="flex flex-col leading-tight">
              <span className="text-xs font-semibold text-white">{gpsRoute.destinationLabel}</span>
              <span className="text-[11px] tabular-nums text-zinc-300">
                {gpsRoute.arrived
                  ? 'Destination reached'
                  : `${formatDistance(gpsRoute.remainingDistanceM)} · ETA ${formatEta(gpsRoute.etaSeconds)}`}
              </span>
            </div>
            <button
              type="button"
              onClick={onClearDestination}
              aria-label="Clear GPS route"
              className="p-1.5 rounded-md hover:bg-white/12 text-zinc-300 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Quick POI shortcuts */}
      <div className="flex items-center flex-wrap gap-2 pt-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-400 mr-1">
          Quick Route:
        </span>
        {GAS_STATIONS.map((gs) => (
          <button
            key={gs.id}
            type="button"
            onClick={() => onSetDestination({ x: gs.x, z: gs.z }, gs.name)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#241e12] hover:bg-[#332a17] border border-amber-400/35 text-xs text-amber-200 cursor-pointer"
          >
            <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{gs.name}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => onSetDestination({ x: 320, z: -46 }, 'Meridian Lake Bridge')}
          className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs text-zinc-100 cursor-pointer"
        >
          Meridian Lake Bridge
        </button>
        <button
          type="button"
          onClick={() => onSetDestination({ x: 0, z: -360 }, 'Meridian Expressway')}
          className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs text-zinc-100 cursor-pointer"
        >
          Expressway
        </button>
        <button
          type="button"
          onClick={() => onSetDestination({ x: 0, z: -46 }, 'Downtown Center')}
          className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs text-zinc-100 cursor-pointer"
        >
          Downtown
        </button>
      </div>
    </div>
  );
};
