import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { finishedTaskSet } from './completionCelebration.ts';
const pending = [{id:'a',completed:true},{id:'b',completed:false}];
const done = pending.map(task => ({...task,completed:true}));
assert(finishedTaskSet(pending, done));
assert(!finishedTaskSet([], done), 'initial load does not celebrate');
assert(!finishedTaskSet(done, done), 'rerenders do not repeat');
assert(!finishedTaskSet(pending, [done[0]]), 'deletion does not celebrate');
assert(!finishedTaskSet(pending, [{id:'x',completed:true},done[0]]), 'changing task set does not celebrate');
assert(!finishedTaskSet(done, pending), 'undo does not celebrate');
assert(finishedTaskSet(pending, done), 'completion after undo can celebrate');
console.log('Completion celebration transition tests passed');

function fixture(group = false, reducedMotion = false) {
  const slots: any[] = [], effects: any[] = [], pendingEffects: (() => void)[] = [];
  const timers = new Map<number, () => void>(), announcements: string[] = [], animations: any[] = [];
  let cursor = 0, timerId = 0, dirty = false, reduceMotion = reducedMotion;
  const react = {
    useRef: (value: any) => { const i = cursor++; return slots[i] ??= { current: value }; },
    useState: (initial: any) => {
      const i = cursor++; slots[i] ??= { value: initial };
      return [slots[i].value, (value: any) => { if (value !== slots[i].value) { slots[i].value = value; dirty = true; } }];
    },
    useMemo: (make: () => any) => make(),
    useEffect: (effect: () => any, deps: any[]) => {
      const i = cursor++, previous = effects[i];
      if (previous && deps.every((value, j) => Object.is(value, previous.deps[j]))) return;
      pendingEffects.push(() => { previous?.cleanup?.(); effects[i] = { deps, cleanup: effect() }; });
    },
  };
  class Value {
    value: number;
    constructor(value: number) { this.value = value; }
    setValue(value: number) { this.value = value; }
    stopAnimation() {}
    interpolate(config: any) { return config; }
  }
  const jsx = (type: string, props: any) => ({ type, props });
  const exports: any = {};
  runInNewContext(ts.transpileModule(readFileSync('components/CompletionCelebration.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports,
    setTimeout: (callback: () => void) => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: (id: number) => timers.delete(id),
    require: (name: string) => {
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'react-native') return {
        AccessibilityInfo: { announceForAccessibility: (message: string) => announcements.push(message) },
        Animated: { Value, View: 'Animated.View', timing: (_value: Value, config: any) => ({ start: () => animations.push(config) }) },
        Easing: { linear: 'linear' }, StyleSheet: { create: (styles: any) => styles }, View: 'View',
        useWindowDimensions: () => ({ width: 390, height: 844 }),
      };
      if (name === '@/constants/colors') return { useTheme: () => ({ mutedForeground: '#9a9aa2' }) };
      if (name === '@/hooks/useAccessibilityPreferences') return { useAccessibilityPreferences: () => ({ reduceMotion }) };
      if (name === '@/lib/completionCelebration') return { finishedTaskSet };
      throw Error(`Unexpected celebration dependency: ${name}`);
    },
  });
  const render = (tasks: typeof done, scope = 'avery:today') => {
    let tree: any;
    do {
      dirty = false; cursor = 0;
      tree = exports.CompletionCelebration({ scope, tasks, group });
      pendingEffects.splice(0).forEach(effect => effect());
    } while (dirty);
    return tree;
  };
  return {
    render, announcements, animations, timers,
    reduceMotion: (value: boolean) => { reduceMotion = value; },
    expire: () => { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(callback => callback()); },
    unmount: () => effects.forEach(effect => effect?.cleanup?.()),
  };
}
for (const group of [false, true]) {
  const f = fixture(group);
  assert.equal(f.render(done), null, 'opening an already completed list must not celebrate');
  f.render(pending);
  const tree = f.render(done);
  assert.equal(tree.props.pointerEvents, 'none', 'confetti must never block list controls');
  const pieces = tree.props.children;
  assert(pieces.length >= 30);
  assert(pieces.every((piece: any) => piece.type === 'Animated.View' && !piece.props.children), 'only confetti appears: no message, card, or dialog');
  const styles = pieces.map((piece: any) => Object.assign({}, ...piece.props.style));
  const origins = styles.map((style: any) => style.transform[0].translateY.outputRange[0]);
  assert(Math.max(...origins) - Math.min(...origins) > 200, 'confetti is vertically dispersed before it starts falling');
  assert(new Set(styles.map((style: any) => style.transform[0].translateY.inputRange[1])).size > 20, 'particles release at varied times');
  const horizontal = styles.map((style: any) => parseFloat(style.left));
  assert(Math.max(...horizontal) - Math.min(...horizontal) > 85, 'confetti spans the screen instead of a narrow column');
  assert(styles.every((style: any) => style.transform[0].translateY.outputRange.at(-1) > 844), 'pieces fall beyond the viewport');
  assert.equal(f.animations.length, 1);
  assert.equal(f.announcements.length, 1, 'screen-reader feedback remains available without a visual popup');
  f.expire(); assert.equal(f.render(done), null, 'confetti clears after its brief animation');
  assert.equal(f.animations.length, 1, 'completed rerenders do not replay confetti');
  f.render(pending); f.render(done); assert.equal(f.animations.length, 2);
  assert.equal(f.render(pending), null, 'undo immediately removes the completion effect');
  assert.equal(f.timers.size, 0, 'undo cancels the old completion timer');
  f.render(done); assert.equal(f.render(done, 'blake:today'), null, 'switching people cannot carry over confetti');
  f.unmount(); assert.equal(f.timers.size, 0);
}
{
  const f = fixture(false, true); f.render(pending);
  assert.equal(f.render(done), null, 'Reduce Motion shows neither confetti nor a replacement completion box');
  assert.equal(f.animations.length, 0); assert.equal(f.announcements.length, 1);
  f.reduceMotion(false); assert.equal(f.render(done), null, 'changing motion settings cannot replay a previous completion');
}
console.log('Confetti-only completion, dispersed release, undo, scope cleanup and Reduce Motion checks passed');
