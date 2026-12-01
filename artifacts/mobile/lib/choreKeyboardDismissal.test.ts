import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
const compile = (s: string) => ts.transpileModule(s, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
for (const [file, name] of [['index.tsx', 'closeAddChore'], ['group.tsx', 'closeAddChoreSheet']]) {
  const source = ts.createSourceFile(file, readFileSync(`app/(tabs)/${file}`, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback: ts.Expression | undefined, drag: ts.CallExpression | undefined;
  function visit(n: ts.Node) {
    if (ts.isVariableDeclaration(n) && n.name.getText(source) === name) callback = n.initializer;
    if (ts.isVariableDeclaration(n) && n.name.getText(source) === 'addChoreDragHandlers') drag = n.initializer as ts.CallExpression;
    ts.forEachChild(n, visit);
  }
  visit(source); assert(callback); assert(drag?.arguments[3]);
  const events: string[] = [], output: any = {};
  runInNewContext(compile(`exports.close=${callback.getText(source)};exports.startDrag=${drag.arguments[3].getText(source)};`), {
    exports: output, Keyboard: { dismiss: () => events.push('keyboard') },
    Animated: { timing: () => { events.push('animation'); return {}; } },
    choreDismissal: { dismiss: () => events.push('dismiss') }, addChoreTranslateY: {}, SCREEN_HEIGHT: 800,
  });
  output.close(); assert.deepEqual(events, ['keyboard', 'animation', 'dismiss'], `${file}: close must dismiss keyboard before the sheet starts exiting`);
  events.length = 0; output.startDrag(); assert.deepEqual(events, ['keyboard']);
}
// Execute the real gesture hook: dismiss the keyboard when dragging begins,
// including a partial/cancelled collapse, not only at the eventual onDismiss.
const events: string[] = [], output: any = {};
runInNewContext(compile(readFileSync('hooks/useDraggableSheet.ts', 'utf8')), { exports: output, Math, require: (name: string) => {
  if (name === 'react') return { useRef: (value: any) => ({ current: value }), useEffect: () => {}, useMemo: (fn: any) => fn() };
  if (name === '@/hooks/useModalDismissal') return { useModalDismissal: () => ({ cancel: () => events.push('cancel'), dismiss: () => events.push('dismiss') }) };
  if (name === 'react-native') return { Dimensions: { get: () => ({ height: 800 }) }, PanResponder: { create: (handlers: any) => ({ panHandlers: handlers }) }, Animated: { spring: () => ({ start: () => events.push('snap') }), timing: () => ({}) } };
  throw Error(name);
} });
const translate = { stopAnimation: (fn: any) => { events.push('stop'); fn(0); }, setValue: () => events.push('move') };
const handlers = output.useDraggableSheet(translate, () => events.push('closed'), true, () => events.push('keyboard'));
handlers.onPanResponderGrant(); handlers.onPanResponderMove(null, { dy: 180 }); handlers.onPanResponderRelease(null, { dy: 180, vy: 0 });
assert.deepEqual(events, ['keyboard', 'cancel', 'stop', 'move', 'snap']);
assert(!events.includes('closed'), 'partial collapse retains the form');
console.log('My Sweet/Group close and drag dismiss the keyboard before sheet movement, including partial collapse.');
