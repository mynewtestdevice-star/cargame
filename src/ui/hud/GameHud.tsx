import React from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Fuel,
  Lightbulb,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Pause,
  Power,
  RotateCcw,
} from 'lucide-react';
import { CAMERA_PRESET_ORDER, CAMERA_PRESETS, type CameraModeId } from '../../game/cameras/cameraMath';
import {
  GRAPHICS_PRESET_ORDER,
  GRAPHICS_PRESETS,
  type GraphicsPresetId,
} from '../../game/engine/graphicsConfig';
import type { GpsRoute } from '../../game/navigation/gpsRouter';
import type { MinimapMode } from '../../game/settings/gameSettings';
import {
  TRAFFIC_DENSITY_ORDER,
  TRAFFIC_DENSITY_PRESETS,
  type TrafficDensity,
} from '../../game/traffic/types';
import type { TransmissionGear, VehicleTelemetry } from '../../game/vehicles/vehiclePhysics';
import { Minimap } from './Minimap';

interface GameHudProps {
  visible: boolean;
  isMobile: boolean;
  controlsExpanded: boolean;
  cameraMode: CameraModeId;
  graphicsPreset: GraphicsPresetId;
  trafficDensity: TrafficDensity;
  telemetry: VehicleTelemetry;
  showSpeedometer: boolean;
  showMinimap: boolean;
  minimapMode: MinimapMode;
  minimapZoom: number;
  gpsRoute: GpsRoute | null;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  onSelectCamera: (mode: CameraModeId) => void;
  onCycleCamera: () => void;
  onSelectGraphics: (preset: GraphicsPresetId) => void;
  onSelectTraffic: (density: TrafficDensity) => void;
  onToggleMinimapMode: () => void;
  onMinimapZoomChange: (zoom: number) => void;
  onOpenWorldMap: () => void;
  onOpenGarage: () => void;
  onResetCar: () => void;
  onToggleHeadlights: () => void;
  onTogglePause: () => void;
  onToggleControls: () => void;
  onToggleFullscreen: () => void;
}

const GEARS: readonly TransmissionGear[] = ['P', 'R', 'N', 'D'];

export const GameHud: React.FC<GameHudProps> = ({
  visible,
  isMobile,
  controlsExpanded,
  cameraMode,
  graphicsPreset,
  trafficDensity,
  telemetry,
  showSpeedometer,
  showMinimap,
  minimapMode,
  minimapZoom,
  gpsRoute,
  isFullscreen,
  fullscreenSupported,
  onSelectCamera,
  onCycleCamera,
  onSelectGraphics,
  onSelectTraffic,
  onToggleMinimapMode,
  onMinimapZoomChange,
  onOpenWorldMap,
  onOpenGarage,
  onResetCar,
  onToggleHeadlights,
  onTogglePause,
  onToggleControls,
  onToggleFullscreen,
}) => {
  if (!visible) return null;

  const rpmRatio = Math.max(0, Math.min(1, telemetry.rpm / Math.max(1, telemetry.maxRpm)));
  const isRedline = rpmRatio > 0.85;
  const fuelPct = Math.max(0, Math.min(100, Math.round(telemetry.fuelLevel)));
  const fuelLow = fuelPct <= 25;
  const fuelCritical = fuelPct <= 10;
  const gearBadgeLabel =
    telemetry.gear === 'D' ? `D${telemetry.forwardGearIndex}` : telemetry.gear;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* Top Perimeter Bar */}
      <div
        className="flex items-start justify-between gap-2 px-3 sm:px-6 pt-3.5 sm:pt-5"
        style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
      >
        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="hidden sm:inline-block font-display text-sm font-semibold tracking-[0.18em] uppercase text-white whitespace-nowrap shrink-0 px-3 py-1.5 rounded-lg bg-[#0b1017]/78 border border-white/14 w-fit">
            Meridian Drive
          </span>

          {/* Desktop refueling / empty fuel live badge */}
          {!isMobile && (telemetry.isRefueling || !telemetry.engineOn) && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium w-fit ${
                telemetry.isRefueling
                  ? 'bg-[#132a20]/90 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#2e1518]/92 border-red-400/50 text-red-200'
              }`}
            >
              <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {telemetry.isRefueling
                  ? `Refueling at ${telemetry.nearbyGasStation ?? 'Station'}...`
                  : 'Out of fuel — Reset or visit a Gas Station'}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto shrink-0">
          {isMobile && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-camera-button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              aria-label="Switch camera mode"
              title="Switch camera"
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/82 hover:bg-[#131b26]/95 text-[#7cb8f2] border border-[#3b82c4]/45 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-map-button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenWorldMap();
            }}
            aria-label="Open world map"
            title="World Map & GPS (M)"
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/82 hover:bg-[#131b26]/95 text-zinc-100 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-garage-button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenGarage();
            }}
            aria-label="Open vehicle garage"
            title="Vehicle Garage (G)"
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/82 hover:bg-[#131b26]/95 text-zinc-100 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
          >
            <Car className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-pressed={telemetry.headlightsOn}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleHeadlights();
            }}
            aria-label={telemetry.headlightsOn ? 'Turn headlights off' : 'Turn headlights on'}
            title="Toggle headlights (H)"
            className={`flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer ${
              telemetry.headlightsOn
                ? 'bg-[#2a2417]/90 border-amber-400/50 text-amber-300 hover:bg-[#362e1d]/95'
                : 'bg-[#0b1017]/80 border-white/15 text-zinc-300 hover:bg-[#131b26]/92 hover:text-white'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCar();
            }}
            aria-label="Reset car position"
            title="Reset car (R)"
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/80 hover:bg-[#131b26]/92 text-zinc-100 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause game"
            title="Pause (Esc)"
            className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/80 hover:bg-[#131b26]/92 text-zinc-100 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>

          {fullscreenSupported && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#0b1017]/80 hover:bg-[#131b26]/92 text-zinc-100 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile second-row telemetry (aligned with Minimap on the right) */}
      {isMobile && (
        <div
          className="fixed left-3 flex flex-col gap-1.5 pointer-events-none"
          style={{ top: 'calc(max(0.875rem, env(safe-area-inset-top)) + 2.65rem)' }}
        >
          {showSpeedometer && (
            <div
              data-testid="mobile-speedometer"
              data-camera-mode={cameraMode}
              data-speed-kmh={telemetry.speedKmh}
              data-gear={gearBadgeLabel}
              data-fuel={fuelPct}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b1017]/82 border border-white/14 w-fit"
              aria-label="Vehicle speed, gear, and fuel"
            >
              <span className="font-display text-lg font-semibold tabular-nums text-white leading-none">
                {telemetry.speedKmh}
              </span>
              <span className="text-[9.5px] tracking-[0.06em] text-zinc-400">KM/H</span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span
                className={`font-display text-xs font-semibold tabular-nums ${
                  telemetry.gear === 'R'
                    ? 'text-amber-400'
                    : telemetry.gear === 'D'
                    ? 'text-[#5aa6ee]'
                    : 'text-zinc-200'
                }`}
              >
                {gearBadgeLabel}
              </span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span
                className={`flex items-center gap-0.5 text-[10.5px] font-medium tabular-nums ${
                  fuelCritical ? 'text-red-400' : fuelLow ? 'text-amber-300' : 'text-zinc-300'
                }`}
              >
                <Fuel className="w-3 h-3" aria-hidden="true" />
                {fuelPct}%
              </span>
            </div>
          )}

          {(telemetry.isRefueling || !telemetry.engineOn) && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium w-fit max-w-[230px] ${
                telemetry.isRefueling
                  ? 'bg-[#132a20]/90 border-emerald-400/45 text-emerald-200'
                  : 'bg-[#2e1518]/92 border-red-400/50 text-red-200'
              }`}
            >
              <Fuel className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {telemetry.isRefueling
                  ? `Refueling at ${telemetry.nearbyGasStation ?? 'Station'}...`
                  : 'Out of fuel — Reset or visit Station'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Live Minimap (Mobile positions top-right clear of controls; Desktop sits bottom-left) */}
      {isMobile && (
        <Minimap
          visible={showMinimap}
          isMobile={true}
          playerX={telemetry.x}
          playerZ={telemetry.z}
          headingRad={telemetry.headingRad}
          mode={minimapMode}
          zoom={minimapZoom}
          gpsRoute={gpsRoute}
          onToggleMode={onToggleMinimapMode}
          onZoomChange={onMinimapZoomChange}
          onOpenWorldMap={onOpenWorldMap}
        />
      )}

      {/* Bottom Row: Desktop Minimap + Collapsible Control Dock + Pro Speedometer Cluster */}
      {!isMobile && (
        <div
          className="relative flex items-end justify-center px-3 sm:px-6 pb-3 sm:pb-4"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          {/* Desktop Live Minimap bottom-left */}
          <Minimap
            visible={showMinimap}
            isMobile={false}
            playerX={telemetry.x}
            playerZ={telemetry.z}
            headingRad={telemetry.headingRad}
            mode={minimapMode}
            zoom={minimapZoom}
            gpsRoute={gpsRoute}
            onToggleMode={onToggleMinimapMode}
            onZoomChange={onMinimapZoomChange}
            onOpenWorldMap={onOpenWorldMap}
          />

          <div className="flex flex-col items-center pointer-events-auto max-w-full">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleControls();
              }}
              aria-expanded={controlsExpanded}
              aria-label={controlsExpanded ? 'Hide controls' : 'Show controls'}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium tracking-[0.04em] text-zinc-200 bg-[#0b1017]/86 hover:bg-[#131b26]/95 border border-white/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] cursor-pointer whitespace-nowrap ${
                controlsExpanded ? 'rounded-t-lg border-b-0' : 'rounded-lg'
              }`}
            >
              {controlsExpanded ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hide Controls</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Show Controls</span>
                </>
              )}
            </button>

            {controlsExpanded && (
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 bg-[#0b1017]/88 border border-white/15 rounded-xl shadow-lg max-w-[94vw]">
                {/* Camera Mode Selector */}
                <div
                  role="group"
                  aria-label="Camera mode"
                  data-camera-mode={cameraMode}
                  className="flex items-center gap-1.5 shrink-0 max-w-full"
                >
                  <span className="hidden xl:inline text-[11px] font-medium text-zinc-400 mr-0.5 whitespace-nowrap">
                    Camera
                  </span>
                  <div className="flex items-center justify-center gap-0.5 p-0.5 bg-black/35 rounded-lg flex-wrap sm:flex-nowrap">
                    {CAMERA_PRESET_ORDER.map((id) => {
                      const active = cameraMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          tabIndex={-1}
                          aria-pressed={active}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onSelectCamera(id);
                          }}
                          className={`px-2 py-1.5 text-[10.5px] sm:text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] ${
                            active
                              ? 'bg-[#2563a1] text-white'
                              : 'text-zinc-300 hover:text-white hover:bg-white/8'
                          }`}
                        >
                          {CAMERA_PRESETS[id].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hidden sm:block w-px h-5 bg-white/12 shrink-0" aria-hidden="true" />

                {/* Graphics Quality Preset Selector */}
                <div
                  role="group"
                  aria-label="Graphics quality"
                  className="flex items-center gap-1.5 shrink-0"
                >
                  <span className="hidden xl:inline text-[11px] font-medium text-zinc-400 mr-0.5 whitespace-nowrap">
                    Graphics
                  </span>
                  <div className="flex items-center gap-0.5 p-0.5 bg-black/35 rounded-lg">
                    {GRAPHICS_PRESET_ORDER.map((id) => {
                      const active = graphicsPreset === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          tabIndex={-1}
                          aria-pressed={active}
                          title={GRAPHICS_PRESETS[id].description}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onSelectGraphics(id);
                          }}
                          className={`px-1.5 sm:px-2 py-1.5 text-[10.5px] sm:text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] ${
                            active
                              ? 'bg-[#2563a1] text-white'
                              : 'text-zinc-300 hover:text-white hover:bg-white/8'
                          }`}
                        >
                          {GRAPHICS_PRESETS[id].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="hidden sm:block w-px h-5 bg-white/12 shrink-0" aria-hidden="true" />

                {/* AI Traffic Density Selector */}
                <div
                  role="group"
                  aria-label="Traffic density"
                  data-traffic-density={trafficDensity}
                  className="flex items-center gap-1.5 shrink-0"
                >
                  <span className="hidden xl:inline text-[11px] font-medium text-zinc-400 mr-0.5 whitespace-nowrap">
                    Traffic
                  </span>
                  <div className="flex items-center gap-0.5 p-0.5 bg-black/35 rounded-lg">
                    {TRAFFIC_DENSITY_ORDER.map((id) => {
                      const active = trafficDensity === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          tabIndex={-1}
                          aria-pressed={active}
                          title={`Traffic: ${TRAFFIC_DENSITY_PRESETS[id].label}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onSelectTraffic(id);
                          }}
                          className={`px-1.5 sm:px-2 py-1.5 text-[10.5px] sm:text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4e95db] ${
                            active
                              ? 'bg-[#2563a1] text-white'
                              : 'text-zinc-300 hover:text-white hover:bg-white/8'
                          }`}
                        >
                          {TRAFFIC_DENSITY_PRESETS[id].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {controlsExpanded && (
              <p
                className="hidden sm:block mt-1.5 text-[11px] text-zinc-100/85 tracking-[0.02em] whitespace-nowrap"
                style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.78)' }}
              >
                WASD Drive · Space Handbrake · H Lights · M Map · G Garage · C Camera · R Reset · Esc Pause
              </p>
            )}
          </div>

          {/* Desktop Professional Speedometer / Fuel / Telemetry Cluster */}
          {showSpeedometer && (
            <div
              data-testid="speedometer-cluster"
              data-camera-mode={cameraMode}
              data-speed-kmh={telemetry.speedKmh}
              data-gear={gearBadgeLabel}
              data-vehicle-name={telemetry.vehicleName}
              data-fuel={fuelPct}
              data-engine={telemetry.engineOn ? 'on' : 'off'}
              data-headlights={telemetry.headlightsOn ? 'on' : 'off'}
              data-braking={telemetry.isBraking ? 'true' : 'false'}
              data-handbrake={telemetry.isHandbraking ? 'true' : 'false'}
              data-reversing={telemetry.isReversing ? 'true' : 'false'}
              data-traffic-density={trafficDensity}
              className="hidden sm:flex flex-col gap-1.5 absolute right-6 bottom-[6.25rem] xl:bottom-4 w-[206px] px-3.5 py-2.5 rounded-xl bg-[#0b1017]/90 border border-white/15 shadow-lg"
            >
              {/* Vehicle name & transmission mode */}
              <div className="flex items-center justify-between text-[10px] tracking-[0.08em] uppercase">
                <span className="font-semibold text-zinc-200 truncate">{telemetry.vehicleName}</span>
                <span className="text-[#5aa6ee] font-semibold">AUTO</span>
              </div>

              <div className="flex items-end justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-semibold leading-none tabular-nums text-white">
                    {telemetry.speedKmh}
                  </span>
                  <span className="text-[10px] font-medium tracking-[0.08em] text-zinc-400">
                    KM/H
                  </span>
                </div>

                <span
                  className={`font-display text-sm font-semibold tabular-nums leading-none pb-0.5 ${
                    telemetry.gear === 'R'
                      ? 'text-amber-400'
                      : telemetry.gear === 'D'
                      ? 'text-[#5aa6ee]'
                      : 'text-zinc-200'
                  }`}
                >
                  {gearBadgeLabel}
                </span>
              </div>

              {/* RPM bar */}
              <div className="relative h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full origin-left transition-transform duration-75 ${
                    isRedline ? 'bg-red-500' : 'bg-[#3b82c4]'
                  }`}
                  style={{ transform: `scaleX(${rpmRatio})` }}
                />
              </div>

              {/* P / R / N / D + RPM readout */}
              <div className="flex items-center justify-between pt-0.5">
                {GEARS.map((g) => {
                  const active = telemetry.gear === g;
                  return (
                    <span
                      key={g}
                      className={`font-display text-[11px] font-semibold px-1.5 py-0.5 rounded leading-none ${
                        active
                          ? g === 'R'
                            ? 'bg-amber-500/25 text-amber-300'
                            : g === 'D'
                            ? 'bg-[#2563a1]/45 text-white'
                            : 'bg-white/16 text-white'
                          : 'text-zinc-500'
                      }`}
                    >
                      {g}
                    </span>
                  );
                })}
                <span className="text-[10px] tabular-nums text-zinc-400 pl-1">
                  {telemetry.rpm}
                </span>
              </div>

              {/* Fuel Gauge */}
              <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                <Fuel
                  className={`w-3 h-3 shrink-0 ${
                    fuelCritical ? 'text-red-400' : fuelLow ? 'text-amber-300' : 'text-zinc-400'
                  }`}
                  aria-hidden="true"
                />
                <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      fuelCritical ? 'bg-red-500' : fuelLow ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${fuelPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium tabular-nums text-zinc-300 w-7 text-right">
                  {fuelPct}%
                </span>
              </div>

              {/* Live status indicators: Lights / Handbrake / Engine */}
              <div className="flex items-center justify-between text-[9.5px] font-semibold tracking-[0.06em] uppercase pt-0.5">
                <span className={telemetry.headlightsOn ? 'text-amber-300' : 'text-zinc-500'}>
                  HL {telemetry.headlightsOn ? 'ON' : 'OFF'}
                </span>
                <span className={telemetry.isHandbraking ? 'text-red-400' : 'text-zinc-500'}>
                  HB {telemetry.isHandbraking ? 'ON' : 'OFF'}
                </span>
                <span
                  className={`flex items-center gap-0.5 ${
                    telemetry.engineOn ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  <Power className="w-2.5 h-2.5" aria-hidden="true" />
                  {telemetry.engineOn ? 'ENG' : 'OFF'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
