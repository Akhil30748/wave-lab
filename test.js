// Verification tests for the simulation core. Run with:  node test.js
const assert = require("node:assert");
const { WaveSim } = require("./sim.js");

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("energy is conserved in a closed box without damping", () => {
  const sim = new WaveSim(80, 60, { courant: 0.6 });
  sim.addPulse(30, 25, 1, 4);
  sim.step();
  const e0 = sim.energy();
  let worst = 0;
  for (let n = 0; n < 3000; n++) {
    sim.step();
    worst = Math.max(worst, Math.abs(sim.energy() - e0) / e0);
  }
  assert.ok(e0 > 0);
  assert.ok(worst < 1e-10, `relative energy drift ${worst}`);
});

test("stable just below the CFL limit 1/sqrt(2), unstable just above", () => {
  const run = (courant) => {
    const sim = new WaveSim(60, 60, { courant });
    sim.addPulse(30, 30, 1, 1.2);
    for (let n = 0; n < 4000; n++) sim.step();
    return sim.maxAbs();
  };
  assert.ok(run(0.7) < 5, "courant 0.70 should stay bounded");
  assert.ok(!(run(0.72) < 1e6), "courant 0.72 should blow up");
});

test("a centred pulse keeps the four-fold symmetry of the grid", () => {
  const n = 61;
  const sim = new WaveSim(n, n, { courant: 0.5 });
  sim.addPulse(30, 30, 1, 3);
  for (let k = 0; k < 400; k++) sim.step();
  let worst = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const a = sim.u[sim.index(x, y)];
      worst = Math.max(
        worst,
        Math.abs(a - sim.u[sim.index(n - 1 - x, y)]),
        Math.abs(a - sim.u[sim.index(x, n - 1 - y)]),
        Math.abs(a - sim.u[sim.index(y, x)])
      );
    }
  }
  assert.ok(worst < 1e-12, `asymmetry ${worst}`);
});

test("a plane wave travels at the Courant number in cells per step", () => {
  const nx = 400, ny = 240, courant = 0.5, start = 60, steps = 400;
  const sim = new WaveSim(nx, ny, { courant });
  // Right-moving pulse: prev is the same shape shifted back by one step of travel.
  const shape = (x) => Math.exp(-((x - start) ** 2) / 36);
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      sim.u[sim.index(x, y)] = shape(x);
      sim.prev[sim.index(x, y)] = shape(x + courant);
    }
  }
  for (let n = 0; n < steps; n++) sim.step();
  const row = ny / 2;
  let peak = 0, at = 0;
  for (let x = 0; x < nx; x++) {
    const v = sim.u[sim.index(x, row)];
    if (v > peak) { peak = v; at = x; }
  }
  assert.ok(Math.abs(at - (start + courant * steps)) <= 2, `peak at ${at}`);
  assert.ok(peak > 0.9, `peak height ${peak}`);
});

test("walls stay at zero and block the wave", () => {
  const sim = new WaveSim(120, 60, { courant: 0.5 });
  for (let y = 0; y < 60; y++) for (let x = 58; x <= 61; x++) sim.wall[sim.index(x, y)] = 1;
  sim.addPulse(25, 30, 1, 3);
  for (let n = 0; n < 1500; n++) sim.step();
  let wallMax = 0, farSide = 0, nearSide = 0;
  for (let y = 0; y < 60; y++) {
    for (let x = 0; x < 120; x++) {
      const v = Math.abs(sim.u[sim.index(x, y)]);
      if (sim.wall[sim.index(x, y)]) wallMax = Math.max(wallMax, v);
      else if (x > 61) farSide = Math.max(farSide, v);
      else nearSide = Math.max(nearSide, v);
    }
  }
  assert.strictEqual(wallMax, 0);
  assert.strictEqual(farSide, 0);
  assert.ok(nearSide > 0.01);
});

test("a slit lets the wave through", () => {
  const sim = new WaveSim(120, 60, { courant: 0.5 });
  for (let y = 0; y < 60; y++) {
    if (y >= 27 && y <= 33) continue;
    for (let x = 58; x <= 61; x++) sim.wall[sim.index(x, y)] = 1;
  }
  sim.addPulse(25, 30, 1, 3);
  let farSide = 0;
  for (let n = 0; n < 300; n++) {
    sim.step();
    farSide = Math.max(farSide, Math.abs(sim.u[sim.index(90, 30)]));
  }
  assert.ok(farSide > 1e-3, `transmitted amplitude ${farSide}`);
});

test("damping removes energy at every step", () => {
  const sim = new WaveSim(60, 60, { courant: 0.5, damping: 0.01 });
  sim.addPulse(30, 30, 1, 3);
  sim.step();
  let last = sim.energy();
  const first = last;
  for (let n = 0; n < 500; n++) {
    sim.step();
    const e = sim.energy();
    assert.ok(e <= last * (1 + 1e-12), "energy increased");
    last = e;
  }
  assert.ok(last < 0.01 * first);
});

test("absorbing edges let a pulse leave with little reflection", () => {
  const sim = new WaveSim(160, 160, { courant: 0.5 });
  sim.setAbsorbingEdges(24);
  sim.addPulse(80, 80, 1, 4);
  sim.step();
  const e0 = sim.energy();
  for (let n = 0; n < 900; n++) sim.step();
  assert.ok(sim.energy() < 0.02 * e0, `remaining fraction ${sim.energy() / e0}`);
});

test("a slow region delays the wave", () => {
  const arrival = (slow) => {
    const sim = new WaveSim(200, 40, { courant: 0.5 });
    if (slow) for (let y = 0; y < 40; y++) for (let x = 60; x < 120; x++) sim.speed[sim.index(x, y)] = 0.5;
    sim.addPulse(30, 20, 1, 3);
    for (let n = 1; n < 2000; n++) {
      sim.step();
      if (Math.abs(sim.u[sim.index(160, 20)]) > 0.01) return n;
    }
    return Infinity;
  };
  const fast = arrival(false), delayed = arrival(true);
  assert.ok(delayed > fast + 80, `fast ${fast}, delayed ${delayed}`);
});

test("invalid grid sizes are rejected", () => {
  assert.throws(() => new WaveSim(2, 10));
  assert.throws(() => new WaveSim(10.5, 10));
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}\n      ${err.message}`);
  }
}
console.log(`\n${tests.length - failed} of ${tests.length} tests passed`);
process.exit(failed ? 1 : 0);
