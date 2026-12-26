/** Every gameplay number lives here. Units: metres, seconds, radians. */
export const TUNING = {
  step: 1 / 60,

  cat: {
    radius: 0.09,
    standHeight: 0.33,
    sneakHeight: 0.19,
    /** Gap the physics controller keeps from surfaces. */
    skin: 0.01,
    mass: 4,
    /** Lengths from the centre of the cat, used to keep its body out of walls. */
    noseReach: 0.27,
    rumpReach: 0.21,
    tailReach: 0.5,

    sneakSpeed: 0.7,
    walkSpeed: 1.8,
    runSpeed: 5.0,
    groundAccel: 26,
    airAccel: 12,
    turnRate: 12,

    gravity: 17.7,
    jumpSpeed: 6.4,
    /** Gravity multiplier while rising after Space is released (short hop). */
    jumpCutGravity: 3.5,
    maxFallSpeed: 14,
    coyoteTime: 0.1,
    jumpBuffer: 0.12,

    stepHeight: 0.12,
    snapDistance: 0.12,
    /** A near-miss jump this far below a ledge gets a small lift onto it. */
    ledgeReach: 0.2,
    hardLandingSpeed: 3,
    landTime: 0.12,
  },

  fur: { shells: 16, length: 0.016 },

  camera: {
    near: 0.03,
    far: 200,
    radius: 0.08,
    distanceBlend: 6,
    easeOut: 4,
    minPitch: -0.17,
    maxPitch: 1.05,
    maxRaisedPitch: 1.5,
    mouseSensitivity: 0.0024,
    lookAhead: 0.08,
    fadedOpacity: 0.18,
  },
} as const;

/** One way of following the cat. The player switches between them. */
export interface CameraView {
  fov: number;
  pivotHeight: number;
  distance: { indoor: number; outdoor: number; tight: number };
  startPitch: number;
  /** Seconds after the last mouse movement before the view swings behind the cat. */
  followDelay: number;
  followRate: number;
  /** Fastest automatic swing in radians per second. */
  maxFollowSpeed: number;
  /** Return behind the cat even while it stands still. */
  followWhenIdle: boolean;
  /** When a wall leaves less room than this, the camera rises to look down. */
  minRoom: number;
  /** Closer than this, the cat starts to fade. */
  catFadeDistance: number;
}

export const CAMERA_VIEWS = {
  /** Low and close behind the cat's back, almost seeing what it sees. */
  close: {
    fov: 72, pivotHeight: 0.36, distance: { indoor: 0.8, outdoor: 0.95, tight: 0.7 }, startPitch: 0.17,
    followDelay: 0.6, followRate: 4.5, maxFollowSpeed: 1.9, followWhenIdle: true, minRoom: 0.5, catFadeDistance: 0.36,
  },
  /** Further back, with more of the surroundings. */
  wide: {
    fov: 60, pivotHeight: 0.35, distance: { indoor: 1.75, outdoor: 2.5, tight: 1.25 }, startPitch: 0.3,
    followDelay: 1.2, followRate: 2.4, maxFollowSpeed: 0.9, followWhenIdle: false, minRoom: 0.9, catFadeDistance: 0.5,
  },
} as const satisfies Record<string, CameraView>;

export type ViewName = keyof typeof CAMERA_VIEWS;
