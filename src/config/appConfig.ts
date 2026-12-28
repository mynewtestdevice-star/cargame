export const APP_TITLE = 'MERIDIAN DRIVE';
export const APP_SUBTITLE = 'Open-World Urban Driving';

export const WORLD_PALETTE = {
  skyZenith: 0x3b78b8,
  skyHorizon: 0xd9e3ea,
  fogColor: 0xd4dde5,
  sunColor: 0xfff0d4,
  hemiSky: 0x9ac6ee,
  hemiGround: 0x5c5750,
  asphaltBase: 0x26292e,
  concreteSidewalk: 0xc5bfb5,
  curbStone: 0xa39d93,
  laneWhite: 0xeaeef2,
  laneAmber: 0xd8a33a,
  parkGrass: 0x546e48,
  distantGround: 0x434946,
} as const;

export const VEHICLE_SPAWN = {
  // Centered in the inner northbound (-Z) lane facing down the avenue vista
  x: 2.2,
  y: 0,
  z: 10,
  headingRad: 0, // 0 means facing -Z (down the avenue toward landmark towers)
} as const;
