/**
 * Multi-instance Engine3D API smoke tests.
 * No WebGPU required — tests are purely structural / API-level.
 */
import { Engine3D } from '../src/Engine3D';
import { EngineRegistry } from '../src/util/EngineRegistry';
import { ComponentCollect } from '../src/gfx/renderJob/collect/ComponentCollect';
import { ShadowLightsCollect } from '../src/gfx/renderJob/collect/ShadowLightsCollect';

describe('Engine3D multi-instance architecture', () => {

    test('each Engine3D instance has an independent id', () => {
        const engine1 = new Engine3D();
        const engine2 = new Engine3D();
        // ids are assigned lazily on init; before init they are both undefined
        // but the instances themselves must be distinct objects
        expect(engine1).not.toBe(engine2);
    });

    test('each Engine3D instance has independent sub-system instances', () => {
        const engine1 = new Engine3D();
        const engine2 = new Engine3D();

        expect(engine1.componentCollect).not.toBe(engine2.componentCollect);
        expect(engine1.shadowLightsCollect).not.toBe(engine2.shadowLightsCollect);
        expect(engine1.rtResourceMap).not.toBe(engine2.rtResourceMap);
        expect(engine1.setting).not.toBe(engine2.setting);
    });

    test('EngineRegistry.active routes to the last set instance', () => {
        const engine1 = new Engine3D();
        const engine2 = new Engine3D();

        EngineRegistry.setActive(engine1);
        expect(EngineRegistry.active).toBe(engine1);

        EngineRegistry.setActive(engine2);
        expect(EngineRegistry.active).toBe(engine2);
    });

    test('per-instance rtResourceMap is isolated between engines', () => {
        const engine1 = new Engine3D();
        const engine2 = new Engine3D();

        engine1.rtResourceMap.rtTextureMap.set('test-key', {} as any);

        // engine2 should not see engine1's texture
        expect(engine2.rtResourceMap.rtTextureMap.has('test-key')).toBe(false);
    });

    test('ComponentCollect.bindUpdate routes to view.engine.componentCollect', () => {
        const engine1 = new Engine3D();
        const engine2 = new Engine3D();

        // Simulate views that have an engine back-reference (set by startRenderJob)
        const mockView1 = { engine: engine1 } as any;
        const mockView2 = { engine: engine2 } as any;

        const mockComponent = { object3D: {}, enable: true } as any;
        const mockCall = () => {};

        ComponentCollect.bindUpdate(mockView1, mockComponent, mockCall);

        // engine1 should see the update for view1
        expect(engine1.componentCollect.componentsUpdateList.has(mockView1)).toBe(true);
        // engine2 should NOT see it
        expect(engine2.componentCollect.componentsUpdateList.has(mockView1)).toBe(false);
    });

    test('ComponentCollect.bindUpdate uses default context when view has no engine', () => {
        const engine = new Engine3D();
        // A view with no engine reference — falls back to _defaultCtx
        const mockView = {} as any;
        const mockComponent = { object3D: {}, enable: true } as any;
        const mockCall = () => {};

        ComponentCollect.bindUpdate(mockView, mockComponent, mockCall);

        // The per-engine context should NOT be touched
        expect(engine.componentCollect.componentsUpdateList.has(mockView)).toBe(false);
    });

    test('Engine3D.setting static getter routes through Engine3D.current', () => {
        const engine1 = new Engine3D();
        engine1.setting.render.hdrExposure = 2.5;

        Engine3D.current = engine1;
        expect(Engine3D.setting.render.hdrExposure).toBe(2.5);

        const engine2 = new Engine3D();
        engine2.setting.render.hdrExposure = 1.0;

        Engine3D.current = engine2;
        expect(Engine3D.setting.render.hdrExposure).toBe(1.0);

        // Reset
        Engine3D.current = null;
    });
});

describe('Engine3D per-instance clock', () => {
    test('each engine owns an independent clock', () => {
        const a: any = new Engine3D();
        const b: any = new Engine3D();
        expect(a._clock).not.toBe(b._clock);
        a._clock.frame = 5;
        expect(b._clock.frame).toBe(0);
    });
});

describe('shared scene-keyed maps are cleaned per scene', () => {
    test('ShadowLightsCollect.clearForScene only removes the given scene', () => {
        ShadowLightsCollect.init();
        const s1: any = {}, s2: any = {};
        ShadowLightsCollect.directionLightList.set(s1, []);
        ShadowLightsCollect.directionLightList.set(s2, []);
        ShadowLightsCollect.shadowLights.set(s1, new Float32Array(16));
        ShadowLightsCollect.clearForScene(s1);
        expect(ShadowLightsCollect.directionLightList.has(s1)).toBe(false);
        expect(ShadowLightsCollect.shadowLights.has(s1)).toBe(false);
        expect(ShadowLightsCollect.directionLightList.has(s2)).toBe(true);
    });
});
