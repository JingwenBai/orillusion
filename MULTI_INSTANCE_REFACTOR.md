# 多实例引擎重构方案(Multi-instance Engine Refactor)

状态:方案阶段(尚未改动源码)。基线:`v0.8.4`,`tsc --noEmit -p tsconfig.build.json` 为 0 错误,以此作为每个阶段的验收门槛。

## 1. 现状:单实例的根源

全局单例并非散落各处,而是集中在少数几类对象上,其余约 480 处 `static` 多数是不可变常量(`Color`、`Matrix4`、`Vector*`、事件名常量等),**不需要改**。

### A. 真正的全局可变状态(必须实例化)

| 位置 | 状态 | 引用规模 |
|---|---|---|
| `Engine3D` (src/Engine3D.ts) | `res`、`inputSystem`、`views`、`setting`、帧率/渲染循环/rAF id、`renderJobs` | `Engine3D.setting` 233 处、`inputSystem` 107、`res` 76 |
| `webGPUContext`(`Context3D.ts` 末尾 `export let`) | `device`、`canvas`、`presentationSize`、`canvasConfig`… | `.device` 95 处、`.presentationSize` 37、`.canvas` 19,共约 65 个文件 |
| `GPUContext` | 上一次绑定的 geometry/pipeline/shader、各类计数、`LastCommand` | 全静态 |
| `ComponentCollect` | 各类 update 列表、`waitStartComponent` | 全静态(已按 View3D 分 Map) |
| `ShadowLightsCollect`、`GlobalBindGroup`、`RTResourceMap`、`GBufferFrame.gBufferMap`、`ShaderUtil`(shader module 池)、`ShaderLib`、`EntityCollect._instance`、`Time` | 缓存 / 池,且持有 `GPUDevice` 相关资源 | 全静态 |
| 模块级单例 | `zSorterUtil`、`fonts`、`outlinePostManager`、`outlinePostData`、`irradianceDataReader`、`LoaderManager`、`Object3DTransformTools`、`Reference` | `export let x = new X()` / `getInstance()` |

关键点:**凡是持有 `GPUDevice` 派生资源(shader module、pipeline、bind group、texture)的缓存,都必须随引擎实例隔离**,因为 GPU 资源不能跨 device 使用。

### B. 子包依赖
`packages/*` 中约 2 个文件直接用 `webGPUContext`,另有 `Engine3D.inputSystem`(11)、`Engine3D.views`(5)、`Engine3D.res`(5)。子包需要同步迁移。

## 2. 目标设计

引入 `EngineContext`(暂名,可改为 `Engine3DInstance`),一个实例持有上表 A 类的全部状态:

```
class EngineContext {
  gpu: Context3D            // 取代全局 webGPUContext
  setting: EngineSetting
  res: Res
  inputSystem: InputSystem
  time: Time
  renderState: GPUContext   // 取代静态 GPUContext
  collect: { component, shadowLights, entity }
  caches: { bindGroups, rtResources, gbuffers, shaderUtil, shaderLib }
  views: View3D[]; renderJobs; loop(frameRate, rAF)
  async init(canvasConfig): Promise<this>
  destroy()
}
```

对象如何找到自己的 context(从易到难):

1. **显式持有**:`View3D` / `Scene3D` / `Object3D` 创建时记录 `engine`(`View3D` 构造时传入,`Scene3D` 由 view 注入,`Object3D` 在进入 scene 时通过 `scene.engine` 获得)。
2. **传参**:渲染管线(`RendererJob`、各 `PassRenderer`)已持有 `View3D`,从 `view.engine` 取。
3. **无法追溯的叶子对象**(`Texture`、`Material`、`GeometryBase` 在加入 scene 前就要创建 GPU 资源):构造时接受可选 `engine` 参数,缺省取 **`EngineContext.current`**(默认实例)。

### 向后兼容
保留 `Engine3D` 静态 API 作为**外观(facade)**,转发到默认实例:`Engine3D.setting` → `EngineContext.default.setting`,`Engine3D.init()` 创建并注册默认实例。这样现有示例、`packages/*`、用户代码不必一次性改完;多实例用户使用 `new Engine3D()` / `await engine.init()`。

## 3. 分阶段计划(每阶段独立可合并,tsc 0 错误)

1. **P0 基础设施**:新增 `EngineContext`(只含 `setting`/`res`/`inputSystem`/`views`/`gpu`),`Engine3D` 静态成员改为 getter 转发到默认实例。零行为变化。
2. **P1 `webGPUContext`**:把 `webGPUContext` 改为转发到当前实例的代理;逐文件把 `webGPUContext.device` 改为 `engine.gpu.device`(约 65 个文件,可机械替换)。
3. **P2 缓存类静态变量实例化**:`ShaderUtil`、`ShaderLib`、`GlobalBindGroup`、`RTResourceMap`、`GBufferFrame`、`GPUContext`、`ShadowLightsCollect`、`ComponentCollect`、`EntityCollect`。每个类改为普通类,挂到 `EngineContext`;静态方法保留为转发。
4. **P3 渲染循环**:`Engine3D.startRender/_renderLoop/frameRate/rAF` 移入实例,`Time` 实例化。
5. **P4 模块级单例**:`fonts`、`outline*`、`irradianceDataReader`、`LoaderManager` 等。
6. **P5 子包与示例**:`packages/*` 迁移;新增多实例示例(同页两个 canvas)与 CI 用例。
7. **P6 清理**:标记静态 API 为 `@deprecated`,更新文档与 CHANGELOG。

## 4. 风险
- 叶子对象(Texture/Material/Geometry)构造期无上下文 → 依赖 `current` 默认实例,多实例时需要显式传 `engine`,需在 API 文档里说明。
- 装饰器注册(`@RegisterShader` 等)、材质/Shader 注册表是**类级、与 device 无关**的元数据,应保持全局;只有编译产物(shader module)进实例缓存。
- `Engine3D.setting` 引用最多(233 处),建议 P0 先用 getter 转发,避免大范围改动。

## 5. 环境说明(本次运行发现)
- 仓库当前**没有 `dev` 分支**,本次会话被限定在 `claude/admiring-lamport-01h8rs` 分支上开发/推送,因此方案提交在该分支。如需切到 `dev`,请先创建该分支或授权推送。
- 安装依赖需 `pnpm@8 install --ignore-scripts`(electron postinstall 在沙箱网络下失败;lockfile 与 pnpm 9 不兼容)。
