import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "/Users/aaditya/.gemini/config/skills/anatomy/kit/iso-kit.mjs";
import * as G from "/Users/aaditya/.gemini/config/skills/anatomy/kit/lathe.mjs";
import * as A from "/Users/aaditya/.gemini/config/skills/anatomy/kit/audit.mjs";
import { kitScript } from "/Users/aaditya/.gemini/config/skills/anatomy/scripts/inline-kit.mjs";
import * as M from "./model.mjs";
import { makeParts } from "./parts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const THEME = process.argv.includes("--light") ? "light" : "dark";

const WIDTH = 600;
const HEIGHT = 380;
const AZIMUTH = 56;
const ELEVATION = 26;

const PLATE = { x: -124, y: -58, w: 274, d: 132, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [-36, 0, M.Z_SPRING_TOP + 10],
    [36, 0, M.Z_SPRING_TOP + 10],
    [M.X_FACE + M.TRAVEL + 24, 0, M.Z_AXIS + 14],
    [-118, 0, 62],
  ],
  WIDTH,
  HEIGHT,
  { pad: 26, azimuth: AZIMUTH, elevation: ELEVATION },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (points, style) => k.dotsSvg(points, style);
const byDepth = (pts, z = 0) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], z], P) - k.depthOf([b[0], b[1], z], P));

const PARTS = makeParts(k, G, P, M);
const R = A.recorder(P);
const record = R.solid;

function put(name, ref, svg, shapes = [], { bias = 0, slot = null, ...rest } = {}) {
  return R.put({ name, at: ref, bias, svg, shapes, piece: "lock", slot, ...rest });
}

const XF = G.frameOf([0, 0, M.Z_AXIS], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

// 1. Bench surface plate & 4 feet
const haloSvg = `<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`;

function buildPlate() {
  byDepth(k.corners(PLATE, 22), -PLATE_H - FOOT_H).forEach(([x, y], i) => {
    const f0 = record(A.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, { name: `foot.flange.${i}`, ground: true }));
    const f1 = record(A.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, { name: `foot.pad.${i}` }));
    put(
      `foot.${i}`,
      [x, y, -PLATE_H - FOOT_H / 2],
      S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }) +
        S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }),
      [f0, f1],
    );
  });

  const plateShape = record(A.slab(PLATE, -PLATE_H, PLATE_H, { name: "plate.slab" }, 8));
  const groove = Ln(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "faint" });
  const screws = k.corners(PLATE, 10);
  const screwRings = Ln(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" });
  const screwDots = Dots(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 });

  // Ruler strip along front-left edge
  const strip = { x: -108, y: PLATE.y + PLATE.d - 14, w: 144, d: 7, r: 1 };
  const stripShape = record(A.slab(strip, 0, 0.8, { name: "plate.ruler" }, 3));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.8, [2, 3.6], P);
  const stripSvg =
    S(k.slabOf(strip, 0, 0.8, P, 3), { tone: "lo", crease: "none" }) +
    Ln(ticks.minor, { tone: "lo" }) +
    Ln(ticks.major, { tone: "mid" }) +
    Dots([at([strip.x + 2, strip.y + 3.5, 0.8]), at([strip.x + strip.w - 2, strip.y + 3.5, 0.8])], { size: 0.4 });

  // Engraved spec plate at front-right
  const spec = { x: 48, y: PLATE.y + PLATE.d - 16, w: 80, d: 10, r: 1.4 };
  const specShape = record(A.slab(spec, 0, 0.9, { name: "plate.spec" }, 3));
  const specSvg =
    S(k.slabOf(spec, 0, 0.9, P, 3), { tone: "mid", crease: "none" }) +
    Ln(k.planOutline(k.insetPlan(spec, 1.4), 0.9, P, 3), { tone: "faint" }) +
    k.faceTextSvg(k.topMatrix([spec.x + 6, spec.y + 6.8], 0.9, P, "x"), "5-PIN · 3-6-2-5-4", { size: 3.3, tone: "lo" }) +
    Dots([at([spec.x + 2.5, spec.y + 5, 0.9]), at([spec.x + spec.w - 2.5, spec.y + 5, 0.9])], { size: 0.4 });

  put(
    "plate.slab",
    [10, 8, -6],
    S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }) + groove + screwRings + screwDots + stripSvg + specSvg,
    [plateShape, stripShape, specShape],
    { bias: -5 },
  );
}

// 2. Strike block & Deadbolt housing (x = -118 .. -45)
function buildStrikeAndBolt() {
  const strikeLower = { x: -118, y: -18, w: 18, d: 36, r: 1.5 };
  put(
    "strike.lower",
    [-109, 0, 16.5],
    S(k.slabOf(strikeLower, 0, 33, P, 3, 0.5), { tone: "mid" }) +
      Dots([at([-114, -14, 33]), at([-114, 14, 33])], { size: 0.45 }),
    [record(A.slab(strikeLower, 0, 33, { name: "strike.lower" }, 3))],
  );

  const strikeBack = { x: -118, y: -18, w: 11, d: 36, r: 1 };
  put(
    "strike.back",
    [-112.5, 0, 42],
    S(k.slabOf(strikeBack, 33, 18, P, 2), { tone: "lo" }),
    [record(A.slab(strikeBack, 33, 18, { name: "strike.back" }, 2))],
  );

  const strikeFar = { x: -107, y: -18, w: 7, d: 11, r: 0.8 };
  put(
    "strike.far",
    [-103.5, -12.5, 42],
    S(k.slabOf(strikeFar, 33, 18, P, 2), { tone: "mid" }),
    [record(A.slab(strikeFar, 33, 18, { name: "strike.far" }, 2))],
  );

  const strikeNear = { x: -107, y: 7, w: 7, d: 11, r: 0.8 };
  put(
    "strike.near",
    [-103.5, 12.5, 42],
    S(k.slabOf(strikeNear, 33, 18, P, 2), { tone: "mid" }),
    [record(A.slab(strikeNear, 33, 18, { name: "strike.near" }, 2))],
  );

  const strikeTop = { x: -118, y: -18, w: 18, d: 36, r: 1.5 };
  put(
    "strike.top",
    [-109, 0, 55.5],
    S(k.slabOf(strikeTop, 51, 9, P, 3, 0.6), { tone: "mid" }) +
      Ln(k.planOutline(k.insetPlan(strikeTop, 3), 60, P, 3), { tone: "faint" }) +
      Dots([at([-114, -14, 60]), at([-114, 14, 60]), at([-104, -14, 60]), at([-104, 14, 60])], { size: 0.45 }),
    [record(A.slab(strikeTop, 51, 9, { name: "strike.top" }, 3))],
  );

  // Bolt housing base + walls
  const bhBase = { x: -94, y: -18, w: 49, d: 32, r: 2 };
  put(
    "bolt.base",
    [-69.5, -2, 11],
    S(k.slabOf(bhBase, 0, 22, P, 4, 0.6), { tone: "mid" }) +
      Dots([at([-90, 11, 22]), at([-49, 11, 22])], { size: 0.45 }),
    [record(A.slab(bhBase, 0, 22, { name: "bolt.base" }, 4))],
  );

  const bhBack = { x: -94, y: -18, w: 47, d: 8, r: 1 };
  put(
    "bolt.back",
    [-70.5, -14, 38.5],
    S(k.slabOf(bhBack, 22, 33, P, 3, 0.4), { tone: "mid" }),
    [record(A.slab(bhBack, 22, 33, { name: "bolt.back" }, 3))],
  );

  const bhFrontLo = { x: -94, y: 6.5, w: 47, d: 5.5, r: 0.8 };
  put(
    "bolt.front-rail",
    [-70.5, 9.25, 28],
    S(k.slabOf(bhFrontLo, 22, 12, P, 2, 0.3), { tone: "mid" }),
    [record(A.slab(bhFrontLo, 22, 12, { name: "bolt.front-rail" }, 2))],
  );

  // Bolt housing top cap (x = -94 .. -47, y = -18 .. -5.6, z = 55 .. 59, clears deadbolt y >= -5.5)
  const bhTop = { x: -94, y: -18, w: 47, d: 12.4, r: 1.2 };
  const boltTicks = k.topTicks(-82, -60, 3.5, 4, bhTop.y + bhTop.d - 4.0, 59, [1.6, 3.0], P);
  put(
    "bolt.top",
    [-70.5, -11.8, 57],
    S(k.slabOf(bhTop, 55, 4, P, 3, 0.5), { tone: "mid" }) +
      Ln(boltTicks.minor, { tone: "lo" }) +
      Ln(boltTicks.major, { tone: "hi" }) +
      Dots([at([-90, -14, 59]), at([-50, -14, 59])], { size: 0.45 }),
    [record(A.slab(bhTop, 55, 4, { name: "bolt.top" }, 3))],
  );

  // Live slot: Deadbolt + guide rod + return spring
  const boltRest = PARTS.boltAssembly(0);
  const boltShape = record(A.slab({ x: -105, y: -5.5, w: 36, d: 11, r: 1.2 }, 34.5, 15, { name: "bolt.body" }, 3));
  const lugShape = record(A.slab({ x: -78, y: -2, w: 4, d: 4, r: 0.8 }, 49.5, 6.5, { name: "bolt.lug" }, 2));
  const rodShape = record(A.disc(G.frameOf([0, 0, M.Z_AXIS], [1, 0, 0], [0, 1, 0], [0, 0, 1]), -69, -47.0, 2.0, { name: "bolt.rod" }));
  put("bolt.assembly", [-75, 0, M.Z_AXIS], boltRest, [boltShape, lugShape, rodShape], { slot: "bolt-assembly" });

  // End wall at x = -47..-45 (flush on bolt.base, covers right end of spring cleanly)
  const bhEnd = { x: -47, y: -18, w: 2, d: 30, r: 0.5 };
  put(
    "bolt.end",
    [-46, -3, 40.5],
    S(k.slabOf(bhEnd, 22, 37, P, 2), { tone: "mid" }),
    [record(A.slab(bhEnd, 22, 37, { name: "bolt.end" }, 2))],
  );

  // Live slot: Rear rotating cam at x = -45 .. -40
  const camShape = record(A.disc(G.frameOf([-45, 0, M.Z_AXIS], [1, 0, 0], [0, 1, 0], [0, 0, 1]), 0, 5, 11.5, { name: "rear.cam" }));
  put("rear.cam", [-42.5, 0, M.Z_AXIS], PARTS.rearCam(0), [camShape], { slot: "rear-cam" });
}

// 3. Cutaway cylinder housing, split V-block saddles, warding shelf, bible, pins, plug, bezel
function buildCylinder() {
  // Precision V-block cradles tangent to R_HOUSING = 26 at bottom (y=0, z=16), back -45 deg, and front -55 deg (y=14.91, z=20.70),
  // split at y = 0 so housing.lower-cradle orders cleanly without cycling.
  const yTanBack = M.R_HOUSING * Math.tan(Math.PI / 8); // 10.77
  const zSideBack = 22 - M.R_HOUSING * Math.SQRT2; // -14.77 relative to Z_AXIS
  const yTanFront = M.R_HOUSING * Math.tan((17.5 * Math.PI) / 180); // 8.20
  const yFrontEnd = M.R_HOUSING * Math.sin((35 * Math.PI) / 180); // 14.91
  const zFrontEnd = -M.R_HOUSING * Math.cos((35 * Math.PI) / 180); // -21.30
  const backSaddlePoly = [
    [-22, zSideBack],
    [-yTanBack, -M.R_HOUSING],
    [0, -M.R_HOUSING],
    [0, -M.Z_AXIS + 4],
    [-22, -M.Z_AXIS + 4],
  ];
  const frontSaddlePoly = [
    [0, -M.Z_AXIS + 4],
    [0, -M.R_HOUSING],
    [yTanFront, -M.R_HOUSING],
    [yFrontEnd, zFrontEnd],
    [yFrontEnd, -M.Z_AXIS + 4],
  ];

  [
    [-33, -24, "cradle.rear"],
    [24, 33, "cradle.front"],
  ].forEach(([x0, x1, name]) => {
    const baseFlange = { x: x0 - 1, y: -26, w: x1 - x0 + 2, d: 52, r: 2 };
    put(
      `${name}.foot`,
      [(x0 + x1) / 2, 0, 2],
      S(k.slabOf(baseFlange, 0, 4, P, 3, 0.5), { tone: "mid" }) +
        Dots([at([x0, -23, 4]), at([x1, -23, 4]), at([x0, 23, 4]), at([x1, 23, 4])], { size: 0.45 }),
      [record(A.slab(baseFlange, 0, 4, { name: `${name}.foot` }, 3))],
    );
    put(
      `${name}.back`,
      [(x0 + x1) / 2, -11, 12],
      PARTS.prismOrderedSvg(XF, backSaddlePoly, x0, x1, { tone: "mid", crease: "faint" }),
      [record(A.prism(XF, backSaddlePoly, x0, x1, { name: `${name}.back` }))],
    );
    put(
      `${name}.front`,
      [(x0 + x1) / 2, 7.5, 12],
      PARTS.prismOrderedSvg(XF, frontSaddlePoly, x0, x1, { tone: "mid", crease: "faint" }),
      [record(A.prism(XF, frontSaddlePoly, x0, x1, { name: `${name}.front` }))],
    );
  });

  // Rear solid housing ring (x = -40 .. -34)
  const rearCyl = record(A.disc(XF, -40, -34, M.R_HOUSING, { name: "housing.rear" }));
  put(
    "housing.rear",
    [-37, 0, M.Z_AXIS],
    S(G.disc(-40, -34, M.R_HOUSING, XF, P, { steps: 48, bevel: 0.4 }), { tone: "mid" }),
    [rearCyl],
  );

  // Cutaway housing back-upper arc ending cleanly at y = -11
  const backUpperPoly = (() => {
    const pts = [];
    const aOut0 = Math.acos(-11 / M.R_HOUSING); // ~115 deg (y = -11)
    const aOut1 = (195 * Math.PI) / 180;
    const aIn0 = Math.acos(-11 / M.R_PLUG); // ~123.37 deg (y = -11)
    const aIn1 = (195 * Math.PI) / 180;
    for (let i = 0; i <= 10; i++) {
      const a = aOut0 + ((aOut1 - aOut0) * i) / 10;
      pts.push([Math.cos(a) * M.R_HOUSING, Math.sin(a) * M.R_HOUSING]);
    }
    for (let i = 10; i >= 0; i--) {
      const a = aIn0 + ((aIn1 - aIn0) * i) / 10;
      pts.push([Math.cos(a) * M.R_PLUG, Math.sin(a) * M.R_PLUG]);
    }
    return pts;
  })();
  put(
    "housing.back-upper",
    [0, -22, M.Z_AXIS + 8],
    PARTS.prismOrderedSvg(XF, backUpperPoly, -34, 34, { tone: "mid", crease: "faint" }),
    [record(A.prism(XF, backUpperPoly, -34, 34, { name: "housing.back-upper" }))],
  );

  // Back bible wall (x = -34..+34, y = -11..-4.0, z = 62..110) with bore flutes & shear line
  const bibleBack = { x: -34, y: -11, w: 68, d: 7, r: 0.5 };
  const boreFlutes = M.PIN_X.map((px) => k.segment([px, -4.0, M.Z_SHEAR], [px, -4.0, M.Z_SPRING_TOP], P)).join("");
  const shearLine = k.segment([-34, -4.0, M.Z_SHEAR], [34, -4.0, M.Z_SHEAR], P);
  put(
    "bible.back",
    [0, -7.5, 86],
    S(k.slabOf(bibleBack, M.Z_SHEAR, M.Z_SPRING_TOP - M.Z_SHEAR, P, 2, 0.4), {
      tone: "mid",
      inner: Ln(boreFlutes, { tone: "faint" }) + Ln(shearLine, { tone: "lo" }),
    }),
    [record(A.slab(bibleBack, M.Z_SHEAR, M.Z_SPRING_TOP - M.Z_SHEAR, { name: "bible.back" }, 2))],
  );

  // Live slot: plug-back barrel (y <= -5.5)
  const restBarrel = PARTS.plugBarrelParts(0);
  const plugBackPoly = (() => {
    const uEdge = -5.5;
    const zLim = Math.sqrt(M.R_PLUG * M.R_PLUG - uEdge * uEdge);
    const pts = [
      [uEdge, -zLim],
      [uEdge, zLim],
    ];
    const a0 = Math.atan2(zLim, uEdge);
    const a1 = Math.atan2(-zLim, uEdge) + Math.PI * 2;
    for (let i = 0; i <= 16; i++) {
      const a = a0 + ((a1 - a0) * i) / 16;
      pts.push([Math.cos(a) * M.R_PLUG, Math.sin(a) * M.R_PLUG]);
    }
    return pts;
  })();
  put(
    "plug.back",
    [0, -14, M.Z_AXIS],
    restBarrel.back,
    [record(A.prism(XF, plugBackPoly, -34, 34, { name: "plug.back" }))],
    { slot: "plug-back" },
  );

  // Warding shelf inside plug (x = -34..+34, y = -5.5..-1.6, z = 28..33) supporting resting pins
  const warding = { x: -34, y: -5.5, w: 68, d: 3.9, r: 0.4 };
  put(
    "plug.warding",
    [0, -3.55, 30.5],
    S(k.slabOf(warding, 28, 5, P, 2), { tone: "lo" }),
    [record(A.slab(warding, 28, 5, { name: "plug.warding" }, 2))],
  );

  // Cutaway housing lower cradle (angles 195..305 deg, x = -34..+34)
  const lowerArcPoly = (() => {
    const pts = [];
    const a0 = (195 * Math.PI) / 180;
    const a1 = (305 * Math.PI) / 180;
    for (let i = 0; i <= 14; i++) {
      const a = a0 + ((a1 - a0) * i) / 14;
      pts.push([Math.cos(a) * M.R_HOUSING, Math.sin(a) * M.R_HOUSING]);
    }
    for (let i = 14; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / 14;
      pts.push([Math.cos(a) * M.R_PLUG, Math.sin(a) * M.R_PLUG]);
    }
    return pts;
  })();
  put(
    "housing.lower-cradle",
    [0, 4, 20],
    PARTS.prismOrderedSvg(XF, lowerArcPoly, -34, 34, { tone: "mid", crease: "faint" }),
    [record(A.prism(XF, lowerArcPoly, -34, 34, { name: "housing.lower-cradle" }))],
  );

  // Interleaved bible chamber separator ribs and 5 live pin stacks (far -x to near +x)
  const ribSpans = [
    [-34, -30.2],
    [-21.8, -17.2],
    [-8.8, -4.2],
    [4.2, 8.8],
    [17.2, 21.8],
    [30.2, 34],
  ];
  const putRib = (idx) => {
    const [rx0, rx1] = ribSpans[idx];
    const plan = { x: rx0, y: -4.0, w: rx1 - rx0, d: 4.0, r: 0.3 };
    put(
      `bible.rib.${idx}`,
      [(rx0 + rx1) / 2, -2, 86],
      S(k.slabOf(plan, M.Z_SHEAR, M.Z_SPRING_TOP - M.Z_SHEAR, P, 2), { tone: "mid" }),
      [record(A.slab(plan, M.Z_SHEAR, M.Z_SPRING_TOP - M.Z_SHEAR, { name: `bible.rib.${idx}` }, 2))],
    );
  };

  putRib(5);
  for (let i = M.PIN_COUNT - 1; i >= 0; i--) {
    const px = M.PIN_X[i];
    const F_drv = G.frameOf([px, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    const kpTop = M.Z_REST + M.KEY_PIN_LEN[i];
    const drvTop = kpTop + M.DRIVER_LEN;
    const keyShape = record(A.disc(F_drv, M.Z_REST, kpTop, M.PIN_R, { name: `pin.key.${i}` }));
    const drvShape = record(A.disc(F_drv, kpTop, drvTop, M.PIN_R, { name: `pin.drv.${i}` }));
    // Record spring coil envelope as a tube so audit measures full pin+spring height without stand-in warning
    const spPts = Array.from({ length: 12 }, (_, s) => {
      const t = s / 11;
      const a = t * 5.5 * Math.PI * 2;
      return [px + (M.PIN_R - 1.0) * Math.cos(a), (M.PIN_R - 1.0) * Math.sin(a), drvTop + (M.Z_SPRING_TOP - drvTop) * t];
    });
    const spShape = record(A.tube(spPts, 0.35, { name: `pin.spring.${i}`, owner: `pin.drv.${i}`, limp: true }));
    put(`pin.${i}`, [px, 0, 68], PARTS.pinStack(i, M.Z_REST, 0, false), [keyShape, drvShape, spShape], { slot: `pin-${i}` });
    putRib(i);
  }

  // Top bible cap bridge (z = 110..114.5) + 5 coaxial grub screws (y = 0, z = 114.5..117)
  const topCap = { x: -36, y: -11, w: 72, d: 16, r: 1.5 };
  const capSvg =
    S(k.slabOf(topCap, M.Z_SPRING_TOP, 4.5, P, 3, 0.6), { tone: "mid" }) +
    Ln(k.planOutline(k.insetPlan(topCap, 2.2), M.Z_SPRING_TOP + 4.5, P, 3), { tone: "faint" }) +
    Dots(
      [
        at([-33.5, -8.5, M.Z_SPRING_TOP + 4.5]),
        at([-33.5, 2.5, M.Z_SPRING_TOP + 4.5]),
        at([33.5, -8.5, M.Z_SPRING_TOP + 4.5]),
        at([33.5, 2.5, M.Z_SPRING_TOP + 4.5]),
      ],
      { size: 0.45 },
    );
  const grubShapes = [];
  const grubSvgs = M.PIN_X.map((px, i) => {
    grubShapes.push(record(A.cylinder(px, 0, 4.0, M.Z_SPRING_TOP + 4.5, 2.5, { name: `grub.${i}` })));
    return (
      S(k.cylinder(px, 0, 4.0, M.Z_SPRING_TOP + 4.5, 2.5, P, 24, 0.4), { tone: "hi" }) +
      Ln(k.lineOnTop([px - 4.0, 0], [px + 4.0, 0], M.Z_SPRING_TOP + 7, P), { tone: "lo" })
    );
  }).join("");
  put(
    "bible.top-cap",
    [0, -3.0, M.Z_SPRING_TOP + 4],
    capSvg + grubSvgs,
    [record(A.slab(topCap, M.Z_SPRING_TOP, 4.5, { name: "bible.top-cap" }, 3)), ...grubShapes],
  );

  // Front housing bezel & flange (solid disc x = +34..+40 + stepped collar R=26..28.5)
  const bezelDisc = record(A.disc(XF, 34, 40, M.R_HOUSING, { name: "housing.front" }));
  const bezelCollar = record(A.ring(XF, 35, 39.5, M.R_HOUSING, 28.5, { name: "housing.collar" }));
  const bezelRingIn = Ln(G.circleOf(XF, 40, 21.5, P, 40), { tone: "faint" });
  const bezelRingOut = Ln(G.circleOf(XF, 40, 25.0, P, 40), { tone: "faint" });
  const degTicks = [0, 30, 60, 90].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const p0 = [40, Math.sin(rad) * 21.5, M.Z_AXIS + Math.cos(rad) * 21.5];
    const p1 = [40, Math.sin(rad) * 25.0, M.Z_AXIS + Math.cos(rad) * 25.0];
    return Ln(k.pathOf([at(p0), at(p1)]), { tone: deg === 90 || deg === 0 ? "hi" : "mid" });
  });
  put(
    "housing.front-bezel",
    [37, 0, M.Z_AXIS],
    S(G.disc(34, 40, M.R_HOUSING, XF, P, { steps: 48, bevel: 0.4 }), { tone: "mid" }) +
      S(G.ringBand(35, 39.5, M.R_HOUSING, 28.5, XF, P, { steps: 48, bevel: 0.4 }), { tone: "mid" }) +
      bezelRingIn +
      bezelRingOut +
      degTicks.join(""),
    [bezelDisc, bezelCollar],
  );

  // Live slot: Rotating plug face (x = 40.0 .. 41.5, strictly in front of housing.front-bezel)
  const faceShape = record(A.disc(XF, 40.0, M.X_FACE, M.R_PLUG, { name: "plug.face" }));
  put("plug.face", [40.75, 0, M.Z_AXIS], PARTS.plugFace(0), [faceShape], { slot: "plug-face" });
}

// 4. Key carriage rails, end stops, live key-outside, and foreground spare key dock
function buildRailsAndSpare() {
  const railFrom = 42;
  const railTo = 136;
  [-10, 5].forEach((y, i) => {
    const rPlan = { x: railFrom, y, w: railTo - railFrom, d: 5, r: 1 };
    put(
      `rail.${i}`,
      [(railFrom + railTo) / 2, y + 2.5, 1.5],
      S(k.slabOf(rPlan, 0, 3, P, 3, 0.4), { tone: "mid" }) +
        Dots([railFrom + 5, railTo - 5].map((x) => at([x, y + 2.5, 3])), { size: 0.4 }),
      [record(A.slab(rPlan, 0, 3, { name: `rail.${i}` }, 3))],
    );
  });

  [
    [39, 3, "stop.left"],
    [136, 4, "stop.right"],
  ].forEach(([x, w, name]) => {
    const sPlan = { x, y: -13, w, d: 26, r: 1 };
    put(
      name,
      [x + w / 2, 0, 3.5],
      S(k.slabOf(sPlan, 0, 7, P, 3, 0.4), { tone: "mid" }) +
        Dots([at([x + w / 2, -9.5, 7]), at([x + w / 2, 9.5, 7])], { size: 0.45 }),
      [record(A.slab(sPlan, 0, 7, { name }, 3))],
    );
  });

  // Live slot: key-outside + sliding carriage + blade + bow (at rest u = 0, xShoulder = 117.5)
  const restShoulder = M.X_FACE + M.TRAVEL;
  const carShape = record(A.slab({ x: restShoulder + 1.5, y: -12.5, w: 17, d: 25, r: 2 }, 3, 5, { name: "key.carriage" }, 4));
  const cradleShape = record(A.slab({ x: restShoulder + 0.5, y: -5.0, w: 3.0, d: 10, r: 1.0 }, 8, 28.5, { name: "key.cradle" }, 3));
  const hubShape = record(A.disc(XF, restShoulder, restShoulder + 4.0, 5.5, { name: "key.hub" }));
  const bladeOutShape = record(
    A.slab({ x: restShoulder - M.BLADE_LEN, y: -1.1, w: M.BLADE_LEN, d: 2.2, r: 0.2 }, M.Z_KEY_BOT, M.Z_KEY_PEAK - M.Z_KEY_BOT, { name: "key.blade" }, 2),
  );
  const bowShape = record(A.slab({ x: restShoulder + 4.0, y: -1.4, w: 19.5, d: 2.8, r: 0.4 }, M.Z_AXIS - 11.5, 23, { name: "key.bow" }, 2));
  put(
    "key.outside",
    [restShoulder + 10, 0, 28],
    PARTS.keyOutside(restShoulder, 0, "right"),
    [carShape, cradleShape, hubShape, bladeOutShape, bowShape],
    { slot: "key-outside" },
  );

  // Foreground spare key dock (x = 12 .. 110, y = 36 .. 48)
  const dockPlan = { x: 12, y: 36, w: 98, d: 12, r: 2 };
  const c0Plan = { x: 22, y: 38, w: 8, d: 8, r: 1 };
  const c1Plan = { x: 74, y: 38, w: 8, d: 8, r: 1 };
  const dockSvg =
    S(k.slabOf(dockPlan, 0, 4, P, 4, 0.5), { tone: "mid" }) +
    Dots([at([15.5, 42, 4]), at([106.5, 42, 4])], { size: 0.45 }) +
    S(k.slabOf(c0Plan, 4, 6, P, 2, 0.3), { tone: "mid" }) +
    S(k.slabOf(c1Plan, 4, 6, P, 2, 0.3), { tone: "mid" });
  const spareShape = record(A.slab({ x: 13.0, y: 40.9, w: 94.0, d: 2.2, r: 0.4 }, 10, 22, { name: "spare.key" }, 2));
  put(
    "spare.dock",
    [62, 42, 12],
    `<g data-part="spare-dock" class="lk-spare" data-key="wrong">${dockSvg}<g data-part="spare-key">${PARTS.spareKey("wrong")}</g></g>`,
    [
      record(A.slab(dockPlan, 0, 4, { name: "spare.dock" }, 4)),
      record(A.slab(c0Plan, 4, 6, { name: "spare.cradle.0" }, 2)),
      record(A.slab(c1Plan, 4, 6, { name: "spare.cradle.1" }, 2)),
      spareShape,
    ],
    { bias: 60 },
  );
}

buildPlate();
buildStrikeAndBolt();
buildCylinder();
buildRailsAndSpare();

A.settle(R, P);
R.items.sort((a, b) => a.key - b.key);

const indexOf = (name) => R.items.findIndex((item) => item.name === name);
const slots = new Map();
slots.set(indexOf("plug.warding"), `<g data-part="key-inside"></g>`);
slots.set(indexOf("pin.0"), `<g data-part="plug-upper"></g>`);

const bodyGroups = [
  haloSvg,
  ...R.items.map((item, idx) => {
    const g = item.slot
      ? `<g class="it" data-name="${item.name}" data-part="${item.slot}">${item.svg}</g>`
      : `<g class="it" data-name="${item.name}">${item.svg}</g>`;
    return g + (slots.get(idx) ?? "");
  }),
];

const LABEL_TEXT =
  "A cutaway five-pin mortise cylinder lock mounted on a bench surface plate beside a deadbolt and strike block. Five spring-loaded driver pins and five matching key pins meet at the horizontal shear line between the stationary housing bible and the rotating plug. Sliding the right key (3-6-2-5-4) into the keyway lifts every pin split onto the shear line so the plug turns 90 degrees and retracts the deadbolt; swapping to the wrong key (5-3-2-2-6) misaligns four chambers and binds the plug against the driver pins.";

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label: LABEL_TEXT,
  body: bodyGroups,
});

const CSS = `
.iso-stage{cursor:ew-resize;touch-action:pan-y;outline:none}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:6px}
.lk-spare{cursor:pointer}
.lk-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

const stripExports = (src) => src.replace(/^import .*$/gm, "").replace(/^export /gm, "");

const latheSource = stripExports(readFileSync("/Users/aaditya/.gemini/config/skills/anatomy/kit/lathe.mjs", "utf8"));
const latheScript = `const G = (() => {\n${latheSource}\nreturn { viewOf, scaleOf, frameAlong, frameOf, pointOf, disc, solidOf, sphereOf, prismOf, circleOf, arcOf, dot3, add3, sub3, mul3, unit3, cross3, len3, lightOf, toneOf, radialOf };\n})();\n`;

const modelScript = stripExports(readFileSync(join(HERE, "model.mjs"), "utf8")) + "\n";
const partsScript = stripExports(readFileSync(join(HERE, "parts.mjs"), "utf8")) + "\n";
const liveScript = readFileSync(join(HERE, "live.js"), "utf8").replace("__DATA__", JSON.stringify({ P }));

const body =
  `<style>${CSS}</style>` +
  k.plateHtml({
    fig: "Fig 1",
    title: "Pin tumbler lock",
    hint: "Hover · ← → · K swaps key",
    readout: "key 3-6-2-5-4 · 0.0 mm · 0/5 at shear",
    keys: [
      { mark: "lit", label: "Active key & aligned key pins (shear line reached)" },
      { mark: "raised", label: "Driver pins, bible springs & sliding deadbolt" },
      { mark: "edge", label: "Cutaway plug, shear line & spare comparison key" },
    ],
    caption:
      "A cutaway five-pin tumbler lock on a surface plate. Each chamber holds a spring-loaded driver pin above a key pin of a specific length. Insert the right key (3-6-2-5-4) and all five splits align at the shear line, letting the plug turn 90° to retract the deadbolt. Swap to the wrong key (5-3-2-2-6) and four chambers block the shear line, binding the plug at 3°.",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Pin tumbler lock: drag or use left and right arrows to insert and turn the key, K or Space to swap between right and wrong keys" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="key 3-6-2-5-4 · 0.0 mm · 0/5 at shear">${svg}<span class="lk-sr" role="status" aria-live="polite" data-status></span></div>`,
  });

const page = k.pageHtml({
  title: "Pin tumbler lock",
  theme: THEME,
  body,
  script: kitScript() + latheScript + modelScript + partsScript + liveScript,
  width: 650,
});

const outName = THEME === "light" ? "pin-tumbler-lock-light.html" : "pin-tumbler-lock.html";
writeFileSync(join(HERE, outName), page);
console.log("wrote", outName, `${(page.length / 1024).toFixed(0)} KB`, `${R.items.length} items`, `scale ${G.scaleOf(P).toFixed(3)}`);

A.auditOrExit(R, P, {});
