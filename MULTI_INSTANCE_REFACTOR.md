# 多实例引擎重构方案 (Multi-instance Engine Refactor)

> 状态:Phase 0(调研 + 方案)。尚未修改任何运行时代码。
> 基线:`tsc --noEmit -p tsconfig.build.json` 在 v0.8.4 上零错误。

## 1. 现状

引擎的"全局唯一"体现在三个层面:

| 层面 | 代表 | 规模 |
|---|---|---|
| 入口单例 | `Engine3D`(全部 static:`setting/res/inputSystem/views/renderJobs`、渲染循环、帧率) | `Engine3D.` 引用 ≈ 1429 处 |
| GPU 设备单例 | `webGPUContext`(`Context3D` 的模块级实例:adapter/device/canvas/size) | ≈ 326 处 |
| 全局静态注册表/缓存 | 见下表 | 几十个类 |

### 1.1 必须变为"每实例"的静态状态(阻塞多实例)

这些持有 `GPUDevice` 派生资源或场景/视图相关状态,跨实例共享会直接出错(WebGPU 资源不能跨 device 使用)。

- 设备/画布:`webGPUContext`、`Engine3D.{setting,res,inputSystem,views,renderJobs,_renderLoop...}`
- 着色器/管线:`ShaderLib`、`ShaderUtil.{renderShaderModulePool,renderShader}`、`PipelinePool.pipelineMap`、`ShaderReflection._shaderReflectionMap`、`GlobalBindGroupLayout._globalDataBindGroupLayout`
- 全局绑定组:`GlobalBindGroup.{_cameraBindGroups,_lightEntriesMap,_reflectionEntriesMap,modelMatrixBindGroup}`
- 渲染资源:`RTResourceMap.{rtTextureMap,rtViewQuad}`、`GBufferFrame.gBufferMap`、`WebGPUDescriptorCreator.rendererPassState`、`Texture._texs`
- 一次性 GPU 工具(静态缓存 pipeline/buffer):`TextureMipmapGenerator`、`TextureMipmapCompute`、`TextureCubeStdCreator`、`IBLEnvMapCreator`、`ErpImage2CubeMap`
- 每帧收集器:`ComponentCollect.*`(按 View3D 分组的 Map)、`EntityCollect`(单例)、`ShadowLightsCollect`、`GPUContext.*`(last*/drawCount 等帧状态)、`OcclusionSystem`、`GILighting.list`、`IESProfiles`
- 时间:`Time.{time,frame,delta}`
- 矩阵池(最深的耦合):`Matrix4.{buffer,useCount,wasmMatrixPtr,dynamicMatrixBytes,dynamicGlobalMatrixRef,wasm,allocCount...}` + `WasmMatrix`;所有 `Matrix4` 实例通过全局 WASM 共享内存分配。
- 其它:`Object3DUtil` 的共享几何/材质、`GUI*`(`GUIConfig`、`GUITexture._maxUid`、`GUIQuad.textPool`)、`ProfilerUtil`、`Reference._ins`、`Object3DTransformTools._instance`、`StorageUtil`、`EngineSetting`(`Engine3D.setting` 是全局可变对象)

### 1.2 可以保持 static(无需处理)

纯数学/常量/临时缓冲:`Vector3/Quaternion/Matrix4` 的 help/scratch 向量、`Ray._rayl`、`GeometryBase.crossA...`、`Octree._v1`、`KDTreeNode.Max*`、`CSM.Cascades`、WGSL 字符串常量(`*_shader.ts`、`GUIShader`)、`RTResourceConfig` 名称常量、`GBufferFrame` 的名称常量。
注意:scratch 变量在**单线程 JS** 下多实例共享是安全的,只要不跨 `await` 持有。

## 2. 设计

### 2.1 核心:`Engine3DInstance`(暂名 `EngineContext`)

```ts
class Engine3DInstance {
  setting: EngineSetting;           // 每实例独立(深拷贝默认值)
  context: Context3D;               // 取代 webGPUContext
  res: Res;  inputSystem: InputSystem;
  time: Time;                       // 取代静态 Time
  shaderLib: ShaderLib; shaderUtil: ShaderUtil; pipelinePool: PipelinePool;
  globalBindGroup: GlobalBindGroup; rtResourceMap: RTResourceMap; gbufferFrames: ...;
  componentCollect: ComponentCollect; entityCollect: EntityCollect; shadowCollect: ...;
  gpuContext: GPUContext;           // 帧状态
  matrixPool: MatrixPool;           // 取代 Matrix4 静态 WASM 池(见 §2.3)
  views: View3D[]; renderJobs: Map<View3D, RendererJob>;
  async init(desc); startRenderView(view); pause(); resume(); destroy();
}
```

### 2.2 向后兼容(关键,避免一次改 1400+ 处)

保留 `Engine3D` 作为**默认实例的外观(facade)**:`Engine3D.xxx` 转发到 `Engine3D.default`,`webGPUContext` 同理(getter 指向默认实例的 context)。
这样现有 samples、`packages/*`(physics/particle/graphic/...)、用户代码保持可运行,迁移可逐模块进行,每一步都能 `tsc` 通过。

新 API 示例:
```ts
const e1 = new Engine3DInstance(); await e1.init({ canvasConfig: { canvas: c1 } });
const e2 = new Engine3DInstance(); await e2.init({ canvasConfig: { canvas: c2 } });
```

### 2.3 难点:对象如何找到自己所属的实例

大量深层对象(Texture、Material、Geometry、Component)当前直接引用全局 `webGPUContext.device`。三种方案:

1. **构造时传入 instance**(最干净,但改动面巨大、破坏 API)。
2. **`Object3D` / `Scene3D` / `View3D` 持有 `engine` 引用,其余通过归属对象获取**(Component 通过 `this.object3D.engine`;资源类通过创建它的 `Res`/`engine` 获取)。
3. **"当前实例"上下文(`Engine3DInstance.current`)**:在 `init / 渲染帧 / 加载` 的同步区间内设置,静态 API 读取它。实现快、兼容性好,但对 `await` 之间的切换脆弱;**仅作为过渡层**。

**建议**:以 2 为目标、3 为过渡。Phase 1-2 用 3 打通"不改签名也能多实例",Phase 3 起逐步把热路径换成 2。

**矩阵池**(`Matrix4` 的 WASM 共享内存)是最大风险:每个实例需要独立的 `WasmMatrix` 内存 + `Matrix4` 需知道所属池。短期可行做法:所有实例共享一个 WASM 矩阵池(JS 单线程,分配即可),但 `GlobalBindGroup.modelMatrixBindGroup` 的 GPU 上传 buffer 按实例拆分,且需按实例分别上传其所用区间 → 需要给 `Object3D`/`Transform` 增加按实例的矩阵 index 范围。这一点需要专门设计评审。

## 3. 分阶段计划(每阶段 tsc 绿、samples 可跑)

- **Phase 0**(本文):盘点 + 方案。
- **Phase 1 — 抽出实例骨架**:新增 `Engine3DInstance`,把 `Engine3D` 的 static 成员原样搬入实例;`Engine3D` 变 facade。行为零变化。`Time`、`setting` 实例化。
- **Phase 2 — 设备与设备派生缓存实例化**:`Context3D`、`ShaderLib/ShaderUtil/PipelinePool/ShaderReflection/GlobalBindGroupLayout`、各静态 pipeline/buffer 工具类。(这是"两个 canvas 两个 device 能同时出画面"的最小闭环。)
- **Phase 3 — 帧/场景状态实例化**:`GlobalBindGroup`、`RTResourceMap/GBufferFrame`、`ComponentCollect/EntityCollect/ShadowLightsCollect/GPUContext/OcclusionSystem/GILighting/IES`、渲染循环(每实例独立 rAF 或共享调度器)。
- **Phase 4 — 矩阵池**:专项设计(见 §2.3)。
- **Phase 5 — packages 与 GUI/Profiler/工具类**:`packages/*`、`Object3DUtil`、`GUI*`、`ProfilerUtil` 等。
- **Phase 6 — 销毁与泄漏**:`instance.destroy()` 释放 device/事件/rAF;多实例回归测试(两 canvas 并行、先后销毁)。

## 4. 验证策略

- 每阶段:`npx tsc --noEmit -p tsconfig.build.json` 必须零错误。
- 现有 `test/ci`(electron + swiftshader WebGPU)作为单实例回归。
- 新增多实例用例:同页两个 canvas、各自加载不同场景、互不影响;销毁其一另一个继续渲染。
- 云端环境没有 GPU/WebGPU,运行时验证需要在本地或 CI 完成。

## 5. 待确认事项

1. 仓库中**不存在 `dev` 分支**(只有 `main`)。本次改动在 `claude/admiring-lamport-csrs7f` 上提交;如需合入/创建 `dev`,请确认。
2. 兼容策略(§2.2 facade)是否可接受,还是允许直接破坏 `Engine3D.xxx` 静态 API?
3. 矩阵池(§2.3)是否接受"共享 WASM 池 + 按实例 GPU 上传"的折中方案?
4. 是否多实例需要**共享同一个 GPUDevice**(省显存)还是**各自独立 device**(隔离更强,本方案默认)?
