export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsPresetConfig {
  id: GraphicsPresetId;
  label: string;
  description: string;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowRadius: number;
  antialias: boolean;
  maxAnisotropy: number;
  fogNear: number;
  fogFar: number;
  envMapIntensity: number;
  toneMappingExposure: number;
}

export const GRAPHICS_PRESET_ORDER: readonly GraphicsPresetId[] = [
  'low',
  'medium',
  'high',
  'ultra',
] as const;

export const GRAPHICS_PRESETS: Record<GraphicsPresetId, GraphicsPresetConfig> = {
  low: {
    id: 'low',
    label: 'Low',
    description: 'Prioritizes smooth frame rates on older devices',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowRadius: 1,
    antialias: false,
    maxAnisotropy: 2,
    fogNear: 75,
    fogFar: 260,
    envMapIntensity: 0.75,
    toneMappingExposure: 0.88,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: 'Balanced shadows and clarity for everyday play',
    maxPixelRatio: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowRadius: 2,
    antialias: true,
    maxAnisotropy: 4,
    fogNear: 95,
    fogFar: 320,
    envMapIntensity: 0.9,
    toneMappingExposure: 0.9,
  },
  high: {
    id: 'high',
    label: 'High',
    description: 'Crisp shadows, sharper textures, and fuller reflections',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowRadius: 3,
    antialias: true,
    maxAnisotropy: 8,
    fogNear: 110,
    fogFar: 370,
    envMapIntensity: 1.0,
    toneMappingExposure: 0.92,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    description: 'Maximum resolution, reflections, and shadow detail',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowRadius: 4,
    antialias: true,
    maxAnisotropy: 16,
    fogNear: 125,
    fogFar: 420,
    envMapIntensity: 1.12,
    toneMappingExposure: 0.94,
  },
};

export interface GraphicsEnvironment {
  isMobile: boolean;
  isSoftwareGl: boolean;
  devicePixelRatio: number;
  hardwareMaxAnisotropy: number;
}

export interface ResolvedGraphicsSettings {
  presetId: GraphicsPresetId;
  pixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowRadius: number;
  antialias: boolean;
  anisotropy: number;
  fogNear: number;
  fogFar: number;
  envMapIntensity: number;
  toneMappingExposure: number;
}

export function detectMobileViewport(width: number, coarsePointer: boolean): boolean {
  return coarsePointer || width < 768;
}

export function getRecommendedPreset(env: Pick<GraphicsEnvironment, 'isMobile' | 'isSoftwareGl'>): GraphicsPresetId {
  if (env.isSoftwareGl) return 'high';
  if (env.isMobile) return 'medium';
  return 'high';
}

/**
 * Resolves effective rendering cost settings for a preset on the current device.
 * Never removes scene geometry or UI—only tunes rendering cost parameters.
 */
export function resolveGraphicsSettings(
  presetId: GraphicsPresetId,
  env: GraphicsEnvironment
): ResolvedGraphicsSettings {
  const base = GRAPHICS_PRESETS[presetId];

  // Mobile devices avoid excessive DPR fill-rate and oversized shadow maps.
  const mobileCapDpr = env.isMobile ? Math.min(base.maxPixelRatio, 1.5) : base.maxPixelRatio;
  const mobileCapShadow = env.isMobile ? Math.min(base.shadowMapSize, 1024) : base.shadowMapSize;

  const pixelRatio = env.isSoftwareGl
    ? 1
    : Math.min(Math.max(env.devicePixelRatio, 1), mobileCapDpr);

  const shadowsEnabled = env.isSoftwareGl ? false : base.shadowsEnabled;
  const antialias = env.isSoftwareGl ? false : base.antialias;
  const anisotropy = Math.max(1, Math.min(base.maxAnisotropy, env.hardwareMaxAnisotropy));

  return {
    presetId,
    pixelRatio,
    shadowsEnabled,
    shadowMapSize: mobileCapShadow,
    shadowRadius: base.shadowRadius,
    antialias,
    anisotropy,
    fogNear: base.fogNear,
    fogFar: base.fogFar,
    envMapIntensity: base.envMapIntensity,
    toneMappingExposure: base.toneMappingExposure,
  };
}
