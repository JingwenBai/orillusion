/**
 * Transitional helper for running several engine instances in one page.
 *
 * Many engine classes still keep GPU-device-bound state in `static` fields.
 * A StaticStateScope owns one private copy of those fields per engine
 * instance and swaps them in/out of the classes when an instance is
 * activated, so every instance sees its own state.
 * @internal
 */
type Slot = { target: any; key: string; pristine: () => any };

const slots: Slot[] = [];

/**
 * Register static fields that must be isolated per engine instance.
 * `pristine` creates the initial value for a new instance (default: the value at registration time,
 * Map/Set/Array/plain-object values are re-created empty).
 */
export function registerInstanceStatics(target: any, keys: string[], factory?: () => any) {
    for (const key of keys) {
        const init = target[key];
        let pristine: () => any;
        if (factory) pristine = factory;
        else if (init instanceof Map) pristine = () => new Map();
        else if (init instanceof Set) pristine = () => new Set();
        else if (Array.isArray(init)) pristine = () => [];
        else if (init && typeof init === 'object' && init.constructor === Object) pristine = () => ({});
        else pristine = () => init;
        slots.push({ target, key, pristine });
    }
}

export class StaticStateScope {
    private _values: any[];

    constructor() {
        this._values = slots.map(s => s.pristine());
    }

    /** write this scope's values into the static fields */
    public enter() {
        // slots registered after construction get a fresh value
        for (let i = this._values.length; i < slots.length; i++) this._values[i] = slots[i].pristine();
        for (let i = 0; i < slots.length; i++) slots[i].target[slots[i].key] = this._values[i];
    }

    /** save the current static fields back into this scope */
    public leave() {
        for (let i = 0; i < slots.length; i++) this._values[i] = slots[i].target[slots[i].key];
    }
}
