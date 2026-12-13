import { RenderShaderPass } from "../RenderShaderPass";

export type VertexPart = {
    name: string;
    vertex_in_struct: string;
    vertex_out_struct: string;
    vertex_buffer: string;
    vertex_fun: string;
    vertex_out: string;
}

export type FragmentPart = {
    name: string;
    fs_textures: string;
    fs_frament: string;
    fs_normal: string;
    fs_shadow: string;
    fs_buffer: string;
    fs_frameBuffers: string;
}

export class ShaderUtil {
    // ===== Instance state =====
    public renderShaderModulePool: Map<string, GPUShaderModule>;
    public renderShader: Map<string, RenderShaderPass>;

    constructor() {
        this.renderShaderModulePool = new Map<string, GPUShaderModule>();
        this.renderShader = new Map<string, RenderShaderPass>();
    }

    // ===== Static singleton (backward compat) =====
    private static _instance: ShaderUtil;

    public static get instance(): ShaderUtil {
        if (!this._instance) {
            this._instance = new ShaderUtil();
        }
        return this._instance;
    }

    public static set instance(v: ShaderUtil) {
        this._instance = v;
    }

    // Static data getters delegate to singleton
    public static get renderShaderModulePool(): Map<string, GPUShaderModule> {
        return ShaderUtil.instance.renderShaderModulePool;
    }

    public static get renderShader(): Map<string, RenderShaderPass> {
        return ShaderUtil.instance.renderShader;
    }

    // ===== Static methods delegate to instance =====

    public static init() {
        ShaderUtil.instance.init();
    }

    // ===== Instance methods =====

    public init() {
        this.renderShaderModulePool = new Map<string, GPUShaderModule>();
        this.renderShader = new Map<string, RenderShaderPass>();
    }
}
