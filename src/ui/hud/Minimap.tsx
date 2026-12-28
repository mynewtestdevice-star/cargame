import React, { useEffect, useRef } from 'react';
import { Compass, Maximize2, Minus, Navigation, Plus } from 'lucide-react';
import { formatDistance, formatEta, GAS_STATIONS, type GpsRoute } from '../../game/navigation/gpsRouter';
import type { MinimapMode } from '../../game/settings/gameSettings';
import {
  DISTRICTS,
  ROAD_SEGMENTS,
  ROUNDABOUTS,
  WATER_BODIES,
} from '../../game/world/worldNetwork';

interface MinimapProps {
  visible: boolean;
  isMobile: boolean;
  playerX: number;
  playerZ: number;
  headingRad: number;
  mode: MinimapMode;
  zoom: number;
  gpsRoute: GpsRoute | null;
  onToggleMode: () => void;
  onZoomChange: (zoom: number) => void;
  onOpenWorldMap: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({
  visible,
  isMobile,
  playerX,
  playerZ,
  headingRad,
  mode,
  zoom,
  gpsRoute,
  onToggleMode,
  onZoomChange,
  onOpenWorldMap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = isMobile ? 92 : 168;

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size * 0.5;
    const cy = size * 0.5;
    // Pixels per world meter
    const scale = (isMobile ? 0.34 : 0.44) * zoom;

    ctx.fillStyle = '#0c131c';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    if (mode === 'rotating') {
      // Rotate world so vehicle forward direction always points straight UP on minimap
      ctx.rotate(headingRad);
    }

    const toLocal = (wx: number, wz: number) => ({
      x: (wx - playerX) * scale,
      y: (wz - playerZ) * scale,
    });

    // Subtle district zone tints
    for (const d of DISTRICTS) {
      const p1 = toLocal(d.bounds.minX, d.bounds.minZ);
      const p2 = toLocal(d.bounds.maxX, d.bounds.maxZ);
      ctx.fillStyle =
        d.id === 'park'
          ? 'rgba(46, 168, 133, 0.14)'
          : d.id === 'countryside'
          ? 'rgba(95, 160, 94, 0.10)'
          : d.id === 'industrial'
          ? 'rgba(201, 122, 64, 0.08)'
          : 'rgba(148, 163, 184, 0.05)';
      ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
    }

    // Water bodies
    for (const w of WATER_BODIES) {
      const p = toLocal(w.x, w.z);
      ctx.fillStyle = '#1e5b88';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w.radiusX * scale, w.radiusZ * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Roads
    ctx.lineCap = 'butt';
    for (const r of ROAD_SEGMENTS) {
      const p = toLocal(r.centerX, r.centerZ);
      const wPx = Math.max(2, r.width * scale);
      const lenPx = r.length * scale;
      ctx.fillStyle =
        r.kind === 'highway' || r.kind === 'six_lane' || r.kind === 'ramp'
          ? '#6b7785'
          : r.kind === 'bridge'
          ? '#8b97a6'
          : '#434d5a';
      if (r.axis === 'x') {
        ctx.fillRect(p.x - lenPx * 0.5, p.y - wPx * 0.5, lenPx, wPx);
      } else {
        ctx.fillRect(p.x - wPx * 0.5, p.y - lenPx * 0.5, wPx, lenPx);
      }
    }

    // Roundabouts
    for (const rb of ROUNDABOUTS) {
      const p = toLocal(rb.x, rb.z);
      ctx.fillStyle = '#434d5a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rb.outerRadius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b3528';
      ctx.beginPath();
      ctx.arc(p.x, p.y, rb.innerRadius * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active GPS route polyline
    if (gpsRoute && gpsRoute.waypoints.length >= 2) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = isMobile ? 2.5 : 3.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      gpsRoute.waypoints.forEach((pt, idx) => {
        const lp = toLocal(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(lp.x, lp.y);
        else ctx.lineTo(lp.x, lp.y);
      });
      ctx.stroke();

      const dp = toLocal(gpsRoute.destination.x, gpsRoute.destination.z);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Gas stations markers
    for (const gs of GAS_STATIONS) {
      const gp = toLocal(gs.x, gs.z);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(gp.x, gp.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0b1017';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.restore();

    // Player chevron arrow
    ctx.save();
    ctx.translate(cx, cy);
    if (mode === 'north-up') {
      ctx.rotate(-headingRad);
    }
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North badge in rotating mode
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const nAng = mode === 'rotating' ? -Math.PI * 0.5 + headingRad : -Math.PI * 0.5;
    const nr = size * 0.5 - 10;
    ctx.fillText('N', cx + Math.cos(nAng) * nr, cy + Math.sin(nAng) * nr);
  }, [visible, size, isMobile, playerX, playerZ, headingRad, mode, zoom, gpsRoute]);

  if (!visible) return null;

  return (
    <div
      data-testid="minimap-container"
      data-minimap-mode={mode}
      className={`pointer-events-auto flex flex-col gap-1 ${
        isMobile ? 'absolute right-3' : 'absolute left-6 bottom-[6.25rem] xl:bottom-4'
      }`}
      style={
        isMobile
          ? { top: 'calc(max(0.875rem, env(safe-area-inset-top)) + 2.65rem)' }
          : undefined
      }
    >
      {/* Active GPS route compact readout */}
      {gpsRoute && !isMobile && (
        <div
          data-testid="minimap-gps-banner"
          className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#0b1017]/90 border border-[#38bdf8]/40 text-[10.5px] text-zinc-100 w-[168px]"
        >
          <span className="flex items-center gap-1 text-[#38bdf8] font-medium truncate">
            <Navigation className="w-3 h-3 shrink-0" aria-hidden="true" />
            {gpsRoute.arrived ? 'Arrived' : formatDistance(gpsRoute.remainingDistanceM)}
          </span>
          {!gpsRoute.arrived && (
            <span className="tabular-nums text-zinc-300 shrink-0">{formatEta(gpsRoute.etaSeconds)}</span>
          )}
        </div>
      )}

      <div className="relative rounded-xl overflow-hidden border border-white/18 bg-[#0b1017]/90 shadow-lg">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenWorldMap();
          }}
          aria-label="Open full world map"
          title="Open World Map (M)"
          className="block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db]"
        >
          <canvas
            ref={canvasRef}
            data-testid="minimap-canvas"
            style={{ width: size, height: size, display: 'block' }}
          />
        </button>

        {/* Compact corner actions on desktop minimap */}
        {!isMobile && (
          <div className="absolute top-1.5 right-1.5 flex flex-col gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMode();
              }}
              aria-label={mode === 'rotating' ? 'Switch minimap to north-up' : 'Switch minimap to rotating'}
              title={mode === 'rotating' ? 'Heading-up' : 'North-up'}
              className="w-6 h-6 flex items-center justify-center rounded-md bg-[#0b1017]/88 border border-white/15 text-zinc-200 hover:text-white cursor-pointer"
            >
              <Compass className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenWorldMap();
              }}
              aria-label="Expand world map"
              title="Expand Map"
              className="w-6 h-6 flex items-center justify-center rounded-md bg-[#0b1017]/88 border border-white/15 text-zinc-200 hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {!isMobile && (
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onZoomChange(Math.max(0.6, Math.round((zoom - 0.25) * 100) / 100));
              }}
              aria-label="Zoom out minimap"
              className="w-5 h-5 flex items-center justify-center rounded bg-[#0b1017]/88 border border-white/15 text-zinc-200 hover:text-white cursor-pointer"
            >
              <Minus className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onZoomChange(Math.min(2.2, Math.round((zoom + 0.25) * 100) / 100));
              }}
              aria-label="Zoom in minimap"
              className="w-5 h-5 flex items-center justify-center rounded bg-[#0b1017]/88 border border-white/15 text-zinc-200 hover:text-white cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
