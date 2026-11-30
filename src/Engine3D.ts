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
import { ColliderComponent } from './components/ColliderComponent';
import { IComponent } from './components/IComponent';
import { RenderTexture } from './textures/RenderTexture';

/**
 * Orillusion 3D Engine
 *
 * Supports multiple independent instances:
 *   const engine = new Engine3D();
 *   await engine.init({ canvasConfig: { canvas } });
 *   engine.startRenderView(view);
 *
 * Legacy static API still works and delegates to the first created instance.
 *
 * @group engine3D
 */
export class Engine3D {

    // ─── Static compatibility layer ────────────────────────────────────────────
    /**
     * The first Engine3D instance created; used by the static compatibility API.
     * @internal
     */
    public static _defaultInstance: Engine3D | null = null;

    /** resource manager (static compat — delegates to _defaultInstance) */
    public static get res(): Res { return Engine3D._defaultInstance?.res; }
    public static set res(v: Res) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.res = v; }

    /** input system (static compat — delegates to _defaultInstance) */
    public static get inputSystem(): InputSystem { return Engine3D._defaultInstance?.inputSystem; }

    /** active views (static compat — delegates to _defaultInstance) */
    public static get views(): View3D[] { return Engine3D._defaultInstance?.views; }
    public static set views(v: View3D[]) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.views = v; }

    /** render jobs map (static compat — delegates to _defaultInstance) */
    public static get renderJobs(): Map<View3D, RendererJob> { return Engine3D._defaultInstance?.renderJobs; }

    /** frame rate (static compat) */
    public static get frameRate(): number { return Engine3D._defaultInstance?._frameRate ?? 360; }
    public static set frameRate(value: number) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.frameRate = value; }

    /** render window size [w, h] */
    public static get size(): number[] { return webGPUContext.presentationSize; }
    /** render window aspect ratio */
    public static get aspect(): number { return webGPUContext.aspect; }
    /** render window width */
    public static get width(): number { return webGPUContext.windowWidth; }
    /** render window height */
    public static get height(): number { return webGPUContext.windowHeight; }

    /** engine setting (static compat — delegates to _defaultInstance) */
    public static get setting(): EngineSetting { return Engine3D._defaultInstance?.setting ?? Engine3D._fallbackSetting; }
    public static set setting(v: EngineSetting) { if (Engine3D._defaultInstance) Engine3D._defaultInstance.setting = v; }

    /** @internal fallback setting object so static Engine3D.setting never returns undefined */
    private static _fallbackSetting: EngineSetting = Engine3D._createDefaultSetting();

    /**
     * create webgpu 3d engine (static convenience — delegates to a default instance)
     */
    public static async init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}) {
        if (!Engine3D._defaultInstance) {
            Engine3D._defaultInstance = new Engine3D();
        }
        return Engine3D._defaultInstance.init(descriptor);
    }

    /** set render view and start renderer (static compat) */
    public static startRenderView(view: View3D) {
        return Engine3D._defaultInstance?.startRenderView(view);
    }

    /** set render views and start renderer (static compat) */
    public static startRenderViews(views: View3D[]) {
        return Engine3D._defaultInstance?.startRenderViews(views);
    }

    /** get view render job instance (static compat) */
    public static getRenderJob(view: View3D): RendererJob {
        return Engine3D._defaultInstance?.getRenderJob(view);
    }

    /** Pause the engine render (static compat) */
    public static pause() {
        Engine3D._defaultInstance?.pause();
    }

    /** Resume the engine render (static compat) */
    public static resume() {
        Engine3D._defaultInstance?.resume();
    }

    // ─── Instance state ────────────────────────────────────────────────────────

    /** resource manager for this engine instance */
    public res: Res;

    /** input system for this engine instance */
    public inputSystem: InputSystem;

    /** active views for this engine instance */
    public views: View3D[] = [];

    /** render jobs map for this engine instance */
    public renderJobs: Map<View3D, RendererJob> = new Map();

    /** per-engine render texture resource map */
    public rtResourceMap: RTResourceMap;

    /** per-engine GBuffer frames */
    public gBufferFrames: Map<string, GBufferFrame> = new Map();

    /** engine settings */
    public setting: EngineSetting;

    // per-engine component update lists — keyed by View3D
    /** @internal */ public componentsUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    /** @internal */ public componentsLateUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    /** @internal */ public componentsBeforeUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    /** @internal */ public componentsComputeList: Map<View3D, Map<IComponent, Function>> = new Map();
    /** @internal */ public componentsEnablePickerList: Map<View3D, Map<ColliderComponent, Function>> = new Map();
    /** @internal */ public graphicComponent: Map<View3D, Map<IComponent, Function>> = new Map();

    private _frameRateValue: number = 0;
    private _frameRate: number = 360;
    private _time: number = 0;
    private _beforeRender: Function;
    private _renderLoop: Function;
    private _lateRender: Function;
    private _requestAnimationFrameID: number = 0;

    constructor() {
        this.setting = Engine3D._createDefaultSetting();
    }

    /** frame rate for this instance */
    public get frameRate(): number { return this._frameRate; }
    public set frameRate(value: number) {
        this._frameRate = value;
        this._frameRateValue = 1000 / value;
        if (value >= 360) this._frameRateValue = 0;
    }

    /**
     * Initialize the engine instance.
     * The first instance also performs one-time global WebGPU setup.
     */
    public async init(descriptor: { canvasConfig?: CanvasConfig; beforeRender?: Function; renderLoop?: Function; lateRender?: Function, engineSetting?: EngineSetting } = {}) {
        console.log('Engine Version', version);
        if (!window.isSecureContext) {
            console.warn('WebGPU is only supported in secure contexts (HTTPS or localhost)');
        }

        this.setting = { ...this.setting, ...descriptor.engineSetting };

        const isFirstInit = !webGPUContext.device;

        if (isFirstInit) {
            await WasmMatrix.init(Matrix4.allocCount, this.setting.doublePrecision);
            await webGPUContext.init(descriptor.canvasConfig);
        }

        // Per-engine reflection pre-compute
        this.setting.reflectionSetting.width = this.setting.reflectionSetting.reflectionProbeSize * 6;
        this.setting.reflectionSetting.height = this.setting.reflectionSetting.reflectionProbeSize * this.setting.reflectionSetting.reflectionProbeMaxCount;
        this.getGBufferFrame(
            GBufferFrame.reflections_GBuffer,
            this.setting.reflectionSetting.width,
            this.setting.reflectionSetting.height,
            false
        );

        if (isFirstInit) {
            ShaderLib.init();
            ShaderUtil.init();
            GlobalBindGroup.init();
            ShadowLightsCollect.init();
        }

        // Per-engine resources
        this.rtResourceMap = new RTResourceMap();

        this.res = new Res();
        this.res.initDefault();

        this._beforeRender = descriptor.beforeRender;
        this._renderLoop = descriptor.renderLoop;
        this._lateRender = descriptor.lateRender;

        this.inputSystem = new InputSystem();
        this.inputSystem.initCanvas(webGPUContext.canvas);

        // Register as the default instance if none exists yet
        if (!Engine3D._defaultInstance) {
            Engine3D._defaultInstance = this;
        }

        return;
    }

    /**
     * Get or create a GBuffer frame scoped to this engine instance.
     */
    public getGBufferFrame(key: string, fixedWidth: number = 0, fixedHeight: number = 0, outColor: boolean = true, depthTexture?: RenderTexture): GBufferFrame {
        if (!this.gBufferFrames.has(key)) {
            const gBuffer = new GBufferFrame();
            const size = webGPUContext.presentationSize;
            gBuffer.createGBuffer(
                key,
                fixedWidth === 0 ? size[0] : fixedWidth,
                fixedHeight === 0 ? size[1] : fixedHeight,
                fixedWidth !== 0 && fixedHeight !== 0,
                outColor,
                depthTexture
            );
            this.gBufferFrames.set(key, gBuffer);
            // Also register in global map so backward-compat code that reads
            // GBufferFrame.gBufferMap can still find the frame.
            if (!GBufferFrame.gBufferMap.has(key)) {
                GBufferFrame.gBufferMap.set(key, gBuffer);
            }
        }
        return this.gBufferFrames.get(key);
    }

    /**
     * Get the GUI GBuffer frame scoped to this engine instance.
     */
    public getGUIBufferFrame(): GBufferFrame {
        const colorRTFrame = this.getGBufferFrame(GBufferFrame.colorPass_GBuffer);
        return this.getGBufferFrame(GBufferFrame.gui_GBuffer, 0, 0, true, colorRTFrame.depthTexture);
    }

    private startRenderJob(view: View3D): RendererJob {
        // Assign this engine to the view
        view.engine = this;

        const renderJob = new ForwardRenderJob(view);
        this.renderJobs.set(view, renderJob);

        if (this.setting.pick.mode === `pixel`) {
            const postProcessing = view.scene.getOrAddComponent(PostProcessingComponent);
            postProcessing.addPost(FXAAPost);
        }

        if (this.setting.pick.mode === `pixel` || this.setting.pick.mode === `bound`) {
            view.enablePick = true;
        }
        return renderJob;
    }

    /**
     * Set render view and start renderer for this engine instance.
     */
    public startRenderView(view: View3D): RendererJob {
        this.views = [view];
        const renderJob = this.startRenderJob(view);
        this.resume();
        return renderJob;
    }

    /**
     * Set multiple render views and start renderer for this engine instance.
     */
    public startRenderViews(views: View3D[]): void {
        this.views = views;
        for (let i = 0; i < views.length; i++) {
            this.startRenderJob(views[i]);
        }
        this.resume();
    }

    /**
     * Get view render job instance.
     */
    public getRenderJob(view: View3D): RendererJob {
        return this.renderJobs.get(view);
    }

    /**
     * Pause this engine instance's render loop.
     */
    public pause(): void {
        if (this._requestAnimationFrameID !== 0) {
            cancelAnimationFrame(this._requestAnimationFrameID);
            this._requestAnimationFrameID = 0;
        }
    }

    /**
     * Resume this engine instance's render loop.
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
                await new Promise<void>(res => {
                    setTimeout(() => {
                        time += (performance.now() - t);
                        res();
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

        // Before-update — only this engine's views
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const v = ComponentCollect.componentsBeforeUpdateList.get(view);
            if (!v) continue;
            for (const [f, c] of v) {
                if (f.enable) c(view);
            }
        }

        // Compute — only this engine's views
        const command = webGPUContext.device.createCommandEncoder();
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const v = ComponentCollect.componentsComputeList.get(view);
            if (!v) continue;
            for (const [f, c] of v) {
                if (f.enable) c(view, command);
            }
        }
        webGPUContext.device.queue.submit([command.finish()]);

        // Update — only this engine's views
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const v = ComponentCollect.componentsUpdateList.get(view);
            if (!v) continue;
            for (const [f, c] of v) {
                if (f.enable) c(view);
            }
        }

        // Graphic component — only this engine's views
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const v = ComponentCollect.graphicComponent.get(view);
            if (!v) continue;
            for (const [f, c] of v) {
                if (view && f.enable) c(view);
            }
        }

        if (this._renderLoop) await this._renderLoop();

        // Matrix updates are global (shared between all engine instances)
        WasmMatrix.updateAllContinueTransform(0, Matrix4.useCount, 16);
        GlobalBindGroup.modelMatrixBindGroup.writeBuffer(Matrix4.useCount * 16);

        // Render jobs for this engine instance
        this.renderJobs.forEach((v, k) => {
            if (!v.renderState) v.start();
            v.renderFrame();
        });

        // Late-update — only this engine's views
        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const v = ComponentCollect.componentsLateUpdateList.get(view);
            if (!v) continue;
            for (const [f, c] of v) {
                if (f.enable) c(view);
            }
        }

        if (this._lateRender) await this._lateRender();
    }

    // ─── Default setting factory ────────────────────────────────────────────────
    /** @internal */
    public static _createDefaultSetting(): EngineSetting {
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
}
