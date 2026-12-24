'use strict';
const test = require('node:test');
const G=require('../lib/garden.js'),assert=require('assert');

test('6000 random gardens stay valid, and cleaning one twice changes nothing', () => {
let seed=7;const r=()=>(seed=(seed*48271)%2147483647)/2147483647,any=a=>a[Math.floor(r()*a.length)],junk=()=>any([undefined,null,'',NaN,-5,0,1,3.333,17,44.4,1e9,'12','x',{},[]]);
for(let i=0;i<6000;i++){const sys=()=>({type:any(['tank','cloner','pots','rails','tray','?']),cols:junk(),rows:junk(),w:junk(),d:junk(),h:junk(),cup:junk(),stand:junk(),x:junk(),z:junk(),id:any(['a','b',undefined,'<x>'])}),lt=()=>({type:any(['panel','bars','none',1]),cols:junk(),rows:junk(),w:junk(),d:junk(),y:junk()});
 const g=G.normalize({areas:[...Array(1+Math.floor(r()*3))].map(()=>({kind:any(['tent','cabinet','room']),w:any([junk(),r()*300]),d:any([junk(),r()*300]),h:any([junk(),r()*120]),door:{wall:any(['front','left','back','right','none']),w:junk(),at:junk()},notch:{corner:any(['bl','br','fl','fr','q']),w:junk(),d:junk()},light:lt(),systems:[sys(),sys()],chambers:[...Array(Math.floor(r()*5))].map(()=>({h:junk(),light:lt(),systems:[sys()]}))}))});
 {const a=JSON.stringify(g),b=JSON.stringify(G.normalize(JSON.parse(a)));if(a!==b){let k=0;while(a[k]===b[k])k++;throw new Error('not stable '+i+'\n'+a.slice(k-120,k+60)+'\n'+b.slice(k-120,k+60))}}
 const ids=new Set();for(const s of G.systems(g)){assert(!ids.has(s.id));ids.add(s.id);assert(s.sites.length<=200);const z=G.zones(g.areas.find(a=>a.id===s.unit))[s.lvl];for(const q of s.sites){assert(Math.abs(s.x+q.x)+s.cup/2<=z.w/2+.02,'outside');assert(Math.abs(s.z+q.z)+s.cup/2<=z.d/2+.02)}}
 for(const a of g.areas){if(a.kind==='room'){const d=G.doorOf(a);if(a.door.wall!=='none')assert(d&&d.from>=0&&d.from+d.w<=d.L+.01,'door')}if(a.kind==='cabinet'){const t=a.chambers.reduce((n,c)=>n+c.h,0);assert(Math.abs(t-(a.h-2-a.chambers.length))<.1)}}}
});

test('heaters keep to sensible sizes and stay stable', () => {
  const g = G.normalize({areas: [{kind: 'tent', w: 48, d: 24, h: 72, heaters: [{wall: 'right', at: 66, y: 26}, {wall: 'nowhere', inside: 'true', w: 1e9, y: -4}, {}, {}, {}]}, {kind: 'room', heaters: [{}]}]});
  const [a, b] = g.areas, [h1, h2] = a.heaters;
  assert.strictEqual(a.heaters.length, 4); assert.deepStrictEqual([h1.wall, h1.at, h1.y, h1.inside], ['right', 66, 26, false]);
  assert.deepStrictEqual([h2.wall, h2.inside, h2.y], ['right', true, 1]); assert(h2.w <= a.d - 2); assert.strictEqual(b.heaters[0].inside, true);
  assert.deepStrictEqual(G.normalize(JSON.parse(JSON.stringify(g))), g);
});

test('lengths', () => {
for(const[t,u,v]of[["12' 6\"",'in',150],['12.5 ft','in',150],['12.5','ft',150],['380 cm','in',149.61],['3.8 m','ft',149.61],['150','in',150],["10'",'in',120],['10’6','in',126],['abc','in',null],['250','cm',98.43]])assert.strictEqual(G.parseLen(t,u),v,t);
for(const v of[150,120,99.5,143.99])assert(Math.abs(G.parseLen(G.boxLen(v,'ft'),'ft')-v)<.1);
});

test('sizes pasted from product pages', () => {
  const is = (t, v) => assert.deepStrictEqual(G.parseSize(t), v, t);
  is('48"x24"x72"', [48, 24, 72]); is('4x2', [48, 24]); is('4 x 4 x 6.5 ft', [48, 48, 78]); is('120 × 60 × 180 cm', [47.2, 23.6, 70.9]); is('Dimensions 48"D x 48"W x 80"H', [48, 48, 80]); is('no numbers', null);
});

test('an L-shaped room keeps its systems out of the missing corner', () => {
  const g = G.normalize({areas: [{kind: 'room', w: 144, d: 120, h: 96, notch: {corner: 'br', w: 48, d: 40}, systems: [{type: 'tank', x: 70, z: -60}]}]}), s = g.areas[0].systems[0], n = G.gone(g.areas[0]);
  assert(Math.abs(s.x - n.x) >= (s.w + n.w) / 2 - .1 || Math.abs(s.z - n.z) >= (s.d + n.d) / 2 - .1); assert.strictEqual(G.outline(g.areas[0]).length, 6);
});

test('humidifiers: defaults, limits, and the places a hygrometer can be', () => {
  const G = require('../lib/garden.js');
  const g = G.normalize({areas: [{kind: 'tent', name: 'Tent', w: 48, d: 24, h: 72, humidifiers: [{}, {inside: 'true', wall: 'back', vpd: 'false'}, {}, {}, {}]}, {kind: 'cabinet', name: 'Locker', w: 15, d: 24, h: 66, chambers: [{name: 'Top', h: 16}, {name: 'Bottom', h: 46}]}]});
  const m = g.areas[0].humidifiers; assert.strictEqual(m.length, 4);
  assert.deepStrictEqual([m[0].name, m[0].inside, m[0].wall, m[0].w, m[0].h, m[0].vpd, m[0].gap], ['Humidifier', false, 'left', 8.22, 15.15, true, 6]);
  assert.deepStrictEqual([m[1].name, m[1].inside, m[1].wall, m[1].vpd, m[1].gap], ['Humidifier 2', true, 'back', false, 1]);
  assert.deepStrictEqual(g.areas[1].humidifiers, []);
  assert.deepStrictEqual(G.spaces(g).map(s => s.name), ['Tent', 'Locker', 'Locker, Top', 'Locker, Bottom']);
});

test('a cabinet chamber can have its own humidifier, with its port kept in that chamber', () => {
  const G = require('../lib/garden.js'), A = require('../lib/alerts.js');
  const g = G.normalize({areas: [{kind: 'cabinet', name: 'Locker', w: 15, d: 24, h: 66, chambers: [{name: 'Cloning chamber', h: 16}, {name: 'Main chamber', h: 46}]}]}), a = g.areas[0], top = a.chambers[0].id;
  const g2 = G.normalize({areas: [{...a, humidifiers: [{chamber: top}, {chamber: top, y: 10}, {y: 20}, {chamber: 'nope'}]}]}), m = g2.areas[0].humidifiers;
  assert.deepStrictEqual(G.spanOf(a, 0), [50, 66]); assert.deepStrictEqual(G.spanOf(a, 1), [4, 50]);
  assert.deepStrictEqual(m.map(h => [h.chamber, h.y]), [[top, 58], [top, 58], ['', 20], ['', 20]]);
  assert.deepStrictEqual(m.map(h => A.roomOf(g2.areas[0], h)), [0, 0, 1, 1]);
});
test('exhaust fans: Auto keeps a temperature range and a humidity range, and older single targets become the high end', () => {
  const f = G.normalize({areas: [{id: 't', kind: 'tent', w: 48, d: 24, h: 72, fans: [{set: {mode: 'auto', t: [29, 22], rh: ['', 70], lo: 2, hi: 8}}, {set: {mode: 'temp', v: 27}}, {set: {mode: 'rh', v: 65}}, {set: {mode: 'vpd', v: 1.1}}]}]}).areas[0].fans.map(x => x.set);
  assert.deepStrictEqual(f[0], {mode: 'auto', t: [22, 29], rh: [null, 70], lo: 2, hi: 8});
  assert.deepStrictEqual(f[1].t, [24, 27]); assert.deepStrictEqual(f[2].rh, [55, 65]);
  assert.strictEqual(f[3].mode, 'auto'); assert.strictEqual(f[3].t, null); assert.strictEqual(f[3].rh, null);
});
