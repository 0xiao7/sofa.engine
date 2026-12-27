import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const catalogSource = readFileSync(new URL('../exam-targets.js', import.meta.url), 'utf8');
const offerSource = html.match(/<script id="homepage-exam-offer">([\s\S]*?)<\/script>/)[1].split('(function () {')[0];
function runtime() {
  const storage = { getItem: () => '', setItem() {} };
  const catalogEnv = { window: { location: { search: '' }, localStorage: storage, dispatchEvent() {} }, localStorage: storage, URLSearchParams, CustomEvent: class {} };
  vm.runInNewContext(catalogSource, catalogEnv);
  const elements = new Map();
  function node(tag = 'button') {
    return { tag, attrs: {}, textContent: '', disabled: false, listeners: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, addEventListener(k, fn) { this.listeners[k] = fn; }, replaceWith(next) { elements.set(this.attrs.id, next); } };
  }
  const action = node();
  Object.assign(action.attrs, { id: 'home-exam-day-action', class: 'btn btn-primary plan-cta alt', 'data-checkout-href': 'checkout.html?plan=到考日&utm_source=home&utm_medium=plan_card&utm_campaign=home_exam_day', 'data-track-event': 'pricing_select_plan', 'data-plan': '到考日', 'data-track-label': 'home_exam_day', 'aria-describedby': 'home-exam-day-status' });
  elements.set(action.attrs.id, action); elements.set('home-exam-day-status', node('p'));
  const catalog = catalogEnv.window.SoFaExamTargets;
  const env = { window: { SoFaExamTargets: catalog, location: { href: 'https://sofaengine.org/' } }, URL, document: { getElementById: id => elements.get(id), createElement: tag => node(tag) } };
  vm.runInNewContext(offerSource, env);
  return { env, catalog, elements };
}
test('current expired, unconfigured, disabled and absent targets never receive checkout navigation', () => {
  const { env, catalog, elements } = runtime();
  const now = new Date('2026-12-27T12:00:00+08:00');
  for (const target of [catalog.UNKNOWN_TARGET, ...Object.values(catalog.TARGETS)]) {
    assert.equal(env.homepageExamOffer(target, now).canBuy, false);
    env.renderHomepageExamOffer(target, now);
    const action = elements.get('home-exam-day-action');
    assert.equal(action.tag, 'button'); assert.equal(action.disabled, true); assert.equal(action.href, undefined);
    assert.equal(action.attrs['data-plan'], '到考日');
  }
  assert.match(html, /<button[^>]*id="home-exam-day-action"[^>]*disabled>/);
});
test('an eligible selected future target becomes a real tracked checkout link, then closes safely when stale', () => {
  const { env, catalog, elements } = runtime();
  const registrationEnd = '2027-02-10T23:59:59+08:00';
  // Synthetic fixture only, never an asserted official exam date.
  const target = { ...catalog.getTarget('bookkeeper'), examDate: '2027-05-01T00:00:00+08:00', examEndDate: '2027-05-02T23:59:59+08:00', examDisplay: 'fixture', registrationStart: '2027-01-20T00:00:00+08:00', registrationEnd, registrationDisplay: 'fixture', ...catalog.saleWindowFromRegistrationEnd(registrationEnd) };
  const now = new Date('2027-01-20T12:00:00+08:00');
  assert.equal(catalog.examDayPlanState(target, now).canBuy, true);
  env.renderHomepageExamOffer(target, now);
  const action = elements.get('home-exam-day-action');
  assert.equal(action.tag, 'a');
  const url = new URL(action.href, 'https://sofaengine.org/');
  assert.equal(url.pathname, '/checkout.html'); assert.equal(url.searchParams.get('plan'), '到考日');
  assert.equal(url.searchParams.get('exam_key'), 'bookkeeper'); assert.equal(url.searchParams.get('utm_campaign'), 'home_exam_day');
  assert.equal(action.attrs['data-track-event'], 'pricing_select_plan'); assert.equal(action.attrs['data-track-label'], 'home_exam_day');
  const eligibility = catalog.examDayPlanState;
  catalog.examDayPlanState = (selected, clock) => eligibility(selected, clock || new Date('2027-03-01T12:00:00+08:00'));
  let prevented = false, stopped = false;
  action.listeners.click({ preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; } });
  assert.equal(prevented, true); assert.equal(stopped, true);
  assert.equal(elements.get('home-exam-day-action').disabled, true, 'an open page cannot buy after its window closes');
  env.renderHomepageExamOffer(target, new Date('2027-05-04T12:00:00+08:00'));
  assert.equal(elements.get('home-exam-day-action').disabled, true);
});
test('availability fails closed without the catalog and monthly offer is the primary plan', () => {
  const { env } = runtime(); env.window.SoFaExamTargets = null;
  assert.equal(env.homepageExamOffer(null).canBuy, false);
  assert.match(html, /class="plan plan-feat">\s*<span class="plan-flag">先用一個月/);
  assert.doesNotMatch(html, /plan-flag">讀到上場/);
});
