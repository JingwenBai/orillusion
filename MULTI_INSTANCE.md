# Multi-instance engine refactor

Goal: several independent engines (own canvas / GPUDevice / resources / settings / render loop) in one page.

## Approach: `EngineContext`
`src/EngineContext.ts` holds all per-engine state. Existing static APIs (`Engine3D.setting`, `Time`, `GPUContext`,
`webGPUContext`, ...) stay source-compatible: they are facades forwarding to `EngineContext.current`.
Stateful statics are moved into a small state class and read with `EngineContext.state(StateClass)`.

```ts
const a = await Engine3D.create({ canvasConfig: { canvas: canvasA } }); // becomes current
const b = await Engine3D.create({ canvasConfig: { canvas: canvasB } });
Engine3D.runIn(a, () => { /* build scene for A */ });
```
Rules: synchronous code runs under the current engine; after any `await` call `ctx.enter()` (or `EngineContext.run`).

## Done (phase 1)
- `EngineContext` + `Engine3D.create/current/makeCurrent/runIn/destroy`
- `Engine3D` state (setting, res, inputSystem, views, renderJobs, frame loop) per engine; render loop re-enters its context
- `webGPUContext` is a Proxy to the current engine's `Context3D`
- `Time`, `GPUContext`, `RTResourceMap`, `GlobalBindGroup`, `ShadowLightsCollect` per engine

## TODO (not yet instance-safe — multi-instance will misbehave until done)
1. `Matrix4` + `WasmMatrix` (shared wasm memory/pool, `Matrix4.useCount`, global model-matrix buffer) — biggest blocker
2. `ComponentCollect` (update/compute/graphic component lists) and `ShaderUtil` (module pool), `ShaderLib`, `PipelinePool`
3. `GBufferFrame`, `Texture` default textures, `TextureMipmap*`, `GlobalBindGroupLayout`, `ShaderReflectionInfo`
4. GPU-resource caches keyed statically: `GUIGeometry`, `GUIPickHelper`, IBL/cubemap creators, `IESProfiles`, `ColliderShape`
5. Event handlers (InputSystem, resize, async loaders) must enter their owning context before running user code
6. Packages (`packages/*`) static state, samples; add a two-canvas sample + tests
7. Perf: `webGPUContext` Proxy is on hot paths — cache `ctx.gpu` locally in render loops
