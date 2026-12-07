import type { Engine3D } from '../Engine3D';

let _activeEngine: Engine3D = null;

export function getActiveEngine(): Engine3D {
    return _activeEngine;
}

export function setActiveEngine(engine: Engine3D): void {
    _activeEngine = engine;
}
