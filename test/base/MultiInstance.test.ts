import { test, expect, end } from '../util'
import { Engine3D } from '@orillusion/core';
import { EngineRegistry } from '../../src/util/EngineRegistry';
import { ComponentCollect } from '../../src/gfx/renderJob/collect/ComponentCollect';

await test('Engine3D — each instance is a distinct object', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    expect(engine1 === engine2).toEqual(false);
});

await test('Engine3D — each instance has independent sub-system instances', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    expect(engine1.componentCollect === engine2.componentCollect).toEqual(false);
    expect(engine1.shadowLightsCollect === engine2.shadowLightsCollect).toEqual(false);
    expect(engine1.rtResourceMap === engine2.rtResourceMap).toEqual(false);
    expect(engine1.setting === engine2.setting).toEqual(false);
});

await test('Engine3D — independent setting mutations', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    engine1.setting.render.hdrExposure = 9.9;
    expect(engine2.setting.render.hdrExposure === 9.9).toEqual(false);
});

await test('EngineRegistry — active routes to the last set instance', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    EngineRegistry.setActive(engine1);
    expect(EngineRegistry.active === engine1).toEqual(true);
    EngineRegistry.setActive(engine2);
    expect(EngineRegistry.active === engine2).toEqual(true);
});

await test('ComponentCollect — bindUpdate routes to view.engine.componentCollect', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    const mockView1 = { engine: engine1 } as any;
    const mockComponent = { object3D: {}, enable: true } as any;
    const mockCall = () => {};

    ComponentCollect.bindUpdate(mockView1, mockComponent, mockCall);

    expect(engine1.componentCollect.componentsUpdateList.has(mockView1)).toEqual(true);
    expect(engine2.componentCollect.componentsUpdateList.has(mockView1)).toEqual(false);
});

await test('ComponentCollect — bindUpdate falls back to default context when no engine', async () => {
    const engine = new Engine3D();
    const mockView = {} as any;
    const mockComponent = { object3D: {}, enable: true } as any;
    const mockCall = () => {};

    ComponentCollect.bindUpdate(mockView, mockComponent, mockCall);

    expect(engine.componentCollect.componentsUpdateList.has(mockView)).toEqual(false);
});

await test('per-instance rtResourceMap is isolated', async () => {
    const engine1 = new Engine3D();
    const engine2 = new Engine3D();
    engine1.rtResourceMap.rtTextureMap.set('unique-key', {} as any);
    expect(engine2.rtResourceMap.rtTextureMap.has('unique-key')).toEqual(false);
});

end();
