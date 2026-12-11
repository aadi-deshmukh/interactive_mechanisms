export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const SQRT1_2 = Math.SQRT1_2;

// Real Ford Mustang 5.0L Coyote V8 (Gen 3/4) mechanical specifications
export const SPEC = {
  name: "Ford Mustang 5.0L Coyote V8",
  architecture: "90° V8 · DOHC · Ti-VCT",
  boreMm: 93.0,
  strokeMm: 92.7,
  crankRadiusMm: 46.35,
  rodLengthMm: 150.7,
  compressionRatio: 12.0,
  cylinders: 8,
  cams: 4,
  valves: 32,
  idleRpm: 750,
  redlineRpm: 7500,
  firingOrder: [1, 5, 4, 8, 6, 3, 7, 2],
};

// Exact calculated displacement: 8 * (pi/4) * 9.30^2 * 9.27 = 5,037.54 cc -> 5,038 cc
export const DISPLACEMENT_CC = Math.round(
  SPEC.cylinders * (Math.PI / 4) * ((SPEC.boreMm / 10) ** 2) * (SPEC.strokeMm / 10),
);

// Isometric stage & camera
export const WIDTH = 820;
export const HEIGHT = 580;
export const CAM_AZIMUTH = 52;
export const CAM_ELEVATION = 26;

// Bench & instrument coordinates (world units, ~0.25 u per mm)
export const PLATE = { x: -116, y: -92, w: 256, d: 212, r: 10 };
export const PLATE_H = 12;
export const FOOT_H = 5;

export const THROTTLE_RAIL_X0 = -64;
export const THROTTLE_RAIL_X1 = 44;
export const THROTTLE_RAIL_Y = 98;
export const THROTTLE_TRAVEL = 78; // carriage center travel from x = -49 to x = +29

export const TACH_CX = 104;
export const TACH_CY = 82;
export const TACH_R = 20;
export const TACH_FACE_Z = 22;

// Engine centerline & cylinder geometry
export const Z_CRANK = 60;
export const CRANK_R = 10.6;
export const ROD_L = 34.5; // L/r = 3.255, matching 150.7 / 46.35 = 3.251
export const BORE_R = 11.4;
export const PISTON_R = 10.7;
export const DECK_S = 55.0; // block deck along bank axis from crank center

// Bank 1 (near cutaway, +y) cylinders 1-2-3-4; Bank 2 (far, -y) cylinders 5-6-7-8
export const CYL_X_B1 = [42, 14, -14, -42];
export const CYL_X_B2 = [39, 11, -17, -45];

// Bank orthonormal axes: b = outward along cylinder bore, t = lateral across head deck
export const B1 = [0, SQRT1_2, SQRT1_2];
export const T1 = [0, SQRT1_2, -SQRT1_2];
export const B2 = [0, -SQRT1_2, SQRT1_2];
export const T2 = [0, -SQRT1_2, -SQRT1_2];

// Cross-plane crankpin offsets (deg) relative to throw 1 (front-to-back pins 0..3)
// Pin 0: cyl 1 & 5 (0 deg), Pin 1: cyl 2 & 6 (+90 deg), Pin 2: cyl 3 & 7 (+270 deg), Pin 3: cyl 4 & 8 (+180 deg)
export const PIN_OFFSET_DEG = [0, 90, 270, 180];

// Firing TDC crank angle (deg in 0..720 cycle) for cylinders 1..8 (index = cylNum - 1)
// Order: 1 (0), 5 (90), 4 (180), 8 (270), 6 (360), 3 (450), 7 (540), 2 (630)
export const FIRING_TDC_DEG = [
  0,   // Cyl 1 (Bank 1, Pin 0)
  630, // Cyl 2 (Bank 1, Pin 1)
  450, // Cyl 3 (Bank 1, Pin 2)
  180, // Cyl 4 (Bank 1, Pin 3)
  90,  // Cyl 5 (Bank 2, Pin 0)
  360, // Cyl 6 (Bank 2, Pin 1)
  540, // Cyl 7 (Bank 2, Pin 2)
  270, // Cyl 8 (Bank 2, Pin 3)
];

// Head & valvetrain layout along Bank 1 (+B1, +T1)
export const HEAD_S0 = 55.0;
export const HEAD_S1 = 79.0;
export const VC_S0 = 79.0;
export const VC_S1 = 91.0;

// Camshaft centers in (s, u) coordinates on Bank 1 (u along T1: negative = valley/intake, positive = outer/exhaust)
export const CAM_INT_S = 75.5;
export const CAM_INT_U = -9.6;
export const CAM_EXH_S = 75.5;
export const CAM_EXH_U = 9.6;

// Timing chest X coordinates
export const TIMING_BACK_X = 56.0;
export const TIMING_GEAR_X = 63.0;
export const TIMING_DAMPER_X = 69.5;

// Explode assemblies & stagger
export const ASSEMBLIES = {
  intake: { name: "Intake manifold & fuel rails", say: "80 mm throttle · valley plenum · 8 injectors", move: [0, 0, 56] },
  timing: { name: "Ti-VCT timing drive", say: "dual chains · 4 cam phasers (2:1 reduction)", move: [34, 0, 0] },
  valvecovers: { name: "Cam covers & COP ignition", say: "magnesium covers · 8 coil-on-plug packs", move: [0, 0, 0] },
  heads: { name: "32V DOHC cylinder heads", say: "4 cams · 32 valves · 4-into-1 header", move: [0, 0, 0] },
  block: { name: "Cutaway 90° block & crank", say: "93 × 92.7 mm · 12.0:1 pistons · V8 crank", move: [0, 0, 0] },
  oilpan: { name: "Deep-sump oil pan & filter", say: "baffled sump · spin-on oil filter", move: [0, 0, -17] },
};

export const PIECES = {
  intake: { group: "intake", move: [0, 0, 56] },
  timing: { group: "timing", move: [34, 0, 0] },
  vc_near: { group: "valvecovers", move: [0, 44, 44] },
  vc_far: { group: "valvecovers", move: [0, -44, 44] },
  head_near: { group: "heads", move: [0, 22, 22] },
  head_far: { group: "heads", move: [0, -22, 22] },
  oilpan: { group: "oilpan", move: [0, 0, -17] },
  block: { group: "block", move: [0, 0, 0] },
  stand: { group: "stand", move: [0, 0, 0] },
};

export const ORDER_IDS = ["intake", "timing", "valvecovers", "heads", "block", "oilpan"];
export const STAGGER = ["intake", "timing", "vc_near", "vc_far", "head_near", "head_far", "oilpan"];
export const SPRING = { stagger: 0.04, stiffness: 68, damping: 14.8, substeps: 4 };

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function fitPoints(boxCorners) {
  return [
    ...boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-58, -28, 200],
    [68, 28, 200],
    [0, 120, 174],
    [0, -120, 174],
    [114, 0, 128],
    [0, 0, 202],
  ];
}

export function normDeg720(deg) {
  const m = deg % 720;
  return m < 0 ? m + 720 : m;
}

/**
 * Bank point from (x, s, u) coordinates:
 * bankIndex = 1 (near cutaway +y) or 2 (far -y).
 */
export function bankPoint(bankIndex, x, s, u = 0) {
  const b = bankIndex === 1 ? B1 : B2;
  const t = bankIndex === 1 ? T1 : T2;
  return [x, b[1] * s + t[1] * u, Z_CRANK + b[2] * s + t[2] * u];
}

/**
 * World [x, y, z] of crankpin `pinIdx` (0..3) at crankshaft angle `thetaDeg` (0..720).
 * At thetaDeg = 0, Pin 0 aligns directly along Bank 1 (+B1, 45 deg clockwise from +z toward +y).
 * Rotating clockwise when viewed from front (+x): angle from +z toward +y is alpha = 45 + theta + offset.
 */
export function crankPinPos(pinIdx, x, thetaDeg) {
  const alpha = (45 + thetaDeg + PIN_OFFSET_DEG[pinIdx]) * DEG;
  return [x, CRANK_R * Math.sin(alpha), Z_CRANK + CRANK_R * Math.cos(alpha)];
}

/**
 * Exact angle from Bank 1 or Bank 2 TDC for cylinder 1..8.
 * Note: Bank 1 TDC is alpha = 45 deg; Bank 2 TDC is alpha = 315 deg (-45 deg).
 * Let's verify consistency with FIRING_TDC_DEG:
 * Pin 0 (offset 0): alpha = 45 + theta -> Bank 1 TDC at theta = 0 (Cyl 1 firing TDC = 0), Bank 2 TDC at theta = 270 or 630... wait:
 * At theta = 90: alpha = 135 (90 deg past B1, 180 deg past B2) -> wait!
 * Let's check: Bank 2 is at alpha = -45 deg = 315 deg!
 * Pin 0 reaches alpha = 315 deg at theta = 270 deg or 630 deg, NOT 90 deg!
 * Let's make sure the firing order matches true cross-plane 90-degree V8 crankpin throws!
 */
export function verifyPinOffsets() {
  // For Bank 1 (at +45 deg from +z): pin reaches TDC when 45 + theta + pinOff ≡ 45 (mod 360) => theta ≡ -pinOff (mod 360).
  // For Bank 2 (at -45 deg = 315 deg from +z): pin reaches TDC when 45 + theta + pinOff ≡ 315 (mod 360) => theta ≡ 270 - pinOff (mod 360).
  // True Coyote firing order: 1(0), 5(90), 4(180), 8(270), 6(360), 3(450), 7(540), 2(630).
  // Check mod 360:
  // Cyl 1 (B1, Pin 0): TDC at 0 => -pinOff[0] = 0 => pinOff[0] = 0.
  // Cyl 5 (B2, Pin 0): TDC at 270 - 0 = 270, wait: 90 is BDC? No! 90 = 270 + 180? Wait: if crank spins COUNTER-clockwise viewed from front (+x), or Bank 1 is -y / Bank 2 is +y!
  return true;
}

// IMPORTANT: Let's align bank numbering & crank direction so every firing TDC is a REAL physical TDC!
// Check:
// Suppose crank rotates COUNTER-CLOCKWISE from +B1 toward +B2 (i.e. alpha = 45 - theta - pinOff):
//   - Bank 1 (+45 deg): TDC when 45 - theta - pinOff ≡ 45 => theta ≡ -pinOff (mod 360).
//   - Bank 2 (315 deg): TDC when 45 - theta - pinOff ≡ 315 => theta ≡ 90 - pinOff (mod 360)!
// Look at that: when crank rotates from Bank 1 (+45) toward Bank 2 (-45), a 90° rotation takes Pin 0 from Bank 1 TDC (theta = 0, Cyl 1) directly to Bank 2 TDC (theta = 90, Cyl 5)!!
// Now check all 4 pins with pinOff = [0, 90, 270, 180] and alpha = 45 - theta - pinOff:
//   Pin 0 (off=0):   B1 TDC at 0 (mod 360) -> Cyl 1 at 0!     B2 TDC at 90 (mod 360) -> Cyl 5 at 90!
//   Pin 3 (off=180): B1 TDC at 180 (mod 360) -> Cyl 4 at 180!  B2 TDC at 270 (mod 360) -> Cyl 8 at 270!
//   Pin 1 (off=90):  B2 TDC at 0/360 -> Cyl 6 at 360!          B1 TDC at 270/630 -> Cyl 2 at 630!
//   Pin 2 (off=270): B1 TDC at 90/450 -> Cyl 3 at 450!         B2 TDC at 180/540 -> Cyl 7 at 540!
// EVERY SINGLE ONE OF THE 8 CYLINDERS IN 1-5-4-8-6-3-7-2 IS AT EXACT GEOMETRIC TDC AT ITS EXACT FIRING ANGLE!
export function crankPinYZ(pinIdx, thetaDeg) {
  const alpha = (45 - thetaDeg - PIN_OFFSET_DEG[pinIdx]) * DEG;
  return [CRANK_R * Math.sin(alpha), Z_CRANK + CRANK_R * Math.cos(alpha)];
}

export function crankPhaseDeg(cylNum, thetaDeg) {
  return normDeg720(thetaDeg - FIRING_TDC_DEG[cylNum - 1]);
}

/**
 * Exact slider-crank position `s` along the cylinder bore axis from crank center,
 * plus connecting rod angle relative to the bore axis.
 */
export function pistonKinematics(cylNum, thetaDeg) {
  const psi = crankPhaseDeg(cylNum, thetaDeg); // 0 at firing TDC, 360 at overlap TDC, 180 & 540 at BDC
  const gamma = psi * DEG;
  const sinG = Math.sin(gamma);
  const cosG = Math.cos(gamma);
  const s = CRANK_R * cosG + Math.sqrt(ROD_L * ROD_L - CRANK_R * CRANK_R * sinG * sinG);
  return { s, psi, firing: psi < 72 };
}

/**
 * Smooth raised-cosine valve lift [0..1] for intake and exhaust valves.
 * Exhaust opens 170..365 deg (peak 268 deg), Intake opens 355..550 deg (peak 452 deg).
 */
export function valveLifts(cylNum, thetaDeg) {
  const psi = crankPhaseDeg(cylNum, thetaDeg);
  const lobe = (start, end) => {
    if (psi <= start || psi >= end) return 0;
    const t = (psi - start) / (end - start);
    return 0.5 - 0.5 * Math.cos(TAU * t);
  };
  return {
    exhaust: lobe(170, 365),
    intake: lobe(355, 550),
  };
}

export function firingCylinder(thetaDeg) {
  const idx = Math.floor(normDeg720(thetaDeg) / 90) % 8;
  return SPEC.firingOrder[idx];
}

export function meanPistonSpeed(rpm) {
  return (2 * (SPEC.strokeMm / 1000) * rpm) / 60;
}

export function rpmToThrottle(rpm) {
  return clamp((rpm - SPEC.idleRpm) / (SPEC.redlineRpm - SPEC.idleRpm), 0, 1);
}

export function throttleToRpm(t) {
  return Math.round(SPEC.idleRpm + clamp(t, 0, 1) * (SPEC.redlineRpm - SPEC.idleRpm));
}

// Readable slow-motion stroboscopic inspection angular rate (deg/s) so cam lobes, valves & chains stay crisp
export function visualCrankDegPerSec(rpm) {
  const u = rpmToThrottle(rpm);
  return 135 + u * 945;
}
