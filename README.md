# Ainaion

A small self-made WebGPU engine and a contemplative dune walk. No three.js, no Babylon.

## Layout

```
src/engine/world    pure height(p, seed) noise, footprint shape, sun path, and their WGSL twin
src/engine/anim     procedural walk cycle (pure pose math)
src/engine/physics  walker on the CPU twin of the terrain, footprints, simulation
src/engine/gpu      the only code that touches WebGPU: compute bake, terrain + figure passes
src/engine/clock    fixed 60 Hz step loop (the only place time is read)
src/engine/rng      seeded RNG (the only randomness)
src/app             input, follow camera, page shell
tests               node:test property tests
verify              in-browser checks (CPU vs GPU height agreement)
lint                local ESLint rules
```

## Guardrails (deterministic, not prose)

- `ainaion/no-comments`: comments are banned; fix the root cause instead.
- `no-restricted-properties`: no `Math.random`, `Date.now`, `performance.now` outside clock/rng; no `navigator.gpu` outside `engine/gpu`.
- `no-restricted-globals`: no `setTimeout` / `setInterval`.
- `no-restricted-imports`: folder boundaries above (world imports nothing; physics never imports gpu; gpu never imports physics or app).
- GPU struct layout generated from one TypeScript schema (`gpu/struct-layout.ts`).
- Terrain constants live once in `world/terrain-params.ts` and are injected into WGSL.

## Commands

```
npm install
npm run check        # typecheck, lint, tests, build, CPU vs GPU height agreement
npm run shot -- out.png 40   # deterministic frame after 40 s of walking, rendered headless
```

`dist/index.html` is the single-file page.
