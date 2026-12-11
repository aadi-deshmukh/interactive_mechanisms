export function makeParts(k, G, P, M) {
  const V = G.viewOf(P);
  const at = (p) => k.iso(p, P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const Ln = (d, style) => k.lineSvg(d, style);
  const Dots = (points, style) => k.dotsSvg(points, style);
  const depth = (p) => G.dot3(p, V);

  const signed = (poly) =>
    poly.reduce((a, [x, y], i) => {
      const [x2, y2] = poly[(i + 1) % poly.length];
      return a + x * y2 - x2 * y;
    }, 0);
  const screenOriented = (pts) => (signed(pts) < 0 ? [...pts].reverse() : pts);

  function runsOfFlags(flags, want) {
    const count = flags.length;
    const runs = [];
    const start = flags.findIndex((flag, index) => flag !== flags[(index + count - 1) % count]);
    if (start < 0) return flags[0] === want ? [Array.from({ length: count + 1 }, (_, index) => index % count)] : [];
    let run = null;
    for (let step = 0; step < count; step++) {
      const index = (start + step) % count;
      if (flags[index] === want) {
        if (!run) run = [index];
        run.push((index + 1) % count);
      } else if (run) {
        runs.push(run);
        run = null;
      }
    }
    if (run) runs.push(run);
    return runs;
  }

  /**
   * Projects an extruded 2D polygon (in frame F's u,v plane, along F.a from s0 to s1).
   * Returns { fill, outline, crease, top, shades, nearPath, capTone, quads }.
   * Sorting quads back-to-front and drawing the near cap after side quads prevents concave valleys
   * (such as key teeth) from overlapping adjacent teeth.
   */
  function prismData(F, poly, s0, s1) {
    const ring = signed(poly) > 0 ? poly : [...poly].reverse();
    const n = ring.length;
    const W3 = (s, [x, y]) => [
      F.o[0] + F.a[0] * s + F.u[0] * x + F.v[0] * y,
      F.o[1] + F.a[1] * s + F.u[1] * x + F.v[1] * y,
      F.o[2] + F.a[2] * s + F.u[2] * x + F.v[2] * y,
    ];
    const capNear = G.dot3(F.a, V) > 0;
    const [nearS, farS] = capNear ? [s1, s0] : [s0, s1];
    const near = ring.map((p) => at(W3(nearS, p)));
    const far = ring.map((p) => at(W3(farS, p)));
    const normals = ring.map(([x0, y0], i) => {
      const [x1, y1] = ring[(i + 1) % n];
      return G.unit3(G.add3(G.mul3(F.u, y1 - y0), G.mul3(F.v, -(x1 - x0))));
    });
    const facing = normals.map((m) => G.dot3(m, V) > 1e-9);
    const outline = [];
    const crease = [];
    for (const run of runsOfFlags(facing, false)) outline.push(k.pathOf(run.map((i) => near[i])));
    for (const run of runsOfFlags(facing, true)) {
      crease.push(k.pathOf(run.map((i) => near[i])));
      outline.push(k.pathOf(run.map((i) => far[i])));
    }
    for (let i = 0; i < n; i++) {
      if (facing[(i + n - 1) % n] !== facing[i]) outline.push(k.pathOf([near[i], far[i]]));
    }
    const nearPath = k.pathOf(screenOriented(near), true);
    const farPath = k.pathOf(screenOriented(far), true);
    const parts = [nearPath, farPath];
    const quads = [];
    for (let i = 0; i < n; i++) {
      if (!facing[i]) continue;
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[(i + 1) % n];
      const mid3 = W3((s0 + s1) / 2, [(x0 + x1) / 2, (y0 + y1) / 2]);
      const quad = screenOriented([near[i], near[(i + 1) % n], far[(i + 1) % n], far[i]]);
      const d = k.pathOf(quad, true);
      parts.push(d);
      quads.push({ depth: depth(mid3), tone: G.toneOf(normals[i], P), d });
    }
    quads.sort((a, b) => a.depth - b.depth);
    const capTone = G.toneOf(capNear ? F.a : G.mul3(F.a, -1), P);
    return {
      fill: parts.join(""),
      outline: outline.join(""),
      crease: crease.join(""),
      nearPath,
      capTone,
      quads,
      nearS,
    };
  }

  function prismPaths(F, poly, s0, s1) {
    const data = prismData(F, poly, s0, s1);
    const buckets = [[], [], [], [], []];
    for (const q of data.quads) buckets[q.tone].push(q.d);
    buckets[data.capTone].push(data.nearPath);
    return {
      fill: data.fill,
      outline: data.outline,
      crease: data.crease,
      top: buckets[4].join(""),
      shades: buckets.slice(0, 4).map((b) => b.join("")),
    };
  }

  function prismOrderedSvg(F, poly, s0, s1, { tone = "hi", crease = "faint", lit = false, inner = "" } = {}) {
    const data = prismData(F, poly, s0, s1);
    const parts = [`<path class="iso-fill" d="${data.fill}"/>`];
    for (const q of data.quads) {
      parts.push(
        q.tone === 4
          ? `<path class="iso-top" d="${q.d}"/>`
          : `<path class="iso-shade" data-shade="${q.tone}" d="${q.d}"/>`,
      );
    }
    parts.push(
      data.capTone === 4
        ? `<path class="iso-top" d="${data.nearPath}"/>`
        : `<path class="iso-shade" data-shade="${data.capTone}" d="${data.nearPath}"/>`,
    );
    if (crease !== "none" && data.crease) {
      parts.push(`<path class="iso-line iso-crease" data-tone="${crease}" d="${data.crease}"/>`);
    }
    if (inner) parts.push(inner);
    parts.push(`<path class="iso-line iso-edge" data-tone="${tone}" d="${data.outline}"/>`);
    return `<g class="iso-solid"${lit ? ' data-lit=""' : ""}>${parts.join("")}</g>`;
  }

  /**
   * Dedicated depth-sorted extruded blade renderer for concave toothed profiles (active & spare keys).
   * Paints each visible side quad (fill + shade/top + far/side edge) in back-to-front order before
   * painting the single near face (fill + shade/top + inner + perimeter edge) so hidden valley edges
   * are occluded by nearer teeth and never bleed across adjacent teeth.
   */
  function bladeOrderedSvg(F, poly, s0, s1, { tone = "hi", crease = "faint", lit = false, inner = "" } = {}) {
    const ring = signed(poly) > 0 ? poly : [...poly].reverse();
    const n = ring.length;
    const W3 = (s, [x, y]) => [
      F.o[0] + F.a[0] * s + F.u[0] * x + F.v[0] * y,
      F.o[1] + F.a[1] * s + F.u[1] * x + F.v[1] * y,
      F.o[2] + F.a[2] * s + F.u[2] * x + F.v[2] * y,
    ];
    const capNear = G.dot3(F.a, V) > 0;
    const [nearS, farS] = capNear ? [s1, s0] : [s0, s1];
    const near = ring.map((p) => at(W3(nearS, p)));
    const far = ring.map((p) => at(W3(farS, p)));
    const normals = ring.map(([x0, y0], i) => {
      const [x1, y1] = ring[(i + 1) % n];
      return G.unit3(G.add3(G.mul3(F.u, y1 - y0), G.mul3(F.v, -(x1 - x0))));
    });
    const facing = normals.map((m) => G.dot3(m, V) > 1e-9);

    const quads = [];
    for (let i = 0; i < n; i++) {
      if (!facing[i]) continue;
      const next = (i + 1) % n;
      const [x0, y0] = ring[i];
      const [x1, y1] = ring[next];
      const mid3 = W3((s0 + s1) / 2, [(x0 + x1) / 2, (y0 + y1) / 2]);
      const quad = screenOriented([near[i], near[next], far[next], far[i]]);
      const edgeSegs = [k.pathOf([far[i], far[next]])];
      if (!facing[(i + n - 1) % n]) edgeSegs.push(k.pathOf([near[i], far[i]]));
      if (!facing[next]) edgeSegs.push(k.pathOf([near[next], far[next]]));
      quads.push({
        depth: depth(mid3),
        tone: G.toneOf(normals[i], P),
        d: k.pathOf(quad, true),
        edge: edgeSegs.join(""),
      });
    }
    quads.sort((a, b) => a.depth - b.depth);

    const parts = [];
    for (const q of quads) {
      parts.push(`<path class="iso-fill" d="${q.d}"/>`);
      parts.push(
        q.tone === 4
          ? `<path class="iso-top" d="${q.d}"/>`
          : `<path class="iso-shade" data-shade="${q.tone}" d="${q.d}"/>`,
      );
      if (q.edge) parts.push(`<path class="iso-line iso-edge" data-tone="${tone}" d="${q.edge}"/>`);
    }

    const nearPath = k.pathOf(screenOriented(near), true);
    const capTone = G.toneOf(capNear ? F.a : G.mul3(F.a, -1), P);
    parts.push(`<path class="iso-fill" d="${nearPath}"/>`);
    parts.push(
      capTone === 4
        ? `<path class="iso-top" d="${nearPath}"/>`
        : `<path class="iso-shade" data-shade="${capTone}" d="${nearPath}"/>`,
    );
    if (inner) parts.push(inner);

    const nearEdges = [];
    const creaseEdges = [];
    for (const run of runsOfFlags(facing, false)) nearEdges.push(k.pathOf(run.map((i) => near[i])));
    for (const run of runsOfFlags(facing, true)) creaseEdges.push(k.pathOf(run.map((i) => near[i])));
    if (crease !== "none" && creaseEdges.length) {
      parts.push(`<path class="iso-line iso-crease" data-tone="${crease}" d="${creaseEdges.join("")}"/>`);
    }
    if (nearEdges.length) {
      parts.push(`<path class="iso-line iso-edge" data-tone="${tone}" d="${nearEdges.join("")}"/>`);
    }
    return `<g class="iso-solid"${lit ? ' data-lit=""' : ""}>${parts.join("")}</g>`;
  }

  /** Sutherland-Hodgman clip against x <= xSplit (keepLeft=true) or x >= xSplit (keepLeft=false). */
  function clipPolyX(poly, xSplit, keepLeft) {
    const inside = ([x]) => (keepLeft ? x <= xSplit + 1e-6 : x >= xSplit - 1e-6);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const inA = inside(a);
      const inB = inside(b);
      if (inA && inB) {
        out.push(b);
      } else if (inA && !inB) {
        const t = (xSplit - a[0]) / (b[0] - a[0] || 1);
        out.push([xSplit, a[1] + (b[1] - a[1]) * t]);
      } else if (!inA && inB) {
        const t = (xSplit - a[0]) / (b[0] - a[0] || 1);
        out.push([xSplit, a[1] + (b[1] - a[1]) * t], b);
      }
    }
    const dedup = [];
    for (const p of out) {
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-4) dedup.push(p);
    }
    if (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) < 1e-4) {
      dedup.pop();
    }
    return dedup;
  }

  function plugFrame(theta = 0) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return G.frameOf([0, 0, M.Z_AXIS], [0, c, -s], [1, 0, 0], [0, s, c]);
  }

  const XF = G.frameOf([0, 0, M.Z_AXIS], [1, 0, 0], [0, 1, 0], [0, 0, 1]);

  function keyBladePoly(xShoulder, keyId) {
    const code = M.KEYS[keyId].code;
    const upper = M.keyUpperProfile(code);
    const poly = [[xShoulder - M.BLADE_LEN, M.Z_KEY_BOT - M.Z_AXIS]];
    for (let i = upper.length - 1; i >= 0; i--) {
      const [lx, z] = upper[i];
      poly.push([xShoulder - lx, z - M.Z_AXIS]);
    }
    poly.push([xShoulder, M.Z_KEY_BOT - M.Z_AXIS]);
    return poly;
  }

  function keyFluteLine(F, x0, x1, nearS, zLocal) {
    if (x1 - x0 < 0.8) return "";
    const p0 = [F.o[0] + F.a[0] * nearS + F.u[0] * x0 + F.v[0] * zLocal, F.o[1] + F.a[1] * nearS + F.u[1] * x0 + F.v[1] * zLocal, F.o[2] + F.a[2] * nearS + F.u[2] * x0 + F.v[2] * zLocal];
    const p1 = [F.o[0] + F.a[0] * nearS + F.u[0] * x1 + F.v[0] * zLocal, F.o[1] + F.a[1] * nearS + F.u[1] * x1 + F.v[1] * zLocal, F.o[2] + F.a[2] * nearS + F.u[2] * x1 + F.v[2] * zLocal];
    return Ln(k.pathOf([at(p0), at(p1)]), { tone: "lo" });
  }

  function keyInside(xShoulder, theta, keyId) {
    const tipX = xShoulder - M.BLADE_LEN;
    if (tipX >= M.X_FACE - 0.1) return "";
    const F = plugFrame(theta);
    const poly = clipPolyX(keyBladePoly(xShoulder, keyId), M.X_FACE, true);
    if (poly.length < 3) return "";
    const xMax = Math.min(xShoulder, M.X_FACE);
    const nearS = G.dot3(F.a, V) > 0 ? 1.1 : -1.1;
    const flute = keyFluteLine(F, tipX, xMax, nearS, M.Z_KEY_BOT + 2.0 - M.Z_AXIS);
    return bladeOrderedSvg(F, poly, -1.1, 1.1, { tone: "hi", crease: "lo", lit: true, inner: flute });
  }

  function keyOutside(xShoulder, theta, keyId) {
    const F = plugFrame(theta);
    const out = [];

    // 1. Sliding carriage on right-side bench rails (does not rotate)
    const cx0 = xShoulder + 1.5;
    const cx1 = xShoulder + 18.5;
    const carPlan = { x: cx0, y: -12.5, w: cx1 - cx0, d: 25, r: 2 };
    out.push(S(k.slabOf(carPlan, 3, 5, P, 4, 0.5), { tone: "mid" }));
    out.push(
      Dots(
        [
          [cx0 + 2.5, -9.5, 8],
          [cx0 + 2.5, 9.5, 8],
          [cx1 - 2.5, -9.5, 8],
          [cx1 - 2.5, 9.5, 8],
        ].map(at),
        { size: 0.45, tone: "mid" },
      ),
    );
    // Cradle post supporting compact rotary collet hub (tangent at z = 36.5)
    out.push(S(k.slabOf({ x: cx0 - 1.0, y: -5.0, w: 3.0, d: 10, r: 1.0 }, 8, 28.5, P, 3, 0.4), { tone: "mid" }));

    // 2. Portion of key blade outside the plug face (x >= X_FACE, drawn before hub & bow)
    const bladeOut = clipPolyX(keyBladePoly(xShoulder, keyId), M.X_FACE, false);
    if (bladeOut.length >= 3) {
      const xMin = Math.max(xShoulder - M.BLADE_LEN, M.X_FACE);
      const nearS = G.dot3(F.a, V) > 0 ? 1.1 : -1.1;
      const flute = keyFluteLine(F, xMin, xShoulder, nearS, M.Z_KEY_BOT + 2.0 - M.Z_AXIS);
      out.push(bladeOrderedSvg(F, bladeOut, -1.1, 1.1, { tone: "hi", crease: "lo", lit: true, inner: flute }));
    }

    // 3. Compact rotary collet hub around key neck (R = 5.5, tangent to cradle at z = 36.5)
    out.push(S(G.disc(xShoulder, xShoulder + 4.0, 5.5, XF, P, { steps: 28, bevel: 0.35 }), { tone: "hi" }));
    out.push(Ln(G.arcOf(XF, xShoulder + 2.0, 5.5, P), { tone: "faint" }));

    // 4. Sculpted rotating key bow (xShoulder + 4.0 .. xShoulder + 23.5)
    const bx0 = xShoulder + 4.0;
    const bx1 = xShoulder + 23.5;
    const bowPoly = [
      [bx0, -7.5],
      [bx0 + 3.5, -11.5],
      [bx1 - 3.5, -11.5],
      [bx1, -7.5],
      [bx1, 7.5],
      [bx1 - 3.5, 11.5],
      [bx0 + 3.5, 11.5],
      [bx0, 7.5],
    ];
    const nearS = G.dot3(F.a, V) > 0 ? 1.4 : -1.4;
    const ringCenter = [
      F.o[0] + F.a[0] * nearS + F.u[0] * (bx1 - 6.0),
      F.o[1] + F.a[1] * nearS + F.u[1] * (bx1 - 6.0),
      F.o[2] + F.a[2] * nearS + F.u[2] * (bx1 - 6.0),
    ];
    const bowRingF = G.frameOf(ringCenter, F.a, F.u, F.v);
    const bowDetail = Ln(G.circleOf(bowRingF, 0, 3.2, P, 24), { tone: "lo" });
    out.push(prismOrderedSvg(F, bowPoly, -1.4, 1.4, { tone: "hi", crease: "lo", lit: true, inner: bowDetail }));

    return out.join("");
  }

  /**
   * Cutaway plug solid back half (uy <= -5.5), built in plugFrame(theta).
   * When theta < 0.3 it is drawn as one solid in plug-back; when theta >= 0.3 it splits at uz = 0
   * so the upper quadrant rotates into plug-upper above the keyway while staying clear of driver pins.
   */
  function plugBarrelParts(theta) {
    const F = plugFrame(theta);
    const uEdge = -5.5;
    const zLim = Math.sqrt(M.R_PLUG * M.R_PLUG - uEdge * uEdge);
    const arcPts = (a0, a1, steps = 14) => {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push([Math.cos(a) * M.R_PLUG, Math.sin(a) * M.R_PLUG]);
      }
      return pts;
    };
    const F_yz = G.frameOf([0, 0, M.Z_AXIS], [1, 0, 0], F.a, F.v); // u = local y, v = local z, a = +x
    const angStart = Math.atan2(zLim, uEdge); // > 0, in Q2
    const angEnd = Math.atan2(-zLim, uEdge) + Math.PI * 2; // in Q3
    if (theta < 0.3) {
      const fullPoly = [[uEdge, -zLim], [uEdge, zLim], ...arcPts(angStart, angEnd, 18)];
      return {
        back: S(prismPaths(F_yz, fullPoly, -34, 34), { tone: "mid" }),
        upper: "",
      };
    }
    const lowerPoly = [[uEdge, -zLim], [uEdge, 0], [-M.R_PLUG, 0], ...arcPts(Math.PI, angEnd, 10)];
    const upperPoly = [[uEdge, 0], [uEdge, zLim], ...arcPts(angStart, Math.PI, 10), [-M.R_PLUG, 0]];
    return {
      back: S(prismPaths(F_yz, lowerPoly, -34, 34), { tone: "mid" }),
      upper: S(prismPaths(F_yz, upperPoly, -34, 34), { tone: "mid" }),
    };
  }

  function plugFace(theta) {
    const F = plugFrame(theta);
    const disc = S(G.disc(40.0, M.X_FACE, M.R_PLUG, XF, P, { steps: 48, bevel: 0.5 }), { tone: "hi", crease: "lo" });
    const facePts = (pts) =>
      pts.map(([ly, lz]) => [
        F.o[0] + F.u[0] * M.X_FACE + F.a[0] * ly + F.v[0] * lz,
        F.o[1] + F.u[1] * M.X_FACE + F.a[1] * ly + F.v[1] * lz,
        F.o[2] + F.u[2] * M.X_FACE + F.a[2] * ly + F.v[2] * lz,
      ]);
    const slot = facePts([
      [-1.35, M.Z_KEY_BOT - M.Z_AXIS],
      [1.35, M.Z_KEY_BOT - M.Z_AXIS],
      [1.35, M.R_PLUG - 0.8],
      [-1.35, M.R_PLUG - 0.8],
    ]);
    const slotPath = k.pathOf(slot.map(at), true);
    const ring = Ln(G.circleOf(XF, M.X_FACE, M.R_PLUG - 3.6, P, 40), { tone: "faint" });
    const idxPts = facePts([
      [0, M.R_PLUG - 3.6],
      [0, M.R_PLUG],
    ]);
    const idxLine = Ln(k.pathOf(idxPts.map(at)), { tone: "lit" });
    return `${disc}${ring}<path class="iso-shade" data-shade="0" d="${slotPath}"/><path class="iso-line" data-tone="hi" d="${slotPath}"/>${idxLine}`;
  }

  /** Vertical coil spring along Z from z0 (driver top) to z1 (bible cap). */
  function zCoil(cx, cy, z0, z1, radius, turns) {
    const steps = Math.round(turns * 20);
    const back = [];
    const front = [];
    let run = [];
    let near = null;
    for (let i = 0; i <= steps; i++) {
      const share = i / steps;
      const angle = share * turns * Math.PI * 2;
      const px = cx + radius * Math.cos(angle);
      const py = cy + radius * Math.sin(angle);
      const pz = z0 + (z1 - z0) * share;
      const normal = [Math.cos(angle), Math.sin(angle), 0];
      const facing = k.depthOf(normal, P) > 0;
      const flat = at([px, py, pz]);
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

  function pinStack(index, bottomZ, theta, aligned) {
    const px = M.PIN_X[index];
    const out = [];

    // 1. Key pin inside plug (rotates with theta around Z_AXIS)
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const pinAxis = [0, s, c];
    const F_pin = G.frameOf([px, 0, M.Z_AXIS], pinAxis, [1, 0, 0], [0, c, -s]);
    const s0 = bottomZ - M.Z_AXIS;
    const s1 = s0 + M.KEY_PIN_LEN[index];
    const keyProfile = [
      [s0, 1.3],
      [s0 + 1.8, M.PIN_R],
      [s1 - 0.5, M.PIN_R],
      [s1, M.PIN_R - 0.5],
    ];
    const keySeam = Ln(G.arcOf(F_pin, s0 + 1.8, M.PIN_R, P), { tone: "faint" });
    out.push(S(G.solidOf(keyProfile, F_pin, P, { steps: 20 }), { tone: "hi", lit: aligned, inner: keySeam }));

    // 2. Driver pin & bible spring (vertical in bible chamber)
    const driverBot = theta > 0.08 ? M.Z_SHEAR : bottomZ + M.KEY_PIN_LEN[index];
    const driverTop = driverBot + M.DRIVER_LEN;
    const F_drv = G.frameOf([px, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    const drvProfile = [
      [driverBot, M.PIN_R - 0.4],
      [driverBot + 0.5, M.PIN_R],
      [driverTop - 0.5, M.PIN_R],
      [driverTop, M.PIN_R - 0.4],
    ];
    out.push(S(G.solidOf(drvProfile, F_drv, P, { steps: 20 }), { tone: "mid" }));

    // Spring seat ring on top of driver pin (anchors spring lower endpoint cleanly)
    const springR = M.PIN_R - 1.0;
    out.push(Ln(k.ring(px, 0, springR, driverTop, P, 20), { tone: "lo" }));

    const sp = zCoil(px, 0, driverTop, M.Z_SPRING_TOP, springR, 5.5);
    out.push(Ln(sp.back, { tone: "lo" }), Ln(sp.front, { tone: "mid" }));

    return out.join("");
  }

  function rearCam(theta) {
    const camF = G.frameOf([-45, 0, M.Z_AXIS], [1, 0, 0], [0, Math.cos(theta), -Math.sin(theta)], [0, Math.sin(theta), Math.cos(theta)]);
    const disc = S(G.disc(0, 5, 11.5, camF, P, { steps: 32, bevel: 0.4 }), { tone: "mid" });
    const lugPoly = [
      [-3.5, 8],
      [3.5, 8],
      [2.5, 15.5],
      [-2.5, 15.5],
    ];
    const lug = S(prismPaths(camF, lugPoly, 0, 4.5), { tone: "hi" });
    return disc + lug;
  }

  function boltAssembly(boltRetract) {
    const out = [];
    const bx0 = -105 + boltRetract;
    const bx1 = -69 + boltRetract;

    // 1. Sliding deadbolt body (farther -x than spring)
    const boltPlan = { x: bx0, y: -5.5, w: bx1 - bx0, d: 11, r: 1.2 };
    const boltSeam = Ln(k.sideSeam(boltPlan, M.Z_AXIS, P, 3), { tone: "faint" });
    out.push(S(k.slabOf(boltPlan, 34.5, 15, P, 3, 0.6), { tone: "hi", inner: boltSeam }));
    out.push(Ln(k.sideRing([bx1, 0, M.Z_AXIS], 4.2, "x", P, 20), { tone: "lo" }));

    // Throw indicator lug on top of bolt (aligns with top scale ticks)
    const lugPlan = { x: bx1 - 9, y: -2, w: 4, d: 4, r: 0.8 };
    out.push(S(k.slabOf(lugPlan, 49.5, 6.5, P, 2, 0.3), { tone: "hi", lit: boltRetract > 0.5 }));

    // 2. Return coil spring around fixed guide rod (x = bx1 to -47)
    const sp = k.coil(bx1, -47, [0, M.Z_AXIS], 4.2, 6, "x", P);
    out.push(Ln(sp.back, { tone: "lo" }));

    const rodF = G.frameOf([0, 0, M.Z_AXIS], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    out.push(S(G.disc(bx1, -47.0, 2.0, rodF, P, { steps: 16 }), { tone: "lo", crease: "none" }));
    out.push(Ln(sp.front, { tone: "mid" }));

    return out.join("");
  }

  function spareKey(keyId) {
    const xShoulder = 88;
    const zBase = 10;
    const F = G.frameOf([0, 42, M.Z_AXIS], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    const zOffset = zBase - M.Z_KEY_BOT; // shift blade up so bottom sits at z = 10 on cradle
    const blade = keyBladePoly(xShoulder, keyId).map(([x, z]) => [x, z + zOffset]);
    const nearS = G.dot3(F.a, V) > 0 ? 1.1 : -1.1;
    const flute = keyFluteLine(F, xShoulder - M.BLADE_LEN, xShoulder, nearS, M.Z_KEY_BOT + 2.0 - M.Z_AXIS + zOffset);
    const bladeSvg = bladeOrderedSvg(F, blade, -1.1, 1.1, { tone: "hi", crease: "lo", lit: false, inner: flute });

    const bx0 = xShoulder;
    const bx1 = xShoulder + 19;
    const bowPoly = [
      [bx0, -7 + zOffset - 2],
      [bx0 + 3, -10.5 + zOffset - 2],
      [bx1 - 3, -10.5 + zOffset - 2],
      [bx1, -7 + zOffset - 2],
      [bx1, 7 + zOffset - 2],
      [bx1 - 3, 10.5 + zOffset - 2],
      [bx0 + 3, 10.5 + zOffset - 2],
      [bx0, 7 + zOffset - 2],
    ];
    const bowRingF = G.frameOf([bx1 - 5.5, 42 + (G.dot3(F.a, V) > 0 ? 1.3 : -1.3), M.Z_AXIS + zOffset - 2], F.a, F.u, F.v);
    const bowDetail = Ln(G.circleOf(bowRingF, 0, 2.8, P, 24), { tone: "lo" });
    const bowSvg = prismOrderedSvg(F, bowPoly, -1.3, 1.3, { tone: "hi", crease: "lo", lit: false, inner: bowDetail });
    return bladeSvg + bowSvg;
  }

  return {
    prismPaths,
    prismOrderedSvg,
    keyInside,
    keyOutside,
    plugBarrelParts,
    plugFace,
    pinStack,
    rearCam,
    boltAssembly,
    spareKey,
  };
}
