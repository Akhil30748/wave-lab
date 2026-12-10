# wave-lab: interactive 2D wave simulator

**[Try it live →](https://akhil30748.github.io/wave-lab/)**

A real-time solution of the 2D wave equation that runs in the browser. Click to make ripples, draw
walls, and watch waves diffract through slits, focus through a lens and bounce around a closed box.

No build step and no dependencies: three small files of plain JavaScript.

## What you can do

- **Scenes**: open water, double slit, single slit, lens (a region with slower wave speed) and a
  closed reflecting box.
- **Tools**: drop ripples, draw walls, erase them.
- **Controls**: source wavelength, damping, pause, and a live step and energy readout.

## The numerical method

The simulator solves

```
u_tt + 2γ·u_t = c²·(u_xx + u_yy)
```

with the leapfrog finite-difference scheme, second-order accurate in space and time, on a
360 × 216 grid. Walls hold the surface at zero. An absorbing layer at the edges lets waves leave
the scene instead of reflecting. The scheme is stable while the Courant number `c·dt/dx` stays at
or below `1/√2`; the app runs at 0.5.

## Verification

The simulation core (`sim.js`) is separate from the interface and has its own tests:

| Check | What it proves | Result |
|---|---|---|
| Closed box, no damping, 3,000 steps | Discrete energy conservation | Relative drift below 1e-10 |
| Courant 0.70 against 0.72 | The CFL stability limit `1/√2` | Bounded below, blows up above |
| Centred pulse on a square grid | No directional bias | Symmetric to 1e-12 |
| Plane wave, 400 steps | Wave speed | Peak within 2 cells of the exact position |
| Full wall and wall with a slit | Obstacles | Nothing crosses a wall; a slit transmits |
| Uniform damping | Energy decay | Decreases at every step |
| Absorbing edges | Open boundaries | Under 2 % of the energy remains |
| Slow region | Variable wave speed | Arrival is delayed |

```bash
node test.js        # 10 tests, no packages to install
```

## Run it locally

Open `index.html` in a browser. That is all.

## Project layout

```
sim.js       simulation core (works in the browser and in Node)
app.js       scenes, tools and rendering
index.html   page and controls
test.js      verification tests
```

## Author

**Sai Akhil Boddepalli**: scientific computing engineer and software developer.
[Website](https://akhil30748.github.io/) · [LinkedIn](https://www.linkedin.com/in/sai-akhil-boddepalli-22594a27b/)

License: MIT
