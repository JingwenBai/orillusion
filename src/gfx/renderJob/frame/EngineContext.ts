import { ViewQuad } from '../../../core/ViewQuad';
import { RenderTexture } from '../../../textures/RenderTexture';

/**
 * Per-Engine3D-instance render resource context.
 * Avoids global static state so multiple Engine3D instances can coexist.
 * @internal
 */
export class EngineContext {
    public gBufferMap: Map<string, any> = new Map();
    public rtTextureMap: Map<string, RenderTexture> = new Map();
    public rtViewQuad: Map<string, ViewQuad> = new Map();
}

/**
 * The EngineContext that is currently being rendered.
 * Engine3D sets this before each render frame so that GBufferFrame and
 * RTResourceMap route to the right per-instance maps.
 * @internal
 */
export let activeEngineContext: EngineContext = new EngineContext();

/**
 * @internal
 */
export function setActiveEngineContext(ctx: EngineContext) {
    activeEngineContext = ctx;
}
