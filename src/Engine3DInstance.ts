import { Engine3D } from './Engine3D';
import { EngineContext } from './core/EngineContext';
import { webGPUContext } from './gfx/graphics/webGpu/Context3D';
import type { CanvasConfig } from './gfx/graphics/webGpu/CanvasConfig';
import type { EngineSetting } from './setting/EngineSetting';
import type { View3D } from './core/View3D';
import type { RendererJob } from './gfx/renderJob/jobs/RendererJob';
import type { Res } from './assets/Res';
import type { InputSystem } from './io/InputSystem';

/**
 * Options accepted by {@link Engine3DInstance.init}
 */
export type Engine3DInitDescriptor = {
    canvasConfig?: CanvasConfig;
    beforeRender?: Function;
    renderLoop?: Function;
    lateRender?: Function;
    engineSetting?: EngineSetting;
};

/**
 * One independent Orillusion engine (own canvas, GPU device, resources, settings and render loop).
 *
 * ```ts
 * const a = new Engine3DInstance();
 * const b = new Engine3DInstance();
 * await a.init({ canvasConfig: { canvas: canvasA } });
 * await b.init({ canvasConfig: { canvas: canvasB } });
 *
 * a.run(() => {            // everything created inside runs against engine `a`
 *     const scene = new Scene3D();
 *     const view = new View3D();
 *     view.scene = scene;
 *     a.startRenderView(view);
 * });
 * ```
 *
 * The classic static API (`Engine3D.setting`, `Engine3D.res` ...) always targets the *current* instance.
 * The current instance is switched by {@link Engine3DInstance.run} / {@link Engine3DInstance.activate},
 * and automatically by the engine itself while it runs an instance's render loop, input and resize events.
 *
 * Note: JavaScript has no async context. After an `await` inside your own async code another engine may
 * have become current, so call `engine.activate()` again (or wrap the continuation in `engine.run`).
 * @group engine3D
 */
export class Engine3DInstance {
    private static _instances: WeakMap<EngineContext, Engine3DInstance> = new WeakMap();

    /**
     * get (or lazily create) the engine instance that lives in a context
     * @internal
     */
    public static of(ctx: EngineContext): Engine3DInstance {
        let ins = this._instances.get(ctx);
        if (!ins) {
            ins = new Engine3DInstance(ctx);
            this._instances.set(ctx, ins);
        }
        return ins;
    }

    /** the state container of this engine */
    public readonly context: EngineContext;

    /**
     * @param context internal use only, omit to create a brand new engine
     */
    constructor(context?: EngineContext) {
        this.context = context ?? new EngineContext();
        Engine3DInstance._instances.set(this.context, this);
    }

    public get name(): string {
        return this.context.name;
    }

    public get initialized(): boolean {
        return this.run(() => Engine3D.initialized);
    }

    /**
     * Initialize this engine: creates GPU device, canvas context, shaders and resource manager
     */
    public async init(descriptor: Engine3DInitDescriptor = {}): Promise<this> {
        const ctx = this.context;
        ctx.activate();
        await Engine3D.initContext(descriptor);
        ctx.activate();
        return this;
    }

    /** make this engine the current one, call again after every `await` in your own async code */
    public activate(): this {
        this.context.activate();
        return this;
    }

    /** run `fn` against this engine, the previous current engine is restored afterwards */
    public run<T>(fn: () => T): T {
        return this.context.run(fn);
    }

    /** wrap a callback (DOM event, timer ...) so it always runs against this engine */
    public bind<F extends (...args: any[]) => any>(fn: F): F {
        return this.context.bind(fn);
    }

    /** engine setting of this instance */
    public get setting(): EngineSetting {
        return this.run(() => Engine3D.setting);
    }

    /** resource manager of this instance */
    public get res(): Res {
        return this.run(() => Engine3D.res);
    }

    /** input system of this instance */
    public get inputSystem(): InputSystem {
        return this.run(() => Engine3D.inputSystem);
    }

    /** views rendered by this instance */
    public get views(): View3D[] {
        return this.run(() => Engine3D.views);
    }

    /** the canvas this engine renders to */
    public get canvas(): HTMLCanvasElement {
        return this.run(() => webGPUContext.canvas);
    }

    /** the GPU device owned by this engine */
    public get device(): GPUDevice {
        return this.run(() => webGPUContext.device);
    }

    public get frameRate(): number {
        return this.run(() => Engine3D.frameRate);
    }

    public set frameRate(value: number) {
        this.run(() => { Engine3D.frameRate = value; });
    }

    public get aspect(): number {
        return this.run(() => Engine3D.aspect);
    }

    public get width(): number {
        return this.run(() => Engine3D.width);
    }

    public get height(): number {
        return this.run(() => Engine3D.height);
    }

    /** set render view and start renderer */
    public startRenderView(view: View3D): RendererJob {
        return this.run(() => Engine3D.startRenderView(view));
    }

    /** set render views and start renderer */
    public startRenderViews(views: View3D[]) {
        return this.run(() => Engine3D.startRenderViews(views));
    }

    public getRenderJob(view: View3D): RendererJob {
        return this.run(() => Engine3D.getRenderJob(view));
    }

    /** pause the render loop of this engine only */
    public pause() {
        this.run(() => Engine3D.pause());
    }

    /** resume the render loop of this engine only */
    public resume() {
        this.run(() => Engine3D.resume());
    }

    /**
     * Stop rendering, release the GPU device and drop all state of this engine.
     * Other engines keep running.
     */
    public destroy() {
        const ctx = this.context;
        if (ctx.destroyed) return;
        this.run(() => {
            Engine3D.pause();
            try { Engine3D.inputSystem?.destroy?.(); } catch (e) { console.error(e); }
            try { webGPUContext.device?.destroy(); } catch (e) { console.error(e); }
        });
        ctx.destroy();
    }
}
