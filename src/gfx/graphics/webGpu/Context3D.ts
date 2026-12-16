import { CEvent, Texture } from '../../..';
import { CEventDispatcher } from '../../../event/CEventDispatcher';
import { CResizeEvent } from '../../../event/CResizeEvent';
import { CanvasConfig } from './CanvasConfig';

/**
 * Per-canvas state entry
 * @internal
 */
interface CanvasEntry {
    canvas: HTMLCanvasElement;
    context: GPUCanvasContext;
    windowWidth: number;
    windowHeight: number;
    presentationSize: number[];
    aspect: number;
    pixelRatio: number;
    canvasConfig: CanvasConfig | undefined;
}

/**
 * @internal
 */
export class Context3D extends CEventDispatcher {

    public adapter: GPUAdapter;
    public device: GPUDevice;
    public presentationFormat: GPUTextureFormat;

    private _canvases: Map<string, CanvasEntry> = new Map();
    private _activeEntry: CanvasEntry | null = null;
    private _resizeEvent: CEvent;

    public get pixelRatio(): number {
        return this._activeEntry?.pixelRatio ?? 1.0;
    }

    public get canvas(): HTMLCanvasElement {
        return this._activeEntry!.canvas;
    }

    public get context(): GPUCanvasContext {
        return this._activeEntry!.context;
    }

    public get aspect(): number {
        return this._activeEntry?.aspect ?? 1;
    }

    public get presentationSize(): number[] {
        return this._activeEntry?.presentationSize ?? [0, 0];
    }

    public get windowWidth(): number {
        return this._activeEntry?.windowWidth ?? 0;
    }

    public get windowHeight(): number {
        return this._activeEntry?.windowHeight ?? 0;
    }

    public get canvasConfig(): CanvasConfig | undefined {
        return this._activeEntry?.canvasConfig;
    }

    /**
     * Set the active canvas by ID; subsequent property reads and updateSize() will use this canvas.
     */
    public setActiveCanvas(id: string): void {
        const entry = this._canvases.get(id);
        if (entry) {
            this._activeEntry = entry;
        } else {
            console.warn(`Context3D.setActiveCanvas: canvas '${id}' not found`);
        }
    }

    /**
     * Configure canvas by CanvasConfig. Initializes the shared GPU adapter/device on first call.
     * @param canvasConfig
     * @returns
     */
    async init(canvasConfig?: CanvasConfig): Promise<boolean> {
        const DEFAULT_ID = '__default__';

        const canvas = this._setupCanvas(canvasConfig);

        // check webgpu support
        if (navigator.gpu === undefined) {
            throw new Error('Your browser does not support WebGPU!');
        }

        // Request adapter and device only once
        if (!this.adapter) {
            this.adapter = await navigator.gpu.requestAdapter({
                powerPreference: 'high-performance',
            });

            if (this.adapter == null) {
                throw new Error('Your browser does not support WebGPU!');
            }

            this.device = await this.adapter.requestDevice({
                requiredFeatures: [
                    "bgra8unorm-storage",
                    "depth-clip-control",
                    "depth32float-stencil8",
                    "indirect-first-instance",
                    "rg11b10ufloat-renderable",
                ],
                requiredLimits: {
                    minUniformBufferOffsetAlignment: 256,
                    maxStorageBufferBindingSize: this.adapter.limits.maxStorageBufferBindingSize
                }
            });

            if (this.device == null) {
                throw new Error('Your browser does not support WebGPU!');
            }

            this.device.label = 'device';
            this.presentationFormat = navigator.gpu.getPreferredCanvasFormat();
        }

        const pixelRatio = Math.min(canvasConfig?.devicePixelRatio || window.devicePixelRatio || 1, 2.0);

        const gpuContext = canvas.getContext('webgpu');
        gpuContext.configure({
            device: this.device,
            format: this.presentationFormat,
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
            alphaMode: 'premultiplied',
            colorSpace: `srgb`
        });

        const entry: CanvasEntry = {
            canvas,
            context: gpuContext,
            windowWidth: 0,
            windowHeight: 0,
            presentationSize: [0, 0],
            aspect: 1,
            pixelRatio,
            canvasConfig,
        };

        this._canvases.set(DEFAULT_ID, entry);
        this._activeEntry = entry;

        this._resizeEvent = new CResizeEvent(CResizeEvent.RESIZE, { width: 0, height: 0 });

        const resizeObserver = new ResizeObserver(() => {
            this._updateEntrySize(entry);
            Texture.destroyTexture();
        });
        resizeObserver.observe(canvas);
        this._updateEntrySize(entry);

        return true;
    }

    /**
     * Initialize an additional canvas for a new engine instance.
     * The shared GPU adapter/device must already exist (call Engine3D.init first,
     * or use Engine3D.create() which handles ordering automatically).
     */
    async initCanvas(id: string, canvasConfig?: CanvasConfig): Promise<boolean> {
        if (!this.device) {
            throw new Error('Context3D: shared GPU device not initialized. Call init() first.');
        }
        if (this._canvases.has(id)) {
            console.warn(`Context3D.initCanvas: canvas '${id}' already registered`);
            this.setActiveCanvas(id);
            return true;
        }

        const canvas = this._setupCanvas(canvasConfig);
        const pixelRatio = Math.min(canvasConfig?.devicePixelRatio || window.devicePixelRatio || 1, 2.0);

        const gpuContext = canvas.getContext('webgpu');
        gpuContext.configure({
            device: this.device,
            format: this.presentationFormat,
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
            alphaMode: 'premultiplied',
            colorSpace: `srgb`
        });

        const entry: CanvasEntry = {
            canvas,
            context: gpuContext,
            windowWidth: 0,
            windowHeight: 0,
            presentationSize: [0, 0],
            aspect: 1,
            pixelRatio,
            canvasConfig,
        };

        this._canvases.set(id, entry);
        this._activeEntry = entry;

        const resizeObserver = new ResizeObserver(() => {
            this._updateEntrySize(entry);
            Texture.destroyTexture();
        });
        resizeObserver.observe(canvas);
        this._updateEntrySize(entry);

        return true;
    }

    /**
     * Remove a registered canvas (and release its GPU context).
     */
    public removeCanvas(id: string): void {
        const entry = this._canvases.get(id);
        if (entry) {
            entry.context.unconfigure();
            this._canvases.delete(id);
            if (this._activeEntry === entry) {
                // Fall back to first remaining canvas
                const first = this._canvases.values().next().value;
                this._activeEntry = first ?? null;
            }
        }
    }

    private _setupCanvas(canvasConfig?: CanvasConfig): HTMLCanvasElement {
        let canvas: HTMLCanvasElement;
        if (canvasConfig && canvasConfig.canvas) {
            canvas = canvasConfig.canvas;
            if (canvas === null) {
                throw new Error('no Canvas');
            }
            if (!canvas.style.width)
                canvas.style.width = canvas.width + 'px';
            if (!canvas.style.height)
                canvas.style.height = canvas.height + 'px';
        } else {
            canvas = document.createElement('canvas');
            canvas.style.position = `absolute`;
            canvas.style.top = '0px';
            canvas.style.left = '0px';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.zIndex = canvasConfig?.zIndex ? canvasConfig.zIndex.toString() : '0';
            document.body.appendChild(canvas);
        }

        if (canvasConfig && canvasConfig.backgroundImage) {
            canvas.style.background = `url(${canvasConfig.backgroundImage})`;
            canvas.style['background-size'] = 'cover';
            canvas.style['background-position'] = 'center';
        } else {
            canvas.style.background = 'transparent';
        }

        canvas.style['touch-action'] = 'none';
        canvas.style['object-fit'] = 'cover';
        return canvas;
    }

    private _updateEntrySize(entry: CanvasEntry): void {
        const w = Math.floor(entry.canvas.clientWidth * entry.pixelRatio);
        const h = Math.floor(entry.canvas.clientHeight * entry.pixelRatio);
        if (w !== entry.windowWidth || h !== entry.windowHeight) {
            entry.canvas.width = entry.windowWidth = w;
            entry.canvas.height = entry.windowHeight = h;
            entry.presentationSize[0] = w;
            entry.presentationSize[1] = h;
            entry.aspect = w / h;

            if (this._resizeEvent) {
                this._resizeEvent.data.width = w;
                this._resizeEvent.data.height = h;
                this.dispatchEvent(this._resizeEvent);
            }
        }
    }

    public updateSize() {
        if (this._activeEntry) {
            this._updateEntrySize(this._activeEntry);
        }
    }
}

/**
 * @internal
 */
export let webGPUContext = new Context3D();
