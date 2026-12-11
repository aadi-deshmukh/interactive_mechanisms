import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "/Users/aaditya/.gemini/config/skills/anatomy/kit/iso-kit.mjs";
import * as G from "/Users/aaditya/.gemini/config/skills/anatomy/kit/lathe.mjs";
import { tubePieces, tubeSvg } from "/Users/aaditya/.gemini/config/skills/anatomy/kit/tube.mjs";
import * as A from "/Users/aaditya/.gemini/config/skills/anatomy/kit/audit.mjs";
import { kitScript } from "/Users/aaditya/.gemini/config/skills/anatomy/scripts/inline-kit.mjs";
import * as M from "./model.mjs";
import { makeParts } from "./parts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PARTS = makeParts;

const P = k.fitProjection(
  M.fitPoints(k.boxCorners),
  M.WIDTH,
  M.HEIGHT,
  { pad: 24, azimuth: M.CAM_AZIMUTH, elevation: M.CAM_ELEVATION },
);

const V = G.viewOf(P);
const KS = G.scaleOf(P);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (points, style) => k.dotsSvg(points, style);
const Faded = (list, style) => k.fadedSvg(list, style);
const byDepth = (pts, z = 0) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], z], P) - k.depthOf([b[0], b[1], z], P));

const R = A.recorder(P, { order: M.STAGGER, spring: M.SPRING });
const record = R.solid;
const { nameFor } = R;

const XF = (x = 0, y = 0, z = 0) => G.frameOf([x, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const ZF = (x = 0, y = 0, z = 0) => G.frameOf([x, y, z], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
const B1X = G.frameOf([0, 0, M.Z_CRANK], [1, 0, 0], M.T1, M.B1);
const B2X = G.frameOf([0, 0, M.Z_CRANK], [1, 0, 0], M.T2, M.B2);

function put(rideId, ref, svg, shapes = [], { bias = 0, slot = null, group = null, ...rest } = {}) {
  const pieceGroup = group ?? M.PIECES[rideId]?.group ?? rideId;
  const move = M.PIECES[rideId]?.move ?? [0, 0, 0];
  return R.put({
    name: nameFor(`${rideId}.item`),
    piece: pieceGroup,
    ride: rideId,
    at: ref,
    bias,
    move,
    svg,
    shapes,
    slot,
    ...rest,
  });
}

function box(rideId, [x0, y0, z0], [x1, y1, z1], style = {}, { r = 0.6, steps = 3, bevel = 0, extra = "", inner = "", bias = 0, seamZ = null, owner } = {}) {
  const plan = { x: x0, y: y0, w: x1 - x0, d: y1 - y0, r };
  const name = nameFor(`${rideId}.box`);
  const shape = record(A.box([x0, y0, z0], [x1, y1, z1], { name, owner }));
  const seam = seamZ !== null ? Ln(k.sideSeam(plan, seamZ, P, steps), { tone: "faint" }) : "";
  put(
    rideId,
    [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    S(k.slabOf(plan, z0, z1 - z0, P, steps, bevel), { tone: "mid", ...style, inner: inner + seam }) + extra,
    [shape],
    { bias },
  );
  return shape;
}

function bankPrism(rideId, bankIdx, polyUS, x0, x1, style = {}, { extra = "", inner = "", bias = 0, owner } = {}) {
  const F = bankIdx === 1 ? B1X : B2X;
  const name = nameFor(`${rideId}.prism`);
  const us = polyUS.map(([u]) => u);
  const ss = polyUS.map(([, s]) => s);
  const u0 = Math.min(...us), u1 = Math.max(...us);
  const s0 = Math.min(...ss), s1 = Math.max(...ss);
  const cu = (u0 + u1) / 2;
  const cs = (s0 + s1) / 2;
  const ref = M.bankPoint(bankIdx, (x0 + x1) / 2, cs, cu);
  const shape = record(
    polyUS.length === 4
      ? A.orientedBox(ref, [F.a, F.u, F.v], [(x1 - x0) / 2, (u1 - u0) / 2, (s1 - s0) / 2], { name, owner })
      : A.prism(F, polyUS, x0, x1, { name, owner }),
  );
  put(rideId, ref, S(G.prismOf(F, polyUS, x0, x1, P), { tone: "hi", ...style, inner }) + extra, [shape], { bias });
  return shape;
}

function tubeRun(rideId, control, r, { bend = 2.4, tone = "hi", className, flanges = [true, true], flangeR = 1.45, maxLength = 22, bias = 0, name, owner, free = [false, false], touch } = {}) {
  const id = nameFor(name ?? `${rideId}.tube`);
  const line = G.fillet(control, Math.max(r * bend, 2.5), 10, { P, tube: r });
  const total = G.pathLength(line);
  const collars = [];
  [[0, -1], [total, 1]].forEach(([along, sign], idx) => {
    if (!flanges[idx]) return;
    const thick = Math.max(0.9, r * 0.55);
    const tangent = G.tangentAlong(line, along);
    collars.push({
      centre: G.add3(G.pointAlong(line, along), G.mul3(tangent, (-sign * thick) / 2)),
      tangent,
      radius: r * flangeR,
      thick,
      gap: sign < 0 ? [0, thick] : [total - thick, total],
    });
  });
  const gaps = collars.map((c) => c.gap);
  R.route(id, line, r, { owner: owner ?? id, touch, gaps, rims: collars.length === 2 ? [collars[0].radius, collars[1].radius] : undefined, free, piece: M.PIECES[rideId].group, move: M.PIECES[rideId].move, ride: rideId });
  const wrap = (svg) => (className ? `<g class="${className}">${svg}</g>` : svg);
  tubePieces(line, r, P, { maxLength, spacing: 1.8, gaps }).forEach((part, idx) => {
    put(rideId, part.mid, wrap(tubeSvg(part, { tone })), [A.tube(part.points, part.radii)], { bias, route: id, chunk: idx });
  });
  for (const c of collars) {
    const F = G.frameAlong(c.centre, c.tangent);
    const fShape = record(A.disc(F, -c.thick / 2, c.thick / 2, c.radius, { name: `${id}.flange`, owner: owner ?? id }));
    put(rideId, c.centre, wrap(S(G.disc(-c.thick / 2, c.thick / 2, c.radius, F, P, { steps: 20 }), { tone })), [fShape], { bias });
  }
  return id;
}

// ---------------------------------------------------------------------------
// 1. STAND: Dyno Bedplate, Feet, Engine Cradles, Throttle Rail & Tachometer
// ---------------------------------------------------------------------------
const haloSvg = `<path class="iso-halo" d="${k.haloOf(M.PLATE, -M.PLATE_H - M.FOOT_H, M.PLATE_H, P)}"/>`;
const baseParts = [haloSvg];

function buildStand() {
  byDepth(k.corners(M.PLATE, 22), -M.PLATE_H - M.FOOT_H).forEach(([x, y], i) => {
    record(A.cylinder(x, y, 7.5, -M.PLATE_H - M.FOOT_H, 1.8, { name: `stand.foot.flange.${i}`, ground: true }));
    record(A.cylinder(x, y, 5.6, -M.PLATE_H - M.FOOT_H + 1.8, M.FOOT_H - 1.8, { name: `stand.foot.pad.${i}` }));
    baseParts.push(
      S(k.cylinder(x, y, 7.5, -M.PLATE_H - M.FOOT_H, 1.8, P, 28), { tone: "lo" }) +
        S(k.cylinder(x, y, 5.6, -M.PLATE_H - M.FOOT_H + 1.8, M.FOOT_H - 1.8, P, 28), { tone: "mid" }),
    );
  });

  record(A.slab(M.PLATE, -M.PLATE_H, M.PLATE_H, { name: "stand.plate" }, 8));
  const groove = Ln(k.planOutline(k.insetPlan(M.PLATE, 5), 0, P), { tone: "faint" });
  const screws = k.corners(M.PLATE, 10);
  const screwRings = Ln(screws.map(([x, y]) => k.ring(x, y, 2.3, 0, P, 16)).join(""), { tone: "lo" });
  const screwDots = Dots(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 });

  // Spec plate at front-center-right
  const spec = { x: 48, y: M.PLATE.y + M.PLATE.d - 17, w: 72, d: 10.5, r: 1.4 };
  record(A.slab(spec, 0, 0.8, { name: "stand.spec" }, 3));
  const specSvg =
    S(k.slabOf(spec, 0, 0.8, P, 3), { tone: "mid", crease: "none" }) +
    Ln(k.planOutline(k.insetPlan(spec, 1.4), 0.8, P, 3), { tone: "faint" }) +
    k.faceTextSvg(k.topMatrix([spec.x + 5.5, spec.y + 7.1], 0.8, P, "x"), "5.0L COYOTE · 90° V8", { size: 3.3, tone: "lo" }) +
    Dots([at([spec.x + 2.4, spec.y + 5.2, 0.8]), at([spec.x + spec.w - 2.4, spec.y + 5.2, 0.8])], { size: 0.4 });

  // Front-left Throttle Vernier Ruler Strip (y = 102.5)
  const strip = { x: -62, y: M.THROTTLE_RAIL_Y + 4.5, w: 104, d: 6.5, r: 1 };
  record(A.slab(strip, 0, 0.7, { name: "stand.ruler" }, 3));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.7, 0.7, [1.9, 3.4], P);
  const stripSvg =
    S(k.slabOf(strip, 0, 0.7, P, 3), { tone: "lo", crease: "none" }) +
    Ln(ticks.minor, { tone: "lo" }) +
    Ln(ticks.major, { tone: "mid" }) +
    Dots([at([strip.x + 2, strip.y + 3.25, 0.7]), at([strip.x + strip.w - 2, strip.y + 3.25, 0.7])], { size: 0.4 });

  baseParts.push(
    S(k.slabOf(M.PLATE, -M.PLATE_H, M.PLATE_H, P, 8, 1.6), { tone: "mid" }) + groove + screwRings + screwDots + specSvg + stripSvg,
  );

  // Twin Throttle Guide Rails & End Stops (rails sit strictly between end stops: x = -60 .. +40)
  box("stand", [M.THROTTLE_RAIL_X0 + 4, M.THROTTLE_RAIL_Y - 7, 0], [M.THROTTLE_RAIL_X1 - 4, M.THROTTLE_RAIL_Y - 4.5, 2.8], { tone: "mid" }, { r: 0.5, steps: 2 });
  box("stand", [M.THROTTLE_RAIL_X0 + 4, M.THROTTLE_RAIL_Y + 0.5, 0], [M.THROTTLE_RAIL_X1 - 4, M.THROTTLE_RAIL_Y + 3.0, 2.8], { tone: "mid" }, { r: 0.5, steps: 2 });
  for (const [sx0, sx1] of [[M.THROTTLE_RAIL_X0, M.THROTTLE_RAIL_X0 + 4], [M.THROTTLE_RAIL_X1 - 4, M.THROTTLE_RAIL_X1]]) {
    box("stand", [sx0, M.THROTTLE_RAIL_Y - 8.5, 0], [sx1, M.THROTTLE_RAIL_Y + 4.5, 6.2], { tone: "mid" }, {
      r: 0.8,
      bevel: 0.4,
      extra: Dots([at([(sx0 + sx1) / 2, M.THROTTLE_RAIL_Y - 5.5, 6.2]), at([(sx0 + sx1) / 2, M.THROTTLE_RAIL_Y + 1.5, 6.2])], { size: 0.42 }),
    });
  }

  // Sliding Throttle Carriage (built at rest x = -49, moved via transform by live.js)
  const carX = -49;
  const carPlan = { x: carX - 9, y: M.THROTTLE_RAIL_Y - 8, w: 18, d: 12, r: 1.5 };
  const carShape = record(A.slab(carPlan, 2.8, 2.4, { name: "stand.carriage" }, 3));
  const bushPlans = [
    { x: carX - 8, y: M.THROTTLE_RAIL_Y - 7.5, w: 4, d: 3.5, r: 0.6 },
    { x: carX + 4, y: M.THROTTLE_RAIL_Y - 7.5, w: 4, d: 3.5, r: 0.6 },
    { x: carX - 8, y: M.THROTTLE_RAIL_Y, w: 4, d: 3.5, r: 0.6 },
    { x: carX + 4, y: M.THROTTLE_RAIL_Y, w: 4, d: 3.5, r: 0.6 },
  ];
  const bushShapes = bushPlans.map((bp, i) => record(A.slab(bp, 5.2, 1.0, { name: `stand.carriage.bush.${i}` }, 2)));
  const knobShape = record(A.cylinder(carX, M.THROTTLE_RAIL_Y - 2, 3.6, 5.2, 8.2, { name: "stand.carriage.knob" }));
  const carSvg =
    S(k.slabOf(carPlan, 2.8, 2.4, P, 3, 0.5), { tone: "hi" }) +
    bushPlans.map((bp) => S(k.slabOf(bp, 5.2, 1.0, P, 2), { tone: "mid" })).join("") +
    S(k.cylinder(carX, M.THROTTLE_RAIL_Y - 2, 3.6, 5.2, 8.2, P, 28, 0.4), { tone: "hi" }) +
    Ln(k.knurl(carX, M.THROTTLE_RAIL_Y - 2, 3.6, 5.2, 13.4, 22, P), { tone: "lo" }) +
    Ln(k.ring(carX, M.THROTTLE_RAIL_Y - 2, 1.1, 13.4, P, 16), { tone: "lo" }) +
    Ln(k.lineOnTop([carX, M.THROTTLE_RAIL_Y - 0.9], [carX, M.THROTTLE_RAIL_Y + 1.6], 13.4, P), { tone: "lit" });
  put("stand", [carX, M.THROTTLE_RAIL_Y - 2, 7], carSvg, [carShape, ...bushShapes, knobShape], { slot: "throttle-carriage", bias: 10 });

  // Front-Right Dial Tachometer Gauge
  const tx = M.TACH_CX;
  const ty = M.TACH_CY;
  const tz = M.TACH_FACE_Z;
  const tr = M.TACH_R;
  const collarShape = record(A.cylinder(tx, ty, 7.6, 0, 3.4, { name: "stand.tach.collar" }));
  const postShape = record(A.cylinder(tx, ty, 4.2, 3.4, 6.1, { name: "stand.tach.post" }));
  const clampPlan = { x: tx - 7.5, y: ty - 7.5, w: 15, d: 15, r: 2.2 };
  const clampShape = record(A.slab(clampPlan, 9.5, 4.5, { name: "stand.tach.clamp" }, 3));
  const thumbNeck = { x: tx - 1.5, y: ty + 7.5, w: 3, d: 2.6, r: 0.4 };
  const thumbNeckShape = record(A.slab(thumbNeck, 10.6, 2.4, { name: "stand.tach.neck" }, 2));
  const thumbHeadF = G.frameOf([tx, ty + 10.1, 11.8], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
  const thumbHeadShape = record(A.disc(thumbHeadF, 0, 3.8, 2.4, { name: "stand.tach.thumb" }));
  const dialShape = record(A.cylinder(tx, ty, tr, 14, 8, { name: "stand.tach.dial" }));

  const tachTicks = k.radialTicks(tx, ty, tr - 2.4, 40, 5, tz, [1.4, 2.7], P, -120 * M.DEG, 240 * M.DEG);
  const redTicks = k.radialTicks(tx, ty, tr - 2.4, 1, 1, tz, [1.4, 2.7], P, 105 * M.DEG, 15 * M.DEG);
  const redArcPts = [];
  for (let i = 0; i <= 10; i++) {
    const a = (90 + (15 * i) / 10) * M.DEG;
    redArcPts.push(at([tx + Math.sin(a) * (tr - 2.4), ty - Math.cos(a) * (tr - 2.4), tz]));
  }
  const redEndTicks = [90, 105]
    .map((deg) => {
      const a = deg * M.DEG;
      const sx = Math.sin(a);
      const sy = -Math.cos(a);
      return k.pathOf([
        at([tx + sx * (tr - 5.1), ty + sy * (tr - 5.1), tz]),
        at([tx + sx * (tr - 2.1), ty + sy * (tr - 2.1), tz]),
      ]);
    })
    .join("");
  const dialSvg =
    S(k.cylinder(tx, ty, 7.6, 0, 3.4, P, 28), { tone: "lo" }) +
    S(k.cylinder(tx, ty, 4.2, 3.4, 6.1, P, 24), { tone: "mid", crease: "none" }) +
    S(k.slabOf(clampPlan, 9.5, 4.5, P, 3, 0.4), { tone: "mid" }) +
    S(k.slabOf(thumbNeck, 10.6, 2.4, P, 2), { tone: "mid" }) +
    S(G.disc(0, 3.8, 2.4, thumbHeadF, P, { steps: 18 }), { tone: "hi" }) +
    S(k.cylinder(tx, ty, tr, 14, 8, P, 56, 0.8), { tone: "hi", crease: "lo" }) +
    Ln(k.knurl(tx, ty, tr, 18.6, 22, 64, P, 0.3), { tone: "lo" }) +
    Ln(k.sideArc(tx, ty, tr, 18.6, P, 36), { tone: "faint" }) +
    Ln(k.ring(tx, ty, tr - 2.4, tz, P, 56), { tone: "lo" }) +
    Ln(tachTicks.minor, { tone: "lo" }) +
    Ln(tachTicks.major, { tone: "mid" }) +
    Ln(redTicks.major, { tone: "lit" }) +
    `<path class="cy-redline-arc" d="${k.pathOf(redArcPts)}"/>` +
    `<path class="cy-redline-tick" d="${redEndTicks}"/>` +
    Ln(k.ring(tx, ty, 2.1, tz, P, 20), { tone: "mid" }) +
    `<g data-part="tach-needle">${PARTS(k, G, P, M).tachNeedle(1200)}</g>`;
  put("stand", [tx, ty, 12], dialSvg, [collarShape, postShape, clampShape, thumbNeckShape, thumbHeadShape, dialShape], { bias: 14 });

  // Engine Mounting Cradles
  // Far-side stanchions support rear bulkhead & far skirt; near-side stanchions cradle near skirt from underneath (z = 0..42)
  // so the entire cutaway block, pistons, rods & crankpins stay 100% unobstructed!
  // Rear far stanchion (x = -60..-56, y = -37..-28, z = 4..56)
  box("stand", [-61, -39, 0], [-55, -26, 4], { tone: "lo" }, {
    r: 1.0,
    bevel: 0.4,
    extra: Dots([at([-58, -36, 4]), at([-58, -29, 4])], { size: 0.42 }),
  });
  box("stand", [-60, -37, 4], [-56, -28, 56], { tone: "mid" }, { r: 0.8, bevel: 0.5, seamZ: 30 });
  // Rear near under-skirt stanchion (x = -60..-54, y = 22.5..30, z = 4..42, clear of oilpan y <= 22)
  box("stand", [-61, 21.5, 0], [-53, 31.5, 4], { tone: "lo" }, {
    r: 1.0,
    bevel: 0.4,
    extra: Dots([at([-57, 23, 4]), at([-57, 30, 4])], { size: 0.42 }),
  });
  box("stand", [-60, 22.5, 4], [-54, 30, 42], { tone: "mid" }, { r: 0.8, bevel: 0.5, seamZ: 23 });

  // Mid far stanchion (x = 8..18, y = -39..-30, z = 4..51)
  box("stand", [6, -41, 0], [20, -28, 4], { tone: "lo" }, {
    r: 1.0,
    bevel: 0.4,
    extra: Dots([at([9, -38, 4]), at([17, -31, 4])], { size: 0.42 }),
  });
  box("stand", [8, -39, 4], [18, -30, 51], { tone: "mid" }, { r: 0.8, bevel: 0.5, seamZ: 28 });
  // Mid near under-skirt stanchion (x = 8..18, y = 22.5..30, z = 4..42, clear of oilpan y <= 22)
  box("stand", [6, 21.5, 0], [20, 31.5, 4], { tone: "lo" }, {
    r: 1.0,
    bevel: 0.4,
    extra: Dots([at([9, 23, 4]), at([17, 30, 4])], { size: 0.42 }),
  });
  box("stand", [8, 22.5, 4], [18, 30, 42], { tone: "mid" }, { r: 0.8, bevel: 0.5, seamZ: 23 });
}

// ---------------------------------------------------------------------------
// 2. OIL PAN & SPIN-ON FILTER (z = 23..42, explodes -17 in Z)
// ---------------------------------------------------------------------------
function buildOilPan() {
  // Upper mounting flange (top at z = 42.0 meets block bottom z = 42.0 flush)
  const flangeBolts = [];
  for (let bx = -50; bx <= 50; bx += 25) {
    flangeBolts.push(at([bx, 20.6, 42]), at([bx, -20.6, 42]));
  }
  box("oilpan", [-56, -22, 39], [56, 22, 42], { tone: "mid" }, { r: 3, steps: 4, bevel: 0.4, extra: Dots(flangeBolts, { size: 0.42 }) });
  // Front shallow sump (x = 0..54) & rear deep sump (x = -54..0), flush at x = 0
  box("oilpan", [0, -20, 30], [54, 20, 39], { tone: "hi" }, { r: 2.5, steps: 3, seamZ: 34.5 });
  box("oilpan", [-54, -20, 23], [0, 20, 39], { tone: "hi" }, { r: 3, steps: 4, seamZ: 31 });

  // Sump cooling fin strips on bottom of rear sump
  for (const fy of [-12, 0, 12]) {
    box("oilpan", [-50, fy - 1.2, 21.6], [-4, fy + 1.2, 23], { tone: "mid" }, { r: 0.4, steps: 2 });
  }

  // Brass drain plug boss on near rear sump
  const drainF = G.frameOf([-42, 20, 26], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
  const drainShape = record(A.disc(drainF, 0, 2.4, 2.2, { name: "oilpan.drain" }));
  put("oilpan", [-42, 21.2, 26], S(G.disc(0, 2.4, 2.2, drainF, P, { steps: 18 }), { tone: "hi" }), [drainShape]);

  // Coaxial oil filter adapter boss (horizontal +y, flush on y=20) & angled spin-on filter (shared owner)
  const bossF = G.frameOf([38, 20, 34.5], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
  const bossShape = record(A.disc(bossF, 0, 3.6, 4.6, { name: "oilpan.filter.boss", owner: "oilpan.filter" }));
  put("oilpan", [38, 21.8, 34.5], S(G.disc(0, 3.6, 4.6, bossF, P, { steps: 24 }), { tone: "mid" }), [bossShape]);

  const filterDir = G.unit3([0.18, 0.92, -0.35]);
  const filterF = G.frameOf([38, 23.6, 34.5], filterDir, [1, 0, 0], [0, 0, 1]);
  const filterProfile = [
    [0, 5.2],
    [1.4, 5.6],
    [12.2, 5.6],
    [13.4, 4.6],
  ];
  const filterShape = record(A.solid(filterF, filterProfile, { name: "oilpan.filter", owner: "oilpan.filter" }));
  put(
    "oilpan",
    G.add3(filterF.o, G.mul3(filterF.a, 7)),
    S(G.solidOf(filterProfile, filterF, P, { steps: 32 }), { tone: "hi" }) +
      Faded(G.ribsOf(filterF, 1.4, 12.2, 5.6, 16, P, { fade: [0.1, 0.5], seams: true }), { tone: "lo" }),
    [filterShape],
  );
}

// ---------------------------------------------------------------------------
// 3. CUTAWAY 90-DEGREE BLOCK & ROTATING ASSEMBLY
// ---------------------------------------------------------------------------
function buildBlock() {
  // Rear bellhousing bulkhead (x = -60..-56, z = 42..76, y = -28..+28)
  box("block", [-60, -28, 42], [-56, 28, 76], { tone: "mid" }, {
    r: 3,
    steps: 4,
    bevel: 0.5,
    extra: Dots([[-58, -22, 76], [-58, 22, 76], [-60, -24, 58], [-60, 24, 58]].map(at), { size: 0.45 }),
  });

  // Live rear flywheel behind block.rear, connected via crank hub through rear bulkhead
  const fwShape = record(A.disc(XF(-65, 0, M.Z_CRANK), 0, 5.0, 22.5, { name: "block.flywheel", owner: "block.rot" }));
  put("block", [-63, 0, M.Z_CRANK], PARTS(k, G, P, M).flywheel(0), [fwShape], { slot: "flywheel-live", bias: -2 });

  // Lower crankcase skirt rails (near rail trimmed to z = 42..47 for unobstructed panoramic cutaway view)
  box("block", [-56, -30, 42], [53.2, -20, 54], { tone: "mid" }, { r: 1, steps: 2, seamZ: 48 });
  box("block", [-56, 20, 42], [53.2, 30, 47], { tone: "mid" }, { r: 1, steps: 2 });

  // Main bearing web saddles (z = 42..54.85 touching crank main journals z = 54.8 without sinking)
  for (const [wx0, wx1] of [[-56, -52.5], [-29.5, -26.5], [-1.5, 1.5], [26.5, 29.5]]) {
    box("block", [wx0, -20, 42], [wx1, 20, 54.85], { tone: "lo" }, { r: 0.4, steps: 2 });
  }

  // Far cylinder bank (Bank 2, -y) complete cast aluminum housing (x = -56..+53.2)
  const bank2Poly = [
    [-16, 18],
    [16, 18],
    [16, M.DECK_S],
    [-16, M.DECK_S],
  ];
  bankPrism("block", 2, bank2Poly, -56, 53.2, { tone: "hi" });
  box("block", [-56, -29, 54], [53.2, -21, 61.3], { tone: "mid" }, { r: 0.5, steps: 2 });

  // 3 Brass freeze plugs on far Bank 2 outer side
  for (const fx of [-28, 0, 28]) {
    const pos = M.bankPoint(2, fx, 36, 16);
    const fF = G.frameOf(pos, M.T2, [1, 0, 0], M.B2);
    const fShape = record(A.disc(fF, 0, 1.2, 4.4, { name: `block.freeze.${fx}` }));
    put("block", pos, S(G.disc(0, 1.2, 4.4, fF, P, { steps: 20 }), { tone: "mid" }), [fShape]);
  }

  // Near cutaway bank (Bank 1, +y): valley backing wall + end pillar gussets only (leaving full x=-53.5..52.8 crankcase open!)
  bankPrism("block", 1, [[-16, 18], [-13.6, 18], [-13.6, M.DECK_S], [-16, M.DECK_S]], -53.5, 52.8, { tone: "mid" });
  box("block", [-56, 21, 47], [-53.5, 29, 61.3], { tone: "mid" }, { r: 0.5, steps: 2 });
  box("block", [52.8, 21, 47], [53.2, 29, 61.3], { tone: "mid" }, { r: 0.4, steps: 2 });

  // End cutaway walls & top deck inter-cylinder bridges on Bank 1 (full u = -16..+15.5, clear of pistons at x = ±52.7)
  bankPrism("block", 1, [[-16, 18], [15.5, 18], [15.5, M.DECK_S], [-16, M.DECK_S]], -56, -53.5, { tone: "hi" });
  bankPrism("block", 1, [[-16, 18], [15.5, 18], [15.5, M.DECK_S], [-16, M.DECK_S]], 52.8, 53.2, { tone: "hi" });
  // Narrow top cutaway deck rail (u = -13.6..-3.5, s = 51.5..55) + 3 inter-bore deck bridges
  bankPrism("block", 1, [[-13.6, 51.5], [-3.5, 51.5], [-3.5, M.DECK_S], [-13.6, M.DECK_S]], -53.5, 52.8, { tone: "hi" });
  for (const [bx0, bx1] of [[-29.5, -26.5], [-1.5, 1.5], [26.5, 29.5]]) {
    bankPrism("block", 1, [[-3.5, 51.5], [15.5, 51.5], [15.5, M.DECK_S], [-3.5, M.DECK_S]], bx0, bx1, { tone: "hi" });
  }

  // 4 Cutaway honed back-half cylinder sleeve liners (behind 161 deg silhouette and clear of end wall -53.5)
  for (let i = 3; i >= 0; i--) {
    const cx = M.CYL_X_B1[i];
    const rIn = M.BORE_R + 0.15;
    const rOut = M.BORE_R + 1.8;
    const LF = G.frameOf(M.bankPoint(1, cx, 0, 0), M.B1, M.T1, [1, 0, 0]);
    const segs = 4;
    const a0 = Math.PI * 0.92;
    const a1 = Math.PI * 1.30;
    const wSvgs = [];
    const wShapes = [];
    for (let sIdx = 0; sIdx < segs; sIdx++) {
      const ang0 = a0 + ((a1 - a0) * sIdx) / segs;
      const ang1 = a0 + ((a1 - a0) * (sIdx + 1)) / segs;
      const wPoly = [
        [rIn * Math.cos(ang0), rIn * Math.sin(ang0)],
        [rOut * Math.cos(ang0), rOut * Math.sin(ang0)],
        [rOut * Math.cos(ang1), rOut * Math.sin(ang1)],
        [rIn * Math.cos(ang1), rIn * Math.sin(ang1)],
      ];
      wShapes.push(record(A.prism(LF, wPoly, 18.5, 51.5, { name: nameFor(`block.liner.${i + 1}.${sIdx}`), owner: "block" })));
      wSvgs.push(S(G.prismOf(LF, wPoly, 18.5, 51.5, P), { tone: "lo" }));
    }
    put("block", M.bankPoint(1, cx, 35, -12.5), wSvgs.join(""), wShapes, { bias: -1 });
  }

  // Front block bulkhead wall (x = 53.2..56.5)
  box("block", [53.2, -28, 42], [56.5, 28, 76], { tone: "mid" }, { r: 3, steps: 4, bevel: 0.5 });

  // 4 Live rotating cutaway throws (back-to-front i = 3..0), each sorted at its own cylinder X between main webs!
  const partsGen = PARTS(k, G, P, M);
  const jStarts = [29.5, 1.5, -26.5, -52.5];
  const jEnds = [52.8, 26.5, -1.5, -29.5];
  for (let i = 3; i >= 0; i--) {
    const cx1 = M.CYL_X_B1[i];
    const k0 = M.pistonKinematics(i + 1, 0);
    const pF = G.frameOf(M.bankPoint(1, cx1, k0.s, 0), M.B1, [1, 0, 0], M.T1);
    const [py, pz] = M.crankPinYZ(i, 0);
    const wrist = M.bankPoint(1, cx1, k0.s, 0);
    const rodAxis = G.unit3([0, wrist[1] - py, wrist[2] - pz]);
    const rodLen = Math.hypot(wrist[1] - py, wrist[2] - pz);
    const rodF = G.frameAlong([cx1, py, pz], rodAxis);
    const cwAlpha = (45 - M.PIN_OFFSET_DEG[i]) * M.DEG + Math.PI;
    const cwMid = [cx1 + 5, 7.5 * Math.sin(cwAlpha), M.Z_CRANK + 7.5 * Math.cos(cwAlpha)];
    const webAxis = G.unit3([0, py, pz - M.Z_CRANK]);
    const webF = G.frameAlong([cx1 + 5, 0, M.Z_CRANK], webAxis);
    const throwShapes = [
      record(A.disc(XF(jStarts[i], 0, M.Z_CRANK), 0, jEnds[i] - jStarts[i], 5.2, { name: `block.journal.${i + 1}`, owner: `block.throw.${i}` })),
      record(A.disc(webF, 0, M.CRANK_R, 3.0, { name: `block.web.${i + 1}`, owner: `block.throw.${i}` })),
      record(A.disc(rodF, 0, rodLen, 2.2, { name: `block.rod.${i + 1}`, owner: `block.throw.${i}` })),
      record(A.disc(pF, -4.8, 6.3, M.PISTON_R, { name: `block.piston.${i + 1}`, owner: `block.throw.${i}` })),
      record(A.disc(XF(cwMid[0] - 1.5, cwMid[1], cwMid[2]), 0, 3, 6.5, { name: `block.cw.${i + 1}`, owner: `block.throw.${i}` })),
    ];
    put("block", [cx1, 8, M.Z_CRANK + 14], partsGen.rotatingThrow(i, 0), throwShapes, { slot: `throw-${i}`, bias: 1 });
  }
}

// ---------------------------------------------------------------------------
// 4. DOHC CYLINDER HEADS (head_far + 4-into-1 header, head_near cutaway + live valvetrain)
// ---------------------------------------------------------------------------
function buildHeads() {
  // Far Bank 2 Cylinder Head (s = 55..79, flush on block deck s = 55)
  const headPoly = [
    [-16, M.HEAD_S0],
    [16, M.HEAD_S0],
    [16, M.HEAD_S1],
    [-16, M.HEAD_S1],
  ];
  const hFar = bankPrism("head_far", 2, headPoly, -54, 54, { tone: "hi" }, {
    owner: "head_far",
    extra: Dots([-45, -17, 11, 39].map((cx) => at(M.bankPoint(2, cx, M.HEAD_S1, 13))), { size: 0.45 }),
  });

  // 4-into-1 Tubular Exhaust Header on far Bank 2 outer side (u = +16, s = 66)
  // Collector sphere so all 4 header pipes & stay end cleanly rim-on-sphere with zero overlap
  const colPos = [-45, -66, 56];
  const colR = 6.2;
  const colShape = record(A.ball(colPos, colR, { name: "head_far.collector", owner: "head_far.collector" }));
  put("head_far", colPos, S(G.sphereOf(colPos, colR, P, { steps: 32 }), { tone: "mid", className: "mat-exhaust" }), [colShape]);

  // Structural stay bracket from head_far rear (x = -52.0 inside -54.0 rim) behind pipe 8 to rear-top of collector
  const stay0 = M.bankPoint(2, -52.0, M.HEAD_S0 + 4, 16);
  const stayRim = Math.sqrt(colR * colR - 1.4 * 1.4);
  const stayDir = G.unit3([-0.75, 0.25, 0.61]);
  const stayEnd = G.add3(colPos, G.mul3(stayDir, stayRim));
  tubeRun("head_far", [stay0, M.bankPoint(2, -52.0, M.HEAD_S0 + 4, 24), [-53.5, -60, 72], G.add3(stayEnd, G.mul3(stayDir, 6)), stayEnd], 1.4, {
    tone: "mid",
    className: "mat-exhaust",
    flanges: [true, false],
    name: "head_far.header.stay",
  });

  // 4 well-separated staggered header primaries (outer-to-inner lanes, zero crossings)
  const lanes = [
    { out: 34, y: -76, z: 68, midX: -28, dir: G.unit3([0.75, -0.64, 0.15]) },
    { out: 27, y: -67, z: 68, midX: -30, dir: G.unit3([0.92, -0.10, 0.38]) },
    { out: 19, y: -54, z: 62, midX: -33, dir: G.unit3([0.85, 0.50, 0.15]) },
    { out: 21, y: -63, z: 72, midX: -45, dir: G.unit3([-0.15, 0.55, 0.82]) },
  ];
  for (let i = 0; i < 4; i++) {
    const cx = M.CYL_X_B2[i];
    const ln = lanes[i];
    const port = M.bankPoint(2, cx, M.HEAD_S0 + 11, 16);
    const out1 = M.bankPoint(2, cx, M.HEAD_S0 + 11, ln.out);
    const rimDist = Math.sqrt(colR * colR - 2.0 * 2.0);
    const endAt = G.add3(colPos, G.mul3(ln.dir, rimDist));
    const preEnd = G.add3(colPos, G.mul3(ln.dir, rimDist + 6));
    const pts = i === 3
      ? [port, out1, preEnd, endAt]
      : i === 0
        ? [port, out1, [cx - 8, ln.y, ln.z], [ln.midX, ln.y, ln.z], preEnd, endAt]
        : [port, out1, [cx - 4, ln.y, ln.z], [ln.midX, ln.y, ln.z], preEnd, endAt];
    tubeRun("head_far", pts, 2.0, {
      tone: "hi",
      className: "mat-exhaust",
      bend: 3.6,
      flanges: [true, false],
      name: `head_far.header.${i + 5}`,
    });
  }

  // Near Cutaway Bank 1 Cylinder Head (s = 55..79, flush on block deck s = 55)
  // Valley-side wall
  bankPrism("head_near", 1, [[-16, M.HEAD_S0], [-13, M.HEAD_S0], [-13, M.HEAD_S1], [-16, M.HEAD_S1]], -54, 54, { tone: "mid" }, { owner: "head_near" });
  // Combustion chamber floor deck (s = 55..58)
  bankPrism("head_near", 1, [[-13, M.HEAD_S0], [15.5, M.HEAD_S0], [15.5, M.HEAD_S0 + 3.2], [-13, M.HEAD_S0 + 3.2]], -54, 54, { tone: "hi" }, { owner: "head_near" });
  // Lower outer cutaway lip & 4 exhaust port stub rings
  bankPrism("head_near", 1, [[13.2, M.HEAD_S0 + 3.2], [15.5, M.HEAD_S0 + 3.2], [15.5, M.HEAD_S0 + 8.5], [13.2, M.HEAD_S0 + 8.5]], -54, 54, { tone: "mid" }, { owner: "head_near" });
  for (let i = 3; i >= 0; i--) {
    const cx = M.CYL_X_B1[i];
    const pAt = M.bankPoint(1, cx, M.HEAD_S0 + 5.8, 15.5);
    const pF = G.frameOf(pAt, M.T1, [1, 0, 0], M.B1);
    const pShape = record(A.disc(pF, 0, 2.2, 3.6, { name: `head_near.exhport.${i + 1}`, owner: "head_near" }));
    put(
      "head_near",
      pAt,
      S(G.disc(0, 2.2, 3.6, pF, P, { steps: 20 }), { tone: "mid", inner: Ln(G.circleOf(pF, 2.2, 2.2, P, 18), { tone: "lo" }) }),
      [pShape],
    );
  }
  // Rear head bulkhead & 5 cam tower bridges (top s = 73.5 sits flush beneath r = 2.0 camshafts at s = 75.5)
  bankPrism("head_near", 1, [[-13, M.HEAD_S0 + 3.2], [13.2, M.HEAD_S0 + 3.2], [13.2, M.HEAD_S1], [-13, M.HEAD_S1]], -54, -50.8, { tone: "hi" }, { owner: "head_near" });
  for (const [tx0, tx1] of [[-29.5, -26.5], [-1.5, 1.5], [26.5, 29.5], [50.8, 54]]) {
    bankPrism("head_near", 1, [[-13, M.HEAD_S0 + 3.2], [13.2, M.HEAD_S0 + 3.2], [13.2, M.CAM_INT_S - 2.0], [-13, M.CAM_INT_S - 2.0]], tx0, tx1, { tone: "mid" }, { owner: "head_near" });
  }

  // Live valvetrain split per cylinder (back-to-front i = 3..0) so each sits between cam tower bridges
  const intPos = M.bankPoint(1, 0, M.CAM_INT_S, M.CAM_INT_U);
  const exhPos = M.bankPoint(1, 0, M.CAM_EXH_S, M.CAM_EXH_U);
  const vtGen = PARTS(k, G, P, M);
  for (let i = 3; i >= 0; i--) {
    const cx = M.CYL_X_B1[i];
    const span0 = i === 3 ? -50.8 : cx - 12.5;
    const span1 = i === 0 ? 50.8 : cx + 12.5;
    const vtShapes = [
      record(A.disc(XF(span0, intPos[1], intPos[2]), 0, span1 - span0, 3.4, { name: `head_near.cam.int.${i}`, owner: "head_near" })),
      record(A.disc(XF(span0, exhPos[1], exhPos[2]), 0, span1 - span0, 3.4, { name: `head_near.cam.exh.${i}`, owner: "head_near" })),
    ];
    put("head_near", M.bankPoint(1, cx, 68, 2), vtGen.valvetrainCyl(i, 0), vtShapes, { slot: `vt-${i}`, bias: 1 });
  }
}

// ---------------------------------------------------------------------------
// 5. VALVE COVERS & COIL-ON-PLUG IGNITION PACKS (vc_far, vc_near)
// ---------------------------------------------------------------------------
function buildValveCovers() {
  // Far valve cover (s = 79..89, flush on head_far s = 79)
  bankPrism("vc_far", 2, [[-15.5, M.VC_S0], [15.5, M.VC_S0], [15.5, M.VC_S1 - 1.5], [-15.5, M.VC_S1 - 1.5]], -54, 54, { tone: "hi", className: "mat-blue" }, { owner: "vc_far" });
  // Longitudinal ribs & COP coil packs on vc_far
  for (const ru of [-11, 10]) {
    bankPrism("vc_far", 2, [[ru - 1.2, M.VC_S1 - 1.5], [ru + 1.2, M.VC_S1 - 1.5], [ru + 1.2, M.VC_S1 + 0.6], [ru - 1.2, M.VC_S1 + 0.6]], -52, 52, { tone: "mid", className: "mat-blue" }, { owner: "vc_far" });
  }
  for (const cx of M.CYL_X_B2) {
    bankPrism("vc_far", 2, [[-4, M.VC_S1 - 1.5], [4, M.VC_S1 - 1.5], [4, M.VC_S1 + 2.2], [-4, M.VC_S1 + 2.2]], cx - 4, cx + 4, { tone: "mid", className: "mat-gunmetal" }, { owner: "vc_far" });
  }
  // Oil filler neck & knurled cap at front of vc_far
  const oilCapAt = M.bankPoint(2, 47, M.VC_S1 - 1.5, 6);
  const oilCapF = G.frameOf(oilCapAt, M.B2, [1, 0, 0], M.T2);
  const oilCapShape = record(A.disc(oilCapF, 0, 4.5, 4.4, { name: "vc_far.oilcap", owner: "vc_far" }));
  put(
    "vc_far",
    oilCapAt,
    `<g class="mat-gunmetal">${
      S(G.disc(0, 4.5, 4.4, oilCapF, P, { steps: 24 }), { tone: "hi" }) +
      Faded(G.ribsOf(oilCapF, 1.5, 4.5, 4.4, 16, P, { fade: [0.1, 0.5], seams: true }), { tone: "lo" })
    }</g>`,
    [oilCapShape],
  );

  // Near Cutaway Valve Cover (windowed over outer cam so cutaway cams stay visible!)
  bankPrism("vc_near", 1, [[-15.5, M.VC_S0], [-2.5, M.VC_S0], [-2.5, M.VC_S1 - 1.5], [-15.5, M.VC_S1 - 1.5]], -54, 54, { tone: "hi", className: "mat-blue" }, { owner: "vc_near" });
  bankPrism("vc_near", 1, [[-2.5, M.VC_S0], [14.5, M.VC_S0], [14.5, M.VC_S1 - 1.5], [-2.5, M.VC_S1 - 1.5]], -54, -50.8, { tone: "hi", className: "mat-blue" }, { owner: "vc_near" });
  bankPrism("vc_near", 1, [[-2.5, M.VC_S0], [14.5, M.VC_S0], [14.5, M.VC_S1 - 1.5], [-2.5, M.VC_S1 - 1.5]], 50.8, 54, { tone: "hi", className: "mat-blue" }, { owner: "vc_near" });
  // Rib + 4 COP packs on valley side of vc_near
  bankPrism("vc_near", 1, [[-13.2, M.VC_S1 - 1.5], [-10.8, M.VC_S1 - 1.5], [-10.8, M.VC_S1 + 0.6], [-13.2, M.VC_S1 + 0.6]], -52, 52, { tone: "mid", className: "mat-blue" }, { owner: "vc_near" });
  for (const cx of M.CYL_X_B1) {
    bankPrism("vc_near", 1, [[-10, M.VC_S1 - 1.5], [-3.5, M.VC_S1 - 1.5], [-3.5, M.VC_S1 + 2.2], [-10, M.VC_S1 + 2.2]], cx - 3.8, cx + 3.8, { tone: "mid", className: "mat-gunmetal" }, { owner: "vc_near" });
  }
}

// ---------------------------------------------------------------------------
// 6. INTAKE MANIFOLD, 8 RUNNERS, FUEL RAILS & 80MM THROTTLE BODY (moves +56 Z)
// ---------------------------------------------------------------------------
function buildIntake() {
  // Lower valley runners leaving heads perpendicularly along -T1/-T2 and landing flush on plenum sides (y = ±18.0)
  for (let i = 3; i >= 0; i--) {
    const cx1 = M.CYL_X_B1[i];
    const cx2 = M.CYL_X_B2[i];
    const port1 = M.bankPoint(1, cx1, 67, -16);
    const out1 = M.bankPoint(1, cx1, 67, -23);
    const port2 = M.bankPoint(2, cx2, 67, -16);
    const out2 = M.bankPoint(2, cx2, 67, -23);
    tubeRun("intake", [port2, out2, [cx2, -23, 125], [cx2, -18, 125]], 3.0, {
      tone: "mid",
      flanges: [true, false],
      free: [true, false],
      name: `intake.runner.b2.${i + 5}`,
    });
    tubeRun("intake", [port1, out1, [cx1, 23, 125], [cx1, 18, 125]], 3.0, {
      tone: "mid",
      flanges: [true, false],
      free: [true, false],
      name: `intake.runner.b1.${i + 1}`,
    });
  }

  // Central composite plenum chamber (x = -50..+50, y = -18..+18, z = 118..136)
  box("intake", [-50, -18, 118], [50, 18, 136], { tone: "hi" }, { r: 4, steps: 5, bevel: 0.9, seamZ: 127, owner: "intake" });
  // Top plenum stiffening ribs & machined emblem badge
  for (const rx of [-36, -18, 18, 36]) {
    box("intake", [rx - 1.5, -14, 136], [rx + 1.5, 14, 137.4], { tone: "mid" }, { r: 0.4, steps: 2, owner: "intake" });
  }
  const badge = { x: -12, y: -8, w: 24, d: 16, r: 1.5 };
  const badgeShape = record(A.slab(badge, 136, 1.4, { name: "intake.badge", owner: "intake" }, 3));
  put(
    "intake",
    [0, 0, 137.4],
    S(k.slabOf(badge, 136, 1.4, P, 3), { tone: "mid" }) +
      Ln(k.planOutline(k.insetPlan(badge, 1.5), 137.4, P, 3), { tone: "faint" }) +
      Dots(k.corners(badge, 2.5).map(([x, y]) => at([x, y, 137.4])), { size: 0.4 }),
    [badgeShape],
  );

  // Twin brushed aluminum fuel rails (y = ±23, z = 135) mounted by plenum side brackets + 8 vertical injectors clear above runners
  for (const sign of [-1, 1]) {
    const ry = sign * 23;
    // Mounting brackets joining plenum side wall (y = ±18) to fuel rail (y = ±23)
    for (const bx of [-30, 30]) {
      box("intake", [bx - 2, sign > 0 ? 18 : -23, 133.5], [bx + 2, sign > 0 ? 23 : -18, 135.5], { tone: "mid" }, { r: 0.4, steps: 2, owner: "intake" });
    }
    const railF = XF(-48, ry, 135.5);
    const railShape = record(A.disc(railF, 0, 96, 1.8, { name: `intake.fuelrail.${sign > 0 ? "b1" : "b2"}`, owner: "intake" }));
    put("intake", [0, ry, 135.5], S(G.disc(0, 96, 1.8, railF, P, { steps: 18 }), { tone: "hi", className: "mat-red" }), [railShape]);
    const cylXs = sign > 0 ? M.CYL_X_B1 : M.CYL_X_B2;
    for (const cx of cylXs) {
      const injF = ZF(cx, ry, 129.6);
      const injShape = record(A.disc(injF, 0, 5.9, 1.3, { name: `intake.inj.${cx}`, owner: "intake" }));
      put("intake", [cx, ry, 132.5], S(G.disc(0, 5.9, 1.3, injF, P, { steps: 14 }), { tone: "mid" }), [injShape]);
    }
  }
  // Rear fuel rail crossover line (leaves rail end caps coaxially along -x, gentle 45-deg rear loop)
  tubeRun("intake", [[-48, -23, 135.5], [-55, -23, 135.5], [-62, -15, 135.5], [-62, 15, 135.5], [-55, 23, 135.5], [-48, 23, 135.5]], 1.2, {
    tone: "mid",
    className: "mat-red",
    bend: 5.0,
    flanges: [true, true],
    name: "intake.fuel.crossover",
  });

  // Front 80mm Electronic Throttle Body (x = +50..+68, y = 0, z = 124)
  const tbF = XF(50, 0, 124);
  const tbProfile = [
    [0, 10.5],
    [7, 8.2],
    [7, 9.6],
    [9.2, 9.6],
    [9.2, 7.6],
    [18.0, 7.6],
  ];
  const tbShape = record(A.solid(tbF, tbProfile, { name: "intake.throttlebody", owner: "intake" }));
  const tbInner = Ln(G.circleOf(tbF, 18.0, 6.2, P, 28), { tone: "lo" });
  const tbBolts = Dots(G.dotsOf(tbF, 9.2, 8.4, 4, P, { phase: Math.PI / 4, all: true }), { size: 0.42 });
  put(
    "intake",
    [59, 0, 124],
    S(G.solidOf(tbProfile, tbF, P, { steps: 32 }), { tone: "hi", inner: tbInner }) + tbBolts,
    [tbShape],
  );
  // TPS motor housing on near side of throttle body with mounting screws
  box("intake", [59, 6.5, 119], [66, 12.5, 129], { tone: "mid" }, {
    r: 1,
    steps: 2,
    owner: "intake",
    extra: Dots([at([60.5, 12.5, 127]), at([64.5, 12.5, 121])], { size: 0.4 }),
  });
  // Live throttle butterfly valve slot
  const bfShape = record(A.disc(XF(67.2, 0, 124), 0, 0.8, 5.4, { name: "intake.butterfly", owner: "intake" }));
  put("intake", [67.5, 0, 124], PARTS(k, G, P, M).throttleButterfly(0.1), [bfShape], { slot: "intake-butterfly", bias: 1 });
}

// ---------------------------------------------------------------------------
// 7. TI-VCT FRONT TIMING DRIVE (moves +34 X)
// ---------------------------------------------------------------------------
function buildTiming() {
  // 2 inner mounting standoffs meeting front block bulkhead (x = 56.5) flush
  for (const [gy, gz] of [[-13, 75], [13, 75]]) {
    const gf = XF(56.5, gy, gz);
    const gShape = record(A.disc(gf, 0, 5.0, 2.2, { name: `timing.boss.${gy}.${gz}`, owner: "timing" }));
    put("timing", [59, gy, gz], S(G.disc(0, 5.0, 2.2, gf, P, { steps: 16 }), { tone: "mid" }), [gShape]);
  }
  // Slender chain tensioner guide arms flanking primary chain paths (x = 60.5..63.2)
  const guideF = XF(0, 0, 0);
  const guidePolyL = [[-13, 72], [-9, 72], [-28, 98], [-32, 98]];
  const guidePolyR = [[9, 72], [13, 72], [32, 98], [28, 98]];
  put("timing", [61.8, -20, 85], S(G.prismOf(guideF, guidePolyL, 60.5, 63.2, P), { tone: "lo" }), [record(A.prism(guideF, guidePolyL, 60.5, 63.2, { name: "timing.guide.l", owner: "timing" }))]);
  put("timing", [61.8, 20, 85], S(G.prismOf(guideF, guidePolyR, 60.5, 63.2, P), { tone: "lo" }), [record(A.prism(guideF, guidePolyR, 60.5, 63.2, { name: "timing.guide.r", owner: "timing" }))]);

  // Crank snout hub & sculpted angled V-arm cam carrier webs (touching block.front x=56.5 and phaser backs x=61.0)
  const snoutF = XF(56.5, 0, M.Z_CRANK);
  const snoutShape = record(A.disc(snoutF, 0, 10.5, 4.2, { name: "timing.snout", owner: "timing" }));
  put("timing", [60.5, 0, M.Z_CRANK], S(G.disc(0, 10.5, 4.2, snoutF, P, { steps: 20 }), { tone: "mid" }), [snoutShape], { bias: -2 });
  const armL = [[-28, 72], [-18, 72], [-44, 114], [-55, 114]];
  const armR = [[18, 72], [28, 72], [55, 114], [44, 114]];
  put("timing", [58.8, -36, 93], S(G.prismOf(guideF, armL, 56.5, 61.0, P), { tone: "mid" }), [record(A.prism(guideF, armL, 56.5, 61.0, { name: "timing.arm.l", owner: "timing" }))], { bias: -2 });
  put("timing", [58.8, 36, 93], S(G.prismOf(guideF, armR, 56.5, 61.0, P), { tone: "mid" }), [record(A.prism(guideF, armR, 56.5, 61.0, { name: "timing.arm.r", owner: "timing" }))], { bias: -2 });

  // Live timing sprockets, 4 Ti-VCT cam phasers, dual primary/secondary chains & damper
  const cB1Int = M.bankPoint(1, M.TIMING_GEAR_X, M.CAM_INT_S, M.CAM_INT_U);
  const cB1Exh = M.bankPoint(1, M.TIMING_GEAR_X, M.CAM_EXH_S, M.CAM_EXH_U);
  const cB2Int = M.bankPoint(2, M.TIMING_GEAR_X, M.CAM_INT_S, M.CAM_INT_U);
  const cB2Exh = M.bankPoint(2, M.TIMING_GEAR_X, M.CAM_EXH_S, M.CAM_EXH_U);
  const timingShapes = [
    record(A.disc(XF(M.TIMING_DAMPER_X - 3.5, 0, M.Z_CRANK), 0, 8.2, 16.0, { name: "timing.damper", owner: "timing" })),
    record(A.disc(XF(M.TIMING_GEAR_X - 2, cB1Int[1], cB1Int[2]), 0, 5, 13.8, { name: "timing.phaser.b1i", owner: "timing" })),
    record(A.disc(XF(M.TIMING_GEAR_X - 2, cB1Exh[1], cB1Exh[2]), 0, 5, 13.8, { name: "timing.phaser.b1e", owner: "timing" })),
    record(A.disc(XF(M.TIMING_GEAR_X - 2, cB2Int[1], cB2Int[2]), 0, 5, 13.8, { name: "timing.phaser.b2i", owner: "timing" })),
    record(A.disc(XF(M.TIMING_GEAR_X - 2, cB2Exh[1], cB2Exh[2]), 0, 5, 13.8, { name: "timing.phaser.b2e", owner: "timing" })),
  ];
  put("timing", [M.TIMING_GEAR_X + 3, 0, M.Z_CRANK + 20], PARTS(k, G, P, M).timing(0), timingShapes, { slot: "timing-live", bias: 2 });
}

buildStand();
buildOilPan();
buildBlock();
buildHeads();
buildValveCovers();
buildIntake();
buildTiming();

A.settle(R, P, { step: 1 });
R.items.sort((a, b) => a.key - b.key);

const groups = R.items.map((item, idx) => {
  const [mx, my, mz] = item.move;
  const attrs = [
    `class="it"`,
    `data-piece="${item.piece}"`,
    item.ride !== item.piece ? `data-ride="${item.ride}"` : "",
    `data-k="${item.key.toFixed(2)}"`,
    `data-m="${mx.toFixed(1)},${my.toFixed(1)},${mz.toFixed(1)}"`,
    `data-i="${idx}"`,
    item.slot ? `data-part="${item.slot}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<g ${attrs}>${item.svg}</g>`;
});

const LABEL_TEXT =
  "Interactive isometric inspection rig of a Ford Mustang 5.0L Coyote V8 engine (90-degree V8, 5,038 cc, 93.0 mm bore, 92.7 mm stroke, 12.0:1 compression, 4 camshafts, 32 valves, 7,500 rpm redline) mounted on an instrumented dyno bedplate with a sliding throttle control and tachometer dial gauge.";

const combustDefs = `<defs><radialGradient id="cy-combust-grad" cx="50%" cy="50%" r="52%"><stop offset="0%" stop-color="#fff8d6" stop-opacity="0.96"/><stop offset="46%" stop-color="#ff9f1c" stop-opacity="0.9"/><stop offset="84%" stop-color="#e85d04" stop-opacity="0.45"/><stop offset="100%" stop-color="#d9480f" stop-opacity="0"/></radialGradient></defs>`;

const svg = k.figureSvg({
  width: M.WIDTH,
  height: M.HEIGHT,
  label: LABEL_TEXT,
  body: [combustDefs, ...baseParts, `<g class="cy-engine">${groups.join("")}</g>`],
});

const unit = (vec) => {
  const o = at([0, 0, 0]);
  const p = at(vec);
  return [p[0] - o[0], p[1] - o[1]];
};

const DATA = {
  V,
  EX: unit([1, 0, 0]),
  EY: unit([0, 1, 0]),
  EZ: unit([0, 0, 1]),
  width: M.WIDTH,
  height: M.HEIGHT,
  pieces: M.PIECES,
  assemblies: M.ASSEMBLIES,
  stagger: M.STAGGER,
  spring: M.SPRING,
  order: M.ORDER_IDS,
  anchors: {
    intake: { world: [0, 0, 140], piece: "intake" },
    timing: { world: [66, 0, 108], piece: "timing" },
    valvecovers: { world: [0, 44, 128], piece: "vc_near" },
    heads: { world: [2, 50, 112], piece: "head_near" },
    block: { world: [-6, 40, 68], piece: "block" },
    oilpan: { world: [0, 14, 24], piece: "oilpan" },
  },
};

const stripExports = (src) => src.replace(/^import .*$/gm, "").replace(/^export /gm, "");
const latheSource = stripExports(readFileSync("/Users/aaditya/.gemini/config/skills/anatomy/kit/lathe.mjs", "utf8"));
const latheScript = `const G = (() => {\n${latheSource}\nreturn { viewOf, scaleOf, frameAlong, frameOf, pointOf, disc, solidOf, sphereOf, prismOf, circleOf, arcOf, ribsOf, dotsOf, dot3, add3, sub3, mul3, unit3, cross3, len3, lightOf, toneOf, radialOf };\n})();\n`;
const modelScript = stripExports(readFileSync(join(HERE, "model.mjs"), "utf8")) + "\n";
const partsScript = stripExports(readFileSync(join(HERE, "parts.mjs"), "utf8")) + "\n";
const liveScript = readFileSync(join(HERE, "live.js"), "utf8")
  .replace("__DATA__", JSON.stringify(DATA))
  .replace("DATA_P", JSON.stringify(P));

const css = readFileSync(join(HERE, "coyote.css"), "utf8");
const partButtons = M.ORDER_IDS.map(
  (id, idx) =>
    `<button type="button" class="cy-part" data-part="${id}"><span class="cy-num">${String(idx + 1).padStart(2, "0")}</span>${M.ASSEMBLIES[id].name}</button>`,
).join("");

const corners = `<div class="iso-plate-corners" aria-hidden="true"><span class="iso-plate-corner" data-corner="fig">Fig 1</span><span class="iso-plate-corner" data-corner="title">Ford 5.0L Coyote V8 · 90° DOHC</span><span class="iso-plate-corner" data-corner="readout" data-readout>1,200 rpm · 3.71 m/s · 1-5-4-8-6-3-7-2</span></div>`;

const controls = `<div class="cy-controls"><button type="button" class="cy-btn" data-explode aria-pressed="false"><span class="cy-lamp" aria-hidden="true"></span><span data-explode-label>Explode</span></button><button type="button" class="cy-btn" data-slowmo aria-pressed="false"><span class="cy-lamp" aria-hidden="true"></span><span>0.1&times;</span></button><label class="cy-throttle"><span>Throttle</span><input class="cy-range" type="range" min="750" max="7500" step="25" value="1200" data-rpm-input aria-label="Engine throttle speed in RPM"></label><span class="cy-live" aria-live="polite" data-live></span></div>`;

const camBar = `<div class="cy-cam-bar" role="group" aria-label="Camera presets and zoom"><button type="button" class="cy-cam-btn" data-cam="full" data-on>Full</button><button type="button" class="cy-cam-btn" data-cam="valvetrain">Valvetrain</button><button type="button" class="cy-cam-btn" data-cam="crankcase">Crankcase</button><span class="cy-cam-sep" aria-hidden="true"></span><button type="button" class="cy-cam-btn" data-zoom="out" aria-label="Zoom out">&minus;</button><button type="button" class="cy-cam-btn" data-zoom="in" aria-label="Zoom in">+</button></div>`;

const calloutEl = `<div class="cy-callout" data-callout hidden><span class="cy-callout-pin" data-callout-pin aria-hidden="true"></span><span class="cy-callout-num" data-callout-num></span><span data-callout-label></span></div>`;

const stage = `<div class="cy-stage" tabindex="0" role="slider" aria-label="5.0L Coyote V8 inspection rig. Drag to pan, drag throttle handle or slider for RPM, scroll to zoom, press Space to explode, or S for 0.1x slow-motion." aria-valuemin="750" aria-valuemax="7500" aria-valuenow="1200" aria-valuetext="Assembled, 1200 rpm">${svg}${calloutEl}</div>`;

const caption =
  `Ford Mustang 5.0L Coyote V8 (${M.DISPLACEMENT_CC.toLocaleString("en-US")} cc · ${M.SPEC.boreMm.toFixed(1)} × ${M.SPEC.strokeMm.toFixed(1)} mm bore & stroke · ${M.SPEC.compressionRatio.toFixed(1)}:1 compression · 4 camshafts · 32 valves · 7,500 rpm redline). The near bank is cut away to expose all four cross-plane crankpins, forged connecting rods, 12.0:1 pistons, dual overhead camshafts spinning at half crank speed, compressing helical valve springs, and Ti-VCT timing chains. Drag the stage to pan, scroll or use Full / Valvetrain / Crankcase presets to zoom, toggle 0.1× slow-mo, or sweep the throttle control and Explode toggle to inspect each assembly.`;

const body = `<style>${css}</style><figure class="iso-figure cy"><div class="iso-plate">${corners}${camBar}${stage}${controls}</div><figcaption class="iso-legend"><span class="cy-parts">${partButtons}</span><span class="iso-caption">${caption}</span></figcaption></figure>`;

const page = k.pageHtml({
  title: "Ford Mustang 5.0L Coyote V8 · Isometric Inspection Rig",
  theme: "light",
  body,
  script: kitScript() + latheScript + modelScript + partsScript + liveScript,
  width: 880,
});

const outName = "coyote-v8-engine.html";
writeFileSync(join(HERE, outName), page);
console.log("wrote", outName, `${(page.length / 1024).toFixed(0)} KB`, `${R.items.length} items`, `scale ${KS.toFixed(3)}`);

A.auditOrExit(R, P, {});
