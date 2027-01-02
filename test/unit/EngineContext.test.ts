import assert from 'node:assert/strict';
import { EngineContext, scopeStatics, scopeSingleton } from '../../src/core/EngineContext.ts';

class Counter { static n: number; static list: number[]; }
scopeStatics(Counter, { n: () => 0, list: () => [] });

class Svc { v = Math.random(); }
let svc: Svc;
scopeSingleton(Svc, () => new Svc(), (i) => { svc = i; });

const a = new EngineContext('a');
const b = new EngineContext('b');

// statics are isolated per context
a.run(() => { Counter.n = 5; Counter.list.push(1); });
b.run(() => { assert.equal(Counter.n, 0); assert.deepEqual(Counter.list, []); Counter.n = 9; });
a.run(() => { assert.equal(Counter.n, 5); assert.deepEqual(Counter.list, [1]); });
b.run(() => assert.equal(Counter.n, 9));

// live-binding singletons follow the active context
let sa: Svc, sb: Svc;
a.run(() => { sa = svc; });
b.run(() => { sb = svc; });
assert.notEqual(sa, sb);
a.run(() => assert.equal(svc, sa));

// run restores previous context, nested run works
a.activate();
b.run(() => assert.equal(EngineContext.current, b));
assert.equal(EngineContext.current, a);

// async interleaving: each loop re-activates after its await and never sees the other's state
async function loop(ctx: EngineContext, id: number, out: number[]) {
    ctx.activate();
    Counter.n = id;
    for (let i = 0; i < 5; i++) {
        await new Promise(r => setTimeout(r, id));
        ctx.activate();
        assert.equal(Counter.n, id);
        out.push(id);
    }
}
const o: number[] = [];
await Promise.all([loop(a, 1, o), loop(b, 2, o)]);
assert.equal(o.length, 10);

// bind
let seen: EngineContext;
const fn = b.bind(() => { seen = EngineContext.current; });
a.activate(); fn();
assert.equal(seen, b);

// destroy: disposers run, destroyed context cannot be activated, bound callbacks become no-ops
let disposed = false;
const c = new EngineContext('c');
c.addDisposer(() => { disposed = true; });
const cf = c.bind(() => { throw new Error('should not run'); });
c.destroy();
assert.ok(disposed);
assert.throws(() => c.activate());
cf();

console.log('EngineContext tests passed');
