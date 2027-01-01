# 多实例引擎重构方案(阶段 0:现状盘点 + 设计)

基线:v0.8.4,`tsc -p tsconfig.build.json --noEmit` 通过。本阶段不改运行时代码。

## 1. 单实例的根源(按迁移难度排序)

| 全局状态 | 位置 | 引用量 | 说明 |
|---|---|---|---|
| `webGPUContext` (Context3D 单例) | `gfx/graphics/webGpu/Context3D.ts` | 243 行 / 65 文件 | device、canvas、presentationSize,几乎所有 GPU 资源创建都依赖 |
| `Engine3D` 全部 static | `Engine3D.ts` | `Engine3D.setting` 224 / `.res` 76 / `.inputSystem` 95 | setting、res、inputSystem、views、renderJobs、帧循环、frameRate |
| `GlobalBindGroup` | `gfx/graphics/webGpu/core/bindGroups` | 41 行 / 25 文件 | 全局 bind group,绑定在具体 device 上 |
| `ShaderLib` / `ShaderUtil` | `assets/shader` | 76 行 / 13 文件 | shader 缓存含 GPUShaderModule,与 device 绑定 |
| `ComponentCollect` / `ShadowLightsCollect` | `gfx/renderJob/collect` | 27 / 12 行 | 组件更新列表、阴影灯,全局共享会串场景 |
| `RTResourceMap` / `GBufferFrame` | `gfx/renderJob/frame` | 14 / 34 行 | RT 缓存,与 device 绑定 |
| `Time` | `util/Time.ts` | 30 行 | time/delta/frame 为 static |
| `Matrix4` + `WasmMatrix` | `math/Matrix4.ts` | — | 共享 wasm 内存池(`Matrix4.allocCount/useCount`),全局唯一,是最大的隐藏阻塞点 |
| 其余 static 可变字段 | 约 440 处 `static x =` | 多为常量/纯数学缓存 | 需逐个甄别:常量保留,持有 GPU 资源或场景状态的迁移 |

## 2. 目标设计

引入 `Engine3DInstance`(暂名 `EngineContext`),持有上面所有"有状态"的对象:
`context3D`、`setting`、`res`、`inputSystem`、`time`、`views`、`renderJobs`、`globalBindGroup`、`shaderLib`、`componentCollect`、`shadowLightsCollect`、`rtResourceMap`、`matrixPool`。

- `new Engine3DInstance().init(descriptor)` 可创建任意多个;`Engine3D` 保留为**默认实例的静态门面**(`Engine3D.init` 等价于创建默认实例),保证现有 samples / 外部代码向后兼容。
- 依赖获取:View3D / Scene3D / Object3D / Component / RenderJob 在创建时持有 `engine` 引用(从 View3D 向下传递),取代 `Engine3D.xxx` / `webGPUContext`。
- 不采用"全局 currentEngine 切换":`updateFrame` 含多处 `await`,两个实例帧循环会交错,全局当前实例会串;必须显式传参。

## 3. 分阶段计划(每阶段独立可编译、可回滚)

1. **Time / frameRate / 帧循环**(低风险):`Time` 改为实例属性,静态 `Time` 代理默认实例。
2. **Setting、Res、InputSystem**:移入实例,`Engine3D.setting/res/inputSystem` 变为默认实例的 getter。
3. **Context3D**:`webGPUContext` 改为默认实例 context 的引用;新增各类构造参数 `engine`;逐文件替换(65 文件),先做 GPU 资源类(Texture/Buffer/Pipeline)。
4. **GlobalBindGroup、ShaderLib、RTResourceMap、GBufferFrame**:随 device 迁移进实例。
5. **ComponentCollect、ShadowLightsCollect**:按实例隔离,Component 注册时取所属 scene 的 engine。
6. **Matrix4 / WasmMatrix**:每实例独立 wasm 内存池,或 JS 回退;这是性能敏感点,需单独评估(建议先确认是否允许多实例共享同一个池——同一线程且帧内串行时可共享,需保证各实例 `useCount` 不互相覆盖)。
7. **验证**:同页两个 canvas 各跑不同场景的 sample;`test:ci` 回归。

## 4. 需要你确认的决策

1. **分支**:仓库中不存在 `dev` 分支(只有 `main` 与本会话分支 `claude/admiring-lamport-baia26`)。目前改动提交在会话分支;如需 `dev`,请创建后告知,我再迁移。
2. **API 兼容**:是否接受"静态门面 + 默认实例"的兼容策略(推荐),还是允许破坏性改动?
3. **同一 GPUDevice 还是每实例独立 device**:独立 device 更干净但资源不能跨实例共享;共享 device 可省显存但 ShaderLib/BindGroup 要分层。
4. **Matrix4 wasm 池**策略(见阶段 6)。
