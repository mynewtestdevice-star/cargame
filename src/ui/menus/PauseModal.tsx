import React, { useState } from 'react';
import {
  ArrowLeft,
  Car,
  Home,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { CAMERA_PRESET_ORDER, CAMERA_PRESETS, type CameraModeId } from '../../game/cameras/cameraMath';
import {
  GRAPHICS_PRESET_ORDER,
  GRAPHICS_PRESETS,
  type GraphicsPresetId,
} from '../../game/engine/graphicsConfig';
import type {
  MobileControlPosition,
  MobileControlSettings,
  MobileControlSize,
  MobileSteeringMode,
} from '../../game/controls/mobileSettings';
import type {
  GameSettings,
  MinimapMode,
  RenderDistanceSetting,
  ShadowQualitySetting,
} from '../../game/settings/gameSettings';
import {
  TRAFFIC_DENSITY_ORDER,
  TRAFFIC_DENSITY_PRESETS,
  type TrafficDensity,
} from '../../game/traffic/types';

interface PauseModalProps {
  visible: boolean;
  isMobile: boolean;
  graphicsPreset: GraphicsPresetId;
  trafficDensity: TrafficDensity;
  mobileSettings: MobileControlSettings;
  gameSettings: GameSettings;
  onSelectGraphics: (preset: GraphicsPresetId) => void;
  onSelectTraffic: (density: TrafficDensity) => void;
  onChangeMobileSettings: (patch: Partial<MobileControlSettings>) => void;
  onChangeGameSettings: (patch: Partial<GameSettings>) => void;
  onResume: () => void;
  onResetCar: () => void;
  onOpenGarage: () => void;
  onOpenWorldMap: () => void;
  onMainMenu: () => void;
}

type SettingsTab = 'graphics' | 'audio' | 'controls' | 'gameplay';

const KEY_BINDINGS: Array<{ keys: string; action: string }> = [
  { keys: 'W / ↑', action: 'Accelerate' },
  { keys: 'S / ↓', action: 'Brake & Reverse' },
  { keys: 'A / D', action: 'Steer Left / Right' },
  { keys: 'Space', action: 'Handbrake & Drift' },
  { keys: 'H', action: 'Toggle Headlights' },
  { keys: 'M', action: 'World Map & GPS' },
  { keys: 'G', action: 'Vehicle Garage' },
  { keys: 'C', action: 'Change Camera' },
  { keys: 'R', action: 'Reset Car Position' },
  { keys: 'Esc', action: 'Pause / Resume' },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  visible,
  isMobile,
  graphicsPreset,
  trafficDensity,
  mobileSettings,
  gameSettings,
  onSelectGraphics,
  onSelectTraffic,
  onChangeMobileSettings,
  onChangeGameSettings,
  onResume,
  onResetCar,
  onOpenGarage,
  onOpenWorldMap,
  onMainMenu,
}) => {
  const [view, setView] = useState<'menu' | 'settings'>('menu');
  const [activeTab, setActiveTab] = useState<SettingsTab>('graphics');

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/62 px-4 py-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0b1017]/96 border border-white/14 shadow-2xl p-5 flex flex-col gap-4 max-h-[92dvh] overflow-y-auto">
        {view === 'menu' ? (
          <>
            <div className="flex flex-col gap-0.5">
              <h2
                id="pause-modal-title"
                className="font-display text-xl font-semibold tracking-[0.18em] uppercase text-white"
              >
                Paused
              </h2>
              <p className="text-xs text-zinc-400">
                Simulation stopped. Resume driving or jump into garage, map, or settings.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onResume}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563a1] hover:bg-[#2f73b8] text-white text-sm font-semibold cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Resume Game</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenGarage}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-zinc-100 text-xs font-medium cursor-pointer"
                >
                  <Car className="w-4 h-4 text-[#5aa6ee]" aria-hidden="true" />
                  <span>Garage</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenWorldMap}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-zinc-100 text-xs font-medium cursor-pointer"
                >
                  <MapIcon className="w-4 h-4 text-[#38bdf8]" aria-hidden="true" />
                  <span>World Map</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setView('settings')}
                  data-testid="pause-settings-button"
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-zinc-100 text-xs font-medium cursor-pointer"
                >
                  <Settings className="w-4 h-4" aria-hidden="true" />
                  <span>Settings</span>
                </button>
                <button
                  type="button"
                  onClick={onResetCar}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-zinc-100 text-xs font-medium cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Reset Vehicle</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onMainMenu}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-transparent hover:bg-white/6 border border-white/10 text-zinc-300 hover:text-white text-xs font-medium cursor-pointer mt-1"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Main Menu</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Tabbed Settings Header */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back</span>
              </button>
              <h2
                id="pause-modal-title"
                className="font-display text-base font-semibold tracking-[0.16em] uppercase text-white"
              >
                Settings
              </h2>
              <div className="w-12" />
            </div>

            {/* Category Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-black/40 rounded-xl" role="tablist">
              {(['graphics', 'audio', 'controls', 'gameplay'] as SettingsTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`py-1.5 text-[11px] font-medium capitalize rounded-lg cursor-pointer ${
                    activeTab === tab ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Tab Panels */}
            <div className="flex flex-col gap-3 min-h-[190px] py-1">
              {activeTab === 'graphics' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Quality Preset</span>
                    <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                      {GRAPHICS_PRESET_ORDER.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectGraphics(id)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                            graphicsPreset === id ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {GRAPHICS_PRESETS[id].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Shadow Quality</span>
                    <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                      {(['auto', 'off', 'medium', 'high'] as ShadowQualitySetting[]).map((sq) => (
                        <button
                          key={sq}
                          type="button"
                          onClick={() => onChangeGameSettings({ shadowQuality: sq })}
                          className={`px-2 py-1 text-[11px] font-medium capitalize rounded-md cursor-pointer ${
                            gameSettings.shadowQuality === sq ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {sq}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Render Distance</span>
                    <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                      {(['short', 'medium', 'far'] as RenderDistanceSetting[]).map((rd) => (
                        <button
                          key={rd}
                          type="button"
                          onClick={() => onChangeGameSettings({ renderDistance: rd })}
                          className={`px-2.5 py-1 text-[11px] font-medium capitalize rounded-md cursor-pointer ${
                            gameSettings.renderDistance === rd ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {rd}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Anti-Aliasing Preference</span>
                    <button
                      type="button"
                      aria-pressed={gameSettings.antialias}
                      onClick={() => onChangeGameSettings({ antialias: !gameSettings.antialias })}
                      className={`px-3 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                        gameSettings.antialias
                          ? 'bg-[#2563a1] border-[#5aa6ee] text-white'
                          : 'bg-black/40 border-white/12 text-zinc-400'
                      }`}
                    >
                      {gameSettings.antialias ? 'On' : 'Off'}
                    </button>
                  </div>
                </>
              )}

              {activeTab === 'audio' && (
                <>
                  {(
                    [
                      { key: 'masterVolume', label: 'Master Volume' },
                      { key: 'engineVolume', label: 'Engine Volume' },
                      { key: 'trafficVolume', label: 'Traffic Volume' },
                      { key: 'environmentVolume', label: 'Environment Volume' },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-3">
                      <span className="text-xs text-zinc-300">
                        {item.label} ({Math.round(gameSettings[item.key] * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={gameSettings[item.key]}
                        aria-label={item.label}
                        onChange={(e) =>
                          onChangeGameSettings({ [item.key]: parseFloat(e.target.value) })
                        }
                        className="w-36 accent-[#3b82c4] cursor-pointer"
                      />
                    </div>
                  ))}
                  <p className="text-[11px] text-zinc-500 pt-1">
                    Procedural audio unlocks automatically when you press any driving control.
                  </p>
                </>
              )}

              {activeTab === 'controls' && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-300">
                      Steering Sensitivity ({Math.round(gameSettings.keyboardSensitivity * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={gameSettings.keyboardSensitivity}
                      aria-label="Steering sensitivity"
                      onChange={(e) =>
                        onChangeGameSettings({ keyboardSensitivity: parseFloat(e.target.value) })
                      }
                      className="w-32 accent-[#3b82c4] cursor-pointer"
                    />
                  </div>

                  {/* Mobile Controls Config */}
                  <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-zinc-400">
                      Mobile Touch Controls
                    </span>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-300">Steering Mode</span>
                      <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                        {(['buttons', 'wheel'] as MobileSteeringMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onChangeMobileSettings({ steeringMode: mode })}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                              mobileSettings.steeringMode === mode ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {mode === 'buttons' ? 'Buttons' : 'Wheel'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-300">Button Size</span>
                      <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                        {(['small', 'medium', 'large'] as MobileControlSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => onChangeMobileSettings({ controlSize: sz })}
                            className={`px-2 py-1 text-[11px] font-medium capitalize rounded-md cursor-pointer ${
                              mobileSettings.controlSize === sz ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-300">Position</span>
                      <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                        {(['edge', 'inward'] as MobileControlPosition[]).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => onChangeMobileSettings({ controlPosition: pos })}
                            className={`px-2.5 py-1 text-[11px] font-medium capitalize rounded-md cursor-pointer ${
                              mobileSettings.controlPosition === pos ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] text-zinc-300">
                        Opacity ({Math.round(mobileSettings.controlOpacity * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0.45}
                        max={1}
                        step={0.05}
                        value={mobileSettings.controlOpacity}
                        aria-label="Mobile control opacity"
                        onChange={(e) =>
                          onChangeMobileSettings({ controlOpacity: parseFloat(e.target.value) })
                        }
                        className="w-32 accent-[#3b82c4] cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-zinc-300">Vibration</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeMobileSettings({ vibrationEnabled: !mobileSettings.vibrationEnabled })
                        }
                        className={`px-3 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                          mobileSettings.vibrationEnabled
                            ? 'bg-[#2563a1] border-[#5aa6ee] text-white'
                            : 'bg-black/40 border-white/12 text-zinc-400'
                        }`}
                      >
                        {mobileSettings.vibrationEnabled ? 'On' : 'Off'}
                      </button>
                    </div>
                  </div>

                  {!isMobile && (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t border-white/10">
                      {KEY_BINDINGS.map((b) => (
                        <div key={b.keys} className="flex items-center justify-between text-[10.5px]">
                          <span className="font-semibold text-zinc-200">{b.keys}</span>
                          <span className="text-zinc-400">{b.action}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'gameplay' && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Traffic Density</span>
                    <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                      {TRAFFIC_DENSITY_ORDER.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectTraffic(id)}
                          className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                            trafficDensity === id ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {TRAFFIC_DENSITY_PRESETS[id].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Speedometer HUD</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeGameSettings({ showSpeedometer: !gameSettings.showSpeedometer })
                      }
                      className={`px-3 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                        gameSettings.showSpeedometer
                          ? 'bg-[#2563a1] border-[#5aa6ee] text-white'
                          : 'bg-black/40 border-white/12 text-zinc-400'
                      }`}
                    >
                      {gameSettings.showSpeedometer ? 'Shown' : 'Hidden'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Live Minimap</span>
                    <button
                      type="button"
                      onClick={() => onChangeGameSettings({ showMinimap: !gameSettings.showMinimap })}
                      className={`px-3 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                        gameSettings.showMinimap
                          ? 'bg-[#2563a1] border-[#5aa6ee] text-white'
                          : 'bg-black/40 border-white/12 text-zinc-400'
                      }`}
                    >
                      {gameSettings.showMinimap ? 'Shown' : 'Hidden'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Minimap Mode</span>
                    <div className="flex gap-0.5 p-0.5 bg-black/40 rounded-lg">
                      {(['rotating', 'north-up'] as MinimapMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onChangeGameSettings({ minimapMode: m })}
                          className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                            gameSettings.minimapMode === m ? 'bg-[#2563a1] text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {m === 'rotating' ? 'Heading-Up' : 'North-Up'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-300">Default Camera</span>
                    <select
                      aria-label="Default camera mode"
                      value={gameSettings.defaultCameraMode}
                      onChange={(e) =>
                        onChangeGameSettings({ defaultCameraMode: e.target.value as CameraModeId })
                      }
                      className="bg-[#121923] border border-white/15 rounded-lg px-2 py-1 text-[11px] text-zinc-100 cursor-pointer"
                    >
                      {CAMERA_PRESET_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {CAMERA_PRESETS[id].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onResume}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#2563a1] hover:bg-[#2f73b8] text-white text-sm font-medium cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Resume Game</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
