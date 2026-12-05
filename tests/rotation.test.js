/* Checks the shooting rules in index.html. Run with: node tests/rotation.test.js
   The rule functions are lifted straight out of the app so the tests can never drift from it. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const grab = name => {
  const m = html.match(new RegExp('^const ' + name + '=.*$', 'm'));
  assert.ok(m, 'could not find ' + name + ' in index.html');
  return m[0];
};
const SP = ['Pheasant', 'Partridge', 'Duck', 'Woodcock', 'Pigeon', 'Other'];
const make = new Function('S', 'SP', ['n', 'peg', 'role', 'birds', 'sumD', 'dBag', 'gunAt', 'brace'].map(grab).join('\n') +
  '\nreturn {peg, role, gunAt, dBag, brace};');

let checks = 0;
const rules = { '1': 1, '2': 2, '3': 3, '-2': -2, '0': 0 };
for (const k of [8, 9, 10]) for (const rule of Object.keys(rules)) for (const walk of ['none', 'W', 'B']) {
  const S = { rule, walk, over: {}, tally: {},
    guns: Array.from({ length: k }, (_, i) => ({ name: 'Gun ' + (i + 1), draw: ((i * 3) % k) + 1 })),
    drives: Array.from({ length: 6 }, () => ({ picked: '' })) };
  /* draws 1..k in a scrambled order (only a true permutation when 3 and k share no factor) */
  if (k === 9) S.guns.forEach((g, i) => g.draw = ((i * 2) % k) + 1);
  assert.strictEqual(new Set(S.guns.map(g => g.draw)).size, k);
  const G = make(S, SP), step = rules[rule];
  for (let d = 0; d < 6; d++) {
    const seen = new Set();
    for (let g = 0; g < k; g++) {
      const draw = S.guns[g].draw, p = G.peg(g, d);
      /* independent reference: walk the line one drive at a time */
      let ref = draw;
      for (let i = 0; i < d; i++) { ref += step; while (ref > k) ref -= k; while (ref < 1) ref += k; }
      assert.strictEqual(p, ref, `guns=${k} rule=${rule} drive=${d + 1} draw=${draw}`);
      assert.strictEqual(G.gunAt(p, d), g);
      seen.add(p);
      /* alternating: odd-drawn guns are out on drives 1, 3, 5 and even-drawn on 2, 4, 6 */
      const out = walk !== 'none' && ((draw % 2 === 1) === (d % 2 === 0));
      assert.strictEqual(G.role(g, d), out ? walk : 'P', `role guns=${k} walk=${walk} drive=${d + 1} draw=${draw}`);
      checks += 3;
    }
    assert.strictEqual(seen.size, k, 'every peg has exactly one gun'); checks++;
    if (walk !== 'none') {
      const outN = S.guns.filter((_, g) => G.role(g, d) !== 'P').length;
      assert.strictEqual(outN, d % 2 === 0 ? Math.ceil(k / 2) : Math.floor(k / 2)); checks++;
    }
  }
  /* a manual override wins, for that gun and drive only, and the peg number does not change */
  const before = G.role(1, 2), pegBefore = G.peg(0, 2);
  S.over['0-2'] = 'B';
  assert.strictEqual(G.role(0, 2), 'B'); assert.strictEqual(G.role(1, 2), before); assert.strictEqual(G.peg(0, 2), pegBefore);
  checks += 3;
}

/* spot checks from the brief */
{
  const S = { rule: '2', walk: 'none', over: {}, tally: {}, guns: Array.from({ length: 8 }, (_, i) => ({ draw: i + 1 })), drives: [{ picked: '' }, { picked: 12 }] };
  const G = make(S, SP);
  assert.strictEqual(G.peg(0, 1), 3);   /* drew 1, up 2: peg 3 on drive 2 */
  assert.strictEqual(G.peg(6, 1), 1);   /* drew 7, wraps round to 1 */
  assert.strictEqual(G.peg(7, 3), 6);   /* drew 8, drive 4 */
  S.rule = '-2'; assert.strictEqual(G.peg(0, 1), 7);   /* down 2 from peg 1 of 8 */
  /* drive bag: guns' tally unless the pickers-up count is entered */
  S.tally['0-0'] = { shots: 9, sp: { Pheasant: 3, Duck: 1 } }; S.tally['1-1'] = { shots: 4, sp: { Partridge: 2 } };
  assert.strictEqual(G.dBag(0), 4); assert.strictEqual(G.dBag(1), 12);
  /* brace = 2 birds */
  assert.strictEqual(G.brace(124), '62 brace'); assert.strictEqual(G.brace(13), '6½ brace');
  assert.strictEqual(G.brace(0), '0 brace'); assert.strictEqual(G.brace(1), '1 bird');
  checks += 10;
}
console.log('All rotation and bag checks passed (' + checks + ' assertions)');
