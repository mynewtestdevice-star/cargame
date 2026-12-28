import { clamp } from '../../utils/math';

export type MobileSteeringMode = 'buttons' | 'wheel';
export type MobileControlSize = 'small' | 'medium' | 'large';
export type MobileControlPosition = 'edge' | 'inward';

export interface MobileControlSettings {
  steeringMode: MobileSteeringMode;
  controlSize: MobileControlSize;
  controlOpacity: number; // 0.45 .. 1.0
  controlPosition: MobileControlPosition;
  vibrationEnabled: boolean;
}

export const MOBILE_SETTINGS_STORAGE_KEY = 'meridian_drive_mobile_controls_v1';

export const DEFAULT_MOBILE_SETTINGS: MobileControlSettings = {
  steeringMode: 'buttons',
  controlSize: 'medium',
  controlOpacity: 0.88,
  controlPosition: 'edge',
  vibrationEnabled: true,
};

export const MOBILE_SIZE_SCALE: Record<MobileControlSize, number> = {
  small: 0.84,
  medium: 1.0,
  large: 1.15,
};

export function normalizeMobileSettings(raw: Partial<MobileControlSettings>): MobileControlSettings {
  const steeringMode: MobileSteeringMode =
    raw.steeringMode === 'wheel' ? 'wheel' : 'buttons';
  const controlSize: MobileControlSize =
    raw.controlSize === 'small' || raw.controlSize === 'large' ? raw.controlSize : 'medium';
  const controlPosition: MobileControlPosition =
    raw.controlPosition === 'inward' ? 'inward' : 'edge';
  const opacityNum = typeof raw.controlOpacity === 'number' && Number.isFinite(raw.controlOpacity)
    ? raw.controlOpacity
    : DEFAULT_MOBILE_SETTINGS.controlOpacity;
  const vibrationEnabled =
    typeof raw.vibrationEnabled === 'boolean'
      ? raw.vibrationEnabled
      : DEFAULT_MOBILE_SETTINGS.vibrationEnabled;

  return {
    steeringMode,
    controlSize,
    controlOpacity: clamp(opacityNum, 0.45, 1.0),
    controlPosition,
    vibrationEnabled,
  };
}

export function loadMobileSettings(): MobileControlSettings {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ...DEFAULT_MOBILE_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(MOBILE_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOBILE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<MobileControlSettings>;
    return normalizeMobileSettings(parsed);
  } catch {
    return { ...DEFAULT_MOBILE_SETTINGS };
  }
}

export function saveMobileSettings(settings: MobileControlSettings): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(
      MOBILE_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeMobileSettings(settings))
    );
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

/**
 * Converts virtual steering wheel drag offset (px from center) into normalized [-1..1] steering.
 * Applies a small deadzone so tiny thumb tremor stays dead-straight.
 */
export function computeWheelSteering(deltaX: number, maxRangePx: number): number {
  if (maxRangePx <= 1) return 0;
  const raw = clamp(deltaX / maxRangePx, -1, 1);
  const deadzone = 0.08;
  if (Math.abs(raw) < deadzone) return 0;
  const sign = raw < 0 ? -1 : 1;
  return sign * ((Math.abs(raw) - deadzone) / (1 - deadzone));
}

export function triggerMobileHaptic(durationMs: number, enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore blocked vibration calls gracefully
    }
  }
}
