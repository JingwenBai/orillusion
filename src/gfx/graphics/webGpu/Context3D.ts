import { CEvent, Texture } from '../../..';
import { CEventDispatcher } from '../../../event/CEventDispatcher';
import { CResizeEvent } from '../../../event/CResizeEvent';
import { CanvasConfig } from './CanvasConfig';

/**
 * Per-canvas WebGPU state: surface, dimensions, resize tracking.
 * One instance per Engine3D instance.
 * @internal
 */
export class CanvasContext extends CEventDispatcher {
    public context: GPUCanvasContext;
    public canvas: HTMLCanvasElement;
    public aspect: number;
    public presentationSize: number[] = [0, 0];
    public windowWidth: number;
    public windowHeight: number;
    public canvasConfig: CanvasConfig;
    private _pixelRatio: number = 1.0;
    private _resizeEvent: CEvent;

    public get pixelRatio(): number {
        return this._pixelRatio;
    }

    /**
     * Set up the canvas element and configure the GPUCanvasContext using an already-created device.
     */
    async init(canvasConfig: CanvasConfig, device: GPUDevice, presentationFormat: GPUTextureFormat): Promise<void> {
        this.canvasConfig = canvasConfig;

        if (canvasConfig && canvasConfig.canvas) {
            this.canvas = canvasConfig.canvas;
            if (this.canvas === null) {
                throw new Error('no Canvas');
            }
            if (!this.canvas.style.width)
                this.canvas.style.width = this.canvas.width + 'px';
            if (!this.canvas.style.height)
                this.canvas.style.height = this.canvas.height + 'px';
        } else {
            this.canvas = document.createElement('canvas');
            this.canvas.style.position = `absolute`;
            this.canvas.style.top = '0px';
            this.canvas.style.left = '0px';
            this.canvas.style.width = '100%';
            this.canvas.style.height = '100%';
            this.canvas.style.zIndex = canvasConfig?.zIndex ? canvasConfig.zIndex.toString() : '0';
            document.body.appendChild(this.canvas);
        }

        if (canvasConfig && canvasConfig.backgroundImage) {
            this.canvas.style.background = `url(${canvasConfig.backgroundImage})`;
            this.canvas.style['background-size'] = 'cover';
            this.canvas.style['background-position'] = 'center';
        } else {
            this.canvas.style.background = 'transparent';
        }

        this.canvas.style['touch-action'] = 'none';
        this.canvas.style['object-fit'] = 'cover';

        this._pixelRatio = canvasConfig?.devicePixelRatio || window.devicePixelRatio || 1;
        this._pixelRatio = Math.min(this._pixelRatio, 2.0);

        this.context = this.canvas.getContext('webgpu');
        this.context.configure({
            device,
            format: presentationFormat,
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
            alphaMode: 'premultiplied',
            colorSpace: `srgb`,
        });

        this._resizeEvent = new CResizeEvent(CResizeEvent.RESIZE, { width: this.windowWidth, height: this.windowHeight });

        const resizeObserver = new ResizeObserver(() => {
            this.updateSize();
            Texture.destroyTexture();
        });
        resizeObserver.observe(this.canvas);
        this.updateSize();
    }

    public updateSize(): void {
        let w = Math.floor(this.canvas.clientWidth * this.pixelRatio);
        let h = Math.floor(this.canvas.clientHeight * this.pixelRatio);
        if (w !== this.windowWidth || h !== this.windowHeight) {
            this.canvas.width = this.windowWidth = w;
            this.canvas.height = this.windowHeight = h;
            this.presentationSize[0] = this.windowWidth;
            this.presentationSize[1] = this.windowHeight;
            this.aspect = this.windowWidth / this.windowHeight;
            this._resizeEvent.data.width = this.windowWidth;
            this._resizeEvent.data.height = this.windowHeight;
            this.dispatchEvent(this._resizeEvent);
        }
    }
}

/**
 * Device-level WebGPU context (adapter, device) shared across all Engine3D instances.
 * Per-canvas state is in {@link CanvasContext}.
 * The convenience getters (context, presentationSize, etc.) delegate to the currently
 * active CanvasContext so that existing code using `webGPUContext.presentationSize` etc.
 * continues to work without modification.
 * @internal
 */
export class Context3D extends CEventDispatcher {
    public adapter: GPUAdapter;
    public device: GPUDevice;
    public presentationFormat: GPUTextureFormat;
    private _activeCanvasContext: CanvasContext;

    // ── Backward-compat proxy getters ───────────────────────────────────────
    public get context(): GPUCanvasContext {
        return this._activeCanvasContext?.context;
    }

    public get presentationSize(): number[] {
        return this._activeCanvasContext?.presentationSize ?? [0, 0];
    }

    public get canvas(): HTMLCanvasElement {
        return this._activeCanvasContext?.canvas;
    }

    public get windowWidth(): number {
        return this._activeCanvasContext?.windowWidth ?? 0;
    }

    public get windowHeight(): number {
        return this._activeCanvasContext?.windowHeight ?? 0;
    }

    public get aspect(): number {
        return this._activeCanvasContext?.aspect ?? 1;
    }

    public get canvasConfig(): CanvasConfig {
        return this._activeCanvasContext?.canvasConfig;
    }

    public get pixelRatio(): number {
        return this._activeCanvasContext?.pixelRatio ?? 1;
    }

    /** The CanvasContext currently being rendered to. */
    public get activeCanvasContext(): CanvasContext {
        return this._activeCanvasContext;
    }

    /**
     * Switch which canvas is "active" before an Engine3D instance renders its frame.
     * This keeps existing code that reads `webGPUContext.presentationSize` etc. working.
     */
    public setActiveCanvasContext(ctx: CanvasContext): void {
        this._activeCanvasContext = ctx;
    }

    /**
     * Initialize the WebGPU device (once) and create the first CanvasContext.
     * Calling this again on an already-initialized Context3D only creates a new
     * CanvasContext; it does NOT re-request the adapter/device.
     */
    async init(canvasConfig?: CanvasConfig): Promise<boolean> {
        if (navigator.gpu === undefined) {
            throw new Error('Your browser does not support WebGPU!');
        }

        // Request adapter + device only once.
        if (!this.device) {
            this.adapter = await navigator.gpu.requestAdapter({
                powerPreference: 'high-performance',
            });

            if (this.adapter == null) {
                throw new Error('Your browser does not support WebGPU!');
            }

            this.device = await this.adapter.requestDevice({
                requiredFeatures: [
                    'bgra8unorm-storage',
                    'depth-clip-control',
                    'depth32float-stencil8',
                    'indirect-first-instance',
                    'rg11b10ufloat-renderable',
                ],
                requiredLimits: {
                    minUniformBufferOffsetAlignment: 256,
                    maxStorageBufferBindingSize: this.adapter.limits.maxStorageBufferBindingSize,
                },
            });

            if (this.device == null) {
                throw new Error('Your browser does not support WebGPU!');
            }

            this.device.label = 'device';
            this.presentationFormat = navigator.gpu.getPreferredCanvasFormat();
        }

        const canvasCtx = new CanvasContext();
        await canvasCtx.init(canvasConfig ?? {}, this.device, this.presentationFormat);
        this._activeCanvasContext = canvasCtx;
        return true;
    }

    /**
     * Create an additional CanvasContext that shares the existing GPU device.
     * The device must already be initialized via `init()`.
     */
    async createCanvasContext(canvasConfig?: CanvasConfig): Promise<CanvasContext> {
        if (!this.device) {
            throw new Error('WebGPU device not initialized. Call Engine3D.init() first.');
        }
        const ctx = new CanvasContext();
        await ctx.init(canvasConfig ?? {}, this.device, this.presentationFormat);
        return ctx;
    }

    /** @deprecated Use `activeCanvasContext.updateSize()` or let the ResizeObserver handle it. */
    public updateSize(): void {
        this._activeCanvasContext?.updateSize();
    }
}

/**
 * @internal
 * Shared singleton that holds the WebGPU device.
 * Per-canvas rendering state lives in CanvasContext instances owned by each Engine3D instance.
 */
export let webGPUContext = new Context3D();
