let _active: any = null;

export const EngineContext = {
    get active(): any { return _active; },
    setActive(engine: any): void { _active = engine; }
};
