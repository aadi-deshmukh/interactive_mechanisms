const DATA = __DATA__;
const P = DATA.P;
const M = {
  PIN_COUNT,
  PIN_R,
  PIN_X,
  KEY_PIN_LEN,
  X_BACK,
  X_FRONT,
  X_FACE,
  Z_AXIS,
  R_PLUG,
  R_HOUSING,
  Z_SHEAR,
  Z_SPRING_TOP,
  Z_KEY_BOT,
  Z_REST,
  Z_KEY_PEAK,
  DRIVER_LEN,
  BLADE_LEN,
  TRAVEL,
  BOLT_THROW,
  KEYS,
  keyUpperProfile,
  keyContourZ,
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
  translateAlong,
};

const PARTS = makeParts(isoKit, G, P, M);

const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const statusEl = stage.querySelector("[data-status]");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const elKeyIn = svg.querySelector('[data-part="key-inside"]');
const elKeyOut = svg.querySelector('[data-part="key-outside"]');
const elPlugBack = svg.querySelector('[data-part="plug-back"]');
const elPlugUpper = svg.querySelector('[data-part="plug-upper"]');
const elPlugFace = svg.querySelector('[data-part="plug-face"]');
const elCam = svg.querySelector('[data-part="rear-cam"]');
const elBolt = svg.querySelector('[data-part="bolt-assembly"]');
const elSpare = svg.querySelector('[data-part="spare-key"]');
const elSpareDock = svg.querySelector('[data-part="spare-dock"]');
const elPins = PIN_X.map((_, i) => svg.querySelector(`[data-part="pin-${i}"]`));

let activeKey = "right";
let pendingKey = null;
let u = 0;
let targetU = 0;
let theta = 0;
const pins = PIN_X.map(() => ({ at: Z_REST, rate: 0 }));

let frame = 0;
let last = 0;
let clock = 0;
let tourClock = 0;
let touring = !still.matches;
let tourDelay = 1.4;
let visible = false;
let idleTimer = 0;
let announceTimer = 0;
let dragging = false;
let lastPhase = "";
let lastRendered = "";

const easeCos = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));

function tourAt(t) {
  const period = 14.4;
  const x = t % period;
  if (x < 0.9) return { key: "right", u: 0 };
  if (x < 3.1) return { key: "right", u: INSERT_SHARE * easeCos((x - 0.9) / 2.2) };
  if (x < 4.1) return { key: "right", u: INSERT_SHARE };
  if (x < 5.4) return { key: "right", u: INSERT_SHARE + (1 - INSERT_SHARE) * easeCos((x - 4.1) / 1.3) };
  if (x < 6.8) return { key: "right", u: 1 };
  if (x < 8.6) return { key: "right", u: 1 - easeCos((x - 6.8) / 1.8) };
  if (x < 9.0) return { key: "wrong", u: 0 };
  if (x < 10.8) return { key: "wrong", u: INSERT_SHARE * easeCos((x - 9.0) / 1.8) };
  if (x < 11.4) return { key: "wrong", u: INSERT_SHARE };
  if (x < 12.7) return { key: "wrong", u: INSERT_SHARE + 0.22 * easeCos((x - 11.4) / 1.3) };
  if (x < 14.1) return { key: "wrong", u: (INSERT_SHARE + 0.22) * (1 - easeCos((x - 12.7) / 1.4)) };
  return { key: "right", u: 0 };
}

function updateSpareDock() {
  const other = activeKey === "right" ? "wrong" : "right";
  elSpare.innerHTML = PARTS.spareKey(other);
  elSpareDock?.setAttribute("data-key", other);
}

function render() {
  const sp = strokeParts(u);
  const boltRetract = Math.sin(theta) * BOLT_THROW;
  const info = describeState({
    insert: sp.insert,
    torque: sp.torque,
    pinBottoms: pins.map((p) => p.at),
    theta,
    keyId: activeKey,
  });

  const sig = `${activeKey}|${sp.xShoulder.toFixed(2)}|${theta.toFixed(4)}|${pins.map((p) => p.at.toFixed(2)).join(",")}`;
  if (sig !== lastRendered) {
    lastRendered = sig;
    elKeyIn.innerHTML = PARTS.keyInside(sp.xShoulder, theta, activeKey);
    elKeyOut.innerHTML = PARTS.keyOutside(sp.xShoulder, theta, activeKey);
    const barrel = PARTS.plugBarrelParts(theta);
    elPlugBack.innerHTML = barrel.back;
    elPlugUpper.innerHTML = barrel.upper;
    elPlugFace.innerHTML = PARTS.plugFace(theta);
    elCam.innerHTML = PARTS.rearCam(theta);
    elBolt.innerHTML = PARTS.boltAssembly(boltRetract);
    for (let i = 0; i < PIN_COUNT; i++) {
      elPins[i].innerHTML = PARTS.pinStack(i, pins[i].at, theta, info.aligned[i]);
    }
  }

  if (readout.textContent !== info.readout) readout.textContent = info.readout;
  if (info.phase !== lastPhase) {
    lastPhase = info.phase;
    stage.setAttribute("aria-valuenow", String(Math.round(u * 100)));
    stage.setAttribute("aria-valuetext", info.readout);
    if (statusEl && document.activeElement === stage) statusEl.textContent = info.readout;
  }
}

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;

  if (touring) {
    clock += dt;
    if (clock >= tourDelay) {
      tourClock += dt;
      const tState = tourAt(tourClock);
      if (tState.key !== activeKey) {
        if (u <= 0.03) {
          activeKey = tState.key;
          updateSpareDock();
        } else {
          targetU = 0;
        }
      }
      if (tState.key === activeKey) targetU = tState.u;
    }
  } else if (pendingKey && u <= 0.025) {
    activeKey = pendingKey;
    pendingKey = null;
    updateSpareDock();
  }

  // Smooth exponential follow on stroke u
  u = calm ? targetU : u + (targetU - u) * (1 - Math.exp(-dt / 0.14));
  if (Math.abs(targetU - u) < 0.001) u = targetU;

  // Compute mechanical targets at current u
  const tgt = lockTargets(u, activeKey);

  // Real springs on the 5 pin stacks riding the continuous key contour
  const stiff = 460;
  const drag = calm ? 2 * Math.sqrt(stiff) : 28;
  let pinsMoving = false;
  for (let i = 0; i < PIN_COUNT; i++) {
    const p = pins[i];
    const want = tgt.pinBottoms[i];
    if (calm) {
      p.at = want;
      p.rate = 0;
    } else {
      for (let s = 0; s < 4; s++) {
        p.rate += ((want - p.at) * stiff - p.rate * drag) * (dt / 4);
        p.at += p.rate * (dt / 4);
      }
      if (p.at < want) {
        // Key blade is rigid beneath pin tip
        p.at = want;
        if (p.rate < 0) p.rate = -p.rate * 0.15;
      }
      if (Math.abs(want - p.at) < 0.004 && Math.abs(p.rate) < 0.004) {
        p.at = want;
        p.rate = 0;
      } else {
        pinsMoving = true;
      }
    }
  }

  // Plug rotation follows mechanical target (can only turn when pins settled at shear)
  const settledAtShear = tgt.canTurn && pins.every((p, i) => Math.abs(p.at + KEY_PIN_LEN[i] - Z_SHEAR) < 0.45);
  const wantTheta = settledAtShear || tgt.bound ? tgt.theta : 0;
  theta = calm ? wantTheta : theta + (wantTheta - theta) * (1 - Math.exp(-dt / 0.11));
  if (Math.abs(wantTheta - theta) < 0.0005) theta = wantTheta;

  render();

  const settled = !touring && !pendingKey && u === targetU && theta === wantTheta && !pinsMoving;
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}

const run = () => {
  if (!frame && visible) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};

function scheduleTourResume() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!still.matches) {
      touring = true;
      clock = 0;
      tourDelay = 0;
      tourClock = 0;
      run();
    }
  }, 3600);
}

function steer(nextU) {
  touring = false;
  targetU = clamp(nextU, 0, 1);
  scheduleTourResume();
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    stage.setAttribute("aria-valuenow", String(Math.round(u * 100)));
    stage.setAttribute("aria-valuetext", readout.textContent);
    if (statusEl && document.activeElement === stage) statusEl.textContent = readout.textContent;
  }, 700);
  run();
}

function toggleKey() {
  touring = false;
  const next = activeKey === "right" ? "wrong" : "right";
  if (u <= 0.03 || still.matches) {
    activeKey = next;
    pendingKey = null;
    updateSpareDock();
    if (still.matches) {
      const tgt = lockTargets(u, activeKey);
      for (let i = 0; i < PIN_COUNT; i++) {
        pins[i].at = tgt.pinBottoms[i];
        pins[i].rate = 0;
      }
      theta = tgt.theta;
    }
    render();
  } else {
    pendingKey = next;
    targetU = 0;
  }
  scheduleTourResume();
  run();
}

new IntersectionObserver(
  (entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) run();
  },
  { rootMargin: "120px 0px" },
).observe(stage);

function pointerShare(event) {
  const box = svg.getBoundingClientRect();
  return clamp(((event.clientX - box.left) / box.width - 0.16) / 0.68, 0, 1);
}

stage.addEventListener("pointerdown", (event) => {
  if (event.target.closest?.('[data-part="spare-dock"]')) {
    event.preventDefault();
    toggleKey();
    return;
  }
  dragging = true;
  stage.setPointerCapture?.(event.pointerId);
  steer(pointerShare(event));
});

stage.addEventListener("pointermove", (event) => {
  if (!dragging && event.pointerType === "touch") return;
  if (!dragging && event.target.closest?.('[data-part="spare-dock"]')) return;
  steer(pointerShare(event));
});

stage.addEventListener("pointerup", () => {
  dragging = false;
});
stage.addEventListener("pointercancel", () => {
  dragging = false;
});

stage.addEventListener("focus", () => {
  if (statusEl) statusEl.textContent = readout.textContent;
});

stage.addEventListener("keydown", (event) => {
  const step = event.shiftKey ? 0.2 : 0.08;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    steer(targetU + step);
  } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    steer(targetU - step);
  } else if (event.key === "Home") {
    event.preventDefault();
    steer(0);
  } else if (event.key === "End") {
    event.preventDefault();
    steer(1);
  } else if (event.key === "Escape") {
    event.preventDefault();
    steer(0);
  } else if (event.key === "k" || event.key === "K" || event.key === " ") {
    event.preventDefault();
    toggleKey();
  }
});

updateSpareDock();
render();
