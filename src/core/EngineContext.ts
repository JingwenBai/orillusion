import type { View3D } from './View3D';
import type { RendererJob } from '../gfx/renderJob/jobs/RendererJob';
import type { Res } from '../assets/Res';
import type { InputSystem } from '../io/InputSystem';
import type { EngineSetting } from '../setting/EngineSetting';
import type { Context3D } from '../gfx/graphics/webGpu/Context3D';
import { createDefaultEngineSetting } from '../setting/DefaultEngineSetting';

/**
 * Per-engine-instance clock state (previously static fields on `Time`).
 * @internal
 */
export class TimeState {
    public time: number = 0;
    public frame: number = 0;
    public delta: number = 0;
    public startTime: number = 0;
    public timeLabel: string = ``;
}

/**
 * All state that belongs to ONE running engine instance.
 *
 * The legacy static API (`Engine3D.*`, `webGPUContext`, `Time.*`) resolves to
 * {@link EngineContext.current}, so existing single-instance code keeps working
 * unchanged while several contexts can now coexist.
 *
 * Migration strategy: state that used to live in `static` fields moves into this
 * class (or into objects owned by it); the old static accessors become thin
 * delegates to the current context.
 *
 * @group engine3D
 */
export class EngineContext {
    private static _nextId = 0;
    private static _current: EngineContext;

    /**
     * Factory for the per-instance GPU context. Registered by Context3D.ts; this
     * indirection keeps EngineContext free of heavy runtime imports (avoids import cycles).
     * @internal
     */
    public static gpuFactory: () => Context3D;

    /** unique id of this engine instance */
    public readonly id: number = EngineContext._nextId++;

    /** WebGPU device / canvas / presentation state of this instance */
    public gpu: Context3D = EngineContext.gpuFactory();
    /** clock of this instance */
    public time: TimeState = new TimeState();
    /** engine settings of this instance */
    public setting: EngineSetting = createDefaultEngineSetting();

    public res: Res;
    public inputSystem: InputSystem;
    public views: View3D[];
    /** @internal */
    public renderJobs: Map<View3D, RendererJob>;

    /** @internal */
    public frameRate: number = 360;
    /** @internal */
    public frameRateValue: number = 0;
    /** @internal */
    public lastFrameTime: number = 0;
    /** @internal */
    public beforeRender: Function;
    /** @internal */
    public renderLoop: Function;
    /** @internal */
    public lateRender: Function;
    /** @internal */
    public requestAnimationFrameID: number = 0;
    /** true once `Engine3D.init` finished for this instance */
    public initialized: boolean = false;

    /**
     * The context the legacy static API currently operates on.
     * A default context is created lazily so code touching `Engine3D.setting`
     * before `init()` keeps working.
     */
    public static get current(): EngineContext {
        return (this._current ||= new EngineContext());
    }

    /** make `ctx` the context targeted by the static API */
    public static set current(ctx: EngineContext) {
        this._current = ctx;
    }

    /** create a new, independent engine context (does not make it current) */
    public static create(): EngineContext {
        return new EngineContext();
    }

    /** make this context current */
    public activate(): this {
        EngineContext._current = this;
        return this;
    }

    /**
     * run `fn` with this context current, restoring the previous one afterwards.
     * Async functions are only covered up to their first `await`; re-activate after awaiting.
     */
    public run<T>(fn: () => T): T {
        const prev = EngineContext._current;
        EngineContext._current = this;
        try {
            return fn();
        } finally {
            EngineContext._current = prev;
        }
    }
}
