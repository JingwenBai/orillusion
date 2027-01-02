/**
 * Per-engine-instance state container.
 *
 * Historically every engine service (GPU context, settings, resource manager, bind groups,
 * component collectors ...) lived in `static` fields, so only ONE engine could exist per page.
 * `EngineContext` is the replacement: every engine instance owns one context, and all former
 * static state is stored inside it. The legacy static API (`Engine3D.setting`, `GlobalBindGroup.xxx`,
 * `webGPUContext` ...) is kept as a thin facade that always resolves to the *current* context,
 * so existing code keeps working while several engines can coexist.
 *
 * Rules:
 * - Exactly one context is "current" at any time (`EngineContext.current`).
 * - Code running synchronously for an instance must run inside `ctx.run(fn)` (or after `ctx.activate()`).
 * - After an `await`, another instance may have become current: call `ctx.activate()` again.
 *   The engine's own render loop and event callbacks do this automatically.
 *
 * This file must stay free of engine imports (it is imported by nearly everything).
 * @group engine3D
 */
export class EngineContext {
    private static _nextId = 0;
    private static _current: EngineContext;
    private static _activateHooks: ((ctx: EngineContext) => void)[] = [];
    /** @internal */
    public static _slotCount = 0;

    /**
     * The context all static facades currently resolve to.
     * A default context is created lazily so single-instance code works unchanged.
     */
    public static get current(): EngineContext {
        if (!this._current) {
            this._current = new EngineContext('default');
            this._notify(this._current);
        }
        return this._current;
    }

    /**
     * Make `ctx` the current context
     */
    public static set current(ctx: EngineContext) {
        if (!ctx) throw new Error('EngineContext.current can not be null');
        if (ctx.destroyed) throw new Error(`EngineContext(${ctx.name}) is destroyed`);
        if (this._current === ctx) return;
        this._current = ctx;
        this._notify(ctx);
    }

    /**
     * Run `fn` with `ctx` as current context, then restore the previous one.
     * Only the synchronous part of `fn` is covered; re-activate after any `await`.
     */
    public static run<T>(ctx: EngineContext, fn: () => T): T {
        const prev = this._current;
        this.current = ctx;
        try {
            return fn();
        } finally {
            if (prev && !prev.destroyed) this.current = prev;
        }
    }

    /**
     * Register a hook called every time the current context changes (and once right away).
     * Used by module level singletons (`export let xxx`) to re-point their live binding.
     * @internal
     */
    public static onActivate(hook: (ctx: EngineContext) => void) {
        this._activateHooks.push(hook);
        hook(this.current);
    }

    private static _notify(ctx: EngineContext) {
        const hooks = this._activateHooks;
        for (let i = 0; i < hooks.length; i++) hooks[i](ctx);
    }

    public readonly id: number = EngineContext._nextId++;
    public readonly name: string;
    public destroyed: boolean = false;

    /** @internal */
    public _slots: any[] = [];
    private _services: Map<any, any> = new Map();
    private _disposers: (() => void)[] = [];

    constructor(name?: string) {
        this.name = name ?? `engine-${this.id}`;
    }

    /** make this context current (call again after every `await`) */
    public activate(): this {
        EngineContext.current = this;
        return this;
    }

    /** run `fn` inside this context */
    public run<T>(fn: () => T): T {
        return EngineContext.run(this, fn);
    }

    /**
     * wrap a callback so it always runs inside this context
     * (for DOM events, timers, promises created by an instance)
     */
    public bind<F extends (...args: any[]) => any>(fn: F): F {
        const ctx = this;
        return function (this: any, ...args: any[]) {
            if (ctx.destroyed) return undefined;
            ctx.activate();
            return fn.apply(this, args);
        } as F;
    }

    /**
     * get (or lazily create) a per-context singleton identified by `key`
     */
    public service<T>(key: any, factory: () => T): T {
        let s = this._services.get(key);
        if (s === undefined) {
            s = factory();
            this._services.set(key, s);
        }
        return s;
    }

    public hasService(key: any): boolean {
        return this._services.has(key);
    }

    /** register cleanup executed by `destroy()` */
    public addDisposer(fn: () => void) {
        this._disposers.push(fn);
    }

    public destroy() {
        if (this.destroyed) return;
        for (const d of this._disposers.splice(0)) {
            try { d(); } catch (e) { console.error(e); }
        }
        this.destroyed = true;
        this._slots.length = 0;
        this._services.clear();
        if (EngineContext._current === this) {
            EngineContext._current = null;
        }
    }
}

/**
 * Turn static fields of `owner` into per-context fields.
 *
 * Every field becomes an accessor on the class that reads / writes the value stored in the
 * current {@link EngineContext}; the first access in a context creates the value with the given factory.
 * Call this right after the class declaration.
 *
 * ```ts
 * export class Foo { static list: number[]; static count: number; }
 * scopeStatics(Foo, { list: () => [], count: () => 0 });
 * ```
 * @internal
 */
export function scopeStatics<T extends Function>(owner: T, defs: { [K in keyof T]?: () => T[K] } | { [key: string]: () => any }) {
    const slotId = EngineContext._slotCount++;
    const keys = Object.keys(defs);
    const factories = defs as { [key: string]: () => any };

    const getSlot = (): any => {
        const ctx = EngineContext.current;
        let slot = ctx._slots[slotId];
        if (slot === undefined) {
            slot = ctx._slots[slotId] = {};
            for (let i = 0; i < keys.length; i++) {
                slot[keys[i]] = factories[keys[i]]();
            }
        }
        return slot;
    };

    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        Object.defineProperty(owner, key, {
            configurable: true,
            enumerable: true,
            get() { return getSlot()[key]; },
            set(v) { getSlot()[key] = v; },
        });
    }
}

/**
 * Create a module level singleton that is instantiated once per context.
 * `assign` is called with the current instance every time the active context changes,
 * so an `export let xxx` live binding always points to the instance of the active engine.
 * @internal
 */
export function scopeSingleton<T>(key: any, factory: () => T, assign: (instance: T) => void) {
    EngineContext.onActivate(ctx => assign(ctx.service(key, factory)));
}
