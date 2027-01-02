import { webGPUContext } from '../gfx/graphics/webGpu/Context3D';

/**
 * Turn static fields of `owner` into per-GPUDevice fields.
 *
 * GPU objects (pipelines, buffers, bind group layouts ...) can only be used with the device that created them.
 * Every Engine3D instance owns its own device, so static caches holding such objects must not be shared.
 * The fields become accessors that read / write the state of the current `webGPUContext.device`;
 * the first access for a device creates the state with the given factories. Call right after the class declaration.
 * @internal
 */
export function scopeStaticsByDevice(owner: Function, defs: { [key: string]: () => any }) {
    const keys = Object.keys(defs);
    const states = new WeakMap<object, any>();
    const getState = () => {
        const device: object = webGPUContext.device;
        let s = states.get(device);
        if (!s) {
            s = {};
            for (let i = 0; i < keys.length; i++) s[keys[i]] = defs[keys[i]]();
            states.set(device, s);
        }
        return s;
    };
    for (const key of keys) {
        Object.defineProperty(owner, key, {
            configurable: true,
            enumerable: true,
            get() { return getState()[key]; },
            set(v) { getState()[key] = v; },
        });
    }
}
