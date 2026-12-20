import { Context3D } from './gfx/graphics/webGpu/Context3D';

/**
 * Constructor of a per-engine state container.
 * @internal
 */
export type StateCtor<T> = new () => T;

/**
 * An isolated engine instance. All formerly process-wide (static) engine state
 * lives in an EngineContext. The static facades (`Engine3D`, `Time`, `GPUContext`,
 * `webGPUContext`, ...) forward to {@link EngineContext.current}, so several engines
 * (with their own canvas / GPUDevice) can coexist in one page.
 *
 * Rules:
 * - Code that runs synchronously on behalf of an engine must run with that engine
 *   current (see {@link EngineContext.run}); after any `await` re-enter with `run`/`enter`.
 * - Stateful statics must be moved into a state class and fetched with {@link EngineContext.state}.
 * @group engine3D
 */
export class EngineContext {
    private static _current: EngineContext;
    private static _all: Set<EngineContext> = new Set();
    private static _nextId = 0;

    /**
     * The engine every static facade currently forwards to. Created lazily so
     * single-instance code (`await Engine3D.init()`) keeps working unchanged.
     */
    public static get current(): EngineContext {
        return (this._current ||= EngineContext.create());
    }

    /** All live engine contexts */
    public static get all(): ReadonlySet<EngineContext> {
        return this._all;
    }

    /** Create a new, empty engine context (does not change the current one). */
    public static create(): EngineContext {
        let ctx = new EngineContext();
        this._all.add(ctx);
        return ctx;
    }

    /**
     * Run `fn` with `ctx` as current engine and restore the previous one afterwards.
     * For async functions only the synchronous part is covered; call `ctx.enter()` after each await.
     */
    public static run<R>(ctx: EngineContext, fn: () => R): R {
        let prev = this._current;
        this._current = ctx;
        try {
            return fn();
        } finally {
            this._current = prev;
        }
    }

    public readonly id: number = EngineContext._nextId++;

    /** WebGPU device/canvas state of this engine */
    public readonly gpu: Context3D = new Context3D();

    private _states: Map<StateCtor<any>, any> = new Map();

    /** make this engine the current one */
    public enter(): this {
        EngineContext._current = this;
        return this;
    }

    /** get (lazily create) the state object of type `ctor` owned by this engine */
    public get<T>(ctor: StateCtor<T>): T {
        let s = this._states.get(ctor);
        if (!s) {
            s = new ctor();
            this._states.set(ctor, s);
        }
        return s;
    }

    /** get (lazily create) the state object of type `ctor` owned by the current engine */
    public static state<T>(ctor: StateCtor<T>): T {
        return EngineContext.current.get(ctor);
    }

    /** drop all state of this engine and unregister it */
    public dispose() {
        this._states.clear();
        EngineContext._all.delete(this);
        if (EngineContext._current === this) EngineContext._current = undefined;
    }
}
