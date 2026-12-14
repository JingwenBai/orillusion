import { Engine3D } from '../../../../../Engine3D';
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

    // ===== STATIC PROXY =====

    private static get _c(): ShaderUtil {
        return Engine3D._current?.shaderUtil;
    }

    public static get renderShaderModulePool(): Map<string, GPUShaderModule> {
        return ShaderUtil._c?.renderShaderModulePool;
    }

    public static get renderShader(): Map<string, RenderShaderPass> {
        return ShaderUtil._c?.renderShader;
    }

    public static init() {
        ShaderUtil._c?.init();
    }

    // ===== INSTANCE MEMBERS =====

    public renderShaderModulePool: Map<string, GPUShaderModule>;
    public renderShader: Map<string, RenderShaderPass>;

    // ===== INSTANCE METHODS =====

    public init() {
        this.renderShaderModulePool = new Map<string, GPUShaderModule>();
        this.renderShader = new Map<string, RenderShaderPass>();
    }
}
