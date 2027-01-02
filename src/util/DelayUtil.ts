import { EngineContext } from '../core/EngineContext';

export let setTimeDelay = async function (ms: number) {

    const ctx = EngineContext.current;
    return new Promise((resolve, reject) => {
        setTimeout(() => {
            // continue the awaiting code inside the engine that started the delay
            if (!ctx.destroyed) ctx.activate();
            resolve(true);
        }, ms);
    })

};


export let setFrameDelay = async function (frame: number) {
    const ctx = EngineContext.current;
    return new Promise((resolve, reject) => {
        frame = Math.max(1, frame);
        let callback = function () {
            if (frame < 0) {
                if (!ctx.destroyed) ctx.activate();
                resolve(true);
            } else {
                requestAnimationFrame(callback);
            }
            frame--;
        }
        requestAnimationFrame(callback);
    })

};