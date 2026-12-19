# Multi-instance refactor

Goal: run several engines on one page. Strategy: move static state into `EngineContext`
(`src/core/EngineContext.ts`); the legacy static API resolves to `EngineContext.current`.

## Done (phase 1)
- `EngineContext`: per-instance gpu (`Context3D`), clock, setting, res, inputSystem, views, renderJobs, frame loop.
- `Engine3D.*`, `webGPUContext` (Proxy) and `Time.*` now delegate to the current context.
- `Engine3D.createContext()`, `ctx.run(fn)`, `ctx.activate()`; the render loop re-activates its context after each `await`.

## TODO (still process-global, ordered by priority)
1. Registries: `ComponentCollect`, `ShadowLightsCollect`, `GlobalBindGroup`, `RTResourceMap`, `GBufferFrame`, `ShaderLib`, `ShaderUtil`, `GPUContext`, `UniformGPUBuffer` caches.
2. `Matrix4` / `WasmMatrix` shared wasm memory (`Matrix4.useCount`, `allocCount`) – needs per-instance wasm buffer.
3. Singleton exports: `zSorterUtil`, `fonts`, `outlinePostManager`, `outlinePostData`, `irradianceDataReader`, GUI statics (`GUIPickHelper`, `GUIConfig`), `Texture` default/static caches, `Object3DUtil`.
4. `packages/*` that read `Engine3D.*` statics.
5. Real multi-canvas test (no WebGPU in CI sandbox here; only typecheck + context-isolation smoke test were run).
