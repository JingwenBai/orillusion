import { CanvasConfig } from './gfx/graphics/webGpu/CanvasConfig';
import { EngineSetting } from './setting/EngineSetting';
import { InputSystem } from './io/InputSystem';
import { View3D } from './core/View3D';
import { version } from '../package.json';

import { webGPUContext } from './gfx/graphics/webGpu/Context3D';
import { RTResourceMap } from './gfx/renderJob/frame/RTResourceMap';

import { ForwardRenderJob } from './gfx/renderJob/jobs/ForwardRenderJob';
import { GlobalBindGroup } from './gfx/graphics/webGpu/core/bindGroups/GlobalBindGroup';
import { Interpolator } from './math/TimeInterpolator';
import { RendererJob } from './gfx/renderJob/jobs/RendererJob';
import { Res } from './assets/Res';
import { ShaderLib } from './assets/shader/ShaderLib';
import { ShaderUtil } from './gfx/graphics/webGpu/shader/util/ShaderUtil';
import { ComponentCollect } from './gfx/renderJob/collect/ComponentCollect';
import { ShadowLightsCollect } from './gfx/renderJob/collect/ShadowLightsCollect';
import { WasmMatrix } from '@orillusion/wasm-matrix/WasmMatrix';
import { Matrix4 } from './math/Matrix4';
import { FXAAPost } from './gfx/renderJob/post/FXAAPost';
import { PostProcessingComponent } from './components/post/PostProcessingComponent';
import { GBufferFrame } from './gfx/renderJob/frame/GBufferFrame';

import { EngineContext } from './core/EngineContext';

/** 
 * Orillusion 3D Engine
 * 
 * -- Engine3D.setting.*
 * 
 * -- await Engine3D.init();
 *
 * The static API always targets {@link EngineContext.current}. To run several
 * engines side by side create extra contexts with {@link Engine3D.createContext}.
 * @group engine3D
 */
export class Engine3D {
    private static get ctx(): EngineContext {
        return EngineContext.current;
    }

    /**
     * create an independent engine instance (not yet initialised, not current).
     * Use `ctx.run(() => ...)`/`Engine3D.initContext(ctx, ...)` to operate on it.
     */
    public static createContext(): EngineContext {
        return EngineContext.create();
    }

    /**
     * the context the static API currently operates on
     */
    public static get context(): EngineContext {
        return EngineContext.current;
    }

    public static set context(ctx: EngineContext) {
        EngineContext.current = ctx;
    }

    /**
     * resource manager in engine3d
     */
    public static get res(): Res { return this.ctx.res; }
    public static set res(v: Res) { this.ctx.res = v; }

    /**
     * input system in engine3d
     */
    public static get inputSystem(): InputSystem { return this.ctx.inputSystem; }
    public static set inputSystem(v: InputSystem) { this.ctx.inputSystem = v; }

    /**
     * more view in engine3d
     */
    public static get views(): View3D[] { return this.ctx.views; }
    public static set views(v: View3D[]) { this.ctx.views = v; }

    /**
     * set engine render frameRate 24/30/60/114/120/144/240/360 fps or other
     */
    public static get frameRate(): number {
        return this.ctx.frameRate;
    }

    /**
     * get engine render frameRate 
     */
    public static set frameRate(value: number) {
        const c = this.ctx;
        c.frameRate = value;
        c.frameRateValue = 1000 / value;
        if (value >= 360) {
            c.frameRateValue = 0;
        }
    }

    /**
     * get render window size width and height
     */
    public static get size(): number[] {
        return webGPUContext.presentationSize;
    }

    /**
     * get render window aspect
     */
    public static get aspect(): number {
        return webGPUContext.aspect;
    }

    /**
     * get render window size width 
     */
    public static get width(): number {
        return webGPUContext.windowWidth;
    }

    /**
     * get render window size height 
     */
    public static get height(): number {
        return webGPUContext.windowHeight;
    }

    /**
     * engine setting
     */
    public static get setting(): EngineSetting { return this.ctx.setting; }
    public static set setting(v: EngineSetting) { this.ctx.setting = v; }

    /**
     * @internal
     */
    public static get renderJobs(): Map<View3D, RendererJob> { return this.ctx.renderJobs; }
    public static set renderJobs(v: Map<View3D, RendererJob>) { this.ctx.renderJobs = v; }

    /**
     * create webgpu 3d engine
     * @param descriptor  {@link CanvasConfig}
     * @returns
     */
    public static async init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}) {
        console.log('Engine Version', version);
        if (!window.isSecureContext){
            console.warn('WebGPU is only supported in secure contexts (HTTPS or localhost)')
        }
        const ctx = this.ctx;

        ctx.setting = { ...ctx.setting, ...descriptor.engineSetting }

        await WasmMatrix.init(Matrix4.allocCount, ctx.setting.doublePrecision);

        await ctx.gpu.init(descriptor.canvasConfig);

        // another engine may have been made current while awaiting
        ctx.activate();

        //****pre compute setting****/
        ctx.setting.reflectionSetting.width = ctx.setting.reflectionSetting.reflectionProbeSize * 6;
        ctx.setting.reflectionSetting.height = ctx.setting.reflectionSetting.reflectionProbeSize * ctx.setting.reflectionSetting.reflectionProbeMaxCount;
        GBufferFrame.getGBufferFrame(
            GBufferFrame.reflections_GBuffer,
            ctx.setting.reflectionSetting.width,
            ctx.setting.reflectionSetting.height,
            false
        );
        //****pre compute setting****/

        ShaderLib.init();

        ShaderUtil.init();

        GlobalBindGroup.init();

        RTResourceMap.init();

        ShadowLightsCollect.init();

        ctx.res = new Res();

        ctx.res.initDefault();

        ctx.beforeRender = descriptor.beforeRender;
        ctx.renderLoop = descriptor.renderLoop;
        ctx.lateRender = descriptor.lateRender;
        ctx.inputSystem = new InputSystem();
        ctx.inputSystem.initCanvas(ctx.gpu.canvas);
        ctx.initialized = true;
        return;
    }

    private static startRenderJob(view: View3D){
        let renderJob = new ForwardRenderJob(view);
        this.renderJobs.set(view, renderJob);

        if (this.setting.pick.mode == `pixel`) {
            let postProcessing = view.scene.getOrAddComponent(PostProcessingComponent);
            postProcessing.addPost(FXAAPost);
        }

        if (this.setting.pick.mode == `pixel` || this.setting.pick.mode == `bound`) {
            view.enablePick = true;
        }
        return renderJob;
    }

    /**
     * set render view and start renderer
     * @param view 
     * @returns 
     */
    public static startRenderView(view: View3D) {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = [view];
        let renderJob = this.startRenderJob(view);
        this.resume();
        return renderJob;
    }


    /**
     * set render views and start renderer
     * @param view 
     * @returns 
     */
    public static startRenderViews(views: View3D[]) {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = views;
        for (let i = 0; i < views.length; i++) {
            this.startRenderJob(views[i])
        }
        this.resume();
    }

    /**
     * get view render job instance
     * @param view 
     * @returns 
     */
    public static getRenderJob(view: View3D): RendererJob {
        return this.renderJobs.get(view);
    }

    /**
     * Pause the engine render
     */
    public static pause() {
        const c = this.ctx;
        if (c.requestAnimationFrameID !== 0) {
            cancelAnimationFrame(c.requestAnimationFrameID);
            c.requestAnimationFrameID = 0;
        }
    }

    /**
     * Resume the engine render
     */
    public static resume() {
        const c = this.ctx;
        if(c.requestAnimationFrameID === 0)
            c.requestAnimationFrameID = requestAnimationFrame((t) => this.render(c, t));
    }

    /**
     * start engine render of one context
     * @internal
     */
    private static async render(c: EngineContext, time: number) {
        c.activate();
        if (c.frameRateValue > 0) {
            let delta = time - c.lastFrameTime;
            if(delta < c.frameRateValue){
                let t = performance.now()
                await new Promise(res=>{
                    setTimeout(()=>{
                        time += (performance.now() - t)
                        res(true)
                    }, c.frameRateValue - delta)  
                })
            }
            c.lastFrameTime = time;
        }
        c.activate();
        await this.updateFrame(c, time);
        c.activate();
        c.requestAnimationFrameID = 0;
        this.resume()
    }

    private static async updateFrame(c: EngineContext, time: number) {
        const t = c.time;
        t.delta = time - t.time;
        t.time = time;
        t.frame += 1;
        Interpolator.tick(t.delta);

        /* update all transform */
        let views = this.views;
        let i = 0;
        for (i = 0; i < views.length; i++) {
            const view = views[i];
            view.scene.waitUpdate();
            let [w, h] = webGPUContext.presentationSize;
            view.camera.viewPort.setTo(0, 0, w, h);
        }

        if (c.beforeRender) 
            await c.beforeRender();
            c.activate();

        /****** auto start with component list *****/
        // ComponentCollect.startComponents();

        /****** auto before update with component list *****/
        for (const iterator of ComponentCollect.componentsBeforeUpdateList) {
            let k = iterator[0];
            let v = iterator[1];
            for (const iterator2 of v) {
                let f = iterator2[0];
                let c = iterator2[1];
                if (f.enable) {
                    c(k);
                };
            }
        }

        let command = webGPUContext.device.createCommandEncoder();;
        for (const iterator of ComponentCollect.componentsComputeList) {
            let k = iterator[0];
            let v = iterator[1];
            for (const iterator2 of v) {
                let f = iterator2[0];
                let c = iterator2[1];
                if (f.enable) {
                    c(k, command);
                };
            }
        }

        webGPUContext.device.queue.submit([command.finish()]);

        /****** auto update with component list *****/
        for (const iterator of ComponentCollect.componentsUpdateList) {
            let k = iterator[0];
            let v = iterator[1];
            for (const iterator2 of v) {
                let f = iterator2[0];
                let c = iterator2[1];
                if (f.enable) {
                    c(k);
                };
            }
        }

        for (const iterator of ComponentCollect.graphicComponent) {
            let k = iterator[0];
            let v = iterator[1];
            for (const iterator2 of v) {
                let f = iterator2[0];
                let c = iterator2[1];
                if (k && f.enable) {
                    c(k);
                };
            }
        }

        if (c.renderLoop) {
            await c.renderLoop();
            c.activate();
        }

        WasmMatrix.updateAllContinueTransform(0, Matrix4.useCount, 16);
        /****** auto update global matrix share buffer write to gpu *****/
        let globalMatrixBindGroup = GlobalBindGroup.modelMatrixBindGroup;
        globalMatrixBindGroup.writeBuffer(Matrix4.useCount * 16);

        this.renderJobs.forEach((v, k) => {
            if (!v.renderState) {
                v.start();
            }
            v.renderFrame();
        });

        /****** auto late update with component list *****/
        for (const iterator of ComponentCollect.componentsLateUpdateList) {
            let k = iterator[0];
            let v = iterator[1];
            for (const iterator2 of v) {
                let f = iterator2[0];
                let c = iterator2[1];
                if (f.enable) {
                    c(k);
                };
            }
        }

        if (c.lateRender) 
            await c.lateRender();
            c.activate();
    }
}
