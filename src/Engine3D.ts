import { CanvasConfig } from './gfx/graphics/webGpu/CanvasConfig';
import { Color } from './math/Color';
import { EngineSetting } from './setting/EngineSetting';
import { Time } from './util/Time';
import { InputSystem } from './io/InputSystem';
import { View3D } from './core/View3D';
import { version } from '../package.json';

import { CanvasContext, webGPUContext } from './gfx/graphics/webGpu/Context3D';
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
import { EntityCollect } from './gfx/renderJob/collect/EntityCollect';

/**
 * Orillusion 3D Engine
 *
 * Supports both single-instance (static API) and multi-instance (new Engine3D()) usage.
 *
 * -- Engine3D.setting.*
 *
 * -- await Engine3D.init();
 * -- OR --
 * -- const engine = new Engine3D();
 * -- await engine.init();
 * @group engine3D
 */
export class Engine3D {

    // ─── Per-instance state ───────────────────────────────────────────────────

    /**
     * Resource manager for this engine instance
     */
    public res: Res;

    /**
     * Input system for this engine instance
     */
    public inputSystem: InputSystem;

    /**
     * Active views for this engine instance
     */
    public views: View3D[];

    /**
     * Render jobs keyed by view
     */
    public renderJobs: Map<View3D, RendererJob>;

    /**
     * Per-engine GBuffer frame map (isolates render textures between instances)
     */
    public gBufferMap: Map<string, GBufferFrame>;

    /**
     * Per-engine render texture resource map
     */
    public rtResourceMap: RTResourceMap;

    /**
     * Per-engine entity collect
     */
    public entityCollect: EntityCollect;

    /**
     * Per-engine canvas context (canvas, swap chain, viewport size)
     */
    public canvasCtx: CanvasContext;

    /**
     * Per-instance settings (copied from Engine3D.setting at init time)
     */
    public setting: EngineSetting;

    private _frameRateValue: number = 0;
    private _frameRate: number = 360;
    private _time: number = 0;
    private _beforeRender: Function;
    private _renderLoop: Function;
    private _lateRender: Function;
    private _requestAnimationFrameID: number = 0;

    // ─── Static shared / registry ─────────────────────────────────────────────

    /**
     * The engine currently executing its render frame (set during updateFrame).
     * Used by GBufferFrame / RTResourceMap to dispatch to per-engine storage.
     * @internal
     */
    public static currentRendering: Engine3D | null = null;

    /**
     * All active Engine3D instances
     */
    public static readonly instances: Engine3D[] = [];

    /**
     * Default instance used by the backward-compat static API
     */
    private static _default: Engine3D | null = null;

    // ─── Default engine settings template ────────────────────────────────────

    /**
     * Engine settings — used as template for new instances and by the static API
     */
    public static setting: EngineSetting = {
        doublePrecision: false,

        occlusionQuery: {
            enable: true,
            debug: false,
        },
        pick: {
            enable: true,
            mode: `bound`,
            detail: `mesh`,
        },
        render: {
            debug: false,
            renderPassState: 4,
            renderState_left: 5,
            renderState_right: 5,
            renderState_split: 0.5,
            quadScale: 1,
            hdrExposure: 1.5,
            debugQuad: -1,
            maxPointLight: 1000,
            maxDirectLight: 4,
            maxSportLight: 1000,
            drawOpMin: 0,
            drawOpMax: Number.MAX_SAFE_INTEGER,
            drawTrMin: 0,
            drawTrMax: Number.MAX_SAFE_INTEGER,
            zPrePass: false,
            useLogDepth: false,
            useCompressGBuffer: false,
            gi: false,
            postProcessing: {
                bloom: {
                    downSampleStep: 3,
                    downSampleBlurSize: 9,
                    downSampleBlurSigma: 1.0,
                    upSampleBlurSize: 9,
                    upSampleBlurSigma: 1.0,
                    luminanceThreshole: 1.0,
                    bloomIntensity: 1.0,
                    hdr: 1.0
                },
                globalFog: {
                    debug: false,
                    enable: false,
                    fogType: 0.0,
                    fogHeightScale: 0.1,
                    start: 400,
                    end: 10,
                    density: 0.02,
                    ins: 0.5,
                    skyFactor: 0.5,
                    skyRoughness: 0.4,
                    overrideSkyFactor: 0.8,
                    fogColor: new Color(96 / 255, 117 / 255, 133 / 255, 1),
                    falloff: 0.7,
                    rayLength: 200.0,
                    scatteringExponent: 2.7,
                    dirHeightLine: 10.0,
                },
                godRay: {
                    blendColor: true,
                    rayMarchCount: 16,
                    scatteringExponent: 5,
                    intensity: 0.5
                },
                ssao: {
                    enable: false,
                    radius: 0.15,
                    bias: -0.1,
                    aoPower: 2.0,
                    debug: true,
                },
                outline: {
                    enable: false,
                    strength: 1,
                    groupCount: 4,
                    outlinePixel: 2,
                    fadeOutlinePixel: 4,
                    textureScale: 1,
                    useAddMode: false,
                    debug: true,
                },
                taa: {
                    enable: false,
                    jitterSeedCount: 8,
                    blendFactor: 0.1,
                    sharpFactor: 0.6,
                    sharpPreBlurFactor: 0.5,
                    temporalJitterScale: 0.13,
                    debug: true,
                },
                gtao: {
                    enable: false,
                    darkFactor: 1.0,
                    maxDistance: 5.0,
                    maxPixel: 50.0,
                    rayMarchSegment: 6,
                    multiBounce: false,
                    usePosFloat32: true,
                    blendColor: true,
                    debug: true,
                },
                ssr: {
                    enable: false,
                    pixelRatio: 1,
                    fadeEdgeRatio: 0.2,
                    rayMarchRatio: 0.5,
                    fadeDistanceMin: 600,
                    fadeDistanceMax: 2000,
                    roughnessThreshold: 0.5,
                    powDotRN: 0.2,
                    mixThreshold: 0.1,
                    debug: true,
                },
                fxaa: {
                    enable: false,
                },
                depthOfView: {
                    enable: false,
                    iterationCount: 3,
                    pixelOffset: 1.0,
                    near: 150,
                    far: 300,
                },
            },
        },
        shadow: {
            enable: true,
            type: 'HARD',
            pointShadowBias: 0.0005,
            shadowSize: 2048,
            pointShadowSize: 1024,
            shadowSoft: 0.005,
            shadowBound: 100,
            shadowBias: 0.05,
            needUpdate: true,
            autoUpdate: true,
            updateFrameRate: 2,
            csmMargin: 0.1,
            csmScatteringExp: 0.7,
            csmAreaScale: 0.4,
            debug: false,
        },
        gi: {
            enable: false,
            offsetX: 0,
            offsetY: 0,
            offsetZ: 0,
            probeSpace: 64,
            probeXCount: 4,
            probeYCount: 2,
            probeZCount: 4,
            probeSize: 32,
            probeSourceTextureSize: 2048,
            octRTMaxSize: 2048,
            octRTSideSize: 16,
            maxDistance: 64 * 1.73,
            normalBias: 0.25,
            depthSharpness: 1,
            hysteresis: 0.98,
            lerpHysteresis: 0.01,
            irradianceChebyshevBias: 0.01,
            rayNumber: 144,
            irradianceDistanceBias: 32,
            indirectIntensity: 1.0,
            ddgiGamma: 2.2,
            bounceIntensity: 0.025,
            probeRoughness: 1,
            realTimeGI: false,
            debug: false,
            autoRenderProbe: false,
        },
        sky: {
            type: 'HDRSKY',
            sky: null,
            skyExposure: 1.0,
            defaultFar: 65536,
            defaultNear: 1,
        },
        light: {
            maxLight: 4096,
        },
        material: {
            materialChannelDebug: false,
            materialDebug: false
        },
        loader: {
            numConcurrent: 20,
        },
        reflectionSetting: {
            reflectionProbeMaxCount: 8,
            reflectionProbeSize: 256,
            width: 256 * 6,
            height: 8 * 256,
            enable: true
        }
    };

    // ─── Backward-compat static getters (delegate to default instance) ────────

    /**
     * @deprecated Use `new Engine3D()` for multi-instance. Static API uses the default instance.
     */
    public static get res(): Res { return Engine3D._default?.res; }
    /** @internal */
    public static set res(v: Res) { if (Engine3D._default) Engine3D._default.res = v; }

    /**
     * @deprecated Use instance property
     */
    public static get inputSystem(): InputSystem { return Engine3D._default?.inputSystem; }

    /**
     * @deprecated Use instance property
     */
    public static get views(): View3D[] { return Engine3D._default?.views; }
    /** @internal */
    public static set views(v: View3D[]) { if (Engine3D._default) Engine3D._default.views = v; }

    /**
     * @deprecated Use instance property
     */
    public static get renderJobs(): Map<View3D, RendererJob> { return Engine3D._default?.renderJobs; }
    /** @internal */
    public static set renderJobs(v: Map<View3D, RendererJob>) { if (Engine3D._default) Engine3D._default.renderJobs = v; }

    /**
     * set engine render frameRate 24/30/60/114/120/144/240/360 fps or other
     */
    public static get frameRate(): number {
        return Engine3D._default?._frameRate ?? 360;
    }
    public static set frameRate(value: number) {
        if (Engine3D._default) {
            Engine3D._default.frameRate = value;
        }
    }

    /**
     * get render window size width and height
     */
    public static get size(): number[] {
        return Engine3D._default?.canvasCtx?.presentationSize ?? webGPUContext.presentationSize;
    }

    /**
     * get render window aspect
     */
    public static get aspect(): number {
        return Engine3D._default?.canvasCtx?.aspect ?? webGPUContext.aspect;
    }

    /**
     * get render window size width
     */
    public static get width(): number {
        return Engine3D._default?.canvasCtx?.windowWidth ?? webGPUContext.windowWidth;
    }

    /**
     * get render window size height
     */
    public static get height(): number {
        return Engine3D._default?.canvasCtx?.windowHeight ?? webGPUContext.windowHeight;
    }

    // ─── Instance getters ─────────────────────────────────────────────────────

    public get frameRate(): number { return this._frameRate; }
    public set frameRate(value: number) {
        this._frameRate = value;
        this._frameRateValue = 1000 / value;
        if (value >= 360) this._frameRateValue = 0;
    }

    public get size(): number[] { return this.canvasCtx?.presentationSize ?? [0, 0]; }
    public get aspect(): number { return this.canvasCtx?.aspect ?? 1; }
    public get width(): number { return this.canvasCtx?.windowWidth ?? 0; }
    public get height(): number { return this.canvasCtx?.windowHeight ?? 0; }

    // ─── Static init (single-instance / backward compat) ─────────────────────

    /**
     * Create the default engine instance and initialise the WebGPU device.
     * Equivalent to `new Engine3D(); await engine.init(descriptor)` and
     * makes all static accessors work.
     */
    public static async init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}): Promise<Engine3D> {
        if (!Engine3D._default) {
            Engine3D._default = new Engine3D();
        }
        await Engine3D._default.init(descriptor);
        return Engine3D._default;
    }

    /**
     * set render view and start renderer (static backward-compat)
     */
    public static startRenderView(view: View3D): RendererJob {
        return Engine3D._default.startRenderView(view);
    }

    /**
     * set render views and start renderer (static backward-compat)
     */
    public static startRenderViews(views: View3D[]): void {
        Engine3D._default.startRenderViews(views);
    }

    /**
     * get view render job instance (static backward-compat)
     */
    public static getRenderJob(view: View3D): RendererJob {
        return Engine3D._default?.renderJobs?.get(view);
    }

    /**
     * Pause the default engine render (static backward-compat)
     */
    public static pause(): void {
        Engine3D._default?.pause();
    }

    /**
     * Resume the default engine render (static backward-compat)
     */
    public static resume(): void {
        Engine3D._default?.resume();
    }

    // ─── Instance methods ─────────────────────────────────────────────────────

    /**
     * Initialise this engine instance.
     *
     * For the first instance, this also initialises the shared WebGPU device.
     * Additional instances reuse the existing device and only create a new canvas context.
     */
    public async init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}): Promise<void> {
        // Copy the static default settings and merge with per-call overrides
        this.setting = { ...Engine3D.setting, ...descriptor.engineSetting };

        if (!webGPUContext.device) {
            // First engine: initialise shared device + first canvas
            console.log('Engine Version', version);
            if (!window.isSecureContext) {
                console.warn('WebGPU is only supported in secure contexts (HTTPS or localhost)');
            }

            await WasmMatrix.init(Matrix4.allocCount, this.setting.doublePrecision);
            await webGPUContext.init(descriptor.canvasConfig);

            // Pre-compute reflection settings
            this.setting.reflectionSetting.width = this.setting.reflectionSetting.reflectionProbeSize * 6;
            this.setting.reflectionSetting.height = this.setting.reflectionSetting.reflectionProbeSize * this.setting.reflectionSetting.reflectionProbeMaxCount;

            ShaderLib.init();
            ShaderUtil.init();
            GlobalBindGroup.init();
            RTResourceMap.init();
            ShadowLightsCollect.init();

            // Wrap the first canvas as a CanvasContext, reusing what webGPUContext already set up
            this.canvasCtx = new CanvasContext();
            this.canvasCtx.canvas = webGPUContext.canvas;
            this.canvasCtx.context = webGPUContext.context;
            this.canvasCtx.windowWidth = webGPUContext.windowWidth;
            this.canvasCtx.windowHeight = webGPUContext.windowHeight;
            this.canvasCtx.presentationSize[0] = webGPUContext.windowWidth;
            this.canvasCtx.presentationSize[1] = webGPUContext.windowHeight;
            this.canvasCtx.aspect = webGPUContext.aspect;
            this.canvasCtx.pixelRatio = webGPUContext.pixelRatio;
            this.canvasCtx.canvasConfig = descriptor.canvasConfig;
            // Keep webGPUContext's ResizeObserver in place — it already handles resize
        } else {
            // Additional engine: share device, create new canvas context
            this.canvasCtx = await webGPUContext.initAdditionalCanvas(descriptor.canvasConfig);

            this.setting.reflectionSetting.width = this.setting.reflectionSetting.reflectionProbeSize * 6;
            this.setting.reflectionSetting.height = this.setting.reflectionSetting.reflectionProbeSize * this.setting.reflectionSetting.reflectionProbeMaxCount;
        }

        // Per-instance GBuffer frame map (isolates render textures)
        this.gBufferMap = new Map<string, GBufferFrame>();

        // Pre-create reflection GBuffer so it uses this engine's canvas size
        Engine3D.currentRendering = this;
        GBufferFrame.getGBufferFrame(
            GBufferFrame.reflections_GBuffer,
            this.setting.reflectionSetting.width,
            this.setting.reflectionSetting.height,
            false
        );
        Engine3D.currentRendering = null;

        // Per-instance RTResourceMap
        this.rtResourceMap = new RTResourceMap();

        // Per-instance EntityCollect
        this.entityCollect = new EntityCollect();

        // Per-instance resources
        this.res = new Res();
        this.res.initDefault();

        this._beforeRender = descriptor.beforeRender;
        this._renderLoop = descriptor.renderLoop;
        this._lateRender = descriptor.lateRender;

        this.inputSystem = new InputSystem();
        this.inputSystem.initCanvas(this.canvasCtx.canvas);

        // Register as the first (default) engine if none exists yet
        if (!Engine3D._default) {
            Engine3D._default = this;
        }
        Engine3D.instances.push(this);
    }

    private startRenderJob(view: View3D): RendererJob {
        // Associate the view with this engine
        view.engine = this;

        Engine3D.currentRendering = this;
        let renderJob = new ForwardRenderJob(view);
        Engine3D.currentRendering = null;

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
     * Set render view and start renderer
     */
    public startRenderView(view: View3D): RendererJob {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = [view];
        let renderJob = this.startRenderJob(view);
        this.resume();
        return renderJob;
    }

    /**
     * Set render views and start renderer
     */
    public startRenderViews(views: View3D[]): void {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = views;
        for (let i = 0; i < views.length; i++) {
            this.startRenderJob(views[i]);
        }
        this.resume();
    }

    /**
     * Get view render job instance
     */
    public getRenderJob(view: View3D): RendererJob {
        return this.renderJobs?.get(view);
    }

    /**
     * Pause the engine render
     */
    public pause(): void {
        if (this._requestAnimationFrameID !== 0) {
            cancelAnimationFrame(this._requestAnimationFrameID);
            this._requestAnimationFrameID = 0;
        }
    }

    /**
     * Resume the engine render
     */
    public resume(): void {
        if (this._requestAnimationFrameID === 0) {
            this._requestAnimationFrameID = requestAnimationFrame((t) => this.render(t));
        }
    }

    private async render(time: number): Promise<void> {
        if (this._frameRateValue > 0) {
            let delta = time - this._time;
            if (delta < this._frameRateValue) {
                let t = performance.now();
                await new Promise(res => {
                    setTimeout(() => {
                        time += (performance.now() - t);
                        res(true);
                    }, this._frameRateValue - delta);
                });
            }
            this._time = time;
        }
        await this.updateFrame(time);
        this._requestAnimationFrameID = 0;
        this.resume();
    }

    private async updateFrame(time: number): Promise<void> {
        // Set as the currently rendering engine so static dispatch works
        Engine3D.currentRendering = this;

        Time.delta = time - Time.time;
        Time.time = time;
        Time.frame += 1;
        Interpolator.tick(Time.delta);

        // Update all transforms — only this engine's views
        const views = this.views;
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            view.scene.waitUpdate();
            const [w, h] = this.canvasCtx.presentationSize;
            view.camera.viewPort.setTo(0, 0, w, h);
        }

        if (this._beforeRender)
            await this._beforeRender();

        // Before-update — only this engine's views
        for (const [view, componentMap] of ComponentCollect.componentsBeforeUpdateList) {
            if (!this.views.includes(view)) continue;
            for (const [component, fn] of componentMap) {
                if (component.enable) fn(view);
            }
        }

        // Compute pass — only this engine's views
        const command = webGPUContext.device.createCommandEncoder();
        for (const [view, componentMap] of ComponentCollect.componentsComputeList) {
            if (!this.views.includes(view)) continue;
            for (const [component, fn] of componentMap) {
                if (component.enable) fn(view, command);
            }
        }
        webGPUContext.device.queue.submit([command.finish()]);

        // Update — only this engine's views
        for (const [view, componentMap] of ComponentCollect.componentsUpdateList) {
            if (!this.views.includes(view)) continue;
            for (const [component, fn] of componentMap) {
                if (component.enable) fn(view);
            }
        }

        // Graphic components — only this engine's views
        for (const [view, componentMap] of ComponentCollect.graphicComponent) {
            if (!this.views.includes(view)) continue;
            for (const [component, fn] of componentMap) {
                if (view && component.enable) fn(view);
            }
        }

        if (this._renderLoop) {
            await this._renderLoop();
        }

        WasmMatrix.updateAllContinueTransform(0, Matrix4.useCount, 16);
        // Write global matrix buffer to GPU
        const globalMatrixBindGroup = GlobalBindGroup.modelMatrixBindGroup;
        globalMatrixBindGroup.writeBuffer(Matrix4.useCount * 16);

        this.renderJobs.forEach((v, k) => {
            if (!v.renderState) {
                v.start();
            }
            v.renderFrame();
        });

        // Late-update — only this engine's views
        for (const [view, componentMap] of ComponentCollect.componentsLateUpdateList) {
            if (!this.views.includes(view)) continue;
            for (const [component, fn] of componentMap) {
                if (component.enable) fn(view);
            }
        }

        if (this._lateRender)
            await this._lateRender();

        // Clear current rendering engine
        Engine3D.currentRendering = null;
    }
}
