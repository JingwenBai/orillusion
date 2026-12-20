import { EngineContext } from '../EngineContext';

/** per-engine state of Time @internal */
class TimeState {
    time: number = 0;
    frame: number = 0;
    delta: number = 0;
    _startTime: number = 0;
    _timeLabel: string = ``;
}

/**
 * Tool of time
 * @group Util
 */
export class Time {
    /**
     * The time the engine has been running
     */
    public static get time(): number { return EngineContext.state(TimeState).time; }
    public static set time(v: number) { EngineContext.state(TimeState).time = v; }
    /**
     * the frame count engine is running
     */
    public static get frame(): number { return EngineContext.state(TimeState).frame; }
    public static set frame(v: number) { EngineContext.state(TimeState).frame = v; }
    /**
     * Time from previous frame to present
     */
    public static get delta(): number { return EngineContext.state(TimeState).delta; }
    public static set delta(v: number) { EngineContext.state(TimeState).delta = v; }

    private static get _startTime(): number { return EngineContext.state(TimeState)._startTime; }
    private static set _startTime(v: number) { EngineContext.state(TimeState)._startTime = v; }
    private static get _timeLabel(): string { return EngineContext.state(TimeState)._timeLabel; }
    private static set _timeLabel(v: string) { EngineContext.state(TimeState)._timeLabel = v; }
    /**
     * @internal
     * @param label
     */
    public static start(label: string) {
        this._startTime = performance.now();
        this._timeLabel = label;
    }

    /**
     * @internal
     */
    public static end() {
        console.log(this._timeLabel, performance.now() - this._startTime);
    }
}
