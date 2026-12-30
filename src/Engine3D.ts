import { CanvasConfig } from './gfx/graphics/webGpu/CanvasConfig';
import { EngineSetting } from './setting/EngineSetting';
import { View3D } from './core/View3D';
import { InputSystem } from './io/InputSystem';
import { Res } from './assets/Res';
import { RendererJob } from './gfx/renderJob/jobs/RendererJob';
import { Engine3DInstance } from './Engine3DInstance';

export { Engine3DInstance };

/**
 * Orillusion 3D Engine (static facade)
 *
 * All members delegate to the current {@link Engine3DInstance} (`Engine3D.current`),
 * so existing single-instance code keeps working unchanged.
 * To run several engines, create `new Engine3DInstance()` and call its members directly.
 *
 * -- Engine3D.setting.*
 *
 * -- await Engine3D.init();
 * @group engine3D
 */
export class Engine3D {
    private static _current: Engine3DInstance;

    /**
     * the default instance used by the static API (created lazily)
     */
    public static get current(): Engine3DInstance {
        return (this._current ||= new Engine3DInstance());
    }

    public static set current(instance: Engine3DInstance) {
        this._current = instance;
    }

    /** resource manager in engine3d */
    public static get res(): Res { return this.current.res; }
    public static set res(v: Res) { this.current.res = v; }

    /** input system in engine3d */
    public static get inputSystem(): InputSystem { return this.current.inputSystem; }
    public static set inputSystem(v: InputSystem) { this.current.inputSystem = v; }

    /** more view in engine3d */
    public static get views(): View3D[] { return this.current.views; }
    public static set views(v: View3D[]) { this.current.views = v; }

    /** set engine render frameRate 24/30/60/114/120/144/240/360 fps or other */
    public static get frameRate(): number { return this.current.frameRate; }
    public static set frameRate(value: number) { this.current.frameRate = value; }

    /** get render window size width and height */
    public static get size(): number[] { return this.current.size; }

    /** get render window aspect */
    public static get aspect(): number { return this.current.aspect; }

    /** get render window size width */
    public static get width(): number { return this.current.width; }

    /** get render window size height */
    public static get height(): number { return this.current.height; }

    /** engine setting */
    public static get setting(): EngineSetting { return this.current.setting; }
    public static set setting(v: EngineSetting) { this.current.setting = v; }

    /** @internal */
    public static get renderJobs(): Map<View3D, RendererJob> { return this.current.renderJobs; }
    public static set renderJobs(v: Map<View3D, RendererJob>) { this.current.renderJobs = v; }

    /**
     * create webgpu 3d engine
     * @param descriptor  {@link CanvasConfig}
     */
    public static init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}) {
        return this.current.init(descriptor);
    }

    /** set render view and start renderer */
    public static startRenderView(view: View3D) { return this.current.startRenderView(view); }

    /** set render views and start renderer */
    public static startRenderViews(views: View3D[]) { return this.current.startRenderViews(views); }

    /** get view render job instance */
    public static getRenderJob(view: View3D): RendererJob { return this.current.getRenderJob(view); }

    /** Pause the engine render */
    public static pause() { this.current.pause(); }

    /** Resume the engine render */
    public static resume() { this.current.resume(); }
}
