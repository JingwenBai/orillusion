# Multi-instance engine refactor

Goal: allow several independent engines in one page. Work happens on branch `dev`.

## Phase 1 (done): engine facade / instance split
- `src/Engine3DInstance.ts`: all former `Engine3D` static state (setting, res, inputSystem, views,
  renderJobs, frame loop, rAF id, callbacks) is now per-instance.
- `src/Engine3D.ts`: static API kept 100% source compatible; delegates to `Engine3D.current`.

## Remaining process-wide singletons (to scope per instance, in suggested order)
1. `webGPUContext` (`gfx/graphics/webGpu/Context3D.ts`, ~240 refs): device/canvas/adapter. Needs to become
   `instance.context`; WebGPU resources can't be shared across devices.
2. `GlobalBindGroup`, `ShaderLib`, `ShaderUtil`, `PipelinePool`, `RTResourceMap`, `GBufferFrame`,
   `ShadowLightsCollect`, `GPUContext`: GPU-resource caches tied to a device.
3. `ComponentCollect` (update/lateUpdate lists), `Time`, `Interpolator`: loop state.
4. `Matrix4` / `WasmMatrix` shared wasm buffer and `Matrix4.useCount`: one global transform buffer.
5. Misc caches in `TextureMipmap*`, `IBLEnvMapCreator`, `ErpImage2CubeMap`, `ClusterConfig`, `IESProfiles`, `Object3DUtil`.
   (Pure constants such as `Color.*` / `Vector3.*` statics can stay static.)

Suggested approach per singleton: add an instance-owned object, keep the static accessor reading
`Engine3D.current`, then migrate call sites to receive the instance via `View3D`/`Scene3D`/`Object3D`.
