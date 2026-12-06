/**
 * Lightweight registry for per-engine-instance state.
 * No complex imports to avoid circular dependencies.
 * @internal
 */

let _activeContext: any = null;
const _viewEngineMap = new Map<any, any>();

export const EngineRegistry = {
    get active(): any {
        return _activeContext;
    },

    setActive(ctx: any) {
        _activeContext = ctx;
    },

    /**
     * Register a view→engine mapping.
     * Called by Engine3D.startRenderView / startRenderViews.
     */
    register(view: any, engine: any) {
        _viewEngineMap.set(view, engine);
    },

    unregister(view: any) {
        _viewEngineMap.delete(view);
    },

    getByView(view: any): any {
        // Prefer the view's own engine reference if available
        return view?.engine ?? _viewEngineMap.get(view) ?? null;
    },

    getByScene(scene: any): any {
        if (scene?.view) {
            return scene.view.engine ?? _viewEngineMap.get(scene.view) ?? null;
        }
        return null;
    },
};
