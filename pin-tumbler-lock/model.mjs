export const MM = 3.283;
export const PIN_COUNT = 5;
export const PIN_STEP = 13;
export const PIN_R = 3.8;
export const PIN_X = [26, 13, 0, -13, -26];

export const X_BACK = -40;
export const X_FRONT = 40;
export const X_FACE = 41.5;

export const Z_AXIS = 42;
export const R_PLUG = 20;
export const Z_SHEAR = Z_AXIS + R_PLUG; // 62
export const R_HOUSING = 26;
export const Z_SPRING_TOP = 110;
export const Z_KEY_BOT = 28;
export const Z_REST = 33.0;
export const Z_KEY_PEAK = 50.0;

export const DRIVER_LEN = 18.0;
export const BLADE_LEN = 75.0;
export const TRAVEL = 76;
export const BOLT_THROW = 14;

export const KEYS = {
  right: {
    id: "right",
    name: "Right key",
    code: [3, 6, 2, 5, 4],
    label: "3-6-2-5-4",
  },
  wrong: {
    id: "wrong",
    name: "Wrong key",
    code: [5, 3, 2, 2, 6],
    label: "5-3-2-2-6",
  },
};

export const zCut = (depth) => 52.0 - depth * 2.5;
export const KEY_PIN_LEN = KEYS.right.code.map((d) => Z_SHEAR - zCut(d));

export const CUT_LX = [15.5, 28.5, 41.5, 54.5, 67.5];
const VALLEY_HALF = 1.6;
const RAMP_SLOPE = 2.8;

/**
 * Exact (lx, z) upper profile knots of a key blade from shoulder (lx = 0) to tip (lx = BLADE_LEN).
 * Returning the same polyline for both physics sampling and SVG blade drawing guarantees exact pin-to-tooth contact.
 */
export function keyUpperProfile(code) {
  const pts = [[0, Z_KEY_PEAK]];
  let prevEndX = 0;
  let prevEndZ = Z_KEY_PEAK;

  for (let i = 0; i < PIN_COUNT; i++) {
    const cx = CUT_LX[i];
    const vz = zCut(code[i]);
    const xL = cx - VALLEY_HALF;
    const xR = cx + VALLEY_HALF;
    const rise = Math.max(0, (Z_KEY_PEAK - vz) / RAMP_SLOPE);

    if (i === 0) {
      const rampStart = xL - rise;
      if (rampStart > 2) pts.push([rampStart, Z_KEY_PEAK]);
      else pts.push([2, Z_KEY_PEAK]);
    } else {
      const midX = (prevEndX + xL) / 2;
      const maxH = Math.min(Z_KEY_PEAK, prevEndZ + (midX - prevEndX) * RAMP_SLOPE, vz + (xL - midX) * RAMP_SLOPE);
      const rPrev = Math.max(0, (maxH - prevEndZ) / RAMP_SLOPE);
      const rCurr = Math.max(0, (maxH - vz) / RAMP_SLOPE);
      if (prevEndX + rPrev < xL - rCurr - 0.05) {
        pts.push([prevEndX + rPrev, maxH], [xL - rCurr, maxH]);
      } else {
        pts.push([midX, maxH]);
      }
    }

    pts.push([xL, vz], [xR, vz]);
    prevEndX = xR;
    prevEndZ = vz;
  }

  // Tip ramp after Pin 5 valley
  const tipStart = Math.min(BLADE_LEN - 3, prevEndX + Math.max(0, (Z_KEY_PEAK - prevEndZ) / RAMP_SLOPE));
  if (tipStart > prevEndX + 0.05) {
    const tipZ = Math.min(Z_KEY_PEAK, prevEndZ + (tipStart - prevEndX) * RAMP_SLOPE);
    pts.push([tipStart, tipZ]);
  }
  pts.push([BLADE_LEN, Z_KEY_BOT + 2.5]);
  return pts;
}

const PROFILE_CACHE = {
  right: keyUpperProfile(KEYS.right.code),
  wrong: keyUpperProfile(KEYS.wrong.code),
};

export function bladeTopAt(lx, keyId) {
  if (lx < 0 || lx > BLADE_LEN) return Z_REST;
  const pts = PROFILE_CACHE[keyId] ?? keyUpperProfile(KEYS.right.code);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    if (lx >= x0 - 1e-6 && lx <= x1 + 1e-6) {
      const t = x1 === x0 ? 0 : (lx - x0) / (x1 - x0);
      return z0 + (z1 - z0) * Math.max(0, Math.min(1, t));
    }
  }
  return Z_REST;
}

/**
 * Pin tip height when key shoulder is at xShoulder.
 * A resting pin tip sits at Z_REST (33.0) when no key blade lifts it.
 * Note: the blade lifts a conical pin tip of radius ~1.4 slightly ahead of center,
 * smoothed over a small contact radius (1.1 u) so ramps lift cleanly.
 */
export function keyContourZ(xShoulder, pinX, keyId) {
  const lx = xShoulder - pinX;
  if (lx < -1.1 || lx > BLADE_LEN + 1.1) return Z_REST;
  const z0 = bladeTopAt(lx, keyId);
  const zL = bladeTopAt(lx - 0.9, keyId);
  const zR = bladeTopAt(lx + 0.9, keyId);
  return Math.max(Z_REST, z0, zL * 0.96 + z0 * 0.04, zR * 0.96 + z0 * 0.04);
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const INSERT_SHARE = 0.72;

export function strokeParts(u) {
  const insert = clamp(u / INSERT_SHARE, 0, 1);
  const torque = clamp((u - INSERT_SHARE) / (1 - INSERT_SHARE), 0, 1);
  const xShoulder = X_FACE + TRAVEL * (1 - insert);
  return { insert, torque, xShoulder };
}

export function lockTargets(u, keyId) {
  const { insert, torque, xShoulder } = strokeParts(u);
  const pinBottoms = PIN_X.map((px) => keyContourZ(xShoulder, px, keyId));
  const splits = pinBottoms.map((zb, i) => zb + KEY_PIN_LEN[i]);
  const aligned = splits.map((zs) => Math.abs(zs - Z_SHEAR) < 0.35);
  const alignedCount = aligned.filter(Boolean).length;
  const canTurn = insert >= 0.992 && alignedCount === PIN_COUNT;
  let theta = 0;
  let bound = false;
  if (canTurn) {
    theta = torque * (Math.PI / 2);
  } else if (insert >= 0.992 && torque > 0.02) {
    theta = 0.052 * (1 - Math.exp(-torque * 6));
    bound = true;
  }
  return { insert, torque, xShoulder, pinBottoms, splits, aligned, alignedCount, canTurn, theta, bound };
}

export function describeState({ insert, torque, pinBottoms, theta, keyId }) {
  const key = KEYS[keyId];
  const splits = pinBottoms.map((zb, i) => zb + KEY_PIN_LEN[i]);
  const aligned = splits.map((zs) => Math.abs(zs - Z_SHEAR) < 0.35);
  const alignedCount = aligned.filter(Boolean).length;
  const deg = Math.round((theta * 180) / Math.PI);
  const boltRetract = Math.sin(theta) * BOLT_THROW;
  const insertMm = ((insert * TRAVEL) / MM).toFixed(1);
  const boltMm = (boltRetract / MM).toFixed(1);

  if (theta > 0.12) {
    const word = deg >= 88 ? "unlocked" : "turning";
    return {
      aligned,
      alignedCount,
      deg,
      boltRetract,
      phase: word,
      readout: `${word} · ${deg}° · bolt retracted ${boltMm} mm`,
    };
  }
  if (insert >= 0.992 && torque > 0.04 && alignedCount < PIN_COUNT) {
    const bindDeg = Math.max(1, deg);
    return {
      aligned,
      alignedCount,
      deg: bindDeg,
      boltRetract: 0,
      phase: "bound",
      readout: `key ${key.label} · ${alignedCount}/5 at shear · bound at ${bindDeg}°`,
    };
  }
  return {
    aligned,
    alignedCount,
    deg: 0,
    boltRetract: 0,
    phase: insert < 0.02 ? "withdrawn" : insert >= 0.992 ? "seated" : "inserting",
    readout: `key ${key.label} · ${insertMm} mm · ${alignedCount}/5 at shear`,
  };
}
