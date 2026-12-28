import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);

function read(name) {
  return readFileSync(new URL(name, root), 'utf8');
}

function loadData() {
  const source = read('law-updates-data.js');
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: 'law-updates-data.js' });
  return sandbox.window.SOFA_LAW_UPDATES;
}

function publicTextValues(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(publicTextValues);
  if (value && typeof value === 'object') return Object.values(value).flatMap(publicTextValues);
  return [];
}

function loadInlinePageScript(records = []) {
  const page = read('law-updates.html');
  const [, inlineScript] = page.match(/<script>\n([\s\S]*)\n<\/script>\n<\/body>/) || [];
  assert.ok(inlineScript, 'inline page script must be present');

  const elements = new Map();
  const element = () => ({
    textContent: '',
    innerHTML: '',
    className: '',
    type: '',
    setAttribute() {},
    addEventListener() {},
    replaceChildren() {},
  });
  const sandbox = {
    window: {}, URL,
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, element());
        return elements.get(id);
      },
      createElement: element,
      addEventListener() {},
    },
  };
  sandbox.window.SOFA_LAW_UPDATES = { lastChecked: '2026-12-21', feedStatus: 'ok', method: [], records };
  vm.runInNewContext(inlineScript, sandbox, { filename: 'law-updates.html' });
  return sandbox;
}

test('official sync compares exact changed lines without repeating unchanged paragraphs', () => {
  const page = loadInlinePageScript();
  const diff = page.changedLineGroups('共同第一段\n舊第二段\n共同第三段', '共同第一段\n新第二段\n共同第三段');
  assert.equal(JSON.stringify(diff.groups), JSON.stringify([{ before: ['舊第二段'], after: ['新第二段'] }]));
  assert.equal(JSON.stringify(page.changedLineGroups('甲\r\n乙', '甲\n乙').groups), '[]');
  assert.equal(JSON.stringify(page.changedLineGroups('甲\n甲\n乙', '甲\n乙').groups), JSON.stringify([{ before: ['甲'], after: [] }]));
  assert.equal(JSON.stringify(page.changedLineGroups('甲\n乙', '甲\n新\n乙').groups), JSON.stringify([{ before: [], after: ['新'] }]));
  assert.equal(page.changedLineGroups('甲 ', '甲').groups.length, 1, 'whitespace changes are not silently discarded');
});

test('official sync detail escapes text, preserves full originals in collapsed disclosures and retains source and review status', () => {
  const page = loadInlinePageScript();
  const html = page.officialSyncDetail({
    changeBefore: '共同\n<script>old</script>', changeAfter: '共同\n<script>new</script>',
    sourceUrl: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0340003', examReviewStatus: 'needs_review',
  });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;new&lt;\/script&gt;/);
  assert.equal((html.match(/共同/g) || []).length, 2, 'unchanged text appears only in the two full originals');
  assert.equal((html.match(/<details>/g) || []).length, 2);
  assert.doesNotMatch(html, /<details open/);
  assert.match(html, /考題待複核/);
  assert.match(html, /https:\/\/law\.moj\.gov\.tw/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(read('law-updates.html'), /\.law-text\{white-space:pre-wrap;overflow-wrap:anywhere/);
});

test('scoped section approval never upgrades exam review or labels all analysis pending', () => {
  const record = { id: 'same-official-version', law: '所得稅法', section: '第17條',
    status: 'official_synced', examReviewStatus: 'needs_review',
    analysis_review_status: 'approved', analysis_review_scope: 'sections1..6',
    impact: 'watch', examCategories: ['記帳士'], sourceLabel: '官方來源',
    sourceUrl: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0340003',
    changeBefore: '舊原文', changeAfter: '新原文' };
  const page = loadInlinePageScript([record]);
  const card = page.recordCard(record);
  const detail = page.officialSyncDetail(record);
  assert.match(card, /官方原文已同步/);
  assert.match(card, /考題待複核/);
  assert.match(detail, /考題與考試適用仍待覆核；條文解析狀態請以各條文頁為準/);
  assert.doesNotMatch(card + detail, /考題解析待複核|解析待核對|題目與解析仍待覆核|整體已核准/);
  assert.equal(record.status, 'official_synced');
  assert.equal(record.examReviewStatus, 'needs_review');
  assert.equal(page.document.getElementById('reviewCount').textContent, 1);
});

test('official diff has bounded work and explicit fallback instead of guessing changes', () => {
  const page = loadInlinePageScript();
  assert.equal(page.changedLineGroups(Array(401).fill('甲').join('\n'), '乙').bounded, true);
  assert.equal(page.changedLineGroups('甲'.repeat(100001), '乙').bounded, true);
  assert.match(page.officialSyncDetail({ changeBefore: Array(401).fill('甲').join('\n'), changeAfter: '乙' }), /未自動比對段落/);
  assert.match(page.officialSyncDetail({ changeAfter: '乙' }), /前後原文未齊/);
  assert.match(page.officialSyncDetail({ changeBefore: '甲', changeAfter: '甲' }), /逐行相同/);
  assert.doesNotMatch(page.officialSyncDetail({ changeBefore: '甲', changeAfter: '乙', sourceUrl: 'javascript:alert(1)' }), /href=/);
});

test('curated detail layout remains separate from automatic official sync detail', () => {
  const page = read('law-updates.html');
  assert.match(page, /record\.status === 'official_synced' \? officialSyncDetail\(record\) : \[/);
  assert.match(page, /detailBlock\('官方原文節錄', record\.officialExcerpt, true\)/);
});

async function loadRemoteFeed(response, failure = false) {
  const sandbox = { window: {}, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      assert.equal(url, 'https://sofa-engine-api.onrender.com/api/law-updates');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.method, 'GET');
      if (failure) throw new Error('offline');
      return { ok: true, json: async () => response };
    }
  };
  vm.runInNewContext(read('law-updates-data.js'), sandbox);
  return await sandbox.window.SOFA_LAW_UPDATES_READY;
}

test('public feed preserves the actual last check and separates official sync from exam review', async () => {
  const fixture = { schemaVersion: 1, feedStatus: 'partial', lastChecked: '2026-12-21',
    monitor: { tracked: 33, succeeded: 31, missingIdentity: 2 }, method: [],
    records: [{ id: 'public-hash', law: '所得稅法', section: '第17條',
      status: 'official_synced', examReviewStatus: 'needs_review',
      promulgatedDate: '2026-09-11', effectiveDate: null }] };
  const data = await loadRemoteFeed(fixture);
  assert.equal(data.lastChecked, '2026-12-21');
  assert.equal(data.records[0].status, 'official_synced');
  assert.equal(data.records[0].examReviewStatus, 'needs_review');
  assert.equal(data.records[0].effectiveDate, null);
  assert.equal(data.monitor.missingIdentity, 2);
});

test('offline or invalid feed never invents a successful check or static update examples', async () => {
  for (const data of [await loadRemoteFeed({}, true), await loadRemoteFeed({ records: [] })]) {
    assert.equal(data.feedStatus, 'unavailable');
    assert.equal(data.lastChecked, null);
    assert.equal(data.records.length, 0);
  }
  const source = read('law-updates-data.js');
  assert.doesNotMatch(source, /2026-06-23|income-tax-act-17-rent-deduction/);
  assert.doesNotMatch(source, /new Date/);
});

test('source links accept official HTTPS hosts and reject executable or lookalike URLs', () => {
  const sandbox = loadInlinePageScript();
  for (const url of ['javascript:alert(1)', 'https://mof.gov.tw.evil.example/a', 'http://law.moj.gov.tw/a']) {
    assert.equal(sandbox.safeOfficialUrl(url), '');
  }
  assert.equal(sandbox.safeOfficialUrl('https://law-out.mof.gov.tw/LawContent.aspx?id=FL005935'),
    'https://law-out.mof.gov.tw/LawContent.aspx?id=FL005935');
});

test('public page offers a clickable detail view for law update differences', () => {
  const page = read('law-updates.html');
  assert.match(page, /id="detailDialog"/);
  assert.match(page, /function openDetail/);
  assert.match(page, /data-detail-id/);
  assert.match(page, /查看差異/);
  assert.match(page, /改了什麼/);
});

test('public page keeps user navigation and avoids implying a complete exam list', () => {
  const page = read('law-updates.html');
  assert.match(page, /href="dashboard\.html"/);
  assert.match(page, /儀表板/);
  assert.match(page, /涉及範圍/);
  assert.doesNotMatch(page, /涉及考科/);
});

test('homepage visibly signals law update care and links to public records', () => {
  const homepage = read('index.html');
  assert.match(homepage, /law-updates\.html/);
  assert.match(homepage, /法規更新紀錄/);
  assert.match(homepage, /修法|法規更新|近期異動/);
});

test('public law update surfaces include caveats for new-law uncertainty', () => {
  const page = read('law-updates.html');
  const homepage = read('index.html');
  for (const source of [page, homepage]) {
    assert.match(source, /官方原文為準/);
    assert.match(source, /非法律意見/);
    assert.match(source, /函釋|過渡規定|實務見解|命題口徑/);
  }
});

test('public law update copy avoids internal implementation labels', () => {
  const data = loadData();
  const publicText = publicTextValues(data).join('\n');
  assert.doesNotMatch(publicText, /\banswer_conflict\b/i);
  assert.doesNotMatch(publicText, /\bmonitor_(task|run|secret)\b/i);
  assert.doesNotMatch(publicText, /\b(notion|supabase)[_-]?(page|row|id)?\b/i);
});

test('default ordering prioritizes exam impact before watch-only recency', () => {
  const sandbox = loadInlinePageScript([
    {
      id: 'new-watch',
      law: '觀察法',
      examCategories: ['其他追蹤中'],
      governmentDate: '2026-06-23',
      detectedDate: '2026-06-23',
      impact: 'watch',
      status: 'watching',
      summary: 'watch',
      studyAction: 'watch',
      sourceLabel: 'source',
    },
    {
      id: 'old-high-review',
      law: '高影響法',
      examCategories: ['記帳士'],
      governmentDate: '2024-01-01',
      detectedDate: '2026-06-22',
      impact: 'high',
      status: 'exam_review',
      summary: 'high',
      studyAction: 'high',
      sourceLabel: 'source',
    },
  ]);

  const ordered = sandbox.sortRecords(sandbox.window.SOFA_LAW_UPDATES.records);
  assert.equal(ordered[0].id, 'old-high-review');
});

test('public page does not call internal monitor endpoints or use monitor key', () => {
  const page = read('law-updates.html');
  assert.doesNotMatch(page, /\/api\/monitor/);
  assert.doesNotMatch(page, /X-Monitor-Key/);
  assert.doesNotMatch(page, /MONITOR_SECRET/);
  assert.match(page, /law-updates-data\.js/);
});

test('sitemap exposes law updates but not internal law monitor', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /law-updates\.html/);
  assert.doesNotMatch(sitemap, /law-monitor\.html/);
});

test('internal law monitor is not published from the public site root', () => {
  assert.equal(existsSync(new URL('law-monitor.html', root)), false);
});

test('loading and unavailable feeds have distinct record states and retry visibility', () => {
  const page = loadInlinePageScript();
  vm.runInNewContext("data = { feedStatus: 'loading', records: [] }; render();", page);
  assert.match(page.document.getElementById('records').innerHTML, /正在取得/);
  assert.doesNotMatch(page.document.getElementById('records').innerHTML, /尚未取得|稍後再試|沒有符合/);
  assert.equal(page.document.getElementById('retryFeed').hidden, true);
  vm.runInNewContext("data = { feedStatus: 'unavailable', records: [] }; render();", page);
  assert.equal(page.document.getElementById('retryFeed').hidden, false);
  assert.match(page.document.getElementById('records').innerHTML, /尚未取得/);
});

test('retry replaces unavailable state with the returned public feed without inventing counts', async () => {
  const page = loadInlinePageScript();
  page.window.loadSoFaLawUpdates = async () => ({feedStatus:'partial',lastChecked:'2026-12-28',records:[],method:[],monitor:{tracked:33,succeeded:31,failed:2}});
  await page.retryFeed();
  assert.equal(page.document.getElementById('lastChecked').textContent,'2026-12-28');
  assert.equal(page.document.getElementById('totalCount').textContent,0);
  assert.equal(page.document.getElementById('retryFeed').hidden,true);
});
