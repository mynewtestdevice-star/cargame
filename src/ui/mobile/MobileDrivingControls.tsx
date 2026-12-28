import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Octagon,
  RotateCw,
  X,
} from 'lucide-react';
import { CAMERA_PRESETS, type CameraModeId } from '../../game/cameras/cameraMath';
import {
  computeWheelSteering,
  MOBILE_SIZE_SCALE,
  triggerMobileHaptic,
  type MobileControlSettings,
} from '../../game/controls/mobileSettings';
import { MultiTouchTracker, type TouchControlAction } from '../../game/controls/multiTouchTracker';
import type { VehicleInputState } from '../../game/controls/types';

export interface MobileDrivingControlsProps {
  visible: boolean;
  isPortrait: boolean;
  cameraMode: CameraModeId;
  settings: MobileControlSettings;
  onChangeInput: (input: VehicleInputState) => void;
}

export const MobileDrivingControls: React.FC<MobileDrivingControlsProps> = ({
  visible,
  isPortrait,
  cameraMode,
  settings,
  onChangeInput,
}) => {
  const trackerRef = useRef<MultiTouchTracker>(new MultiTouchTracker());
  const wheelOriginRef = useRef<{ pointerId: number; centerX: number } | null>(null);
  const wheelMaxPxRef = useRef(58);
  const prevCameraRef = useRef<CameraModeId>(cameraMode);

  const [held, setHeld] = useState<{
    left: boolean;
    right: boolean;
    throttle: boolean;
    brake: boolean;
    handbrake: boolean;
  }>({ left: false, right: false, throttle: false, brake: false, handbrake: false });
  const [wheelAngleDeg, setWheelAngleDeg] = useState(0);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [cameraToast, setCameraToast] = useState<string | null>(null);

  const syncToEngine = useCallback(() => {
    const tracker = trackerRef.current;
    const nextInput = tracker.getVehicleInput();
    onChangeInput(nextInput);
    setHeld({
      left: tracker.isActionHeld('left'),
      right: tracker.isActionHeld('right'),
      throttle: tracker.isActionHeld('throttle'),
      brake: tracker.isActionHeld('brake'),
      handbrake: tracker.isActionHeld('handbrake'),
    });
    setWheelAngleDeg(tracker.getWheelValue() * 105);
  }, [onChangeInput]);

  const releaseAll = useCallback(() => {
    wheelOriginRef.current = null;
    trackerRef.current.clearAll();
    syncToEngine();
  }, [syncToEngine]);

  // Brief toast showing active camera mode whenever player switches camera on mobile
  useEffect(() => {
    if (!visible) {
      prevCameraRef.current = cameraMode;
      return;
    }
    if (prevCameraRef.current !== cameraMode) {
      prevCameraRef.current = cameraMode;
      setCameraToast(CAMERA_PRESETS[cameraMode].label);
      const timer = window.setTimeout(() => setCameraToast(null), 1300);
      return () => window.clearTimeout(timer);
    }
  }, [cameraMode, visible]);

  // Guaranteed release of held touch controls on blur, tab switch, hide, or unmount
  useEffect(() => {
    if (!visible) {
      releaseAll();
      return;
    }
    const handleVisibility = () => {
      if (document.hidden) releaseAll();
    };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', handleVisibility);
      releaseAll();
    };
  }, [visible, releaseAll]);

  // Reset portrait dismissal if user rotates back to landscape
  useEffect(() => {
    if (!isPortrait) {
      setPortraitDismissed(false);
    }
  }, [isPortrait]);

  const makeButtonHandlers = (action: Exclude<TouchControlAction, 'wheel'>) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported capture environments
      }
      trackerRef.current.pointerDown(e.pointerId, action);
      triggerMobileHaptic(14, settings.vibrationEnabled);
      syncToEngine();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      trackerRef.current.pointerRelease(e.pointerId);
      syncToEngine();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      trackerRef.current.pointerRelease(e.pointerId);
      syncToEngine();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      trackerRef.current.pointerRelease(e.pointerId);
      syncToEngine();
    },
  });

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    wheelOriginRef.current = {
      pointerId: e.pointerId,
      centerX: rect.left + rect.width * 0.5,
    };
    wheelMaxPxRef.current = Math.max(42, rect.width * 0.48);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture environments
    }
    trackerRef.current.pointerDown(e.pointerId, 'wheel');
    const steer = computeWheelSteering(e.clientX - wheelOriginRef.current.centerX, wheelMaxPxRef.current);
    trackerRef.current.updateWheel(e.pointerId, steer);
    triggerMobileHaptic(12, settings.vibrationEnabled);
    syncToEngine();
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = wheelOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    e.preventDefault();
    const steer = computeWheelSteering(e.clientX - origin.centerX, wheelMaxPxRef.current);
    trackerRef.current.updateWheel(e.pointerId, steer);
    syncToEngine();
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelOriginRef.current?.pointerId === e.pointerId) {
      wheelOriginRef.current = null;
    }
    trackerRef.current.pointerRelease(e.pointerId);
    syncToEngine();
  };

  if (!visible) return null;

  const scale = MOBILE_SIZE_SCALE[settings.controlSize];
  const edgePad = settings.controlPosition === 'inward' ? 'clamp(1.75rem, 6vw, 4.25rem)' : 'max(0.875rem, env(safe-area-inset-left))';
  const edgePadRight = settings.controlPosition === 'inward' ? 'clamp(1.75rem, 6vw, 4.25rem)' : 'max(0.875rem, env(safe-area-inset-right))';
  const bottomPad = isPortrait
    ? 'max(1.25rem, env(safe-area-inset-bottom))'
    : 'max(0.75rem, env(safe-area-inset-bottom))';

  return (
    <div
      data-testid="mobile-driving-controls"
      data-steering-mode={settings.steeringMode}
      data-control-size={settings.controlSize}
      data-control-position={settings.controlPosition}
      className="fixed inset-0 z-25 pointer-events-none select-none overflow-hidden"
    >
      {/* Subtle Non-Blocking Portrait Orientation Suggestion */}
      {isPortrait && !portraitDismissed && (
        <div
          role="status"
          data-testid="portrait-orientation-hint"
          className="fixed bottom-[9.8rem] left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0b1017]/88 border border-white/16 text-zinc-100 shadow-lg max-w-[92vw]"
        >
          <RotateCw className="w-3.5 h-3.5 text-[#5aa6ee] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-medium whitespace-nowrap">
            Rotate to landscape for best driving view
          </span>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Dismiss rotation hint"
            onClick={() => setPortraitDismissed(true)}
            className="ml-0.5 p-0.5 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Brief Camera Mode Confirmation Toast */}
      {cameraToast && (
        <div
          role="status"
          data-testid="mobile-camera-toast"
          className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#0b1017]/86 border border-[#3b82c4]/45 text-white font-display text-xs tracking-[0.14em] uppercase shadow-md"
        >
          {cameraToast}
        </div>
      )}

      {/* Lower-Left Steering Cluster (Buttons OR Virtual Steering Wheel) */}
      <div
        className="fixed bottom-0 left-0 pointer-events-auto origin-bottom-left"
        style={{
          paddingLeft: edgePad,
          paddingBottom: bottomPad,
          opacity: settings.controlOpacity,
          transform: `scale(${scale})`,
        }}
      >
        {settings.steeringMode === 'buttons' ? (
          <div className="flex items-center gap-2.5 touch-none">
            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-steer-left"
              aria-label="Steer left"
              aria-pressed={held.left}
              className={`flex items-center justify-center w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] rounded-2xl border touch-none transition-transform duration-75 ${
                held.left
                  ? 'bg-[#2563a1]/90 border-[#7cb8f2] text-white scale-95'
                  : 'bg-[#0b1017]/78 border-white/20 text-zinc-100'
              }`}
              {...makeButtonHandlers('left')}
            >
              <ChevronLeft className="w-8 h-8" aria-hidden="true" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-steer-right"
              aria-label="Steer right"
              aria-pressed={held.right}
              className={`flex items-center justify-center w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] rounded-2xl border touch-none transition-transform duration-75 ${
                held.right
                  ? 'bg-[#2563a1]/90 border-[#7cb8f2] text-white scale-95'
                  : 'bg-[#0b1017]/78 border-white/20 text-zinc-100'
              }`}
              {...makeButtonHandlers('right')}
            >
              <ChevronRight className="w-8 h-8" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div
            role="slider"
            tabIndex={-1}
            data-testid="touch-steering-wheel"
            aria-label="Virtual steering wheel"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(wheelAngleDeg)}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            onLostPointerCapture={handleWheelUp}
            className="w-[126px] h-[126px] rounded-full bg-[#0b1017]/72 border-2 border-white/20 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          >
            <svg
              viewBox="0 0 120 120"
              className="w-[114px] h-[114px] transition-transform duration-75"
              style={{ transform: `rotate(${wheelAngleDeg}deg)` }}
              aria-hidden="true"
            >
              <circle cx="60" cy="60" r="46" fill="none" stroke="#dbe4ee" strokeWidth="10" strokeOpacity="0.88" />
              {/* Motorsport 12-o'clock centering stripe */}
              <rect x="55" y="9" width="10" height="10" rx="2" fill="#e13748" />
              {/* 3-spoke sport wheel core */}
              <rect x="16" y="54" width="32" height="10" rx="4" fill="#94a3b8" />
              <rect x="72" y="54" width="32" height="10" rx="4" fill="#94a3b8" />
              <rect x="55" y="70" width="10" height="34" rx="4" fill="#94a3b8" />
              <circle cx="60" cy="60" r="14" fill="#18212d" stroke="#5aa6ee" strokeWidth="2" />
            </svg>
          </div>
        )}
      </div>

      {/* Lower-Right Pedal & Drift Cluster (Handbrake, Brake/Reverse, Accelerator) */}
      <div
        className="fixed bottom-0 right-0 pointer-events-auto origin-bottom-right"
        style={{
          paddingRight: edgePadRight,
          paddingBottom: bottomPad,
          opacity: settings.controlOpacity,
          transform: `scale(${scale})`,
        }}
      >
        <div className="flex items-end gap-2.5 touch-none">
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-handbrake"
              aria-label="Handbrake"
              aria-pressed={held.handbrake}
              className={`flex items-center justify-center gap-1 px-3 h-[42px] rounded-xl border touch-none transition-transform duration-75 ${
                held.handbrake
                  ? 'bg-amber-500/85 border-amber-200 text-black scale-95'
                  : 'bg-[#0b1017]/78 border-white/20 text-amber-300'
              }`}
              {...makeButtonHandlers('handbrake')}
            >
              <Octagon className="w-4 h-4" aria-hidden="true" />
              <span className="font-display text-[10px] font-semibold tracking-[0.08em]">HB</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-brake"
              aria-label="Brake and reverse"
              aria-pressed={held.brake}
              className={`flex flex-col items-center justify-center w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-2xl border touch-none transition-transform duration-75 ${
                held.brake
                  ? 'bg-red-600/90 border-red-300 text-white scale-95'
                  : 'bg-[#0b1017]/78 border-white/20 text-red-200'
              }`}
              {...makeButtonHandlers('brake')}
            >
              <ArrowDown className="w-7 h-7" aria-hidden="true" />
              <span className="font-display text-[10px] font-semibold tracking-[0.08em]">BRK</span>
            </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-throttle"
            aria-label="Accelerate"
            aria-pressed={held.throttle}
            className={`flex flex-col items-center justify-center w-[72px] h-[112px] sm:w-[78px] sm:h-[120px] rounded-2xl border touch-none transition-transform duration-75 ${
              held.throttle
                ? 'bg-[#2563a1]/92 border-[#7cb8f2] text-white scale-95'
                : 'bg-[#0b1017]/78 border-white/20 text-zinc-100'
            }`}
            {...makeButtonHandlers('throttle')}
          >
            <ArrowUp className="w-8 h-8" aria-hidden="true" />
            <span className="font-display text-[10px] font-semibold tracking-[0.1em] mt-1">GAS</span>
          </button>
        </div>
      </div>
    </div>
  );
};
