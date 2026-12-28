export interface VehicleInputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steering: number; // -1 (left) .. 1 (right)
  handbrake: boolean;
}

export type InputSourceKind = 'keyboard' | 'touch' | 'gamepad';

export interface InputCallbacks {
  onCycleCamera?: () => void;
  onResetCar?: () => void;
  onToggleHeadlights?: () => void;
  onTogglePause?: () => void;
}
