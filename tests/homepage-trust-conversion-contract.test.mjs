import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('homepage explains the immediate practice and paid-record boundary without duplicate promotional stats', () => {
  const hero = index.match(/<section class="hero"[\s\S]*?<\/section>/)?.[0] || '';
  assert.match(hero, /國考與專技備考 · 法規、題目、弱點整理/);
  assert.match(hero, /免登入先練習，不跨裝置保存作答；啟用後保留紀錄/);
  assert.equal((hero.match(/class="btn btn-primary"/g) || []).length, 1);
  assert.match(hero, /保留紀錄與錯題/);
  assert.match(index, /記帳士、地政士等專技考科只是其中幾條主線/);
  assert.match(index, /可用範圍以實際頁面標示為準/);
  assert.doesNotMatch(hero, /36,000\+|567 部|2,000\+|145 部|172 職能|class="hero-meta"|class="hero-trial"/);
});

test('homepage footer has visible trust, payment, invoice, and refund information', () => {
  const footer = index.slice(index.indexOf('<!-- ============ FOOTER ============ -->'));

  assert.match(footer, /營業資訊/);
  assert.match(footer, /電子發票/);
  assert.match(footer, /綠界科技 ECPay/);
  assert.match(footer, /7 天內且序號未啟用，可申請全額退費/);
  assert.match(footer, /統一編號以電子發票資訊為準/);
  assert.match(footer, /hi@sofaengine\.org/);
});

test('plan comparison states shared paid benefits once and preserves free versus paid boundaries', () => {
  assert.equal((index.match(/class="paid-common"/g) || []).length, 1);
  assert.ok(index.indexOf('class="paid-common"') < index.indexOf('class="price-grid'), 'paid value is explained before choosing a price or period');
  const pricing = index.match(/<section class="pricing"[\s\S]*?<!-- ============ FAQ/)?.[0] || '';
  assert.match(pricing, /免費版不包含紀錄保存與 SRS 排程/);
  assert.match(pricing, /所選方案有效期間內/);
  assert.match(pricing, /30 日 · 不自動續扣/);
  assert.match(pricing, /90 日 · 平均 NT\$11／日/);
  assert.match(pricing, /使用到考後緩衝日/);
  assert.equal((pricing.match(/完整答題紀錄、弱點分析與錯題重練/g) || []).length, 1);
  assert.doesNotMatch(index, /class="manifesto"|就會抵達/);
  const final = index.match(/<section class="final"[\s\S]*?<\/section>/)?.[0] || '';
  assert.equal((final.match(/class="btn btn-primary"/g) || []).length, 1);
  assert.match(final, /href="#pricing"/);
  assert.match(final, /href="terms\.html#refund"/);
  assert.doesNotMatch(final, /class="feats"|跨裝置接續|SRS/);
});
