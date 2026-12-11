const D = __DATA__;
const P = DATA_P;
const M_LIVE = {
  DEG,
  TAU,
  SQRT1_2,
  SPEC,
  DISPLACEMENT_CC,
  PLATE,
  PLATE_H,
  FOOT_H,
  THROTTLE_RAIL_X0,
  THROTTLE_RAIL_X1,
  THROTTLE_RAIL_Y,
  THROTTLE_TRAVEL,
  TACH_CX,
  TACH_CY,
  TACH_R,
  TACH_FACE_Z,
  Z_CRANK,
  CRANK_R,
  ROD_L,
  BORE_R,
  PISTON_R,
  DECK_S,
  CYL_X_B1,
  CYL_X_B2,
  B1,
  T1,
  B2,
  T2,
  PIN_OFFSET_DEG,
  FIRING_TDC_DEG,
  HEAD_S0,
  HEAD_S1,
  VC_S0,
  VC_S1,
  CAM_INT_S,
  CAM_INT_U,
  CAM_EXH_S,
  CAM_EXH_U,
  TIMING_BACK_X,
  TIMING_GEAR_X,
  TIMING_DAMPER_X,
  bankPoint,
  crankPinYZ,
  crankPhaseDeg,
  pistonKinematics,
  valveLifts,
  firingCylinder,
  meanPistonSpeed,
  rpmToThrottle,
  throttleToRpm,
  visualCrankDegPerSec,
};

const isoKit = {
  iso,
  depthOf,
  pathOf,
  ring,
  sideRing,
  sideSeam,
  coil,
  slabOf,
  solidSvg,
  lineSvg,
  dotsSvg,
  fadedSvg,
  lineOnTop,
  translateAlong,
};

const PARTS = makeParts(isoKit, G, P, M_LIVE);

const root = document.querySelector(".cy");
const stage = root.querySelector(".cy-stage");
const svgEl = stage.querySelector("svg");
const engine = stage.querySelector(".cy-engine");
const readout = root.querySelector("[data-readout]");
const liveRegion = root.querySelector("[data-live]");
const explodeBtn = root.querySelector("[data-explode]");
const explodeLabel = root.querySelector("[data-explode-label]");
const slowMoBtn = root.querySelector("[data-slowmo]");
const rpmInput = root.querySelector("[data-rpm-input]");
const partButtons = [...root.querySelectorAll(".cy-part")];
const camButtons = [...root.querySelectorAll("[data-cam]")];
const zoomInBtn = root.querySelector('[data-zoom="in"]');
const zoomOutBtn = root.querySelector('[data-zoom="out"]');
const callout = stage.querySelector("[data-callout]");
const calloutPin = stage.querySelector("[data-callout-pin]");
const calloutNum = stage.querySelector("[data-callout-num]");
const calloutLabel = stage.querySelector("[data-callout-label]");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const elFlywheel = engine.querySelector('[data-part="flywheel-live"]');
const elThrows = [0, 1, 2, 3].map((i) => engine.querySelector(`[data-part="throw-${i}"]`));
const elValves = [0, 1, 2, 3].map((i) => engine.querySelector(`[data-part="vt-${i}"]`));
const elTiming = engine.querySelector('[data-part="timing-live"]');
const elButterfly = engine.querySelector('[data-part="intake-butterfly"]');
const elCarriage = engine.querySelector('[data-part="throttle-carriage"]');
const elTachNeedle = engine.querySelector('[data-part="tach-needle"]');

const nodes = [...engine.querySelectorAll(".it")].map((el) => ({
  el,
  piece: el.dataset.piece,
  ride: el.dataset.ride || el.dataset.piece,
  key: Number(el.dataset.k),
  m: el.dataset.m.split(",").map(Number),
  index: Number(el.dataset.i),
  shown: "",
}));
for (const node of nodes) {
  node.lift = node.m[0] * D.V[0] + node.m[1] * D.V[1] + node.m[2] * D.V[2];
}
let order = nodes.map((_, i) => i);

const RIDE_IDS = Object.keys(D.pieces);
const piece = Object.fromEntries(RIDE_IDS.map((id) => [id, { x: 0, v: 0, target: 0, pending: null }]));

let clock = 0;
let apart = false;
let slowMo = false;
let pinned = null;
let hovered = null;
let selected = null;
let targetRpm = 1200;
let rpm = 1200;
let theta = 0;
let touring = !still.matches;
let tourClock = 0;
let idleTimer = 0;
let announceTimer = 0;
let visible = false;
let frame = 0;
let last = 0;
let dragMode = "";
let dragMoved = false;
let dragStartX = 0;
let dragStartY = 0;
let dragLastX = 0;
let dragLastY = 0;
let dragStartRpm = 1200;
let lastPhase = "";
let lastReadoutKey = "";

const SVG_ASPECT = D.height / D.width;
const MIN_CAM_W = D.width / 3.6;
const MAX_CAM_W = D.width;
let cam = { x: 0, y: 0, w: D.width };
let camTarget = { x: 0, y: 0, w: D.width };
let activePreset = "full";

function camPresetBox(name) {
  if (name === "valvetrain") {
    const [cx, cy] = iso([12, 12, 102], P);
    const w = D.width / 2.55;
    return clampCam({ x: cx - w * 0.5, y: cy - w * SVG_ASPECT * 0.48, w });
  }
  if (name === "crankcase") {
    const [cx, cy] = iso([-2, 16, 60], P);
    const w = D.width / 2.95;
    return clampCam({ x: cx - w * 0.5, y: cy - w * SVG_ASPECT * 0.5, w });
  }
  return { x: 0, y: 0, w: D.width };
}

function clampCam(box) {
  const w = clamp(box.w, MIN_CAM_W, MAX_CAM_W);
  const h = w * SVG_ASPECT;
  const padX = w >= D.width - 1 ? 0 : D.width * 0.16;
  const padY = w >= D.width - 1 ? 0 : D.height * 0.16;
  return {
    x: clamp(box.x, -padX, D.width - w + padX),
    y: clamp(box.y, -padY, D.height - h + padY),
    w,
  };
}

function applyViewBox() {
  const h = cam.w * SVG_ASPECT;
  svgEl.setAttribute("viewBox", `${cam.x.toFixed(2)} ${cam.y.toFixed(2)} ${cam.w.toFixed(2)} ${h.toFixed(2)}`);
}

function setCamPresetUI(name) {
  activePreset = name;
  camButtons.forEach((btn) => {
    if (btn.dataset.cam === name) btn.setAttribute("data-on", "");
    else btn.removeAttribute("data-on");
  });
}

function setCamPreset(name) {
  setCamPresetUI(name);
  camTarget = camPresetBox(name);
  if (still.matches) {
    cam = { ...camTarget };
    applyViewBox();
    positionCallout();
  }
  run();
}

function zoomAt(factor, normX = 0.5, normY = 0.5, immediate = false) {
  const base = immediate ? cam : camTarget;
  const nextW = clamp(base.w / factor, MIN_CAM_W, MAX_CAM_W);
  const baseH = base.w * SVG_ASPECT;
  const nextH = nextW * SVG_ASPECT;
  const focusX = base.x + normX * base.w;
  const focusY = base.y + normY * baseH;
  const next = nextW >= MAX_CAM_W - 0.5
    ? { x: 0, y: 0, w: D.width }
    : clampCam({ x: focusX - normX * nextW, y: focusY - normY * nextH, w: nextW });
  setCamPresetUI(nextW >= MAX_CAM_W - 0.5 ? "full" : null);
  camTarget = next;
  if (immediate || still.matches) {
    cam = { ...next };
    applyViewBox();
    positionCallout();
  }
  run();
}

const pieceGroup = (id) => (id ? D.pieces[id]?.group ?? id : null);

const fmtInt = (v) => Math.round(v).toLocaleString("en-US");
const easeCos = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));

function firingHtml(activeCyl) {
  return SPEC.firingOrder
    .map((c) => (c === activeCyl ? `<span class="cy-fire">${c}</span>` : String(c)))
    .join("-");
}

function phaseLabel() {
  const moving = RIDE_IDS.some((id) => piece[id].pending !== null || Math.abs(piece[id].x - piece[id].target) > 0.004);
  if (moving) return apart ? "taking apart" : "closing up";
  return apart ? "apart" : "assembled";
}

function updateReadout() {
  const activeCyl = firingCylinder(theta);
  const rpmInt = Math.round(rpm);
  const speed = meanPistonSpeed(rpm).toFixed(2);
  const phase = phaseLabel();
  const key = `${selected ?? ""}|${phase}|${slowMo ? 1 : 0}|${rpmInt}|${activeCyl}`;
  if (key === lastReadoutKey) return;
  lastReadoutKey = key;

  const slowPrefix = slowMo ? "0.1× · " : "";
  if (selected && D.assemblies[selected]) {
    readout.innerHTML = `${D.assemblies[selected].say} · ${slowPrefix}${fmtInt(rpmInt)} rpm`;
    return;
  }
  const prefix = phase === "taking apart" ? "taking apart · " : phase === "closing up" ? "closing up · " : phase === "apart" ? "apart · " : "";
  readout.innerHTML = `${slowPrefix}${prefix}${fmtInt(rpmInt)} rpm · ${speed} m/s · ${firingHtml(activeCyl)}`;
}

function describe() {
  const rpmInt = Math.round(rpm);
  const speed = meanPistonSpeed(rpm).toFixed(2);
  const slowNote = slowMo ? ", 0.1x slow motion" : "";
  const text = selected
    ? `${D.assemblies[selected].name}: ${D.assemblies[selected].say}, ${rpmInt} rpm${slowNote}`
    : `${apart ? "Exploded" : "Assembled"}, ${rpmInt} rpm, mean piston speed ${speed} m/s${slowNote}`;
  if (stage.getAttribute("aria-valuetext") !== text) stage.setAttribute("aria-valuetext", text);
}

function setSlowMo(on) {
  if (slowMo === on) return;
  slowMo = on;
  slowMoBtn.setAttribute("aria-pressed", String(on));
  updateReadout();
  describe();
  announce(on ? "Slow motion 0.1x enabled" : "Normal inspection speed");
  run();
}

function announce(text) {
  if (liveRegion && liveRegion.textContent !== text) liveRegion.textContent = text;
}

function setApart(on) {
  if (apart === on) return;
  apart = on;
  const goal = on ? 1 : 0;
  let idx = 0;
  for (const id of on ? STAGGER : [...STAGGER].reverse()) {
    if (!piece[id]) continue;
    if (piece[id].target === goal) piece[id].pending = null;
    else piece[id].pending = { value: goal, at: clock + (still.matches ? 0 : idx++ * SPRING.stagger) };
  }
  explodeBtn.setAttribute("aria-pressed", String(on));
  explodeLabel.textContent = on ? "Assemble" : "Explode";
  describe();
  announce(on ? "Exploding engine assemblies" : "Assembling engine");
  run();
}

function positionCallout() {
  const anc = selected ? D.anchors?.[selected] : null;
  if (!anc || !D.assemblies[selected]) {
    if (!callout.hidden) callout.hidden = true;
    return;
  }
  const x = piece[anc.piece]?.x ?? 0;
  const mv = D.pieces[anc.piece]?.move ?? [0, 0, 0];
  const pt3 = [anc.world[0] + mv[0] * x, anc.world[1] + mv[1] * x, anc.world[2] + mv[2] * x];
  const [sx, sy] = iso(pt3, P);
  const camH = cam.w * SVG_ASPECT;
  const pctX = clamp(((sx - cam.x) / cam.w) * 100, 12, 88);
  const pctY = clamp(((sy - cam.y) / camH) * 100, 14, 92);
  const idx = D.order.indexOf(selected);
  calloutNum.textContent = idx >= 0 ? String(idx + 1).padStart(2, "0") : "";
  calloutLabel.textContent = D.assemblies[selected].name;
  calloutPin.hidden = pinned !== selected;
  callout.style.left = `${pctX.toFixed(2)}%`;
  callout.style.top = `${pctY.toFixed(2)}%`;
  if (callout.hidden) callout.hidden = false;
}

function syncFocus() {
  const next = hovered ?? pinned;
  if (next === selected) {
    if (next) positionCallout();
    return;
  }
  selected = next;
  for (const node of nodes) {
    if (next !== null && pieceGroup(node.piece) === next) node.el.setAttribute("data-on", "");
    else node.el.removeAttribute("data-on");
  }
  if (next) stage.setAttribute("data-focus", "");
  else stage.removeAttribute("data-focus");
  partButtons.forEach((btn) => (btn.dataset.part === next ? btn.setAttribute("data-on", "") : btn.removeAttribute("data-on")));
  positionCallout();
  describe();
  updateReadout();
}

function steerSpring(state, dt, calm) {
  if (state.pending && clock >= state.pending.at) {
    state.target = state.pending.value;
    state.pending = null;
  }
  if (calm) {
    state.x = state.target;
    state.v = 0;
    return false;
  }
  for (let s = 0; s < SPRING.substeps; s++) {
    const h = dt / SPRING.substeps;
    state.v += ((state.target - state.x) * SPRING.stiffness - state.v * SPRING.damping) * h;
    state.x += state.v * h;
  }
  if (Math.abs(state.target - state.x) < 2e-4 && Math.abs(state.v) < 2e-4) {
    state.x = state.target;
    state.v = 0;
    return state.pending !== null;
  }
  return true;
}

function place() {
  for (const node of nodes) {
    const x = piece[node.ride]?.x ?? 0;
    const dx = node.m[0] * x;
    const dy = node.m[1] * x;
    const dz = node.m[2] * x;
    const tx = dx * D.EX[0] + dy * D.EY[0] + dz * D.EZ[0];
    const ty = dx * D.EX[1] + dy * D.EY[1] + dz * D.EZ[1];
    const text = Math.abs(tx) < 0.05 && Math.abs(ty) < 0.05 ? "" : `translate(${tx.toFixed(1)} ${ty.toFixed(1)})`;
    if (text !== node.shown) {
      node.shown = text;
      if (text) node.el.setAttribute("transform", text);
      else node.el.removeAttribute("transform");
    }
  }
  const keyed = nodes.map((node, i) => [i, node.key + node.lift * (piece[node.ride]?.x ?? 0)]);
  keyed.sort((a, b) => a[1] - b[1]);
  const changed = keyed.some((entry, pos) => entry[0] !== order[pos]);
  if (changed) {
    order = keyed.map((entry) => entry[0]);
    const frag = document.createDocumentFragment();
    for (const i of order) frag.appendChild(nodes[i].el);
    engine.appendChild(frag);
  }
}

function renderEngine() {
  const t01 = rpmToThrottle(rpm);
  elFlywheel.innerHTML = PARTS.flywheel(theta);
  for (let i = 0; i < 4; i++) {
    elThrows[i].innerHTML = PARTS.rotatingThrow(i, theta);
    elValves[i].innerHTML = PARTS.valvetrainCyl(i, theta);
  }
  elTiming.innerHTML = PARTS.timing(theta);
  elButterfly.innerHTML = PARTS.throttleButterfly(t01);
  elCarriage.setAttribute("transform", PARTS.throttleCarriage(t01));
  elTachNeedle.innerHTML = PARTS.tachNeedle(rpm);
}

function tourAt(t) {
  const period = 18.0;
  const x = t % period;
  if (x < 1.2) return { rpm: 950, apart: false };
  if (x < 4.2) return { rpm: 950 + 3850 * easeCos((x - 1.2) / 3.0), apart: false };
  if (x < 6.4) return { rpm: 4800 + 2700 * easeCos((x - 4.2) / 2.2), apart: false };
  if (x < 7.6) return { rpm: 7500, apart: false };
  if (x < 9.4) return { rpm: 7500 - 5400 * easeCos((x - 7.6) / 1.8), apart: true };
  if (x < 14.2) return { rpm: 2100 + 3200 * easeCos((x - 9.4) / 4.8), apart: true };
  if (x < 16.5) return { rpm: 5300 - 4100 * easeCos((x - 14.2) / 2.3), apart: false };
  return { rpm: 950 + 250 * (1 - easeCos((x - 16.5) / 1.5)), apart: false };
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  clock += dt;

  if (touring && !calm) {
    tourClock += dt;
    if (tourClock >= 1.6) {
      const state = tourAt(tourClock - 1.6);
      targetRpm = state.rpm;
      if (state.apart !== apart) setApart(state.apart);
    }
  }

  rpm = calm ? targetRpm : rpm + (targetRpm - rpm) * (1 - Math.exp(-dt / 0.16));
  if (Math.abs(targetRpm - rpm) < 1) rpm = targetRpm;

  if (Math.round(rpmInput.value) !== Math.round(targetRpm)) {
    rpmInput.value = String(Math.round(targetRpm));
  }

  if (!calm) {
    const rate = slowMo ? 0.1 : 1;
    theta = (theta + visualCrankDegPerSec(rpm) * rate * dt) % 720;
  }

  let springsMoving = false;
  for (const id of RIDE_IDS) {
    if (steerSpring(piece[id], dt, calm)) springsMoving = true;
  }

  let camMoving = false;
  const dw = camTarget.w - cam.w;
  const dx = camTarget.x - cam.x;
  const dy = camTarget.y - cam.y;
  if (calm || (Math.abs(dw) < 0.15 && Math.abs(dx) < 0.15 && Math.abs(dy) < 0.15)) {
    if (cam.w !== camTarget.w || cam.x !== camTarget.x || cam.y !== camTarget.y) {
      cam = { ...camTarget };
      applyViewBox();
    }
  } else {
    const kCam = 1 - Math.exp(-dt / 0.11);
    cam = { x: cam.x + dx * kCam, y: cam.y + dy * kCam, w: cam.w + dw * kCam };
    applyViewBox();
    camMoving = true;
  }

  place();
  positionCallout();
  renderEngine();
  updateReadout();

  const phase = phaseLabel();
  if (phase !== lastPhase) {
    lastPhase = phase;
    describe();
  }

  const keepRunning = visible && (!calm || springsMoving || camMoving);
  frame = keepRunning ? requestAnimationFrame(tick) : 0;
}

const run = () => {
  if (!frame && visible) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};

function takeOver() {
  touring = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!still.matches) {
      touring = true;
      tourClock = 1.6;
      run();
    }
  }, 5500);
}

function setTargetRpm(next) {
  targetRpm = clamp(Math.round(next), SPEC.idleRpm, SPEC.redlineRpm);
  rpmInput.value = String(targetRpm);
  stage.setAttribute("aria-valuenow", String(targetRpm));
  if (still.matches) {
    rpm = targetRpm;
    theta = (rpmToThrottle(rpm) * 630) % 720;
    renderEngine();
    updateReadout();
    describe();
  }
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    describe();
    if (document.activeElement === stage || document.activeElement === rpmInput) {
      announce(`${Math.round(targetRpm)} rpm, piston speed ${meanPistonSpeed(targetRpm).toFixed(2)} meters per second`);
    }
  }, 700);
  run();
}

// Controls
explodeBtn.addEventListener("click", () => {
  takeOver();
  setApart(!apart);
});

slowMoBtn.addEventListener("click", () => {
  takeOver();
  setSlowMo(!slowMo);
});

camButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    takeOver();
    setCamPreset(btn.dataset.cam);
  });
});

zoomInBtn.addEventListener("click", () => {
  takeOver();
  zoomAt(1.32);
});

zoomOutBtn.addEventListener("click", () => {
  takeOver();
  zoomAt(1 / 1.32);
});

rpmInput.addEventListener("input", (e) => {
  takeOver();
  setTargetRpm(Number(e.target.value));
});

// Wheel zoom centered at pointer
stage.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    takeOver();
    const rect = svgEl.getBoundingClientRect();
    const nx = rect.width ? clamp((e.clientX - rect.left) / rect.width, 0, 1) : 0.5;
    const ny = rect.height ? clamp((e.clientY - rect.top) / rect.height, 0, 1) : 0.5;
    const factor = Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022);
    zoomAt(factor, nx, ny, true);
  },
  { passive: false },
);

// Stage drag: drag-to-pan by default, or horizontal drag on throttle carriage for RPM
stage.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  const onThrottle = Boolean(e.target.closest('[data-part="throttle-carriage"]'));
  dragMode = onThrottle || e.shiftKey ? "throttle" : "pan";
  dragMoved = false;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragLastX = e.clientX;
  dragLastY = e.clientY;
  dragStartRpm = targetRpm;
  stage.setPointerCapture(e.pointerId);
});

stage.addEventListener("pointermove", (e) => {
  if (dragMode) {
    const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
    if (totalDist > 4) {
      dragMoved = true;
      if (dragMode === "pan") stage.setAttribute("data-panning", "");
    }
    if (dragMoved) {
      takeOver();
      const rect = svgEl.getBoundingClientRect();
      if (dragMode === "throttle") {
        const exNorm = Math.hypot(D.EX[0], D.EX[1]) || 1;
        const ux = D.EX[0] / exNorm;
        const uy = D.EX[1] / exNorm;
        const svgDx = ((e.clientX - dragStartX) / (rect.width || 600)) * cam.w;
        const svgDy = ((e.clientY - dragStartY) / (rect.height || 420)) * (cam.w * SVG_ASPECT);
        const railSpan = M_LIVE.THROTTLE_TRAVEL * exNorm || 60;
        const share = (svgDx * ux + svgDy * uy) / railSpan;
        setTargetRpm(dragStartRpm + share * (SPEC.redlineRpm - SPEC.idleRpm));
      } else {
        const dxSvg = ((e.clientX - dragLastX) / (rect.width || 600)) * cam.w;
        const dySvg = ((e.clientY - dragLastY) / (rect.height || 420)) * (cam.w * SVG_ASPECT);
        const moved = clampCam({ x: cam.x - dxSvg, y: cam.y - dySvg, w: cam.w });
        cam = moved;
        camTarget = moved;
        setCamPresetUI(null);
        applyViewBox();
        positionCallout();
      }
    }
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    return;
  }
  const hit = e.target.closest(".it");
  const grp = hit ? pieceGroup(hit.dataset.piece) : null;
  hovered = grp && D.assemblies[grp] ? grp : null;
  syncFocus();
});

stage.addEventListener("pointerup", (e) => {
  if (!dragMode) return;
  const mode = dragMode;
  dragMode = "";
  stage.removeAttribute("data-panning");
  if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
  if (!dragMoved && mode === "pan") {
    const hit = e.target.closest(".it");
    const grp = hit ? pieceGroup(hit.dataset.piece) : null;
    if (grp && D.assemblies[grp]) {
      takeOver();
      pinned = pinned === grp ? null : grp;
      syncFocus();
    } else if (pinned) {
      takeOver();
      pinned = null;
      syncFocus();
    } else if (e.pointerType !== "mouse") {
      takeOver();
      setApart(!apart);
    }
  }
});

stage.addEventListener("pointercancel", (e) => {
  dragMode = "";
  stage.removeAttribute("data-panning");
  if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
});

stage.addEventListener("pointerleave", () => {
  if (!dragMode && hovered !== null) {
    hovered = null;
    syncFocus();
  }
});

// Legend assembly buttons
partButtons.forEach((btn) => {
  const id = btn.dataset.part;
  btn.addEventListener("pointerenter", () => {
    takeOver();
    hovered = id;
    syncFocus();
  });
  btn.addEventListener("pointerleave", () => {
    hovered = null;
    syncFocus();
  });
  btn.addEventListener("focus", () => {
    takeOver();
    hovered = id;
    syncFocus();
  });
  btn.addEventListener("blur", () => {
    if (hovered === id) hovered = null;
    syncFocus();
  });
  btn.addEventListener("click", () => {
    takeOver();
    if (!apart) setApart(true);
    pinned = pinned === id ? null : id;
    syncFocus();
  });
});

// Keyboard navigation
root.addEventListener("keydown", (e) => {
  if (e.target === rpmInput) return;
  const step = e.shiftKey ? 1000 : 250;
  if (e.key === "ArrowRight" || e.key === "ArrowUp") {
    e.preventDefault();
    takeOver();
    setTargetRpm(targetRpm + step);
  } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
    e.preventDefault();
    takeOver();
    setTargetRpm(targetRpm - step);
  } else if (e.key === "Home") {
    e.preventDefault();
    takeOver();
    setTargetRpm(SPEC.idleRpm);
  } else if (e.key === "End") {
    e.preventDefault();
    takeOver();
    setTargetRpm(SPEC.redlineRpm);
  } else if (e.key === " " || e.key === "e" || e.key === "E") {
    if (e.target === explodeBtn || e.target === slowMoBtn || e.target.classList.contains("cy-part") || e.target.classList.contains("cy-cam-btn")) return;
    e.preventDefault();
    takeOver();
    setApart(!apart);
  } else if (e.key === "s" || e.key === "S") {
    e.preventDefault();
    takeOver();
    setSlowMo(!slowMo);
  } else if (e.key === "+" || e.key === "=") {
    e.preventDefault();
    takeOver();
    zoomAt(1.32);
  } else if (e.key === "-" || e.key === "_") {
    e.preventDefault();
    takeOver();
    zoomAt(1 / 1.32);
  } else if (e.key === "0") {
    e.preventDefault();
    takeOver();
    setCamPreset("full");
  } else if (e.key === "Escape") {
    takeOver();
    hovered = null;
    pinned = null;
    syncFocus();
    setApart(false);
    setCamPreset("full");
  } else if (/^[1-6]$/.test(e.key)) {
    const id = D.order[Number(e.key) - 1];
    if (id) {
      takeOver();
      pinned = pinned === id ? null : id;
      syncFocus();
    }
  }
});

// IntersectionObserver: pause when offscreen
new IntersectionObserver(
  (entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) run();
    else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  },
  { rootMargin: "120px 0px" },
).observe(stage);

// Initial paint
place();
renderEngine();
updateReadout();
describe();
