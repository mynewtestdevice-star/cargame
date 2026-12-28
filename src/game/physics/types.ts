export interface PhysicsVector3 {
  x: number;
  y: number;
  z: number;
}

export interface VehiclePhysicsSpec {
  massKg: number;
  wheelRadius: number;
  suspensionRestLength: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  maxSteeringAngleRad: number;
  maxEngineForce: number;
  maxBrakeForce: number;
}

export interface PhysicsWorldOptions {
  gravityY?: number;
  fixedStepSeconds?: number;
}
