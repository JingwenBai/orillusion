# 多实例引擎重构 (Multi-instance refactor)

分支: `dev`。策略: **渐进式、向后兼容**。旧的静态 API (`Engine3D.*`、`webGPUContext`) 保留为门面(facade),
转发到 `EngineContext.current`;每个引擎实例拥有一个 `EngineContext`。

## Phase 1 (已完成)
- `src/EngineContext.ts`: 单实例状态容器 (Context3D、setting、res、inputSystem、views、renderJobs、渲染循环状态)。
- `webGPUContext` 改为 Proxy,转发到当前实例的 `Context3D`。
- `Engine3D.setting/res/inputSystem/views/renderJobs/frameRate` 及渲染循环状态迁入 `EngineContext`。
- 渲染循环在每个 `await` 之后 `ctx.activate()`,避免多实例交错时串上下文。
- 用法: `const ctx = Engine3D.createContext(); ctx.activate(); await Engine3D.init(...)`。

## Phase 2 (待做,仍是全局单例,**多实例尚不可用**)
按优先级:
1. `WasmMatrix` / `Matrix4` 共享矩阵缓冲 (`Matrix4.useCount/allocCount`) —— 每实例独立 buffer。
2. `GlobalBindGroup`、`ShaderLib`、`ShaderUtil`、`RTResourceMap`、`GBufferFrame`、`ShadowLightsCollect`、`ComponentCollect`(需 Map<View3D>→实例级)。
3. `GPUContext`(lastPipeline/drawCount 等渲染状态缓存)、`Time`、`Interpolator`。
4. 缓存类静态: `TextureMipmapGenerator/Compute`、`IBLEnvMapCreator`、`ErpImage2CubeMap`、`MorePassParser`、`GUI*`、`Object3DUtil`、`Octree`/`KDTree`。
5. GPU 资源(buffer/texture/pipeline)绑定 device,跨实例不可共用,需检查所有 `static` 缓存的 key。
6. 去掉 `webGPUContext` Proxy 热路径开销: 改为对象持有 `ctx` 引用。
统计: `grep -rn "static " src` 约 988 处, `webGPUContext` 引用 243 处。
