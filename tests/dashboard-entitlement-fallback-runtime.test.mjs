import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
const helper = html.slice(html.indexOf('function memberExpiryPresentation('),html.indexOf('function _serialLast4(')) + html.slice(html.indexOf('  function profileFromEntitlementData('), html.indexOf('  function renderDashboardLoadingFallbacks('));
const start = html.indexOf('    // ── 會員卡 ──');
const render = html.slice(start, html.indexOf('    // ── 啟用日', start));
function run(profile, entitlement) {
  const text = new Map(), storage = new Map(), filters = [], renewals = [];
  const c = { profile, entitlementRes: entitlement, text, storage, filters, renewals,
    window: {}, document: { getElementById:()=>null, querySelector:()=>null },
    localStorage: {setItem:(k,v)=>storage.set(k,v)},
    setText:(k,v)=>text.set(k,v), fmtDate:s=>s, _maskSerial:()=> 'masked',
    renderMembershipRenewalNudge:(p,expired)=>renewals.push({p,expired}),
    renderExamGoalState:k=>filters.push(k), applyExamFilter:k=>filters.push(k)
  };
  vm.createContext(c);
  vm.runInContext(`${helper}\nvar memberCardProfile = profile || profileFromEntitlementData(entitlementRes);\n${render}\nthis.renderContinued = true;`, c);
  return c;
}
test('expired entitlement fallback finishes render when profile endpoint is unavailable', () => {
  const c=run(null,{current_plan:'月費',current_expiry:'2026-01-01',serial_suffix:'1234',access_policy:{state:'expired_serial'}});
  assert.equal(c.text.get('mc-status'),'EXPIRED');
  assert.equal(c.text.get('mc-serial'),'後 4 碼 1234');
  assert.equal(c.text.get('mc-plan'),'準榜生');
  assert.equal(c.text.has('mc-email'),false);
  assert.equal(c.filters[0],'all');
  assert.equal(c.renewals[0].expired,true);
  assert.equal(c.renderContinued,true);
});
test('active entitlement fallback also survives absent profile without manufacturing private fields', () => {
  const c=run(null,{current_plan:'買斷',serial_suffix:'ABCD',access_policy:{state:'paid_serial'}});
  assert.equal(c.text.get('mc-status'),'ACTIVE');
  assert.equal(c.text.get('mc-expire'),'永久有效');
  assert.equal(c.text.has('mc-email'),false);
  assert.equal(c.storage.has('sofa_exam_key'),false);
  assert.equal(c.renderContinued,true);
});
test('normal profile keeps email, preference and masked serial behavior', () => {
  const c=run({name:'test',plan:'月費',serial:'SOFA-ABCD-EFGH',email:'example@example.invalid',exam_key:'bookkeeper',expire:'2099-12-31'},null);
  assert.equal(c.text.get('mc-email'),'example@example.invalid');
  assert.equal(c.text.get('mc-serial'),'masked');
  assert.equal(c.filters[0],'bookkeeper');
  assert.equal(c.storage.get('sofa_exam_key'),'bookkeeper');
});
test('no usable profile or entitlement avoids member card fabrication', () => {
  const c=run(null,{});
  assert.equal(c.text.size,0); assert.equal(c.renewals.length,0); assert.equal(c.renderContinued,true);
});
