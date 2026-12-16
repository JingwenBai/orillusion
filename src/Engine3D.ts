import { CanvasConfig } from './gfx/graphics/webGpu/CanvasConfig';
import { Color } from './math/Color';
import { EngineSetting } from './setting/EngineSetting';
import { Time } from './util/Time';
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

/** Default engine settings template */
function createDefaultSetting(): EngineSetting {
    return {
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
}

/**
 * Orillusion 3D Engine — instantiable, supports multiple concurrent instances.
 *
 * Usage (single instance / backward-compat):
 *   await Engine3D.init({ canvasConfig: { canvas: myCanvas } });
 *   Engine3D.startRenderView(view);
 *
 * Usage (multi-instance):
 *   const eng1 = await Engine3D.create({ canvasConfig: { canvas: canvas1 } });
 *   const eng2 = await Engine3D.create({ canvasConfig: { canvas: canvas2 } });
 *   eng1.startRenderView(view1);
 *   eng2.startRenderView(view2);
 *
 * @group engine3D
 */
export class Engine3D {

    // ─── Static state: backward-compat facade around _defaultInstance ───

    private static _defaultInstance: Engine3D | null = null;
    private static _instanceCounter: number = 0;

    /** @internal Shared one-time initialisation flags */
    private static _sharedInitDone: boolean = false;

    public static get res(): Res { return Engine3D._defaultInstance?.res; }
    public static set res(v: Res) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.res = v; }

    public static get inputSystem(): InputSystem { return Engine3D._defaultInstance?.inputSystem; }
    public static set inputSystem(v: InputSystem) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.inputSystem = v; }

    public static get views(): View3D[] { return Engine3D._defaultInstance?.views; }
    public static set views(v: View3D[]) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.views = v; }

    public static get renderJobs(): Map<View3D, RendererJob> { return Engine3D._defaultInstance?.renderJobs; }
    public static set renderJobs(v: Map<View3D, RendererJob>) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.renderJobs = v; }

    public static get setting(): EngineSetting { return Engine3D._defaultInstance?.setting; }
    public static set setting(v: EngineSetting) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.setting = v; }

    public static get frameRate(): number { return Engine3D._defaultInstance?._frameRate ?? 360; }
    public static set frameRate(value: number) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.frameRate = value; }

    public static get size(): number[] { return webGPUContext.presentationSize; }
    public static get aspect(): number { return webGPUContext.aspect; }
    public static get width(): number { return webGPUContext.windowWidth; }
    public static get height(): number { return webGPUContext.windowHeight; }

    public static getRenderJob(view: View3D): RendererJob {
        return Engine3D._defaultInstance?.getRenderJob(view);
    }

    public static pause(): void { Engine3D._defaultInstance?.pause(); }
    public static resume(): void { Engine3D._defaultInstance?.resume(); }

    /**
     * Create the default engine instance and initialise WebGPU (backward-compat entry point).
     */
    public static async init(descriptor: {
        canvasConfig?: CanvasConfig;
        beforeRender?: Function;
        renderLoop?: Function;
        lateRender?: Function;
        engineSetting?: EngineSetting;
    } = {}): Promise<void> {
        const instance = new Engine3D();
        Engine3D._defaultInstance = instance;
        await instance.init(descriptor);
    }

    public static startRenderView(view: View3D): RendererJob {
        return Engine3D._defaultInstance?.startRenderView(view);
    }

    public static startRenderViews(views: View3D[]): void {
        Engine3D._defaultInstance?.startRenderViews(views);
    }

    // ─── Factory: create additional engine instances ───────────────────

    /**
     * Create and initialise an additional engine instance with its own canvas.
     * The shared GPU device is reused from the first Engine3D.init() call.
     */
    public static async create(descriptor: {
        canvasConfig?: CanvasConfig;
        beforeRender?: Function;
        renderLoop?: Function;
        lateRender?: Function;
        engineSetting?: EngineSetting;
    } = {}): Promise<Engine3D> {
        if (!Engine3D._sharedInitDone) {
            throw new Error('Engine3D.create(): call Engine3D.init() first to initialise the shared GPU device.');
        }
        const instance = new Engine3D();
        await instance.init(descriptor);
        return instance;
    }

    // ─── Instance state ────────────────────────────────────────────────

    /** Unique ID for this engine instance (used to namespace render resources) */
    public readonly id: string;

    public res: Res;
    public inputSystem: InputSystem;
    public views: View3D[];
    public renderJobs: Map<View3D, RendererJob>;
    public setting: EngineSetting;

    private _frameRateValue: number = 0;
    private _frameRate: number = 360;
    private _time: number = 0;
    private _beforeRender: Function;
    private _renderLoop: Function;
    private _lateRender: Function;
    private _requestAnimationFrameID: number = 0;

    constructor() {
        Engine3D._instanceCounter += 1;
        this.id = `engine_${Engine3D._instanceCounter}`;
        this.setting = createDefaultSetting();
    }

    public get frameRate(): number { return this._frameRate; }
    public set frameRate(value: number) {
        this._frameRate = value;
        this._frameRateValue = 1000 / value;
        if (value >= 360) {
            this._frameRateValue = 0;
        }
    }

    // ─── Instance init ─────────────────────────────────────────────────

    public async init(descriptor: {
        canvasConfig?: CanvasConfig;
        beforeRender?: Function;
        renderLoop?: Function;
        lateRender?: Function;
        engineSetting?: EngineSetting;
    } = {}): Promise<this> {
        console.log('Engine Version', version, '| Instance:', this.id);

        if (!window.isSecureContext) {
            console.warn('WebGPU is only supported in secure contexts (HTTPS or localhost)');
        }

        this.setting = { ...this.setting, ...descriptor.engineSetting };

        if (!Engine3D._sharedInitDone) {
            // First instance: initialise wasm, shader libraries, and GPU device
            await WasmMatrix.init(Matrix4.allocCount, this.setting.doublePrecision);
            await webGPUContext.init(descriptor.canvasConfig);

            ShaderLib.init();
            ShaderUtil.init();
            GlobalBindGroup.init();
            ShadowLightsCollect.init();

            Engine3D._sharedInitDone = true;
        } else {
            // Additional instances: reuse shared GPU device, create new canvas
            await webGPUContext.initCanvas(this.id, descriptor.canvasConfig);
        }

        // Activate this engine's canvas so resource init below uses the right size
        this._activateContext();

        //──── pre-compute reflection setting ────
        this.setting.reflectionSetting.width = this.setting.reflectionSetting.reflectionProbeSize * 6;
        this.setting.reflectionSetting.height =
            this.setting.reflectionSetting.reflectionProbeSize * this.setting.reflectionSetting.reflectionProbeMaxCount;
        GBufferFrame.getGBufferFrame(
            GBufferFrame.reflections_GBuffer,
            this.setting.reflectionSetting.width,
            this.setting.reflectionSetting.height,
            false
        );
        //────────────────────────────────────────

        RTResourceMap.init();

        this.res = new Res();
        this.res.initDefault();

        this._beforeRender = descriptor.beforeRender;
        this._renderLoop = descriptor.renderLoop;
        this._lateRender = descriptor.lateRender;

        this.inputSystem = new InputSystem();
        this.inputSystem.initCanvas(webGPUContext.canvas);

        return this;
    }

    // ─── Context activation (called before each frame render) ──────────

    private _activateContext(): void {
        const canvasId = Engine3D._sharedInitDone && this !== Engine3D._defaultInstance
            ? this.id
            : '__default__';
        webGPUContext.setActiveCanvas(canvasId);
        RTResourceMap.setPrefix(this.id);
        GBufferFrame.setPrefix(this.id);
    }

    // ─── Render job management ─────────────────────────────────────────

    private _startRenderJob(view: View3D): RendererJob {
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

    public startRenderView(view: View3D): RendererJob {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = [view];
        const renderJob = this._startRenderJob(view);
        this.resume();
        return renderJob;
    }

    public startRenderViews(views: View3D[]): void {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = views;
        for (let i = 0; i < views.length; i++) {
            this._startRenderJob(views[i]);
        }
        this.resume();
    }

    public getRenderJob(view: View3D): RendererJob {
        return this.renderJobs?.get(view);
    }

    public pause(): void {
        if (this._requestAnimationFrameID !== 0) {
            cancelAnimationFrame(this._requestAnimationFrameID);
            this._requestAnimationFrameID = 0;
        }
    }

    public resume(): void {
        if (this._requestAnimationFrameID === 0) {
            this._requestAnimationFrameID = requestAnimationFrame((t) => this._render(t));
        }
    }

    // ─── Render loop ───────────────────────────────────────────────────

    private async _render(time: number): Promise<void> {
        if (this._frameRateValue > 0) {
            const delta = time - this._time;
            if (delta < this._frameRateValue) {
                const t = performance.now();
                await new Promise(res => {
                    setTimeout(() => {
                        time += (performance.now() - t);
                        res(true);
                    }, this._frameRateValue - delta);
                });
            }
            this._time = time;
        }
        await this._updateFrame(time);
        this._requestAnimationFrameID = 0;
        this.resume();
    }

    private async _updateFrame(time: number): Promise<void> {
        // Activate this engine's canvas and resource namespaces
        this._activateContext();

        Time.delta = time - Time.time;
        Time.time = time;
        Time.frame += 1;
        Interpolator.tick(Time.delta);

        const views = this.views;
        // Set of views owned by this engine — used to filter the global ComponentCollect maps
        const myViews = new Set<View3D>(views);

        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            view.scene.waitUpdate();
            const [w, h] = webGPUContext.presentationSize;
            view.camera.viewPort.setTo(0, 0, w, h);
        }

        if (this._beforeRender)
            await this._beforeRender();

        for (const [k, v] of ComponentCollect.componentsBeforeUpdateList) {
            if (!myViews.has(k)) continue;
            for (const [f, c] of v) {
                if (f.enable) { c(k); }
            }
        }

        const command = webGPUContext.device.createCommandEncoder();
        for (const [k, v] of ComponentCollect.componentsComputeList) {
            if (!myViews.has(k)) continue;
            for (const [f, c] of v) {
                if (f.enable) { c(k, command); }
            }
        }
        webGPUContext.device.queue.submit([command.finish()]);

        for (const [k, v] of ComponentCollect.componentsUpdateList) {
            if (!myViews.has(k)) continue;
            for (const [f, c] of v) {
                if (f.enable) { c(k); }
            }
        }

        for (const [k, v] of ComponentCollect.graphicComponent) {
            if (!k || !myViews.has(k)) continue;
            for (const [f, c] of v) {
                if (f.enable) { c(k); }
            }
        }

        if (this._renderLoop) {
            await this._renderLoop();
        }

        WasmMatrix.updateAllContinueTransform(0, Matrix4.useCount, 16);
        const globalMatrixBindGroup = GlobalBindGroup.modelMatrixBindGroup;
        globalMatrixBindGroup.writeBuffer(Matrix4.useCount * 16);

        this.renderJobs.forEach((v, k) => {
            if (!v.renderState) { v.start(); }
            v.renderFrame();
        });

        for (const [k, v] of ComponentCollect.componentsLateUpdateList) {
            if (!myViews.has(k)) continue;
            for (const [f, c] of v) {
                if (f.enable) { c(k); }
            }
        }

        if (this._lateRender)
            await this._lateRender();
    }
}
