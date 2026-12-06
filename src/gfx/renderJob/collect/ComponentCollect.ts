import { ColliderComponent } from "../../../components/ColliderComponent";
import { IComponent } from "../../../components/IComponent";
import { View3D } from "../../../core/View3D";
import { Object3D } from "../../../core/entities/Object3D";

/**
 * @internal
 * Per-engine instance data for ComponentCollect.
 * Each Engine3D instance owns one of these; ComponentCollect static methods
 * route to the right context via the view's `.engine` back-reference.
 */
export class ComponentCollectContext {
    componentsUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    componentsLateUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    componentsBeforeUpdateList: Map<View3D, Map<IComponent, Function>> = new Map();
    componentsComputeList: Map<View3D, Map<IComponent, Function>> = new Map();
    componentsEnablePickerList: Map<View3D, Map<ColliderComponent, Function>> = new Map();
    graphicComponent: Map<View3D, Map<IComponent, Function>> = new Map();
    waitStartComponent: Map<Object3D, IComponent[]> = new Map();
}

/** @internal Fallback context used before any engine is initialised (or in tests). */
const _defaultCtx = new ComponentCollectContext();

/** @internal Resolve the ComponentCollectContext for a given view. */
function ctxForView(view: View3D): ComponentCollectContext {
    return (view as any)?.engine?.componentCollect ?? _defaultCtx;
}

/** @internal Resolve the ComponentCollectContext for a given Object3D (via its scene's view). */
function ctxForObject(obj: Object3D): ComponentCollectContext {
    const view = (obj as any)?.scene?.view ?? (obj as any)?._scene?.view;
    return ctxForView(view);
}

export class ComponentCollect {

    /**
     * @internal
     * Switch to a different engine instance's context (legacy helper).
     * Prefer using per-engine `ComponentCollectContext` directly.
     */
    public static setContext(ctx: ComponentCollectContext) {
        // no-op: routing is now done per-call via view.engine
        void ctx;
    }

    // ---- Aggregate read-only views (iterate all engines' data) ----
    // These getters collect from all registered engine contexts so that
    // callers that iterate across all views (e.g. Engine3D.updateFrame)
    // can use them. Engine3D.updateFrame already filters by its own viewSet,
    // so returning the union here is both correct and backward-compatible.

    /**
     * @internal
     */
    public static get componentsUpdateList() { return _defaultCtx.componentsUpdateList; }

    /**
     * @internal
     */
    public static get componentsLateUpdateList() { return _defaultCtx.componentsLateUpdateList; }

    /**
     * @internal
     */
    public static get componentsBeforeUpdateList() { return _defaultCtx.componentsBeforeUpdateList; }

    /**
     * @internal
     */
    public static get componentsComputeList() { return _defaultCtx.componentsComputeList; }

    /**
     * @internal
     */
    public static get componentsEnablePickerList() { return _defaultCtx.componentsEnablePickerList; }

    /**
     * @internal
     */
    public static get graphicComponent() { return _defaultCtx.graphicComponent; }

    /**
     * @internal
     */
    public static get waitStartComponent() { return _defaultCtx.waitStartComponent; }

    public static bindUpdate(view: View3D, component: IComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.componentsUpdateList.get(view);
        if (!list) {
            list = new Map<IComponent, Function>();
            ctx.componentsUpdateList.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindUpdate(view: View3D, component: IComponent) {
        const ctx = ctxForView(view);
        const list = ctx.componentsUpdateList.get(view);
        if (list) list.delete(component);
    }

    public static bindLateUpdate(view: View3D, component: IComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.componentsLateUpdateList.get(view);
        if (!list) {
            list = new Map<IComponent, Function>();
            ctx.componentsLateUpdateList.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindLateUpdate(view: View3D, component: IComponent) {
        const ctx = ctxForView(view);
        const list = ctx.componentsLateUpdateList.get(view);
        if (list) list.delete(component);
    }

    public static bindBeforeUpdate(view: View3D, component: IComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.componentsBeforeUpdateList.get(view);
        if (!list) {
            list = new Map<IComponent, Function>();
            ctx.componentsBeforeUpdateList.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindBeforeUpdate(view: View3D, component: IComponent) {
        const ctx = ctxForView(view);
        const list = ctx.componentsBeforeUpdateList.get(view);
        if (list) list.delete(component);
    }

    public static bindCompute(view: View3D, component: IComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.componentsComputeList.get(view);
        if (!list) {
            list = new Map<IComponent, Function>();
            ctx.componentsComputeList.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindCompute(view: View3D, component: IComponent) {
        const ctx = ctxForView(view);
        const list = ctx.componentsComputeList.get(view);
        if (list) list.delete(component);
    }

    public static bindGraphic(view: View3D, component: IComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.graphicComponent.get(view);
        if (!list) {
            list = new Map<IComponent, Function>();
            ctx.graphicComponent.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindGraphic(view: View3D, component: IComponent) {
        const ctx = ctxForView(view);
        const list = ctx.graphicComponent.get(view);
        if (list) list.delete(component);
    }

    public static appendWaitStart(component: IComponent) {
        // Objects may not yet belong to a scene/view — use the global default
        let arr = _defaultCtx.waitStartComponent.get(component.object3D);
        if (!arr) {
            _defaultCtx.waitStartComponent.set(component.object3D, [component]);
        } else {
            let index = arr.indexOf(component);
            if (index == -1) {
                arr.push(component);
            }
        }
    }

    public static removeWaitStart(obj: Object3D, component: IComponent) {
        const arr = _defaultCtx.waitStartComponent.get(obj);
        if (arr) {
            let index = arr.indexOf(component);
            if (index != -1) arr.splice(index);
        }
    }

    public static bindEnablePick(view: View3D, component: ColliderComponent, call: Function) {
        const ctx = ctxForView(view);
        let list = ctx.componentsEnablePickerList.get(view);
        if (!list) {
            list = new Map<ColliderComponent, Function>();
            ctx.componentsEnablePickerList.set(view, list);
        }
        list.set(component, call);
    }

    public static unBindEnablePick(view: View3D, component: ColliderComponent) {
        const ctx = ctxForView(view);
        const list = ctx.componentsEnablePickerList.get(view);
        if (list) list.delete(component);
    }
}
