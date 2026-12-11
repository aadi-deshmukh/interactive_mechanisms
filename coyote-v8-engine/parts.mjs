export function makeParts(k, G, P, M) {
  const V = G.viewOf(P);
  const at = (p) => k.iso(p, P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const Ln = (d, style) => k.lineSvg(d, style);
  const Dots = (points, style) => k.dotsSvg(points, style);
  const Faded = (list, style) => k.fadedSvg(list, style);

  const DEG = M.DEG;
  const TAU = M.TAU;

  const XF = (x, y, z) => G.frameOf([x, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const B1F = (x, s, u) => G.frameOf(M.bankPoint(1, x, s, u), M.B1, [1, 0, 0], M.T1);
  const CAM_F = (x, y, z) => G.frameOf([x, y, z], [1, 0, 0], M.T1, M.B1);

  /**
   * Helical spring along any tilted frame F from s0 to s1, split into back and front halves
   * relative to the valve stem inside it. Both endpoints touch the spring seat & retainer.
   */
  function frameCoil(F, s0, s1, r, turns, perTurn = 14) {
    const count = Math.max(1, Math.round(turns * perTurn));
    const back = [];
    const front = [];
    let run = [];
    let near = null;
    for (let i = 0; i <= count; i++) {
      const share = i / count;
      const angle = share * turns * TAU;
      const s = s0 + (s1 - s0) * share;
      const pt = G.pointOf(F, s, r, angle);
      const normal = G.radialOf(F, angle);
      const facing = G.dot3(normal, V) > 0;
      const flat = at(pt);
      if (near === null) near = facing;
      if (facing !== near) {
        run.push(flat);
        (near ? front : back).push(k.pathOf(run));
        run = [flat];
        near = facing;
        continue;
      }
      run.push(flat);
    }
    if (run.length > 1) (near ? front : back).push(k.pathOf(run));
    return { back: back.join(""), front: front.join("") };
  }

  /**
   * Convex teardrop counterweight polygon in (y, z) around crank center,
   * pointing opposite the crankpin direction `pinAlpha`.
   */
  function counterweightPoly(pinAlpha) {
    const opp = pinAlpha + Math.PI;
    const pts = [];
    // Narrow hub neck on pin side, wide fan on opposite side
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const a = opp - 0.92 + (1.84 * i) / steps;
      pts.push([14.2 * Math.sin(a), 14.2 * Math.cos(a)]);
    }
    pts.push([5.4 * Math.sin(pinAlpha + 0.7), 5.4 * Math.cos(pinAlpha + 0.7)]);
    pts.push([5.4 * Math.sin(pinAlpha - 0.7), 5.4 * Math.cos(pinAlpha - 0.7)]);
    return pts;
  }

  /**
   * Connecting rod shank prism from big-end [y0, z0] to wrist-pin [y1, z1].
   */
  function rodShank(x0, x1, y0, z0, y1, z1, halfW = 1.9) {
    const dy = y1 - y0;
    const dz = z1 - z0;
    const len = Math.hypot(dy, dz) || 1;
    const uy = dy / len;
    const uz = dz / len;
    const py = -uz;
    const pz = uy;
    const a0 = 4.6;
    const a1 = 3.2;
    const poly = [
      [y0 + uy * a0 - py * halfW, z0 + uz * a0 - pz * halfW],
      [y0 + uy * a0 + py * halfW, z0 + uz * a0 + pz * halfW],
      [y1 - uy * a1 + py * (halfW * 0.72), z1 - uz * a1 + pz * (halfW * 0.72)],
      [y1 - uy * a1 - py * (halfW * 0.72), z1 - uz * a1 - pz * (halfW * 0.72)],
    ];
    return S(G.prismOf(XF(0, 0, 0), poly, x0, x1, P), { tone: "mid", className: "mat-gunmetal" });
  }

  /**
   * Rear flywheel (x = -65 .. -60.5) drawn behind block.rear so it never cycles with block internals.
   */
  function flywheel(thetaDeg) {
    const thetaRad = thetaDeg * DEG;
    const fwF = XF(-65, 0, M.Z_CRANK);
    const fwProfile = [
      [0, 22.5],
      [2.2, 22.5],
      [2.2, 20.5],
      [4.5, 20.5],
    ];
    const fwInner =
      Ln(G.arcOf(fwF, 2.2, 22.5, P), { tone: "faint" }) +
      Ln(G.circleOf(fwF, 4.5, 13.0, P, 32), { tone: "faint" });
    return `<g class="mat-gunmetal">${
      S(G.solidOf(fwProfile, fwF, P, { steps: 56 }), { tone: "mid", inner: fwInner }) +
      Faded(G.ribsOf(fwF, 0, 2.2, 22.5, 40, P, { phase: -thetaRad, fade: [0.1, 0.5], seams: true }), { tone: "lo" }) +
      Dots(G.dotsOf(fwF, 4.5, 7.5, 8, P, { phase: -thetaRad, all: true }), { size: 0.45, tone: "mid" })
    }</g>`;
  }

  /**
   * Single throw `i` (0..3 -> Cyl 1..4) of the live rotating assembly inside the cutaway block.
   * Split per cylinder so each throw depth-sorts cleanly between the block's main webs & deck bridges.
   */
  function rotatingThrow(i, thetaDeg) {
    const out = [];
    const drawJournal = (x0, x1) => {
      const jf = XF(0, 0, M.Z_CRANK);
      out.push(S(G.disc(x0, x1, 5.2, jf, P, { steps: 24 }), { tone: "mid", className: "mat-gunmetal" }));
    };

    const cx1 = M.CYL_X_B1[i];
    const cx2 = M.CYL_X_B2[i];
    const jStarts = [29.5, 1.5, -26.5, -52.5];
    const jEnds = [52.8, 26.5, -1.5, -29.5];
    drawJournal(jStarts[i], cx2 - 7.0);
    const pinOff = M.PIN_OFFSET_DEG[i];
    const pinAlpha = (45 - thetaDeg - pinOff) * DEG;
    const [py, pz] = M.crankPinYZ(i, thetaDeg);

    const kFar = M.pistonKinematics(5 + i, thetaDeg);
    const farWrist = M.bankPoint(2, cx2, kFar.s, 0);

    const kNear = M.pistonKinematics(1 + i, thetaDeg);
    const nearWrist = M.bankPoint(1, cx1, kNear.s, 0);

    const cwPoly = counterweightPoly(pinAlpha);
    const cwMidY = 7.5 * Math.sin(pinAlpha + Math.PI);
    const cwMidZ = M.Z_CRANK + 7.5 * Math.cos(pinAlpha + Math.PI);

    const throwParts = [];
    throwParts.push({
      k: G.dot3([cx2 - 5.2, cwMidY, cwMidZ], V),
      svg: S(G.prismOf(XF(0, 0, M.Z_CRANK), cwPoly, cx2 - 7.0, cx2 - 3.4, P), { tone: "mid", className: "mat-gunmetal" }),
    });
    throwParts.push({
      k: G.dot3([cx2, (py + farWrist[1]) * 0.5, (pz + farWrist[2]) * 0.5], V),
      svg:
        S(G.disc(cx2 - 2.6, cx2 + 0.6, 5.1, XF(0, py, pz), P, { steps: 20 }), { tone: "mid", className: "mat-gunmetal" }) +
        rodShank(cx2 - 2.0, cx2, py, pz, farWrist[1], farWrist[2], 1.7),
    });
    throwParts.push({
      k: G.dot3([(cx2 + cx1) * 0.5, py, pz], V),
      svg: S(G.disc(cx2 - 3.4, cx1 + 3.2, 3.8, XF(0, py, pz), P, { steps: 20 }), { tone: "hi", className: "mat-gunmetal" }),
    });

    const bigEndF = XF(0, py, pz);
    const rodMidY = (py + nearWrist[1]) * 0.5;
    const rodMidZ = (pz + nearWrist[2]) * 0.5;
    throwParts.push({
      k: G.dot3([cx1, rodMidY, rodMidZ], V) + 0.5,
      svg: `<g class="mat-gunmetal">${
        S(G.disc(cx1 - 2.1, cx1 + 2.1, 5.4, bigEndF, P, { steps: 24 }), { tone: "mid" }) +
        rodShank(cx1 - 1.3, cx1 + 1.3, py, pz, nearWrist[1], nearWrist[2], 1.9) +
        Dots([at([cx1 + 2.1, py + 2.4, pz - 1.8]), at([cx1 + 2.1, py - 2.4, pz + 1.8])], { size: 0.4, tone: "hi" })
      }</g>`,
    });

    const pF = B1F(cx1, kNear.s, 0);
    const pProfile = [
      [-4.8, M.PISTON_R - 0.4],
      [-2.2, M.PISTON_R - 0.4],
      [-2.2, M.PISTON_R],
      [5.8, M.PISTON_R],
      [6.3, M.PISTON_R - 0.6],
    ];
    const ringArcs =
      Ln(G.arcOf(pF, 4.9, M.PISTON_R, P), { tone: "lo" }) +
      Ln(G.arcOf(pF, 3.8, M.PISTON_R, P), { tone: "lo" }) +
      Ln(G.arcOf(pF, 2.7, M.PISTON_R, P), { tone: "faint" }) +
      Ln(G.circleOf(XF(cx1 + 2.6, nearWrist[1], nearWrist[2]), 0, 2.7, P, 18), { tone: "mid" });
    let flashSvg = "";
    if (kNear.psi < 74) {
      const rise = kNear.psi < 6 ? 0.7 + 0.3 * (kNear.psi / 6) : 1;
      const flash = rise * Math.exp(-Math.max(0, kNear.psi - 6) / 24);
      const flameS = Math.min(M.DECK_S - 1.5, kNear.s + 6.4);
      const throatS = Math.min(43.8, kNear.s + 1.6);
      const chamberD = G.circleOf(B1F(cx1, flameS - 0.6, 1.5), 0, 10.6, P, 22);
      const throatD = G.circleOf(B1F(cx1, throatS, 6.2), 0, 9.8, P, 22);
      const midD = G.circleOf(B1F(cx1, throatS + 0.6, 5.8), 0, 6.6, P, 18);
      const coreD = G.circleOf(B1F(cx1, throatS + 0.8, 5.4), 0, 3.6, P, 14);
      flashSvg =
        `<g class="cy-flash" opacity="${(0.95 * flash).toFixed(3)}">` +
        `<path fill="url(#cy-combust-grad)" d="${chamberD}"/>` +
        `<path fill="url(#cy-combust-grad)" d="${throatD}"/>` +
        `<path fill="#fb8500" opacity="0.68" d="${midD}"/>` +
        `<path fill="#fff3b0" opacity="0.92" d="${coreD}"/>` +
        `</g>`;
    }
    throwParts.push({
      k: G.dot3([cx1, nearWrist[1], nearWrist[2]], V) + 1.5,
      svg: S(G.solidOf(pProfile, pF, P, { steps: 32 }), { tone: "hi", lit: kNear.firing, inner: ringArcs }) + flashSvg,
    });

    throwParts.push({
      k: G.dot3([cx1 + 5.0, cwMidY, cwMidZ], V),
      svg: S(G.prismOf(XF(0, 0, M.Z_CRANK), cwPoly, cx1 + 3.2, cx1 + 6.8, P), { tone: "mid", className: "mat-gunmetal" }),
    });

    throwParts.sort((a, b) => a.k - b.k);
    for (const tp of throwParts) out.push(tp.svg);

    drawJournal(cx1 + 6.8, jEnds[i]);

    return out.join("");
  }

  /**
   * Cam lobe solid polygon in cam frame (u along T1, v along B1).
   * Base circle rBase, nose reach rNose along angle `noseAngle`.
   */
  function camLobePoly(noseAngle, rBase = 2.4, rNose = 5.6) {
    const pts = [];
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const d = Math.cos(a - noseAngle);
      const lift = d > 0 ? Math.pow(d, 2.4) * (rNose - rBase) : 0;
      const r = rBase + lift;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }

  /**
   * Single cylinder `i` (0..3 -> Cyl 1..4) of Bank 1 DOHC valvetrain (intake valley side, exhaust cutaway side),
   * split per cylinder so each sits strictly between the cam tower bridges without depth cycles.
   */
  function valvetrainCyl(i, thetaDeg) {
    const out = [];
    const cylNum = i + 1;
    const cx = M.CYL_X_B1[i];
    const lifts = M.valveLifts(cylNum, thetaDeg);

    for (const isIntake of [true, false]) {
      const uCam = isIntake ? M.CAM_INT_U : M.CAM_EXH_U;
      const sCam = isIntake ? M.CAM_INT_S : M.CAM_EXH_S;
      const peakPsi = isIntake ? 452 : 268;
      const basePos = M.bankPoint(1, 0, sCam, uCam);
      const lift = isIntake ? lifts.intake : lifts.exhaust;
      const drop = lift * 3.2;

      const vF = B1F(cx, 0, uCam);
      const headS = M.HEAD_S0 + 1.5 - drop;
      const seatS = M.HEAD_S0 + 6.5;
      const retS = 70.8 - drop;
      const bucketS0 = 70.6 - drop;
      const bucketS1 = 73.1 - drop;

      const spring = frameCoil(vF, seatS, retS, 2.55, 4.2, 14);
      const springSeat = S(G.disc(seatS - 0.8, seatS, 2.9, vF, P, { steps: 16 }), { tone: "mid" });
      const valveHead = S(G.disc(headS - 1.1, headS, 3.8, vF, P, { steps: 20 }), { tone: "hi", lit: lift > 0.25 });
      const valveStem = S(G.disc(headS, bucketS0, 0.85, vF, P, { steps: 12 }), { tone: "hi" });
      const retainer = S(G.disc(retS - 0.7, retS, 2.7, vF, P, { steps: 18 }), { tone: "mid" });
      const bucket = S(G.disc(bucketS0, bucketS1, 2.7, vF, P, { steps: 20 }), { tone: "hi" });

      out.push(
        valveHead +
          springSeat +
          Ln(spring.back, { tone: "lo" }) +
          valveStem +
          retainer +
          Ln(spring.front, { tone: "hi" }) +
          bucket,
      );

      const noseAngle = -Math.PI / 2 + (M.FIRING_TDC_DEG[cylNum - 1] + peakPsi - thetaDeg) * 0.5 * DEG;
      const lobePoly = camLobePoly(noseAngle);
      const cF = CAM_F(0, basePos[1], basePos[2]);
      const spanStart = i === 3 ? -50.8 : cx - 12.5;
      const spanEnd = i === 0 ? 50.8 : cx + 12.5;

      out.push(S(G.disc(spanStart, cx - 5.2, 2.0, XF(0, basePos[1], basePos[2]), P, { steps: 16 }), { tone: "mid" }));
      out.push(S(G.prismOf(cF, lobePoly, cx - 5.2, cx - 2.2, P), { tone: "hi", lit: lift > 0.35 }));
      out.push(S(G.disc(cx - 2.2, cx + 2.2, 2.0, XF(0, basePos[1], basePos[2]), P, { steps: 16 }), { tone: "mid" }));
      out.push(S(G.prismOf(cF, lobePoly, cx + 2.2, cx + 5.2, P), { tone: "hi", lit: lift > 0.35 }));
      out.push(S(G.disc(cx + 5.2, spanEnd, 2.0, XF(0, basePos[1], basePos[2]), P, { steps: 16 }), { tone: "mid" }));
    }
    return out.join("");
  }

  /**
   * Closed timing chain loop between two or three circles in the YZ plane at X = xPlane.
   * Returns { loopSvg, rollerDots } so roller dots animate smoothly along the loop!
   */
  function chainLoopPoints(circles, samplesPerArc = 14) {
    // circles: ordered around loop [{ cy, cz, r }]
    const pts = [];
    const n = circles.length;
    for (let i = 0; i < n; i++) {
      const cPrev = circles[(i + n - 1) % n];
      const cCurr = circles[i];
      const cNext = circles[(i + 1) % n];
      const aIn = Math.atan2(cCurr.cz - cPrev.cz, cCurr.cy - cPrev.cy) - Math.PI / 2;
      const aOut = Math.atan2(cNext.cz - cCurr.cz, cNext.cy - cCurr.cy) - Math.PI / 2;
      let span = aOut - aIn;
      while (span < 0) span += TAU;
      if (span > Math.PI * 1.45) span -= TAU;
      for (let s = 0; s <= samplesPerArc; s++) {
        const a = aIn + (span * s) / samplesPerArc;
        pts.push([cCurr.cy + cCurr.r * Math.cos(a), cCurr.cz + cCurr.r * Math.sin(a)]);
      }
    }
    return pts;
  }

  function chainPathAt(ptsYZ, x0, x1, travelDist, rollerPitch = 4.6) {
    // Compute cumulative arc length in YZ for smooth roller progression
    const cum = [0];
    for (let i = 1; i < ptsYZ.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(ptsYZ[i][0] - ptsYZ[i - 1][0], ptsYZ[i][1] - ptsYZ[i - 1][1]));
    }
    const closeLen = Math.hypot(ptsYZ[0][0] - ptsYZ[ptsYZ.length - 1][0], ptsYZ[0][1] - ptsYZ[ptsYZ.length - 1][1]);
    const total = cum[cum.length - 1] + closeLen;
    const sampleYZ = (d) => {
      const m = ((d % total) + total) % total;
      for (let i = 1; i < cum.length; i++) {
        if (m <= cum[i]) {
          const t = (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
          return [
            ptsYZ[i - 1][0] + (ptsYZ[i][0] - ptsYZ[i - 1][0]) * t,
            ptsYZ[i - 1][1] + (ptsYZ[i][1] - ptsYZ[i - 1][1]) * t,
          ];
        }
      }
      const t = (m - cum[cum.length - 1]) / (closeLen || 1);
      const last = ptsYZ[ptsYZ.length - 1];
      return [last[0] + (ptsYZ[0][0] - last[0]) * t, last[1] + (ptsYZ[0][1] - last[1]) * t];
    };

    const xm = (x0 + x1) * 0.5;
    const screenPtsBack = ptsYZ.map(([y, z]) => at([x0, y, z]));
    const screenPtsFront = ptsYZ.map(([y, z]) => at([x1, y, z]));

    const rollerDots = [];
    const count = Math.max(8, Math.round(total / rollerPitch));
    const step = total / count;
    for (let i = 0; i < count; i++) {
      const [y, z] = sampleYZ(i * step + travelDist);
      rollerDots.push(at([xm, y, z]));
    }

    return {
      svg: `<g class="mat-brass">${
        Ln(k.pathOf(screenPtsBack, true), { tone: "lo" }) +
        Ln(k.pathOf(screenPtsFront, true), { tone: "hi" }) +
        Dots(rollerDots, { size: 0.62, tone: "hi" })
      }</g>`,
    };
  }

  /**
   * Live front Ti-VCT dual-chain timing drive:
   * - Crank sprocket & outer harmonic balancer damper (1:1 crank speed)
   * - 4 Ti-VCT cam phasers (2:1 half crank speed, with timing mark spoke & 6 cover bolts)
   * - Dual primary timing chains + dual secondary inter-cam chains with moving rollers
   */
  function timing(thetaDeg) {
    const out = [];
    const crankRad = -thetaDeg * DEG;
    const camRad = -thetaDeg * 0.5 * DEG;

    const cB2Exh = M.bankPoint(2, M.TIMING_GEAR_X, M.CAM_EXH_S, M.CAM_EXH_U);
    const cB2Int = M.bankPoint(2, M.TIMING_GEAR_X, M.CAM_INT_S, M.CAM_INT_U);
    const cCrank = [M.TIMING_GEAR_X, 0, M.Z_CRANK];
    const cB1Int = M.bankPoint(1, M.TIMING_GEAR_X, M.CAM_INT_S, M.CAM_INT_U);
    const cB1Exh = M.bankPoint(1, M.TIMING_GEAR_X, M.CAM_EXH_S, M.CAM_EXH_U);

    const CRANK_R = 8.4;
    const PHASER_R = 13.8;

    const phaserRear = (c) => {
      const F = XF(M.TIMING_GEAR_X - 2.0, c[1], c[2]);
      return S(G.disc(0, 2.0, PHASER_R, F, P, { steps: 32 }), { tone: "mid", className: "mat-brass" });
    };

    const phaserFront = (c, phaseOff) => {
      const F = XF(M.TIMING_GEAR_X, c[1], c[2]);
      const angle = camRad + phaseOff;
      const hubR = 4.6;
      const rimR = 11.4;
      const p0 = G.pointOf(F, 3.0, hubR, angle);
      const p1 = G.pointOf(F, 3.0, rimR, angle);
      const pOpp0 = G.pointOf(F, 3.0, hubR, angle + Math.PI);
      const pOpp1 = G.pointOf(F, 3.0, rimR, angle + Math.PI);
      return `<g class="mat-brass">${
        S(G.disc(0, 3.0, rimR + 0.6, F, P, { steps: 32 }), {
          tone: "hi",
          inner:
            Ln(G.circleOf(F, 3.0, hubR, P, 20), { tone: "lo" }) +
            Ln(G.circleOf(F, 3.0, rimR, P, 28), { tone: "faint" }),
        }) +
        Ln(k.pathOf([at(p0), at(p1)]), { tone: "lit" }) +
        Ln(k.pathOf([at(pOpp0), at(pOpp1)]), { tone: "lo" }) +
        Dots(G.dotsOf(F, 3.0, 8.2, 6, P, { phase: angle, all: true }), { size: 0.42, tone: "mid" })
      }</g>`;
    };

    // 1. Rear sprocket planes (far bank -> crank -> near bank)
    out.push(phaserRear(cB2Exh));
    out.push(phaserRear(cB2Int));
    out.push(S(G.disc(-2.0, 2.0, CRANK_R, XF(M.TIMING_GEAR_X, 0, M.Z_CRANK), P, { steps: 28 }), { tone: "mid", className: "mat-brass" }));
    out.push(phaserRear(cB1Int));
    out.push(phaserRear(cB1Exh));

    // 2. Chain loops (YZ projections around crank sprocket & intake cam phasers, plus secondary inter-cam chains)
    // Primary chains run from crank sprocket up to each bank's intake phaser, wrapped clockwise
    const chainTravel = (thetaDeg * DEG) * CRANK_R;

    const priB2 = chainLoopPoints([
      { cy: cCrank[1], cz: cCrank[2], r: CRANK_R + 0.8 },
      { cy: cB2Int[1], cz: cB2Int[2], r: PHASER_R - 0.6 },
    ]);
    const secB2 = chainLoopPoints([
      { cy: cB2Int[1], cz: cB2Int[2], r: PHASER_R - 0.4 },
      { cy: cB2Exh[1], cz: cB2Exh[2], r: PHASER_R - 0.4 },
    ]);

    const priB1 = chainLoopPoints([
      { cy: cCrank[1], cz: cCrank[2], r: CRANK_R + 0.8 },
      { cy: cB1Int[1], cz: cB1Int[2], r: PHASER_R - 0.6 },
    ]);
    const secB1 = chainLoopPoints([
      { cy: cB1Int[1], cz: cB1Int[2], r: PHASER_R - 0.4 },
      { cy: cB1Exh[1], cz: cB1Exh[2], r: PHASER_R - 0.4 },
    ]);

    out.push(chainPathAt(priB2, M.TIMING_GEAR_X - 2.0, M.TIMING_GEAR_X - 0.2, -chainTravel, 4.6).svg);
    out.push(chainPathAt(secB2, M.TIMING_GEAR_X - 1.8, M.TIMING_GEAR_X, -chainTravel, 4.4).svg);
    out.push(chainPathAt(priB1, M.TIMING_GEAR_X - 2.0, M.TIMING_GEAR_X - 0.2, -chainTravel, 4.6).svg);
    out.push(chainPathAt(secB1, M.TIMING_GEAR_X - 1.8, M.TIMING_GEAR_X, -chainTravel, 4.4).svg);

    // 3. Front phaser caps (with rotating 1/2-speed timing spokes)
    out.push(phaserFront(cB2Exh, 0.3));
    out.push(phaserFront(cB2Int, 1.1));
    out.push(phaserFront(cB1Int, 0.0));
    out.push(phaserFront(cB1Exh, 0.8));

    // 4. Crankshaft Harmonic Balancer / Damper Pulley (rotates at full 1:1 crank speed)
    const dampF = XF(M.TIMING_DAMPER_X - 3.5, 0, M.Z_CRANK);
    const dampProfile = [
      [0, 14.5],
      [1.2, 16.0],
      [5.4, 16.0],
      [6.2, 14.5],
    ];
    const dampInner =
      Ln(G.circleOf(dampF, 6.2, 6.2, P, 24), { tone: "lo" }) +
      Ln(G.circleOf(dampF, 6.2, 12.6, P, 32), { tone: "faint" });
    const d0 = G.pointOf(dampF, 6.2, 6.2, crankRad);
    const d1 = G.pointOf(dampF, 6.2, 12.6, crankRad);
    out.push(`<g class="mat-gunmetal">${
      S(G.solidOf(dampProfile, dampF, P, { steps: 40 }), { tone: "hi", inner: dampInner }) +
        Faded(G.ribsOf(dampF, 1.2, 5.4, 16.0, 28, P, { phase: crankRad, fade: [0.1, 0.5], seams: true }), { tone: "lo" }) +
        Ln(k.pathOf([at(d0), at(d1)]), { tone: "lit" }) +
        S(G.disc(6.2, 8.2, 3.4, dampF, P, { steps: 18 }), { tone: "mid" }) +
        Dots(G.dotsOf(dampF, 6.2, 9.4, 4, P, { phase: crankRad, all: true }), { size: 0.45, tone: "mid" })
    }</g>`);

    return out.join("");
  }

  /**
   * 80mm Electronic Throttle Body rotating butterfly plate at [67, 0, 124].
   */
  function throttleButterfly(throttle01) {
    // 10 deg (nearly vertical closed) -> 85 deg (horizontal wide open)
    const angle = (10 + throttle01 * 75) * DEG;
    const cx = 67.5;
    const cy = 0;
    const cz = 124;
    const r = 5.4;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    // Elliptical plate in plane spanned by y and tangent [-nz, 0, nx]
    const tx = -nz;
    const tz = nx;
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const u = r * Math.cos(a);
      const v = r * Math.sin(a);
      pts.push(at([cx + tx * v, cy + u, cz + tz * v]));
    }
    const shaftA = at([cx, cy - 6.2, cz]);
    const shaftB = at([cx, cy + 6.2, cz]);
    return (
      `<path class="cy-butterfly" d="${k.pathOf(pts, true)}"/>` +
      Ln(k.pathOf(pts, true), { tone: "lit" }) +
      Ln(k.pathOf([shaftA, shaftB]), { tone: "hi" })
    );
  }

  function throttleCarriage(throttle01) {
    return k.translateAlong(P, [throttle01 * M.THROTTLE_TRAVEL, 0, 0]);
  }

  function tachNeedle(rpm) {
    const share = Math.max(0, Math.min(1, rpm / 8000));
    const angle = (-120 + share * 240) * DEG;
    const sx = Math.sin(angle);
    const sy = -Math.cos(angle);
    const tail = [M.TACH_CX - sx * 3.8, M.TACH_CY - sy * 3.8];
    const tip = [M.TACH_CX + sx * (M.TACH_R - 4.2), M.TACH_CY + sy * (M.TACH_R - 4.2)];
    return Ln(k.lineOnTop(tail, tip, M.TACH_FACE_Z + 0.3, P), { tone: "lit", free: true });
  }

  return {
    flywheel,
    rotatingThrow,
    valvetrainCyl,
    timing,
    throttleButterfly,
    throttleCarriage,
    tachNeedle,
  };
}
