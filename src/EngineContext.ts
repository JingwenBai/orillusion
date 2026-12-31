import type { EngineSetting } from './setting/EngineSetting';
import type { Res } from './assets/Res';
import type { InputSystem } from './io/InputSystem';
import type { View3D } from './core/View3D';
import type { RendererJob } from './gfx/renderJob/jobs/RendererJob';
import { Context3D } from './gfx/graphics/webGpu/Context3D';

/**
 * Holds every piece of state that belongs to ONE engine instance
 * (GPU device/canvas, settings, resources, input, views, render loop).
 *
 * Multi-instance design: legacy static APIs (`Engine3D.*`, `webGPUContext`) are
 * facades that forward to {@link EngineContext.current}. Code running inside
 * `ctx.run(fn)` (or inside that instance's frame loop) sees `ctx` as current.
 * @internal
 */
export class EngineContext {
    private static _seed = 0;
    private static _default: EngineContext;
    private static _current: EngineContext;

    /** Context used when no instance is explicitly selected (legacy single-instance mode). */
    public static get default(): EngineContext {
        return (this._default ||= new EngineContext());
    }

    /** The instance that static facades currently forward to. */
    public static get current(): EngineContext {
        return this._current || this.default;
    }

    public static set current(ctx: EngineContext) {
        this._current = ctx;
    }

    public readonly id: number = EngineContext._seed++;
    public readonly context3D: Context3D = new Context3D();

    public setting: EngineSetting;
    public res: Res;
    public inputSystem: InputSystem;
    public views: View3D[];
    public renderJobs: Map<View3D, RendererJob>;

    // render loop state
    public frameRate: number = 360;
    public frameRateValue: number = 0;
    public lastTime: number = 0;
    public rafId: number = 0;
    public beforeRender: Function;
    public renderLoop: Function;
    public lateRender: Function;

    /** Run `fn` with this instance as current, restoring the previous one afterwards (sync part only). */
    public run<T>(fn: () => T): T {
        const prev = EngineContext._current;
        EngineContext._current = this;
        try {
            return fn();
        } finally {
            EngineContext._current = prev;
        }
    }

    /** Make this instance current until another is selected. Use after `await` points. */
    public activate(): this {
        EngineContext._current = this;
        return this;
    }
}
