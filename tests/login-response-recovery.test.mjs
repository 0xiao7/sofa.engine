import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html = readFileSync(new URL('../login.html', import.meta.url), 'utf8');
const source = html.slice(html.indexOf('async function doLogin()'), html.indexOf('(function autoLoginFromSerialQuery'));
async function login(response) {
  const saved = new Map();
  const errors = [];
  const c = {
    serialEl: { value: 'ABCDEFGH' }, errEl: { classList: { remove() {} } },
    hintEl: {}, btn: { innerHTML: '登入', disabled: false }, API: 'https://example.invalid',
    fetch: async () => response, localStorage: { setItem: (k,v) => saved.set(k,v), removeItem: k => saved.delete(k) },
    showErr: m => errors.push(m), markStudyLocalProgressForLogin() {},
    dashboardTargetAfterLogin: () => 'dashboard.html', window: { location: {} }
  };
  vm.createContext(c);
  await vm.runInContext(`${source}; doLogin()`, c);
  assert.equal(c.btn.disabled, false);
  assert.equal(c.btn.innerHTML, '登入');
  return { saved, errors, target: c.window.location.href };
}
for (const status of [429, 500, 502, 503]) {
  test(`HTTP ${status} with HTML preserves identity and shows actionable recovery`, async () => {
    const r = await login({ ok: false, status, json: async () => { throw Error('HTML'); } });
    assert.equal(r.saved.size, 0); assert.equal(r.target, undefined);
    assert.match(r.errors[0], status === 429 ? /稍候/ : /不需重新購買/);
  });
}
for (const body of [null, {}, {ok:true, uid:'x'}, {ok:true,uid:'',token:'x'}, {ok:true,uid:'x',token:7}]) {
  test(`incomplete successful response cannot establish a login: ${JSON.stringify(body)}`, async () => {
    const r = await login({ok:true,status:200,json:async()=>body});
    assert.equal(r.saved.size, 0); assert.equal(r.target, undefined); assert.match(r.errors[0], /回應不完整/);
  });
}
test('valid verified response retains login and navigation', async () => {
  const r = await login({ok:true,status:200,json:async()=>({ok:true,uid:'member',token:'signed'})});
  assert.equal(r.saved.get('sofa_uid'),'member'); assert.equal(r.saved.get('sofa_token'),'signed');
  assert.equal(r.target,'dashboard.html'); assert.equal(r.errors.length,0);
});
test('structured rejection is readable and never becomes object text', async () => {
  const r = await login({ok:false,status:422,json:async()=>({detail:[{msg:'invalid'}]})});
  assert.match(r.errors[0], /序號無法驗證/); assert.equal(r.saved.size,0);
});
test('payment recovery is visible with safe support context and live errors', () => {
  assert.match(html,/id="err" role="alert" aria-live="polite"/);
  assert.match(html,/已付款卻未收到序號/);
  assert.match(html,/購買信箱、付款日期與訂單編號/);
  assert.match(html,/不需提供完整序號或信用卡資料/);
});
