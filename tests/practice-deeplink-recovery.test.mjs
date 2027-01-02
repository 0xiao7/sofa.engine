import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../practice.html', import.meta.url), 'utf8');
const block = (start, end) => html.slice(html.indexOf(start), html.indexOf(end, html.indexOf(start)));
const article = (id = 'target', no = '22') => ({ id, title: `第${no}條`, law_name: '商業會計法', original_text: `指定${no}條原文`, sections: {} });
const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
function harness({ search = '?id=target', law = '', art = '', fetch: fetcher } = {}) {
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, {
      value: '', textContent: '', innerHTML: '', style: {}, disabled: false, options: [], children: [],
      addEventListener(type, fn) { this[type] = fn; }, appendChild(child) { this.children.push(child); },
      dispatchEvent(event) { return this[event.type]?.call(this,event); },
      setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, toggle() {} },
    });
    return elements.get(id);
  };
  element('lawSelect').value = law; element('artNumInput').value = art;
  const calls = [];
  const ctx = {
    document: { getElementById: element, createElement: () => element(`created-${elements.size}`), querySelector: () => element('type-input') },
    URLSearchParams, AbortController, DOMException, Event, console, Math,
    setTimeout: (fn) => { queueMicrotask(fn); return 1; }, clearTimeout() {},
    fetch: async (url, options) => { calls.push({ url, options }); return fetcher(url, options, calls.length); },
    localStorage: { setItem() {} }, API: 'https://synthetic.invalid', _authH: () => ({ Authorization: 'Bearer synthetic' }),
    stopTimer() {}, render() {}, initMode2() {}, initMode3() {}, _practiceScopedLaw: (v) => v,
    _prFilterByChip: (v) => v, initPracticeExamSelect: () => 'n72', populatePracticeLawsForExam() {},
  };
  vm.createContext(ctx);
  vm.runInContext(`
    const _practiceSearchParams = new URLSearchParams(${JSON.stringify(search)});
    ${block('function practiceUrlLawParam()', 'if (!uid && !tok)')}
    let _artCache = {}, _practiceAllLaws = [];
    let typeText='', typeInput='', startTime=null;
    let _prQuestionText='', _prArticleId='', _prArtId='', _prAnswerRecorded=false, _prLawName='', _prArtNo='';
    let _articleCompletionCounted=false, _articlesAttempted=0;
    let articleSections={},articlePlan='free',articleRecord=null,currentMode=1,_curPrChip='all';
    let sentences=[],sentDone=[],m3Blanks=[],m3Checked=false;
    const ti=document.getElementById('ti'),ghost=document.getElementById('ghost');
    ${block('function normalizePracticeArticleNo(', '// ── 練習區 chip')}
    ${block('async function loadNew(', "document.getElementById('btnNew')")}
    this.load=loadNew;this.list=getPracticeArticleList;
    this.state=()=>({typeText,articleRecord,attempts:_articlesAttempted,id:_prArticleId,pending:_practiceUrlTargetPending,cache:_artCache});
    this.setInput=(law,art)=>{document.getElementById('lawSelect').value=law;document.getElementById('artNumInput').value=art;};
  `, ctx);
  return { ctx, calls, element, state: () => ctx.state(), load: (...a) => ctx.load(...a) };
}

test('a page deep link retries a transient GET and renders the requested article once', async () => {
  const h = harness({ fetch: (_u, _o, n) => response(n === 1 ? 500 : 200, n === 1 ? { detail: 'temporary' } : article()) });
  await h.load();
  assert.equal(h.state().typeText, '指定22條原文');
  assert.equal(h.calls.length, 2);
  assert.equal(h.state().attempts, 1);
});

test('missing requested article never falls through to a random article or demo', async () => {
  const h = harness({ search: '?law=商業會計法&art=22', law: '商業會計法', fetch: (u) => response(200, u.includes('/api/articles?') ? { articles: [] } : article('unrelated')) });
  await h.load();
  assert.equal(h.calls.some(c => c.url.includes('/api/random')), false);
  assert.equal(h.state().typeText, '');
  assert.equal(h.state().attempts, 0);
  assert.match(h.element('ghost').innerHTML, /重新載入/);
});

test('a typed article number loads its uncached law list before resolving the exact article', async () => {
  const h = harness({ search: '', law: '商業會計法', art: '22', fetch: (u) => response(200, u.includes('/api/articles?') ? { articles: [{ id: 'target', title: '第22條' }] } : article()) });
  await h.load();
  assert.equal(h.calls.some(c => c.url.includes('/api/random')), false);
  assert.equal(h.state().id, 'target');
});

for (const status of [400, 401, 403, 404, 429]) {
  test(`HTTP ${status} is not retried and keeps the original target available for manual retry`, async () => {
    const h = harness({ fetch: () => response(status, { detail: 'denied' }) });
    await h.load();
    assert.equal(h.calls.length, 1);
    assert.equal(h.state().pending, true);
    assert.equal(h.state().id, '');
    assert.equal(h.state().attempts, 0);
    assert.equal(h.element('ti').disabled, true);
  });
}

test('persistent transient HTTP failures stop after three safe GETs without saving an attempt', async () => {
  const h = harness({ fetch: () => response(503, { detail: 'temporary' }) });
  await h.load();
  assert.equal(h.calls.length, 3);
  assert.equal(h.state().attempts, 0);
  assert.equal(h.state().typeText, '');
  assert.ok(h.calls.every(c => c.options.method === 'GET' && c.options.cache === 'no-store'));
  assert.ok(h.calls.every(c => !c.url.includes('/api/me/answer')));
});

test('a failed network GET retries but successful HTTP malformed JSON does not', async () => {
  const h = harness({ fetch: (_u, _o, n) => { if (n === 1) throw new TypeError('network'); return response(200, article()); } });
  await h.load(); assert.equal(h.calls.length, 2); assert.equal(h.state().attempts, 1);
  const bad = harness({ fetch: () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('not JSON'); } }) });
  await bad.load(); assert.equal(bad.calls.length, 1); assert.equal(bad.state().attempts, 0);
});

test('200 error payloads and malformed lists are not cached or treated as articles', async () => {
  for (const data of [{ error: 'failed' }, { articles: 'wrong' }, { articles: [null] }]) {
    const h = harness({ search: '?law=商業會計法&art=22', fetch: () => response(200, data) });
    await h.load();
    assert.equal(h.calls.length, 1);
    assert.equal(h.state().attempts, 0);
    assert.equal(Object.hasOwn(h.state().cache, '商業會計法'), false);
  }
});

test('manual retry after a failed law list requests the same law and article without stale cache', async () => {
  const h = harness({ search: '?law=商業會計法&art=22', fetch: (u, _o, n) => {
    if (n <= 3) return response(500, { error: 'temporary' });
    return response(200, u.includes('/api/articles?') ? { articles: [{ page_id: 'target', article_no: '22' }] } : article());
  } });
  await h.load(); assert.equal(Object.hasOwn(h.state().cache, '商業會計法'), false);
  await h.element('ghost').children.at(-1).click();
  assert.equal(h.state().id, 'target'); assert.equal(h.state().attempts, 1);
  assert.equal(h.calls.length, 5); assert.ok(h.calls.every(c => !c.url.includes('/api/random')));
});

test('a mismatched article identity is rejected without recording a completed load', async () => {
  const h = harness({ fetch: () => response(200, article('unrelated')) });
  await h.load(); assert.equal(h.state().attempts, 0); assert.equal(h.state().id, '');
});

test('an older response cannot replace a newer selected article even when fetch ignores abort', async () => {
  let resolveOld;
  const h = harness({ fetch: u => u.endsWith('/target') ? new Promise(resolve => { resolveOld = resolve; }) : response(200,
    u.includes('/api/articles?') ? { articles: [{ id: 'new', title: '第23條' }] } : article('new', '23')) });
  const first = h.load();
  vm.runInContext("_practiceUrlTargetPending=false; document.getElementById('lawSelect').value='商業會計法'; document.getElementById('artNumInput').value='23';", h.ctx);
  await h.load(); resolveOld(response(200, article())); await first;
  assert.equal(h.state().id, 'new'); assert.equal(h.state().typeText, '指定23條原文'); assert.equal(h.state().attempts, 1);
});

test('an id-only URL initiates the original article load after the laws bootstrap', async () => {
  const h = harness({ fetch: u => response(200, u.endsWith('/api/laws') ? { laws: [] } : article()) });
  await vm.runInContext(block('(async()=>{\n  const selectionVersion=', '// ── 條號選單'), h.ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.state().id, 'target');
});

test('a successful retry restores the typing row after mode changes during a load failure', async () => {
  const h = harness({ fetch: (_u, _o, n) => response(n <= 3 ? 500 : 200, n <= 3 ? {} : article()) });
  h.element('type-input').style.display = 'none';
  await h.load(); await h.element('ghost').children.at(-1).click();
  assert.equal(h.element('type-input').style.display, '');
});

test('the law picker does not cache a failed list response', async () => {
  const h = harness({ fetch: () => response(500, { detail: 'temporary' }) });
  vm.runInContext(block("document.getElementById('lawSelect').addEventListener('change'", "document.getElementById('artNumInput').addEventListener('input'"), h.ctx);
  h.element('lawSelect').value = '商業會計法';
  await h.element('lawSelect').change.call(h.element('lawSelect'));
  assert.equal(h.calls.length, 3);
  assert.equal(Object.hasOwn(h.state().cache, '商業會計法'), false);
});

test('a slow law picker response cannot repopulate a newer selection with old options', async () => {
  let resolveOld;
  const h = harness({ fetch: u => u.includes('old') ? new Promise(resolve => { resolveOld = resolve; }) : response(200, { articles: [{ id: 'new', title: '第23條' }] }) });
  vm.runInContext(block("document.getElementById('lawSelect').addEventListener('change'", "document.getElementById('artNumInput').addEventListener('input'"), h.ctx);
  const select = h.element('lawSelect'); select.value = 'old';
  const old = select.change.call(select); select.value = 'new';
  await select.change.call(select); resolveOld(response(200, { articles: [{ id: 'old', title: '第1條' }] })); await old;
  assert.deepEqual(h.element('artDatalist').children.map(c => c.value), ['23']);
});

test('a user law selection cancels an older deep link and prevents its late error from replacing the screen', async () => {
  let failOld;
  const h = harness({ fetch: u => u.endsWith('/target') ? new Promise((_resolve, reject) => { failOld = reject; }) : response(200, { articles: [] }) });
  vm.runInContext(block("document.getElementById('lawSelect').addEventListener('change'", "document.getElementById('artNumInput').addEventListener('input'"), h.ctx);
  const old = h.load(); h.element('lawSelect').value = 'new';
  await h.element('lawSelect').change.call(h.element('lawSelect'));
  h.element('ghost').innerHTML = 'new selection'; failOld(new TypeError('old network')); await old;
  assert.equal(h.element('ghost').innerHTML, 'new selection');
  assert.equal(h.state().pending, false);
});

test('existing random study selection still renders an article without automatic GET replay', async () => {
  const h = harness({ search: '', fetch: () => response(200, article('random')) });
  await h.load(); assert.equal(h.state().id, 'random'); assert.equal(h.state().attempts, 1);
  assert.equal(h.calls.length, 1); assert.match(h.calls[0].url, /\/api\/random$/);
});

test('all inline practice scripts remain syntactically valid', () => {
  for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
});

test('a detail payload with the right id but wrong requested article number is not rendered', async () => {
  const h = harness({ search: '?law=商業會計法&art=22', fetch: u => response(200,
    u.includes('/api/articles?') ? { articles: [{ id: 'target', title: '第22條' }] } : article('target', '23')) });
  await h.load(); assert.equal(h.state().attempts, 0); assert.equal(h.state().typeText, '');
});

test('the existing non-target demo fallback keeps mode three visible', async () => {
  const h = harness({ search: '', fetch: () => { throw new TypeError('offline'); } });
  vm.runInContext('currentMode=3;', h.ctx);
  await h.load(); assert.equal(h.element('m3area').style.display, 'block'); assert.equal(h.element('ghost').style.display, 'none');
});

test('bootstrap law population does not consume the pending anonymous deep link', async () => {
  const h = harness({ search: '?law=商業會計法&art=22', fetch: u => response(200,
    u.endsWith('/api/laws') ? { laws: [{ name: '商業會計法' }] } : u.includes('/api/articles?') ? { articles: [{ id: 'target', title: '第22條' }] } : article()) });
  vm.runInContext(block("document.getElementById('lawSelect').addEventListener('change'", "document.getElementById('artNumInput').addEventListener('input'"), h.ctx);
  vm.runInContext("populatePracticeLawsForExam=()=>{const sel=document.getElementById('lawSelect');sel.options=[{value:'商業會計法'}];sel.dispatchEvent(new Event('change'));};", h.ctx);
  await vm.runInContext(block('(async()=>{\n  const selectionVersion=', '// ── 條號選單'), h.ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.state().id, 'target');
});

for (const [title, no, label] of [['§ 15｜憑證分類','15','憑證分類'],['§ 09｜執行區域','9','執行區域'],['§ 15-1｜附號','15之1','附號'],['第15條之1 附號','15之1','附號'],['第15之1條 附號','15之1','附號']]) {
  test(`a direct article heading renders ${title} without duplicate article number`, async () => {
    const h = harness({ fetch: () => response(200, { ...article(), title }) });
    await h.load(); assert.equal(h.element('artNum').textContent,no); assert.equal(h.element('artTitle').textContent,label);
  });
}

test('an unparseable special title remains intact', async () => {
  const h = harness({ fetch: () => response(200, { ...article(), title:'附表一：特殊文字' }) });
  await h.load(); assert.equal(h.element('artTitle').textContent,'附表一：特殊文字');
});

test('CPI analysis accepts anonymous article data without article_no or an undeclared fallback variable', () => {
  const h = harness({ fetch: () => response(200, article()) });
  vm.runInContext(block('function buildCpiAdjustmentNote(', 'function buildSections('),h.ctx);
  assert.equal(h.ctx.buildCpiAdjustmentNote({...article(),title:'§ 15｜憑證分類'},{}),'');
  assert.match(h.ctx.buildCpiAdjustmentNote({...article(),law_name:'所得基本稅額條例',title:'§ 13｜扣除額'},{}),/750 萬元/);
  assert.match(h.ctx.buildCpiAdjustmentNote({...article(),law_name:'遺產及贈與稅法',title:'§ 12-1｜調整'},{}),/公告額/);
});

test('CPI analysis of another article never borrows the previous article number', () => {
  const h = harness({ fetch: () => response(200, article()) });
  vm.runInContext(block('function buildCpiAdjustmentNote(', 'function buildSections('),h.ctx);
  vm.runInContext("_prArtNo='13';_prLawName='所得基本稅額條例';",h.ctx);
  assert.equal(h.ctx.buildCpiAdjustmentNote({law_name:'所得基本稅額條例',title:'§ 16｜其他規定',original_text:'其他規範'},{}),'');
  assert.equal(h.ctx.buildCpiAdjustmentNote({law_name:'所得基本稅額條例',title:'附表一',original_text:'其他規範'},{}),'');
});

test('a network failure while reading a successful response body is retried as a safe GET', async () => {
  const h = harness({ fetch: (_u,_o,n) => n===1?{ok:true,status:200,json:async()=>{throw new TypeError('body network failure');}}:response(200,article()) });
  await h.load(); assert.equal(h.calls.length,2); assert.equal(h.state().id,'target');
});

test('retrying an unresolved article refreshes a valid but stale empty law list', async () => {
  const h = harness({ search:'?law=商業會計法&art=22',fetch:(u,_o,n)=>response(200,u.includes('/api/articles?')?{articles:n===1?[]:[{id:'target',title:'§ 22｜規定'}]}:article()) });
  await h.load(); assert.equal(h.state().attempts,0);
  await h.element('ghost').children.at(-1).click();
  assert.equal(h.state().id,'target'); assert.equal(h.calls.length,3);
});

test('a supported suffix title resolves through the actual law list and direct detail', async () => {
  const h = harness({search:'?law=商業會計法&art=15-1',fetch:u=>response(200,u.includes('/api/articles?')?{articles:[{id:'target',title:'第15條之1 附號'}]}:{...article(),title:'第15條之1 附號'})});
  await h.load();assert.equal(h.state().id,'target');assert.equal(h.element('artNum').textContent,'15之1');
});

test('a slower same-law GET cannot overwrite the newer list cache', async () => {
  let finish;let n=0;
  const h=harness({fetch:()=>++n===1?new Promise(r=>{finish=r;}):response(200,{articles:[{id:'new',title:'§ 22｜新條'}]})});
  const old=h.ctx.list('商業會計法');await h.ctx.list('商業會計法');finish(response(200,{articles:[]}));await old;
  assert.equal(h.state().cache['商業會計法'][0].id,'new');
});

test('manual retry refreshes a nonempty law list that temporarily lacks the requested article',async()=>{
  const h=harness({search:'?law=商業會計法&art=22',fetch:(u,_o,n)=>response(200,u.includes('/api/articles?')?{articles:n===1?[{id:'other',title:'§ 21｜其他'}]:[{id:'target',title:'§ 22｜新條'}]}:article())});
  await h.load();await h.element('ghost').children.at(-1).click();assert.equal(h.state().id,'target');assert.equal(h.calls.length,3);
});

test('the actual datalist supports public section headings, suffixes, and existing numbered titles',async()=>{
  const h=harness({search:'',fetch:()=>response(200,{articles:[{id:'a',title:'§ 09｜區域'},{id:'b',title:'§ 15-1｜附號'},{id:'c',title:'第15條之2 後置附號'},{id:'d',title:'第16條 原格式'},{id:'e',title:'特殊表格'}]})});
  vm.runInContext(block("document.getElementById('lawSelect').addEventListener('change'","document.getElementById('artNumInput').addEventListener('input'"),h.ctx);
  h.element('lawSelect').value='商業會計法';await h.element('lawSelect').change.call(h.element('lawSelect'));
  assert.deepEqual(h.element('artDatalist').children.map(x=>[x.value,x.label]),[['9','區域'],['15之1','附號'],['15之2','後置附號'],['16','原格式']]);
});

test('a failed target shows its law rather than the previous article metadata',async()=>{
  const h=harness({search:'?law=商業會計法&art=22',fetch:()=>response(404,{})});
  h.element('artMeta').textContent='舊法規';h.element('artMeta').style.display='';
  await h.load();assert.equal(h.element('artMeta').textContent,'商業會計法');
});

for (const wrong of ['記帳士法', '', null, 22, undefined]) {
  test('requested law rejects a different or missing law_name (' + String(wrong) + ') and retries safely', async () => {
    let corrected = false;
    const h = harness({search:'?law=商業會計法&art=22', fetch:u=>response(200,
      u.includes('/api/articles?') ? {articles:[{id:'target',title:'§ 22'}]} :
      corrected ? article() : {...article(), law_name:wrong})});
    await h.load();
    assert.equal(h.state().id, '');
    assert.equal(h.state().typeText, '');
    assert.equal(h.state().attempts, 0);
    assert.equal(h.state().articleRecord, null);
    assert.equal(h.element('ti').disabled, true);
    corrected = true;
    await h.element('ghost').children.at(-1).click();
    assert.equal(h.state().id, 'target');
    assert.equal(h.state().attempts, 1);
  });
}
test('an id in a URL does not waive the requested law check',async()=>{
  const h=harness({search:'?id=target&law=記帳士法&art=22',fetch:()=>response(200,article())});
  await h.load();
  assert.equal(h.state().id,'');
  assert.equal(h.state().attempts,0);
});
test('an opaque id with an extra hyphen is a distinct article',async()=>{
  const h=harness({fetch:()=>response(200,article('tar-get'))});
  await h.load();
  assert.equal(h.state().attempts,0);
});
test('equivalent UUIDs with different hyphenation resolve',async()=>{
  const h=harness({search:'?id=868973AC1C16485984677D5EBB4DFC58',fetch:()=>response(200,article('868973ac-1c16-4859-8467-7d5ebb4dfc58'))});
  await h.load();
  assert.equal(h.state().attempts,1);
});
