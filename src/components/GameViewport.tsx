import React, { useEffect, useImperativeHandle, useRef } from 'react';
import type { CameraModeId } from '../game/cameras/cameraMath';
import type { VehicleInputState } from '../game/controls/types';
import type { GraphicsPresetId } from '../game/engine/graphicsConfig';
import { MeridianEngine } from '../game/engine/MeridianEngine';
import { isWebGLAvailable } from '../game/engine/softwareGl';
import type { GameSettings } from '../game/settings/gameSettings';
import type { TrafficDensity } from '../game/traffic/types';
import type { VehicleCustomization, VehicleId } from '../game/vehicles/vehicleCatalog';
import type { VehicleTelemetry } from '../game/vehicles/vehiclePhysics';

export interface GameViewportHandle {
  setCameraMode: (mode: CameraModeId) => void;
  cycleCameraMode: () => void;
  setGraphicsPreset: (preset: GraphicsPresetId) => void;
  setTrafficDensity: (density: TrafficDensity) => void;
  selectVehicle: (vehicleId: VehicleId, customization: VehicleCustomization) => void;
  applyCustomization: (customization: VehicleCustomization) => void;
  applyGameSettings: (settings: GameSettings) => void;
  resetCar: () => void;
  toggleHeadlights: () => void;
  setPaused: (paused: boolean) => void;
  togglePause: () => void;
  setTouchInput: (partial: Partial<VehicleInputState>) => void;
}

interface GameViewportProps {
  initialSettings: GameSettings;
  onProgress: (progress: number, label: string) => void;
  onReady: (initialPreset: GraphicsPresetId, initialTrafficDensity?: TrafficDensity) => void;
  onCameraModeChange: (mode: CameraModeId) => void;
  onTrafficDensityChange: (density: TrafficDensity) => void;
  onTelemetryChange: (telemetry: VehicleTelemetry) => void;
  onPauseChange: (paused: boolean) => void;
  onWebGLUnavailable: () => void;
  onContextLostChange: (lost: boolean) => void;
}

export const GameViewport = React.forwardRef<GameViewportHandle, GameViewportProps>(
  (
    {
      initialSettings,
      onProgress,
      onReady,
      onCameraModeChange,
      onTrafficDensityChange,
      onTelemetryChange,
      onPauseChange,
      onWebGLUnavailable,
      onContextLostChange,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<MeridianEngine | null>(null);
    const initialSettingsRef = useRef(initialSettings);

    const callbacksRef = useRef({
      onProgress,
      onReady,
      onCameraModeChange,
      onTrafficDensityChange,
      onTelemetryChange,
      onPauseChange,
      onWebGLUnavailable,
      onContextLostChange,
    });
    callbacksRef.current = {
      onProgress,
      onReady,
      onCameraModeChange,
      onTrafficDensityChange,
      onTelemetryChange,
      onPauseChange,
      onWebGLUnavailable,
      onContextLostChange,
    };

    useImperativeHandle(ref, () => ({
      setCameraMode: (mode: CameraModeId) => engineRef.current?.setCameraMode(mode),
      cycleCameraMode: () => engineRef.current?.cycleCameraMode(),
      setGraphicsPreset: (preset: GraphicsPresetId) =>
        engineRef.current?.applyGraphicsPreset(preset),
      setTrafficDensity: (density: TrafficDensity) =>
        engineRef.current?.setTrafficDensity(density),
      selectVehicle: (vehicleId: VehicleId, customization: VehicleCustomization) =>
        engineRef.current?.selectVehicle(vehicleId, customization),
      applyCustomization: (customization: VehicleCustomization) =>
        engineRef.current?.applyCustomization(customization),
      applyGameSettings: (settings: GameSettings) =>
        engineRef.current?.applyGameSettings(settings),
      resetCar: () => engineRef.current?.resetCar(),
      toggleHeadlights: () => engineRef.current?.toggleHeadlights(),
      setPaused: (paused: boolean) => engineRef.current?.setPaused(paused),
      togglePause: () => engineRef.current?.togglePause(),
      setTouchInput: (partial: Partial<VehicleInputState>) =>
        engineRef.current?.setTouchInput(partial),
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      if (!isWebGLAvailable()) {
        callbacksRef.current.onWebGLUnavailable();
        return;
      }

      const engine = new MeridianEngine(container, {
        onProgress: (progress, label) => callbacksRef.current.onProgress(progress, label),
        onReady: (preset, density) => callbacksRef.current.onReady(preset, density),
        onCameraModeChange: (mode) => callbacksRef.current.onCameraModeChange(mode),
        onTrafficDensityChange: (density) => callbacksRef.current.onTrafficDensityChange(density),
        onTelemetryChange: (tel) => callbacksRef.current.onTelemetryChange(tel),
        onPauseChange: (paused) => callbacksRef.current.onPauseChange(paused),
        onContextLost: () => callbacksRef.current.onContextLostChange(true),
        onContextRestored: () => callbacksRef.current.onContextLostChange(false),
      });

      engine.setInitialSettings(initialSettingsRef.current);
      engineRef.current = engine;
      engine.init();

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }, []);

    return (
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full overflow-hidden bg-[#090c10]"
        style={{ width: '100vw', height: '100dvh' }}
      />
    );
  }
);

GameViewport.displayName = 'GameViewport';
