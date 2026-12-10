/**
 * Tool of time
 * @group Util
 */
export class Time {
    /**
     * The time the engine has been running (instance)
     */
    public time: number = 0;
    /**
     * the frame count engine is running (instance)
     */
    public frame: number = 0;
    /**
     * Time from previous frame to present (instance)
     */
    public delta: number = 0;

    private _startTime: number = 0;
    private _timeLabel: string = ``;

    /**
     * @internal
     */
    public start(label: string) {
        this._startTime = performance.now();
        this._timeLabel = label;
    }

    /**
     * @internal
     */
    public end() {
        console.log(this._timeLabel, performance.now() - this._startTime);
    }

    /** @internal The active Time instance for the current engine frame */
    private static _active: Time = new Time();

    /** @internal Called by Engine3D before each frame to activate this engine's Time instance */
    public static _activate(instance: Time): void {
        Time._active = instance;
    }

    // Static compat wrappers — delegate to the currently active engine's Time instance
    public static get time(): number { return Time._active.time; }
    public static set time(v: number) { Time._active.time = v; }
    public static get frame(): number { return Time._active.frame; }
    public static set frame(v: number) { Time._active.frame = v; }
    public static get delta(): number { return Time._active.delta; }
    public static set delta(v: number) { Time._active.delta = v; }
    public static start(label: string) { Time._active.start(label); }
    public static end() { Time._active.end(); }
}
