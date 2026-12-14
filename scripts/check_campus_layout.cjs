/* Check real canvas event handlers without a microphone or browser storage. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const sources = ['声音花园_场景.js', '声音花园_花型.js', '声音花园_共创画布.js']
  .map(name => [name, fs.readFileSync(path.join(root, name), 'utf8')]);

function fixture(id, saved) {
  const elements = new Map(), events = new Map(), storage = new Map();
  const key = `sound-garden-canvas-v1:campus:${id}`;
  if (saved !== undefined) storage.set(key, JSON.stringify(saved));
  function element(name) {
    if (!elements.has(name)) elements.set(name, {
      hidden: false, disabled: false, innerHTML: '', dataset: {},
      style: { setProperty() {} }, classList: { add() {}, toggle() {} },
      listeners: {}, setAttribute() {}, toggleAttribute() {}, append() {}, focus() {},
      addEventListener(type, handler) { this.listeners[type] = handler; }
    });
    return elements.get(name);
  }
  const window = {
    addEventListener(type, handler) { if (!events.has(type)) events.set(type, []); events.get(type).push(handler); },
    dispatchEvent(event) { for (const handler of events.get(event.type) || []) handler(event); },
    soundGardenVisuals: { texture() { return null; }, ready: Promise.resolve() },
    confirm() { return true; },
    clearTimeout() {}, setTimeout() {return 1;},
    matchMedia() {return {matches:true};}, cancelAnimationFrame() {}
  };
  const context = vm.createContext({
    window, location: { search: `?location=${id}` }, URLSearchParams, console,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    document: { getElementById: element, querySelector: element, createElement: element, addEventListener() {} },
    Event: class { constructor(type) { this.type = type; } }
  });
  for (const [name, code] of sources) vm.runInContext(code, context, { filename: name });
  const dispatch = (type, detail) => window.dispatchEvent({ type, detail });
  const session = (i, form, size) => ({ id: i, flowerForm: form, name: `QA ${i}`, createdAt: '2026-11-23T00:00:00Z',
    summary: { flowerSize: size, ...window.soundGardenScene.colorsFor(200, 400, 300) } });
  return { window, dispatch, session, element, storage, key };
}

let runs = 0;
for (const [id, count] of [['old-gate',9], ['west-gate',9], ['new-civil',6]]) {
  const forms = ['rosette', 'star', 'cup', 'bells'];
  let seed = 2160;
  for (let trial = 0; trial < 84; trial++) {
    const f = fixture(id);
    f.dispatch('garden:archive', []);
    for (let i = 0; i < count; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const form = trial < 12 ? forms[trial % 4] : forms[(seed >>> 16) % 4];
      const size = trial < 12 ? [54,105,159][Math.floor(trial/4)] : trial < 48 ? 159 : 54 + ((seed >>> 8) % 106);
      f.dispatch('garden:added', f.session(i, form, size));
    }
    const garden = f.window.gardenBridge.currentGarden();
    assert.equal(garden.flowers.length, count, `${id} trial ${trial}: all ${count} flowers must fit`);
    assert.equal(garden.full, true);
    assert.ok(garden.flowers.every(flower => flower.bloomScale === 2.35 && flower.stemRatio === 1.18));
    runs++;
  }
  const saved = Array.from({length:count}, (_,i) => ({id:i,x:90+i*120,y:740,size:159,form:'star'}));
  const migrated = fixture(id, saved);
  const archive = saved.map((_,i) => migrated.session(i, forms[i%4],159));
  migrated.dispatch('garden:archive', archive);
  assert.deepEqual(Array.from(migrated.window.gardenBridge.currentGarden().flowers, f => f.id), saved.map(f=>String(f.id)));
  assert.ok(JSON.parse(migrated.storage.get(migrated.key)).every(f => f.layoutVersion === 'voice-blooms-v4'));
  const reset = fixture(id, []);
  reset.dispatch('garden:archive', archive);
  assert.equal(reset.window.gardenBridge.currentGarden().flowers.length, 0, 'an intentionally cleared canvas stays empty');
  console.log(`${id}: ${count} flowers fit; saved IDs survive layout migration; cleared canvas stays empty`);
}
console.log(`Passed ${runs} flower capacity scenarios across the three locations.`);
