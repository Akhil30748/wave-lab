// Browser front end for wave-lab: scenes, tools and rendering.
(function () {
  "use strict";
  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d");
  const NX = canvas.width, NY = canvas.height;
  const sim = new WaveSim(NX, NY, { courant: 0.5 });
  const image = ctx.createImageData(NX, NY);
  const SUBSTEPS = 3;

  const state = { tool: "ripple", preset: "open", paused: false, source: null, wavelength: 12 };

  // ---------- scenes ----------
  function wallColumn(x0, gaps) {
    for (let y = 0; y < NY; y++) {
      if (gaps.some(([a, b]) => y >= a && y <= b)) continue;
      for (let x = x0; x < x0 + 4; x++) sim.wall[sim.index(x, y)] = 1;
    }
  }

  const presets = {
    open() {
      sim.setAbsorbingEdges(20);
      state.source = null;
      sim.addPulse(NX * 0.35, NY * 0.5, 1.2, 5);
      sim.addPulse(NX * 0.65, NY * 0.4, 1.2, 5);
    },
    double() {
      sim.setAbsorbingEdges(20);
      const mid = NY / 2;
      wallColumn(110, [[mid - 26, mid - 18], [mid + 18, mid + 26]]);
      state.source = "plane";
    },
    single() {
      sim.setAbsorbingEdges(20);
      const mid = NY / 2;
      wallColumn(110, [[mid - 6, mid + 6]]);
      state.source = "plane";
    },
    lens() {
      sim.setAbsorbingEdges(20);
      // A convex region where waves travel at 60 % speed focuses a plane wave.
      const cx = 140, cy = NY / 2, r = 120, half = 62;
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++) {
          const inLeft = (x - (cx + r - 26)) ** 2 + (y - cy) ** 2 < r * r;
          const inRight = (x - (cx - r + 26)) ** 2 + (y - cy) ** 2 < r * r;
          if (inLeft && inRight && Math.abs(y - cy) < half) sim.speed[sim.index(x, y)] = 0.6;
        }
      }
      state.source = "plane";
    },
    box() {
      sim.setAbsorbingEdges(0);
      state.source = null;
      sim.addPulse(NX * 0.3, NY * 0.4, 1.5, 6);
    },
  };

  function loadPreset(name) {
    state.preset = name;
    sim.reset();
    sim.clearObstacles();
    presets[name]();
    setPressed("presets", "preset", name);
  }

  // ---------- source ----------
  function drive() {
    if (state.source !== "plane") return;
    const omega = (2 * Math.PI * sim.courant) / state.wavelength;
    const ramp = Math.min(1, sim.steps / 120);
    const value = 0.6 * ramp * Math.sin(omega * sim.steps);
    for (let y = 24; y < NY - 24; y++) sim.u[sim.index(26, y)] = value;
  }

  // ---------- rendering ----------
  const BG = [6, 10, 19], POS = [45, 212, 191], NEG = [139, 123, 255];
  function draw() {
    const data = image.data, u = sim.u;
    for (let i = 0, p = 0; i < u.length; i++, p += 4) {
      if (sim.wall[i]) {
        data[p] = 120; data[p + 1] = 132; data[p + 2] = 156; data[p + 3] = 255;
        continue;
      }
      const v = Math.max(-1, Math.min(1, u[i] * 2.4));
      const c = v >= 0 ? POS : NEG, a = Math.abs(v);
      const lift = sim.speed[i] < 1 ? 16 : 0; // show slow regions faintly
      data[p] = BG[0] + lift + (c[0] - BG[0]) * a;
      data[p + 1] = BG[1] + lift + (c[1] - BG[1]) * a;
      data[p + 2] = BG[2] + lift * 1.6 + (c[2] - BG[2]) * a;
      data[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }

  // ---------- pointer tools ----------
  let down = false, last = null;
  function gridPoint(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * NX, ((e.clientY - r.top) / r.height) * NY];
  }
  function paint(x, y, value) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = Math.round(x + dx), py = Math.round(y + dy);
        if (px < 1 || py < 1 || px >= NX - 1 || py >= NY - 1) continue;
        const i = sim.index(px, py);
        sim.wall[i] = value;
        if (value) { sim.u[i] = 0; sim.prev[i] = 0; } else sim.speed[i] = 1;
      }
    }
  }
  function apply(e) {
    const [x, y] = gridPoint(e);
    if (state.tool === "ripple") {
      sim.addPulse(x, y, 0.5, 3.5);
    } else {
      const value = state.tool === "wall" ? 1 : 0;
      const [lx, ly] = last || [x, y];
      const n = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly)));
      for (let k = 0; k <= n; k++) paint(lx + ((x - lx) * k) / n, ly + ((y - ly) * k) / n, value);
    }
    last = [x, y];
  }
  canvas.addEventListener("pointerdown", (e) => { down = true; last = null; canvas.setPointerCapture(e.pointerId); apply(e); });
  canvas.addEventListener("pointermove", (e) => { if (down) apply(e); });
  canvas.addEventListener("pointerup", () => { down = false; });
  canvas.addEventListener("pointercancel", () => { down = false; });

  // ---------- controls ----------
  function setPressed(groupId, key, value) {
    document.querySelectorAll(`#${groupId} button`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[key] === value)));
  }
  document.getElementById("presets").addEventListener("click", (e) => { if (e.target.dataset.preset) loadPreset(e.target.dataset.preset); });
  document.getElementById("tools").addEventListener("click", (e) => {
    if (!e.target.dataset.tool) return;
    state.tool = e.target.dataset.tool;
    setPressed("tools", "tool", state.tool);
  });
  const pauseBtn = document.getElementById("pause");
  pauseBtn.addEventListener("click", () => { state.paused = !state.paused; pauseBtn.textContent = state.paused ? "Resume" : "Pause"; });
  document.getElementById("calm").addEventListener("click", () => sim.reset());

  const freq = document.getElementById("freq"), damp = document.getElementById("damp");
  function readSliders() {
    state.wavelength = 36 - Number(freq.value); // higher frequency = shorter wavelength
    sim.damping = Number(damp.value) * 0.0005;
    document.getElementById("freqv").textContent = `wavelength ${state.wavelength} cells`;
    document.getElementById("dampv").textContent = damp.value === "0" ? "off" : damp.value;
  }
  freq.addEventListener("input", readSliders);
  damp.addEventListener("input", readSliders);

  // ---------- main loop ----------
  const stepsEl = document.getElementById("steps"), energyEl = document.getElementById("energy");
  let frame = 0;
  function tick() {
    if (!state.paused) {
      for (let s = 0; s < SUBSTEPS; s++) { drive(); sim.step(); }
    }
    draw();
    if (frame++ % 15 === 0) {
      stepsEl.textContent = sim.steps;
      energyEl.textContent = sim.energy().toFixed(2);
    }
    requestAnimationFrame(tick);
  }

  readSliders();
  loadPreset("open");
  tick();
  window.waveLab = { sim, state, loadPreset }; // handy for the console
})();
