import { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Map as MapIcon, Play } from 'lucide-react';
import { GameViewport, type GameViewportHandle } from './components/GameViewport';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { VEHICLE_SPAWN } from './config/appConfig';
import type { CameraModeId } from './game/cameras/cameraMath';
import {
  loadMobileSettings,
  saveMobileSettings,
  type MobileControlSettings,
} from './game/controls/mobileSettings';
import type { VehicleInputState } from './game/controls/types';
import type { GraphicsPresetId } from './game/engine/graphicsConfig';
import {
  buildGpsRoute,
  updateGpsProgress,
  type GpsPoint,
  type GpsRoute,
} from './game/navigation/gpsRouter';
import {
  loadGameSettings,
  saveGameSettings,
  type GameSettings,
} from './game/settings/gameSettings';
import type { TrafficDensity } from './game/traffic/types';
import {
  getVehicleEntry,
  type VehicleCustomization,
  type VehicleId,
} from './game/vehicles/vehicleCatalog';
import type { VehicleTelemetry } from './game/vehicles/vehiclePhysics';
import { useFullscreen } from './hooks/useFullscreen';
import { useViewportInfo } from './hooks/useViewportInfo';
import { GameHud } from './ui/hud/GameHud';
import { GarageModal } from './ui/menus/GarageModal';
import { LoadingScreen } from './ui/menus/LoadingScreen';
import { PauseModal } from './ui/menus/PauseModal';
import { WorldMapModal } from './ui/menus/WorldMapModal';
import { MobileDrivingControls } from './ui/mobile/MobileDrivingControls';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const viewportRef = useRef<GameViewportHandle | null>(null);
  const autostart = shouldAutostart();
  const initialSettingsRef = useRef<GameSettings>(loadGameSettings());
  const initialVehicle = getVehicleEntry(initialSettingsRef.current.selectedVehicleId);

  const [isLoading, setIsLoading] = useState(!autostart);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Initializing renderer');
  const [sceneReady, setSceneReady] = useState(false);

  const [gameSettings, setGameSettings] = useState<GameSettings>(initialSettingsRef.current);
  const [cameraMode, setCameraMode] = useState<CameraModeId>(
    initialSettingsRef.current.defaultCameraMode
  );
  const [graphicsPreset, setGraphicsPreset] = useState<GraphicsPresetId>(
    initialSettingsRef.current.preferredGraphicsPreset ?? 'high'
  );
  const [trafficDensity, setTrafficDensity] = useState<TrafficDensity>(
    initialSettingsRef.current.preferredTrafficDensity ?? 'medium'
  );
  const [mobileSettings, setMobileSettings] = useState<MobileControlSettings>(loadMobileSettings);
  const [telemetry, setTelemetry] = useState<VehicleTelemetry>({
    speedKmh: 0,
    signedSpeedMs: 0,
    rpm: initialVehicle.profile.transmission.idleRpm,
    maxRpm: initialVehicle.profile.transmission.maxRpm,
    gear: 'P',
    forwardGearIndex: 1,
    isBraking: false,
    isReversing: false,
    isHandbraking: false,
    isDrifting: false,
    headlightsOn: true,
    fuelLevel: 100,
    engineOn: true,
    vehicleId: initialVehicle.id,
    vehicleName: initialVehicle.name,
    x: VEHICLE_SPAWN.x,
    z: VEHICLE_SPAWN.z,
    headingRad: VEHICLE_SPAWN.headingRad,
    isRefueling: false,
    nearbyGasStation: null,
  });

  const [gpsRoute, setGpsRoute] = useState<GpsRoute | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const { isFullscreen, isSupported: fullscreenSupported, toggleFullscreen } = useFullscreen();
  const viewportInfo = useViewportInfo();

  useEffect(() => {
    document.body.dataset.state = isLoading
      ? 'loading'
      : mainMenuOpen
      ? 'menu'
      : garageOpen
      ? 'garage'
      : worldMapOpen
      ? 'map'
      : isPaused
      ? 'paused'
      : 'playing';
  }, [isLoading, isPaused, garageOpen, worldMapOpen, mainMenuOpen]);

  const updateGameSettings = useCallback((patch: Partial<GameSettings>) => {
    setGameSettings((prev) => {
      const next = { ...prev, ...patch };
      saveGameSettings(next);
      viewportRef.current?.applyGameSettings(next);
      return next;
    });
  }, []);

  const handleProgress = useCallback((progress: number, label: string) => {
    setLoadProgress(progress);
    setLoadLabel(label);
  }, []);

  const handleReady = useCallback(
    (initialPreset: GraphicsPresetId, initialTrafficDensity?: TrafficDensity) => {
      const saved = initialSettingsRef.current;
      const resolvedPreset = saved.preferredGraphicsPreset ?? initialPreset;
      const resolvedDensity = saved.preferredTrafficDensity ?? initialTrafficDensity ?? 'medium';

      setGraphicsPreset(resolvedPreset);
      setTrafficDensity(resolvedDensity);
      viewportRef.current?.setTrafficDensity(resolvedDensity);
      viewportRef.current?.applyGameSettings(saved);
      if (saved.defaultCameraMode !== 'chase') {
        viewportRef.current?.setCameraMode(saved.defaultCameraMode);
      }

      setSceneReady(true);
      if (autostart) {
        setIsLoading(false);
        return;
      }
      window.setTimeout(() => {
        setIsLoading(false);
      }, 650);
    },
    [autostart]
  );

  // Sync live GPS progress & automatic off-route recalculation as vehicle moves
  const handleTelemetryChange = useCallback((nextTel: VehicleTelemetry) => {
    setTelemetry(nextTel);
    setGpsRoute((prev) => {
      if (!prev) return null;
      return updateGpsProgress(prev, { x: nextTel.x, z: nextTel.z });
    });
  }, []);

  const handleOpenWorldMap = useCallback(() => {
    setGarageOpen(false);
    setMainMenuOpen(false);
    setWorldMapOpen(true);
    viewportRef.current?.setPaused(true);
  }, []);

  const handleCloseWorldMap = useCallback(() => {
    setWorldMapOpen(false);
    if (!garageOpen && !mainMenuOpen) {
      viewportRef.current?.setPaused(false);
    }
  }, [garageOpen, mainMenuOpen]);

  const handleOpenGarage = useCallback(() => {
    setWorldMapOpen(false);
    setMainMenuOpen(false);
    setGarageOpen(true);
    viewportRef.current?.setPaused(true);
  }, []);

  const handleCloseGarage = useCallback(() => {
    setGarageOpen(false);
    if (!worldMapOpen && !mainMenuOpen) {
      viewportRef.current?.setPaused(false);
    }
  }, [worldMapOpen, mainMenuOpen]);

  const handleApplyGarage = useCallback(
    (vehicleId: VehicleId, customization: VehicleCustomization) => {
      viewportRef.current?.selectVehicle(vehicleId, customization);
      updateGameSettings({ selectedVehicleId: vehicleId, customization });
      setGarageOpen(false);
      viewportRef.current?.setPaused(false);
    },
    [updateGameSettings]
  );

  const handleSetDestination = useCallback(
    (point: GpsPoint, label?: string) => {
      setGpsRoute(buildGpsRoute({ x: telemetry.x, z: telemetry.z }, point, label));
    },
    [telemetry.x, telemetry.z]
  );

  const handleClearDestination = useCallback(() => {
    setGpsRoute(null);
  }, []);

  const handleSelectCamera = useCallback((mode: CameraModeId) => {
    setCameraMode(mode);
    viewportRef.current?.setCameraMode(mode);
  }, []);

  const handleCycleCamera = useCallback(() => {
    viewportRef.current?.cycleCameraMode();
  }, []);

  const handleSelectGraphics = useCallback(
    (preset: GraphicsPresetId) => {
      setGraphicsPreset(preset);
      viewportRef.current?.setGraphicsPreset(preset);
      updateGameSettings({ preferredGraphicsPreset: preset });
    },
    [updateGameSettings]
  );

  const handleSelectTraffic = useCallback(
    (density: TrafficDensity) => {
      setTrafficDensity(density);
      viewportRef.current?.setTrafficDensity(density);
      updateGameSettings({ preferredTrafficDensity: density });
    },
    [updateGameSettings]
  );

  const handleChangeMobileSettings = useCallback((patch: Partial<MobileControlSettings>) => {
    setMobileSettings((prev) => {
      const next = { ...prev, ...patch };
      saveMobileSettings(next);
      return next;
    });
  }, []);

  const handleTouchInput = useCallback((input: VehicleInputState) => {
    viewportRef.current?.setTouchInput(input);
  }, []);

  const handleResetCar = useCallback(() => {
    viewportRef.current?.resetCar();
    setMainMenuOpen(false);
    setWorldMapOpen(false);
    setGarageOpen(false);
  }, []);

  const handleToggleHeadlights = useCallback(() => {
    viewportRef.current?.toggleHeadlights();
  }, []);

  const handleTogglePause = useCallback(() => {
    if (worldMapOpen) {
      handleCloseWorldMap();
      return;
    }
    if (garageOpen) {
      handleCloseGarage();
      return;
    }
    if (mainMenuOpen) return;
    viewportRef.current?.togglePause();
  }, [worldMapOpen, garageOpen, mainMenuOpen, handleCloseWorldMap, handleCloseGarage]);

  const handleResume = useCallback(() => {
    setMainMenuOpen(false);
    setWorldMapOpen(false);
    setGarageOpen(false);
    viewportRef.current?.setPaused(false);
  }, []);

  const handleMainMenu = useCallback(() => {
    setWorldMapOpen(false);
    setGarageOpen(false);
    setMainMenuOpen(true);
    viewportRef.current?.setPaused(true);
  }, []);

  const handleToggleControls = useCallback(() => {
    setControlsExpanded((prev) => !prev);
  }, []);

  const handleToggleMinimapMode = useCallback(() => {
    updateGameSettings({
      minimapMode: gameSettings.minimapMode === 'rotating' ? 'north-up' : 'rotating',
    });
  }, [gameSettings.minimapMode, updateGameSettings]);

  const handleMinimapZoomChange = useCallback(
    (zoom: number) => updateGameSettings({ minimapZoom: zoom }),
    [updateGameSettings]
  );

  const handleWebGLUnavailable = useCallback(() => {
    setWebglUnavailable(true);
    setIsLoading(false);
  }, []);

  // Keyboard shortcuts for M (World Map) and G (Garage)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLoading || webglUnavailable || contextLost || mainMenuOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyM') {
        e.preventDefault();
        if (worldMapOpen) handleCloseWorldMap();
        else handleOpenWorldMap();
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        if (garageOpen) handleCloseGarage();
        else handleOpenGarage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isLoading,
    webglUnavailable,
    contextLost,
    mainMenuOpen,
    worldMapOpen,
    garageOpen,
    handleOpenWorldMap,
    handleCloseWorldMap,
    handleOpenGarage,
    handleCloseGarage,
  ]);

  const modalActive = worldMapOpen || garageOpen || mainMenuOpen || isPaused;

  return (
    <WebGLErrorBoundary>
      <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#090c10]">
        {webglUnavailable ? (
          <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#090c10] text-zinc-100 p-6 text-center gap-4">
            <h1 className="font-display text-2xl tracking-[0.2em] uppercase">Meridian Drive</h1>
            <p className="text-sm text-zinc-400 max-w-md">
              WebGL is required to render the 3D environment. Please enable hardware acceleration or use a modern browser.
            </p>
          </div>
        ) : (
          <GameViewport
            ref={viewportRef}
            initialSettings={initialSettingsRef.current}
            onProgress={handleProgress}
            onReady={handleReady}
            onCameraModeChange={setCameraMode}
            onTrafficDensityChange={setTrafficDensity}
            onTelemetryChange={handleTelemetryChange}
            onPauseChange={setIsPaused}
            onWebGLUnavailable={handleWebGLUnavailable}
            onContextLostChange={setContextLost}
          />
        )}

        {contextLost && (
          <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#090c10]/92 text-zinc-100 p-6 text-center gap-3">
            <p className="font-display text-lg tracking-[0.14em] uppercase">Graphics Context Paused</p>
            <p className="text-xs text-zinc-400 max-w-xs">
              Waiting for the browser to restore the 3D rendering context.
            </p>
          </div>
        )}

        <GameHud
          visible={sceneReady && !isLoading && !mainMenuOpen && !webglUnavailable && !contextLost}
          isMobile={viewportInfo.isMobile}
          controlsExpanded={controlsExpanded}
          cameraMode={cameraMode}
          graphicsPreset={graphicsPreset}
          trafficDensity={trafficDensity}
          telemetry={telemetry}
          showSpeedometer={gameSettings.showSpeedometer}
          showMinimap={gameSettings.showMinimap}
          minimapMode={gameSettings.minimapMode}
          minimapZoom={gameSettings.minimapZoom}
          gpsRoute={gpsRoute}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          onSelectCamera={handleSelectCamera}
          onCycleCamera={handleCycleCamera}
          onSelectGraphics={handleSelectGraphics}
          onSelectTraffic={handleSelectTraffic}
          onToggleMinimapMode={handleToggleMinimapMode}
          onMinimapZoomChange={handleMinimapZoomChange}
          onOpenWorldMap={handleOpenWorldMap}
          onOpenGarage={handleOpenGarage}
          onResetCar={handleResetCar}
          onToggleHeadlights={handleToggleHeadlights}
          onTogglePause={handleTogglePause}
          onToggleControls={handleToggleControls}
          onToggleFullscreen={toggleFullscreen}
        />

        <MobileDrivingControls
          visible={
            viewportInfo.isMobile &&
            sceneReady &&
            !isLoading &&
            !modalActive &&
            !webglUnavailable &&
            !contextLost
          }
          isPortrait={viewportInfo.isPortrait}
          cameraMode={cameraMode}
          settings={mobileSettings}
          onChangeInput={handleTouchInput}
        />

        <PauseModal
          visible={
            sceneReady &&
            !isLoading &&
            isPaused &&
            !worldMapOpen &&
            !garageOpen &&
            !mainMenuOpen &&
            !webglUnavailable &&
            !contextLost
          }
          isMobile={viewportInfo.isMobile}
          graphicsPreset={graphicsPreset}
          trafficDensity={trafficDensity}
          mobileSettings={mobileSettings}
          gameSettings={gameSettings}
          onSelectGraphics={handleSelectGraphics}
          onSelectTraffic={handleSelectTraffic}
          onChangeMobileSettings={handleChangeMobileSettings}
          onChangeGameSettings={updateGameSettings}
          onResume={handleResume}
          onResetCar={handleResetCar}
          onOpenGarage={handleOpenGarage}
          onOpenWorldMap={handleOpenWorldMap}
          onMainMenu={handleMainMenu}
        />

        <WorldMapModal
          visible={sceneReady && worldMapOpen && !webglUnavailable && !contextLost}
          playerX={telemetry.x}
          playerZ={telemetry.z}
          headingRad={telemetry.headingRad}
          gpsRoute={gpsRoute}
          onSetDestination={handleSetDestination}
          onClearDestination={handleClearDestination}
          onClose={handleCloseWorldMap}
        />

        <GarageModal
          visible={sceneReady && garageOpen && !webglUnavailable && !contextLost}
          activeVehicleId={gameSettings.selectedVehicleId}
          activeCustomization={gameSettings.customization}
          onApply={handleApplyGarage}
          onClose={handleCloseGarage}
        />

        {/* Main Menu Overlay (reachable cleanly from Pause -> Main Menu) */}
        {sceneReady && mainMenuOpen && !isLoading && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="main-menu-title"
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070b11]/78 p-6 text-center gap-6"
          >
            <div className="flex flex-col gap-1.5">
              <h1
                id="main-menu-title"
                className="font-display text-4xl sm:text-5xl font-bold tracking-[0.22em] uppercase text-white"
              >
                Meridian Drive
              </h1>
              <p className="text-xs sm:text-sm tracking-[0.1em] uppercase text-zinc-400">
                Open-World Urban Driving Simulator
              </p>
            </div>

            <div className="flex flex-col gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={handleResume}
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2563a1] hover:bg-[#2f73b8] text-white font-display text-sm font-semibold tracking-[0.12em] uppercase cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Drive Now</span>
              </button>
              <button
                type="button"
                onClick={handleOpenGarage}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b1017]/90 hover:bg-[#131b26] border border-white/15 text-zinc-100 text-xs font-medium tracking-[0.08em] uppercase cursor-pointer"
              >
                <Car className="w-4 h-4 text-[#5aa6ee]" aria-hidden="true" />
                <span>Garage ({telemetry.vehicleName})</span>
              </button>
              <button
                type="button"
                onClick={handleOpenWorldMap}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#0b1017]/90 hover:bg-[#131b26] border border-white/15 text-zinc-100 text-xs font-medium tracking-[0.08em] uppercase cursor-pointer"
              >
                <MapIcon className="w-4 h-4 text-[#38bdf8]" aria-hidden="true" />
                <span>World Map</span>
              </button>
            </div>
          </div>
        )}

        <LoadingScreen visible={isLoading && !webglUnavailable} progress={loadProgress} label={loadLabel} />
      </main>
    </WebGLErrorBoundary>
  );
}
