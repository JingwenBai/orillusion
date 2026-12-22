import { EngineRegistry } from "../../util/EngineRegistry";
import { ITexture } from "../../gfx/graphics/webGpu/core/texture/ITexture";
import { Texture } from "../../gfx/graphics/webGpu/core/texture/Texture";
import { GPUAddressMode } from "../../gfx/graphics/webGpu/WebGPUConst";
import { BitmapTexture2D } from "../../textures/BitmapTexture2D";
import { BitmapTexture2DArray } from "../../textures/BitmapTexture2DArray";

/**
 * Per-engine IES state. Stored on the owning Engine3D instance so that
 * multiple engines never share IES textures or the "use IES" shader flag.
 * @internal
 */
export interface IESState {
    use: boolean;
    iesTexture: BitmapTexture2DArray;
    ies_list: IESProfiles[];
}

export class IESProfiles {
    private static _fallbackState: IESState = { use: false, iesTexture: null, ies_list: [] };

    /**
     * Get the IES state of the given engine (defaults to the currently active engine).
     * @internal
     */
    public static getState(engine?: any): IESState {
        engine ??= EngineRegistry.active;
        if (!engine) return this._fallbackState;
        return (engine._iesState ||= { use: false, iesTexture: null, ies_list: [] });
    }

    public static get use(): boolean { return this.getState().use; }
    public static set use(v: boolean) { this.getState().use = v; }
    public static get iesTexture(): BitmapTexture2DArray { return this.getState().iesTexture; }
    public static set iesTexture(v: BitmapTexture2DArray) { this.getState().iesTexture = v; }
    public static get ies_list(): IESProfiles[] { return this.getState().ies_list; }
    public static set ies_list(v: IESProfiles[]) { this.getState().ies_list = v; }

    private _iesTexture: Texture;
    public index: number = 0;
    constructor() {
    }

    /**
     * create ies image from ies file
     */
    private generateIES(file: any) {
        //TODO add create ies image from ies file
    }

    public set IESTexture(texture: Texture) {
        this._iesTexture = texture;
        texture.addressModeU = GPUAddressMode.repeat;
        texture.addressModeV = GPUAddressMode.repeat;
        texture.addressModeW = GPUAddressMode.repeat;
        if (IESProfiles.ies_list.indexOf(this) == -1) {
            this.index = IESProfiles.ies_list.length;
            IESProfiles.ies_list.push(this);
            if (!IESProfiles.iesTexture) {
                IESProfiles.create(texture.width, texture.height);
            }
            IESProfiles.iesTexture.addTexture(texture as BitmapTexture2D);
        }
    }

    public get IESTexture(): Texture {
        return this._iesTexture;
    }

    public static create(width: number, height: number) {
        let count = 48;
        this.iesTexture = new BitmapTexture2DArray(width, height, count);
    }
}