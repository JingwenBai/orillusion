import { EngineContext } from '../core/EngineContext';

/**
 * Tool of time
 * @group Util
 */
export class Time {
    /**
     * The time the engine has been running
     */
    public static get time(): number { return EngineContext.current.time.time; }
    public static set time(v: number) { EngineContext.current.time.time = v; }
    /**
     * the frame count engine is running
     */
    public static get frame(): number { return EngineContext.current.time.frame; }
    public static set frame(v: number) { EngineContext.current.time.frame = v; }
    /**
     * Time from previous frame to present
     */
    public static get delta(): number { return EngineContext.current.time.delta; }
    public static set delta(v: number) { EngineContext.current.time.delta = v; }

    /**
     * @internal
     * @param label
     */
    public static start(label: string) {
        const t = EngineContext.current.time;
        t.startTime = performance.now();
        t.timeLabel = label;
    }

    /**
     * @internal
     */
    public static end() {
        const t = EngineContext.current.time;
        console.log(t.timeLabel, performance.now() - t.startTime);
    }
}
