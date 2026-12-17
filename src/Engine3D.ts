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

/**
 * Orillusion 3D Engine
 *
 * Supports both single-instance (static API, backward compatible) and
 * multi-instance (new Engine3D()) operation.
 *
 * -- Static usage (single canvas, backward compat):
 *    Engine3D.setting.*
 *    await Engine3D.init({ canvasConfig: ... });
 *    Engine3D.startRenderView(view);
 *
 * -- Multi-instance usage (multiple canvases sharing the same GPU device):
 *    const engine1 = new Engine3D();
 *    await engine1.init({ canvasConfig: { canvas: canvas1 } });
 *    engine1.startRenderView(view1);
 *
 *    const engine2 = new Engine3D();
 *    await engine2.init({ canvasConfig: { canvas: canvas2 } });
 *    engine2.startRenderView(view2);
 *
 * @group engine3D
 */
export class Engine3D {

    // ── Shared / global resources ──────────────────────────────────────────

    /**
     * Resource manager shared across all Engine3D instances.
     */
    public static res: Res;

    /**
     * Default engine settings shared across all instances.
     * Individual instances can override per-frame behavior via callbacks.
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
                    hdr: 1.0,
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
                    intensity: 0.5,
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
            materialDebug: false,
        },
        loader: {
            numConcurrent: 20,
        },
        reflectionSetting: {
            reflectionProbeMaxCount: 8,
            reflectionProbeSize: 256,
            width: 256 * 6,
            height: 8 * 256,
            enable: true,
        },
    };

    // ── Registry of all live instances ────────────────────────────────────

    /**
     * All Engine3D instances created so far.
     * @internal
     */
    private static _instances: Engine3D[] = [];

    /** Whether the shared one-time GPU init has already been done. */
    private static _globalInitDone: boolean = false;

    // ── Static backward-compat accessors (delegate to first instance) ─────

    /**
     * Input system of the first (default) Engine3D instance.
     * @deprecated Use the instance property when running multiple instances.
     */
    public static get inputSystem(): InputSystem {
        return Engine3D._instances[0]?.inputSystem ?? null;
    }

    /**
     * Views of the first (default) Engine3D instance.
     * @deprecated Use the instance property when running multiple instances.
     */
    public static get views(): View3D[] {
        return Engine3D._instances[0]?.views ?? null;
    }

    /**
     * @internal
     */
    public static get renderJobs(): Map<View3D, RendererJob> {
        return Engine3D._instances[0]?.renderJobs ?? null;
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
     * set engine render frameRate 24/30/60/114/120/144/240/360 fps or other
     * @deprecated Use the instance frameRate property when running multiple instances.
     */
    public static get frameRate(): number {
        return Engine3D._instances[0]?._frameRate ?? 360;
    }

    public static set frameRate(value: number) {
        if (Engine3D._instances[0]) {
            Engine3D._instances[0].frameRate = value;
        }
    }

    // ── Static init / control (default single-instance API) ───────────────

    /**
     * Create the default Engine3D instance and initialize WebGPU.
     * This is the backward-compatible single-instance entry point.
     */
    public static async init(
        descriptor: {
            canvasConfig?: CanvasConfig;
            beforeRender?: Function;
            renderLoop?: Function;
            lateRender?: Function;
            engineSetting?: EngineSetting;
        } = {},
    ): Promise<void> {
        console.log('Engine Version', version);
        if (!window.isSecureContext) {
            console.warn('WebGPU is only supported in secure contexts (HTTPS or localhost)');
        }

        const instance = new Engine3D();
        await instance.init(descriptor);
    }

    /**
     * Find the render job for a view, searching across all instances.
     */
    public static getRenderJob(view: View3D): RendererJob {
        for (const inst of Engine3D._instances) {
            const job = inst.renderJobs?.get(view);
            if (job) return job;
        }
        return null;
    }

    /**
     * set render view and start renderer (default instance)
     * @deprecated Use the instance method when running multiple instances.
     */
    public static startRenderView(view: View3D): RendererJob {
        return Engine3D._instances[0]?.startRenderView(view) ?? null;
    }

    /**
     * set render views and start renderer (default instance)
     * @deprecated Use the instance method when running multiple instances.
     */
    public static startRenderViews(views: View3D[]): void {
        Engine3D._instances[0]?.startRenderViews(views);
    }

    /**
     * Pause the default instance's render loop.
     * @deprecated Use the instance method when running multiple instances.
     */
    public static pause(): void {
        Engine3D._instances[0]?.pause();
    }

    /**
     * Resume the default instance's render loop.
     * @deprecated Use the instance method when running multiple instances.
     */
    public static resume(): void {
        Engine3D._instances[0]?.resume();
    }

    // ── Instance state ────────────────────────────────────────────────────

    /**
     * Input system for this engine instance's canvas.
     */
    public inputSystem: InputSystem;

    /**
     * Views registered with this engine instance.
     */
    public views: View3D[];

    /**
     * @internal
     */
    public renderJobs: Map<View3D, RendererJob>;

    /**
     * The per-canvas WebGPU context owned by this instance.
     * @internal
     */
    public canvasContext: CanvasContext;

    private _frameRateValue: number = 0;
    private _frameRate: number = 360;
    private _time: number = 0;
    private _beforeRender: Function;
    private _renderLoop: Function;
    private _lateRender: Function;
    private _requestAnimationFrameID: number = 0;

    /**
     * Per-instance frame rate.
     */
    public get frameRate(): number {
        return this._frameRate;
    }

    public set frameRate(value: number) {
        this._frameRate = value;
        this._frameRateValue = 1000 / value;
        if (value >= 360) {
            this._frameRateValue = 0;
        }
    }

    /**
     * Initialize this Engine3D instance.
     * The first call also performs one-time global WebGPU setup (device, shaders, resources).
     * Subsequent calls on new instances reuse the existing GPU device and only create
     * a new canvas surface.
     */
    public async init(
        descriptor: {
            canvasConfig?: CanvasConfig;
            beforeRender?: Function;
            renderLoop?: Function;
            lateRender?: Function;
            engineSetting?: EngineSetting;
        } = {},
    ): Promise<void> {
        Engine3D.setting = { ...Engine3D.setting, ...descriptor.engineSetting };

        if (!Engine3D._globalInitDone) {
            Engine3D._globalInitDone = true;

            await WasmMatrix.init(Matrix4.allocCount, Engine3D.setting.doublePrecision);

            // init() on the shared Context3D creates the device AND the first canvas.
            await webGPUContext.init(descriptor.canvasConfig);

            // One-time global GPU resource init.
            Engine3D.setting.reflectionSetting.width =
                Engine3D.setting.reflectionSetting.reflectionProbeSize * 6;
            Engine3D.setting.reflectionSetting.height =
                Engine3D.setting.reflectionSetting.reflectionProbeSize *
                Engine3D.setting.reflectionSetting.reflectionProbeMaxCount;
            GBufferFrame.getGBufferFrame(
                GBufferFrame.reflections_GBuffer,
                Engine3D.setting.reflectionSetting.width,
                Engine3D.setting.reflectionSetting.height,
                false,
            );

            ShaderLib.init();
            ShaderUtil.init();
            GlobalBindGroup.init();
            RTResourceMap.init();
            ShadowLightsCollect.init();

            Engine3D.res = new Res();
            Engine3D.res.initDefault();
        } else {
            // Subsequent instances: create a new canvas context on the existing device.
            const canvasCtx = await webGPUContext.createCanvasContext(descriptor.canvasConfig);
            webGPUContext.setActiveCanvasContext(canvasCtx);
        }

        // Capture the CanvasContext that was just made active.
        this.canvasContext = webGPUContext.activeCanvasContext;

        this._beforeRender = descriptor.beforeRender;
        this._renderLoop = descriptor.renderLoop;
        this._lateRender = descriptor.lateRender;

        this.inputSystem = new InputSystem();
        this.inputSystem.initCanvas(webGPUContext.canvas);

        // Register this instance.
        Engine3D._instances.push(this);
    }

    // ── Instance render control ───────────────────────────────────────────

    private _startRenderJob(view: View3D): RendererJob {
        const renderJob = new ForwardRenderJob(view);
        this.renderJobs.set(view, renderJob);

        if (Engine3D.setting.pick.mode === `pixel`) {
            const postProcessing = view.scene.getOrAddComponent(PostProcessingComponent);
            postProcessing.addPost(FXAAPost);
        }

        if (Engine3D.setting.pick.mode === `pixel` || Engine3D.setting.pick.mode === `bound`) {
            view.enablePick = true;
        }
        return renderJob;
    }

    /**
     * Set a render view and start the render loop for this instance.
     */
    public startRenderView(view: View3D): RendererJob {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = [view];
        const renderJob = this._startRenderJob(view);
        this.resume();
        return renderJob;
    }

    /**
     * Set multiple render views and start the render loop for this instance.
     */
    public startRenderViews(views: View3D[]): void {
        this.renderJobs ||= new Map<View3D, RendererJob>();
        this.views = views;
        for (let i = 0; i < views.length; i++) {
            this._startRenderJob(views[i]);
        }
        this.resume();
    }

    /**
     * Pause this instance's render loop.
     */
    public pause(): void {
        if (this._requestAnimationFrameID !== 0) {
            cancelAnimationFrame(this._requestAnimationFrameID);
            this._requestAnimationFrameID = 0;
        }
    }

    /**
     * Resume this instance's render loop.
     */
    public resume(): void {
        if (this._requestAnimationFrameID === 0) {
            this._requestAnimationFrameID = requestAnimationFrame((t) => this._render(t));
        }
    }

    private async _render(time: number): Promise<void> {
        if (this._frameRateValue > 0) {
            const delta = time - this._time;
            if (delta < this._frameRateValue) {
                const t = performance.now();
                await new Promise((res) => {
                    setTimeout(() => {
                        time += performance.now() - t;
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
        // Set THIS instance's canvas as the active one before rendering.
        webGPUContext.setActiveCanvasContext(this.canvasContext);

        Time.delta = time - Time.time;
        Time.time = time;
        Time.frame += 1;
        Interpolator.tick(Time.delta);

        const views = this.views;
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            view.scene.waitUpdate();
            const [w, h] = webGPUContext.presentationSize;
            view.camera.viewPort.setTo(0, 0, w, h);
        }

        if (this._beforeRender) await this._beforeRender();

        for (const iterator of ComponentCollect.componentsBeforeUpdateList) {
            const k = iterator[0];
            const v = iterator[1];
            for (const iterator2 of v) {
                const f = iterator2[0];
                const c = iterator2[1];
                if (f.enable) c(k);
            }
        }

        const command = webGPUContext.device.createCommandEncoder();
        for (const iterator of ComponentCollect.componentsComputeList) {
            const k = iterator[0];
            const v = iterator[1];
            for (const iterator2 of v) {
                const f = iterator2[0];
                const c = iterator2[1];
                if (f.enable) c(k, command);
            }
        }
        webGPUContext.device.queue.submit([command.finish()]);

        for (const iterator of ComponentCollect.componentsUpdateList) {
            const k = iterator[0];
            const v = iterator[1];
            for (const iterator2 of v) {
                const f = iterator2[0];
                const c = iterator2[1];
                if (f.enable) c(k);
            }
        }

        for (const iterator of ComponentCollect.graphicComponent) {
            const k = iterator[0];
            const v = iterator[1];
            for (const iterator2 of v) {
                const f = iterator2[0];
                const c = iterator2[1];
                if (k && f.enable) c(k);
            }
        }

        if (this._renderLoop) await this._renderLoop();

        WasmMatrix.updateAllContinueTransform(0, Matrix4.useCount, 16);

        const globalMatrixBindGroup = GlobalBindGroup.modelMatrixBindGroup;
        globalMatrixBindGroup.writeBuffer(Matrix4.useCount * 16);

        this.renderJobs.forEach((v, k) => {
            if (!v.renderState) v.start();
            v.renderFrame();
        });

        for (const iterator of ComponentCollect.componentsLateUpdateList) {
            const k = iterator[0];
            const v = iterator[1];
            for (const iterator2 of v) {
                const f = iterator2[0];
                const c = iterator2[1];
                if (f.enable) c(k);
            }
        }

        if (this._lateRender) await this._lateRender();
    }
}
