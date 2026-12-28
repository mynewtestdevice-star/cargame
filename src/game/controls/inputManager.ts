import type { InputCallbacks, VehicleInputState } from './types';

const GAME_CONTROL_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

/**
 * Unified vehicle input manager merging keyboard, mobile touchscreen, and gamepad sources.
 * Keeps physics fully decoupled from DOM events and safely clears held states on blur/pause.
 */
export class InputManager {
  private readonly keysPressed = new Set<string>();
  private callbacks: InputCallbacks = {};
  private attached = false;
  private isPaused = false;

  private readonly touchInput: VehicleInputState = {
    throttle: 0,
    brake: 0,
    steering: 0,
    handbrake: false,
  };

  private readonly mergedOutput: VehicleInputState = {
    throttle: 0,
    brake: 0,
    steering: 0,
    handbrake: false,
  };

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: InputCallbacks): void {
    this.callbacks = callbacks;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.clearAllInputs();
    }
  }

  public attach(): void {
    if (this.attached || typeof window === 'undefined') return;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearAllInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.attached = true;
  }

  public detach(): void {
    if (!this.attached || typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearAllInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.clearAllInputs();
    this.attached = false;
  }

  public setTouchInput(partial: Partial<VehicleInputState>): void {
    Object.assign(this.touchInput, partial);
  }

  public hasActiveDrivingInput(): boolean {
    const input = this.getVehicleInput();
    return (
      input.throttle > 0.01 ||
      input.brake > 0.01 ||
      Math.abs(input.steering) > 0.01 ||
      input.handbrake
    );
  }

  private pollGamepad(): { throttle: number; brake: number; steering: number; handbrake: boolean } | null {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      const rawSteer = pad.axes[0] ?? 0;
      const deadzone = 0.12;
      const steering = Math.abs(rawSteer) > deadzone ? rawSteer : 0;
      const throttle = pad.buttons[7]?.value ?? 0; // RT
      const brake = pad.buttons[6]?.value ?? 0; // LT
      const handbrake = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed); // A / X
      if (throttle > 0.02 || brake > 0.02 || steering !== 0 || handbrake) {
        return { throttle, brake, steering, handbrake };
      }
    }
    return null;
  }

  /**
   * Returns a reused VehicleInputState object (zero per-frame heap allocation).
   */
  public getVehicleInput(): VehicleInputState {
    if (this.isPaused) {
      this.mergedOutput.throttle = 0;
      this.mergedOutput.brake = 0;
      this.mergedOutput.steering = 0;
      this.mergedOutput.handbrake = false;
      return this.mergedOutput;
    }

    const up = this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp');
    const down = this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown');
    const left = this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft');
    const right = this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight');
    const handbrake = this.keysPressed.has('Space') || this.touchInput.handbrake;

    const keyboardSteering = (right ? 1 : 0) - (left ? 1 : 0);
    const pad = this.pollGamepad();

    this.mergedOutput.throttle = Math.max(up ? 1 : 0, this.touchInput.throttle, pad?.throttle ?? 0);
    this.mergedOutput.brake = Math.max(down ? 1 : 0, this.touchInput.brake, pad?.brake ?? 0);
    this.mergedOutput.steering =
      keyboardSteering !== 0
        ? keyboardSteering
        : this.touchInput.steering !== 0
        ? this.touchInput.steering
        : pad?.steering ?? 0;
    this.mergedOutput.handbrake = handbrake || Boolean(pad?.handbrake);

    return this.mergedOutput;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (GAME_CONTROL_CODES.has(event.code)) {
      event.preventDefault();
    }

    if (event.code === 'Escape') {
      if (!event.repeat) {
        this.callbacks.onTogglePause?.();
      }
      return;
    }

    if (this.isPaused) return;

    this.keysPressed.add(event.code);

    if (event.repeat) return;

    if (event.code === 'KeyC') {
      this.callbacks.onCycleCamera?.();
    } else if (event.code === 'KeyR') {
      this.callbacks.onResetCar?.();
    } else if (event.code === 'KeyH') {
      this.callbacks.onToggleHeadlights?.();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.code);
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllInputs();
    }
  };

  public readonly clearAllInputs = (): void => {
    this.keysPressed.clear();
    this.touchInput.throttle = 0;
    this.touchInput.brake = 0;
    this.touchInput.steering = 0;
    this.touchInput.handbrake = false;
  };
}
