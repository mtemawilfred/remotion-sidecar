// PipsGravity Owner swing rule (2026-12-13): a swing / pullback / inducement is never one candle, and a
// pullback only counts once it breaks the peak candle's low (inside bars = noise). Every ChartConcept form that
// declares `swings: [[index, 'high'|'low'], ...]` must draw each of them as a confirmed swing, for both
// directions and every seed (the renderer jitters closes + wicks per seed).
//   node test-swing-rule.mjs
// The rule lives in the PipsGravity contract (swingConfirmedAt); this local-only test reads it from there.
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import assert from 'assert';

const { swingConfirmedAt } = createRequire(import.meta.url)(
  'E:/PipsGravity/Workspace/PipsGravity/contracts/renderer-interface/drawing-spec-v1.1-price-structure/structure-semantics.js');
const src = readFileSync('src/components/RepurposeLongForm.jsx', 'utf8');
const grab = (re, what) => { const m = src.match(re); assert(m, `${what} not found — renamed?`); return m[0]; };
const { CONCEPTS, buildConcept } = eval(`(() => {
  ${grab(/function mulberry32\(a\) \{[^\n]+/, 'mulberry32')}
  ${grab(/const CONCEPTS = \{[\s\S]*?\n\};/, 'CONCEPTS')}
  ${grab(/function buildConcept\(feature, up, seed\) \{[\s\S]*?\n\}/, 'buildConcept')}
  return { CONCEPTS, buildConcept }; })()`);

let checked = 0, bad = [];
for (const [feature, spec] of Object.entries(CONCEPTS)) {
  if (!spec.swings) { if (feature.startsWith('inducement')) bad.push(`${feature}: declares no swings`); continue; }
  for (const up of [true, false]) for (let seed = 0; seed < 300; seed++) {
    const { cands } = buildConcept(feature, up, seed);
    const k = cands.map((c) => [c.o, c.c, c.hi, c.lo]);
    for (const [i, side0] of spec.swings) {
      const side = up ? side0 : side0 === 'high' ? 'low' : 'high';
      const r = swingConfirmedAt(k, i, side);
      checked++;
      if (!r.ok) bad.push(`${feature} ${up ? 'bull' : 'bear'} seed ${seed} swing ${i}/${side}: ${r.reason}`);
    }
  }
}
const uniq = [...new Set(bad.map((b) => b.replace(/ seed \d+/, '')))];
if (uniq.length) { console.error(`FAIL ${bad.length} of ${checked}:\n` + uniq.join('\n')); process.exit(1); }
console.log(`swing rule: ${checked} swing checks passed`);
