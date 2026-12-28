import type { CameraModeId } from '../cameras/cameraMath';
import type { GraphicsPresetId } from '../engine/graphicsConfig';
import type { TrafficDensity } from '../traffic/types';
import {
  DEFAULT_CUSTOMIZATION,
  getVehicleEntry,
  normalizeCustomization,
  type VehicleCustomization,
  type VehicleId,
} from '../vehicles/vehicleCatalog';

export type ShadowQualitySetting = 'auto' | 'off' | 'medium' | 'high';
export type RenderDistanceSetting = 'short' | 'medium' | 'far';
export type MinimapMode = 'rotating' | 'north-up';

export interface GameSettings {
  // Graphics
  shadowQuality: ShadowQualitySetting;
  renderDistance: RenderDistanceSetting;
  antialias: boolean;
  // Audio
  masterVolume: number; // 0..1
  engineVolume: number; // 0..1
  trafficVolume: number; // 0..1
  environmentVolume: number; // 0..1
  // Gameplay & HUD
  showSpeedometer: boolean;
  showMinimap: boolean;
  minimapMode: MinimapMode;
  minimapZoom: number; // 0.6..2.2
  keyboardSensitivity: number; // 0.6..1.5
  defaultCameraMode: CameraModeId;
  // Garage
  selectedVehicleId: VehicleId;
  customization: VehicleCustomization;
  // Saved optional overrides
  preferredGraphicsPreset?: GraphicsPresetId;
  preferredTrafficDensity?: TrafficDensity;
}

export const GAME_SETTINGS_STORAGE_KEY = 'meridian_drive_settings_v1';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  shadowQuality: 'auto',
  renderDistance: 'medium',
  antialias: true,
  masterVolume: 0.7,
  engineVolume: 0.65,
  trafficVolume: 0.45,
  environmentVolume: 0.5,
  showSpeedometer: true,
  showMinimap: true,
  minimapMode: 'rotating',
  minimapZoom: 1.0,
  keyboardSensitivity: 1.0,
  defaultCameraMode: 'chase',
  selectedVehicleId: 'meridian-gt',
  customization: { ...DEFAULT_CUSTOMIZATION },
};

function clamp01(v: unknown, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(0, Math.min(1, n));
}

function clampRange(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeGameSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const r = raw ?? {};
  const shadowQuality: ShadowQualitySetting =
    r.shadowQuality === 'auto' ||
    r.shadowQuality === 'off' ||
    r.shadowQuality === 'medium' ||
    r.shadowQuality === 'high'
      ? r.shadowQuality
      : DEFAULT_GAME_SETTINGS.shadowQuality;

  const renderDistance: RenderDistanceSetting =
    r.renderDistance === 'short' || r.renderDistance === 'medium' || r.renderDistance === 'far'
      ? r.renderDistance
      : DEFAULT_GAME_SETTINGS.renderDistance;

  const minimapMode: MinimapMode =
    r.minimapMode === 'rotating' || r.minimapMode === 'north-up'
      ? r.minimapMode
      : DEFAULT_GAME_SETTINGS.minimapMode;

  const validCam: CameraModeId =
    r.defaultCameraMode === 'chase' ||
    r.defaultCameraMode === 'cockpit' ||
    r.defaultCameraMode === 'cinematic' ||
    r.defaultCameraMode === 'low' ||
    r.defaultCameraMode === 'overhead'
      ? r.defaultCameraMode
      : 'chase';

  const vehicle = getVehicleEntry(r.selectedVehicleId ?? DEFAULT_GAME_SETTINGS.selectedVehicleId);

  const preferredGraphicsPreset =
    r.preferredGraphicsPreset === 'low' ||
    r.preferredGraphicsPreset === 'medium' ||
    r.preferredGraphicsPreset === 'high' ||
    r.preferredGraphicsPreset === 'ultra'
      ? r.preferredGraphicsPreset
      : undefined;

  const preferredTrafficDensity =
    r.preferredTrafficDensity === 'off' ||
    r.preferredTrafficDensity === 'low' ||
    r.preferredTrafficDensity === 'medium' ||
    r.preferredTrafficDensity === 'high'
      ? r.preferredTrafficDensity
      : undefined;

  const normalized: GameSettings = {
    shadowQuality,
    renderDistance,
    antialias: typeof r.antialias === 'boolean' ? r.antialias : DEFAULT_GAME_SETTINGS.antialias,
    masterVolume: clamp01(r.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
    engineVolume: clamp01(r.engineVolume, DEFAULT_GAME_SETTINGS.engineVolume),
    trafficVolume: clamp01(r.trafficVolume, DEFAULT_GAME_SETTINGS.trafficVolume),
    environmentVolume: clamp01(r.environmentVolume, DEFAULT_GAME_SETTINGS.environmentVolume),
    showSpeedometer:
      typeof r.showSpeedometer === 'boolean' ? r.showSpeedometer : DEFAULT_GAME_SETTINGS.showSpeedometer,
    showMinimap: typeof r.showMinimap === 'boolean' ? r.showMinimap : DEFAULT_GAME_SETTINGS.showMinimap,
    minimapMode,
    minimapZoom: clampRange(r.minimapZoom, 0.6, 2.2, DEFAULT_GAME_SETTINGS.minimapZoom),
    keyboardSensitivity: clampRange(
      r.keyboardSensitivity,
      0.6,
      1.5,
      DEFAULT_GAME_SETTINGS.keyboardSensitivity
    ),
    defaultCameraMode: validCam,
    selectedVehicleId: vehicle.id,
    customization: normalizeCustomization(r.customization),
  };
  if (preferredGraphicsPreset) normalized.preferredGraphicsPreset = preferredGraphicsPreset;
  if (preferredTrafficDensity) normalized.preferredTrafficDensity = preferredTrafficDensity;
  return normalized;
}

export function loadGameSettings(): GameSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_GAME_SETTINGS, customization: { ...DEFAULT_CUSTOMIZATION } };
  }
  try {
    const raw = window.localStorage.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_GAME_SETTINGS, customization: { ...DEFAULT_CUSTOMIZATION } };
    }
    return normalizeGameSettings(JSON.parse(raw) as Partial<GameSettings>);
  } catch {
    return { ...DEFAULT_GAME_SETTINGS, customization: { ...DEFAULT_CUSTOMIZATION } };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or storage restriction errors silently
  }
}
