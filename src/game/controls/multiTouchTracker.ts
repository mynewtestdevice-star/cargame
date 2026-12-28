import { clamp } from '../../utils/math';
import type { VehicleInputState } from './types';

export type TouchControlAction = 'left' | 'right' | 'throttle' | 'brake' | 'handbrake' | 'wheel';

/**
 * Pure TypeScript multi-touch pointer tracker.
 * Independently tracks every active pointer ID so simultaneous controls
 * (e.g., steer + accelerate, steer + brake, steer + handbrake) work reliably
 * and never remain stuck after pointercancel or window blur.
 */
export class MultiTouchTracker {
  private readonly pointers = new Map<number, TouchControlAction>();
  private wheelPointerId: number | null = null;
  private wheelValue = 0;

  public pointerDown(pointerId: number, action: TouchControlAction): void {
    this.pointers.set(pointerId, action);
    if (action === 'wheel') {
      this.wheelPointerId = pointerId;
    }
  }

  public updateWheel(pointerId: number, steeringValue: number): void {
    if (this.wheelPointerId !== pointerId) return;
    this.wheelValue = clamp(steeringValue, -1, 1);
  }

  public pointerRelease(pointerId: number): void {
    const action = this.pointers.get(pointerId);
    if (!action) return;
    this.pointers.delete(pointerId);
    if (action === 'wheel' && this.wheelPointerId === pointerId) {
      this.wheelPointerId = null;
      this.wheelValue = 0;
    }
  }

  public isActionHeld(action: TouchControlAction): boolean {
    for (const activeAction of this.pointers.values()) {
      if (activeAction === action) return true;
    }
    return false;
  }

  public getWheelValue(): number {
    return this.wheelValue;
  }

  public getActivePointerCount(): number {
    return this.pointers.size;
  }

  public clearAll(): void {
    this.pointers.clear();
    this.wheelPointerId = null;
    this.wheelValue = 0;
  }

  public getVehicleInput(): VehicleInputState {
    let left = false;
    let right = false;
    let throttle = 0;
    let brake = 0;
    let handbrake = false;

    for (const action of this.pointers.values()) {
      if (action === 'left') left = true;
      else if (action === 'right') right = true;
      else if (action === 'throttle') throttle = 1;
      else if (action === 'brake') brake = 1;
      else if (action === 'handbrake') handbrake = true;
    }

    const buttonSteering = (right ? 1 : 0) - (left ? 1 : 0);
    const steering =
      this.wheelPointerId !== null ? this.wheelValue : buttonSteering;

    return {
      throttle,
      brake,
      steering,
      handbrake,
    };
  }
}
