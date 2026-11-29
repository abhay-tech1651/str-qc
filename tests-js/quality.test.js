/** Search quality (dashboard/lib/quality-core.ts): spend by buying intent, the sheet's calls against the signals, the lists. */
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const { loadEngine } = require('./harness');

const E = loadEngine({}, ['00_Util.js']);
const H = {
  tok: (s) => Array.from(E.tok(s)),
  parseNegative: (s) => { const r = E.parseNegative(s); return [r[0], Array.from(r[1])]; },
  blocks: (m, w, q) => !!E.blocks(m, w, q),
};
const lib = (f) => import(pathToFileURL(path.join(__dirname, '..', 'dashboard', 'lib', f)).href);

const C = 'ROI_Ivory_Non_Brand_Search';
const intent = {
  brand: { ivory: ['ivory', 'ivory county'] }, our_places: { ivory: ['sector 115'] }, county_other_projects: ['cleo'],
  buy_words: ['3 bhk', 'flats', 'price'], city_words: ['noida'], low_words: ['rent'], generic_words: ['in', 'for'],
  brand_words: ['county', 'ivory'], not_for_us: { ivory: ['greater noida'] },
};
const st = (day, term, cost, conv = 0) => ({ day, term, campaign: C, ad_group: 'Flats', keyword: 'flats in noida', match_type: 'Phrase match', clicks: 1, cost, conv });
const call = (day, term, decision) => ({ day, term, campaign: C, ad_group: 'Flats', decision, neg_term: '', county_comment: '' });

test('search quality: spend by intent per week, calls against the signals, the four lists', async () => {
  const { buildLedger } = await lib('ledger-core.ts');
  const { buildQuality } = await lib('quality-core.ts');
  const searchTerms = [
    st('2026-11-02', '3 bhk flats sector 115', 100, 1), st('2026-11-10', '3 bhk flats sector 115', 50), // high, kept, not a keyword
    st('2026-11-02', 'flats in sector 115 price', 80),            // high, the sheet said Exclude
    st('2026-11-03', 'flats for rent in noida', 40),              // low, the sheet said Add
    st('2026-11-04', 'gaur city flats', 30),                      // low (another builder's name), left as is, running
    st('2026-11-04', 'flats in greater noida', 20),               // low: County does not want Greater Noida for Ivory
    st('2026-11-05', 'noida flats price', 60, 1),                 // medium (city + buying word)
    st('2026-11-05', 'ivory county price', 70),                   // brand search in non-brand: Exclude is SOP rule 1
  ];
  const calls = [
    call('2026-11-02', '3 bhk flats sector 115', ''), call('2026-11-02', 'flats in sector 115 price', 'Exclude'),
    call('2026-11-03', 'flats for rent in noida', 'Add'), call('2026-11-04', 'gaur city flats', ''),
    call('2026-11-05', 'ivory county price', 'Exclude'),
  ];
  const led = buildLedger(H, { from: '2026-11-01', to: '2026-11-12', grace: 3, projectOf: () => 'ivory', intent, searchTerms, calls, keywords: [], changes: [], inv: { as_of: '2026-11-12', name: 'x', lists: [], negatives: [] } });
  const Q = buildQuality(H, led, searchTerms);
  assert.strictEqual(Q.total.high.cost, 300, '3 bhk flats sector 115 (150), flats in sector 115 price (80), ivory county price (70)');
  assert.strictEqual(Q.total.medium.cost, 60);
  assert.strictEqual(Q.total.low.cost, 90, 'rent (40), gaur city (30), greater noida (20)');
  assert.strictEqual(Q.total.high.conv, 1);
  assert.deepStrictEqual(Q.weeks.map((w) => [w.from, w.by.high.cost, w.by.low.cost]), [['2026-11-02', 250, 90], ['2026-11-09', 50, 0]], 'the second week holds only the 10 Nov row');
  assert.strictEqual(Q.matrix.high.Exclude.searches, 2);
  const terms = (l) => l.rows.map((r) => r.term).sort();
  assert.deepStrictEqual(terms(Q.lists.ex_high), ['flats in sector 115 price'], 'the brand search excluded in non-brand is SOP rule 1, not listed');
  assert.deepStrictEqual(terms(Q.lists.add_low), ['flats for rent in noida']);
  assert.deepStrictEqual(terms(Q.lists.low_running), ['flats in greater noida', 'gaur city flats']);
  assert.deepStrictEqual(terms(Q.lists.high_no_kw), ['3 bhk flats sector 115']);
  assert.match(Q.lists.low_running.rows.find((r) => r.term === 'flats in greater noida').why, /County does not want/);
});
