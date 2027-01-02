import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html=readFileSync(new URL('../dashboard.html',import.meta.url),'utf8');
function section(start,end) {
  const a=html.indexOf(start), b=html.indexOf(end,a);
  assert.ok(a>=0 && b>a);
  return html.slice(a,b);
}
const helpers=section('  function fmtDate(s){','  function renderDashboardLoadingFallbacks(');
const card=section('    // ── 會員卡 ──','    // ── 啟用日');
const panel=section('function memberExpiryPresentation(', '  if(note){\n    note.textContent = data.source_status');
function render(now, {expire='2027-01-02',state,plan='月費',fallback=false,ios=false}={}) {
  const profile={expire,plan,access_policy:state ? {state} : undefined};
  const data={current_expiry:expire,current_plan:plan,access_policy:profile.access_policy};
  class Clock extends Date{
    constructor(...args){super(...(args.length?args:[now]));}
    static now(){return Date.parse(now);}
  }
  const classes=new Set(), text=new Map();
  const elements={'mc-renewal-title':{}, 'mc-renewal-nudge':{classList:classes},
    'entitlement-summary':{},'entitlement-timeline':{}};
  classes.remove=classes.delete;
  const context={Date:Clock, profile:fallback?null:profile, entitlementRes:data,
    _entitlementState:{profile,data},isIOSReaderApp:()=>ios,
    setText:(k,v)=>text.set(k,v),localStorage:{setItem(){}},window:{},
    document:{getElementById:id=>elements[id]||null,querySelector:()=>null}};
  vm.runInNewContext(helpers+'\nvar memberCardProfile=profile||profileFromEntitlementData(entitlementRes);\n'+card+'\n'+panel+'}\nrenderEntitlementPanel();',context);
  return {status:text.get('mc-status'),expiry:text.get('mc-expire'),nudge:classes.has('on'),
    title:elements['mc-renewal-title'].textContent,summary:elements['entitlement-summary'].innerHTML};
}
for(const fallback of [false,true]){
  test('inclusive Taipei expiry day with profile fallback='+fallback,()=>{
    for(const t of ['00:00:00','08:00:01','12:00:00','23:59:59']){
      const r=render('2027-01-02T'+t+'+08:00',{state:'active_paid',fallback});
      assert.equal(r.status,'ACTIVE');
      assert.equal(r.nudge,true);
      assert.match(r.title,/今天到期/);
    }
  });
}
test('without policy, use the Taipei calendar at both midnight boundaries',()=>{
  const dayBefore=render('2027-01-01T23:59:59+08:00');
  assert.match(dayBefore.title,/還有 1 天/);
  const today=render('2027-01-02T23:59:59+08:00');
  assert.equal(today.status,'ACTIVE');
  assert.match(today.title,/今天到期/);
  const after=render('2027-01-03T00:00:00+08:00');
  assert.equal(after.status,'EXPIRED');
  assert.equal(after.nudge,false);
});
test('fresh policy takes precedence over a skewed browser clock',()=>{
  assert.equal(render('2027-01-04T00:00:00Z',{state:'active_paid'}).status,'ACTIVE');
  assert.equal(render('2026-12-30T00:00:00Z',{state:'expired_serial'}).status,'EXPIRED');
});
test('revoked, invalid or incomplete paid records never advertise active lifetime access',()=>{
  for(const state of ['invalid_or_revoked_serial','invalid_entitlement',undefined]){
    const r=render('2027-01-02T00:00:00Z',{state,expire:''});
    assert.notEqual(r.status,'ACTIVE');
    assert.equal(r.expiry,'未確認');
    assert.doesNotMatch(r.summary,/永久有效/);
    assert.equal(r.nudge,false);
  }
});
test('invalid legacy dates cannot roll over into another month',()=>{
  const r=render('2027-02-28T00:00:00Z',{expire:'2027-02-29'});
  assert.equal(r.expiry,'未確認');
  assert.notEqual(r.status,'ACTIVE');
  assert.equal(r.nudge,false);
});
test('iOS readers have no renewal prompt and permanent plans keep their label',()=>{
  assert.equal(render('2027-01-02T00:00:00Z',{ios:true}).nudge,false);
  const r=render('2027-01-02T00:00:00Z',{expire:'',plan:'買斷',state:'active_paid'});
  assert.equal(r.expiry,'永久有效');
  assert.match(r.summary,/永久有效/);
});
test('year zero is invalid on both client and API',()=>{
  const r=render('2027-01-02T00:00:00Z',{expire:'0000-01-01'});
  assert.equal(r.expiry,'未確認');
  assert.equal(r.status,'未確認');
});
test('paid response clears the previous restricted banner and its layout offset',()=>{
  const source=section('function applyDashboardAccessPolicy(', 'function isIOSReaderApp(');
  const classes=()=>{const values=new Set();return {add:x=>values.add(x),remove:x=>values.delete(x),
    toggle:(x,on)=>on?values.add(x):values.delete(x),contains:x=>values.has(x)};};
  const body={classList:classes()},strip={classList:classes()};
  const c={window:{},localStorage:{setItem(){}},applyPaidFeatureLocks(){},document:{body,
    documentElement:{dataset:{}},getElementById:id=>id==='free-retention-strip'?strip:null,querySelector:()=>null}};
  vm.runInNewContext(source,c);
  for(const state of ['expired_serial','invalid_entitlement','free_no_serial']){
    c.applyDashboardAccessPolicy({state,tier:'free',authenticated:true});
    assert.equal(strip.classList.contains('on'),true);
    c.applyDashboardAccessPolicy({state:'active_paid',tier:'paid',authenticated:true});
    assert.equal(strip.classList.contains('on'),false);
    assert.equal(body.classList.contains('free-retention-on'),false);
    assert.equal(body.classList.contains('signed-in-free'),false);
  }
});
test('member goal year comes only from an available target in the catalog',()=>{
  const source=section('function renderExamGoalState(', 'function applyExamFilter(');
  const year={},wrap={style:{}};
  const c={_EXAM_KEY_TO_NAME:{bookkeeper:'記帳士'},window:{SoFaExamTargets:{listAvailable:()=>[]}},
    document:{getElementById:id=>id==='mc-target-year-wrap'?wrap:null,
    querySelector:selector=>selector==='.mc-target .yr'?year:null}};
  vm.runInNewContext(source,c);
  c.renderExamGoalState('bookkeeper');assert.equal(wrap.style.display,'none');
  c.window.SoFaExamTargets.listAvailable=()=>[{key:'bookkeeper',examDate:'2031-01-01T00:00:00+08:00'}];
  c.renderExamGoalState('bookkeeper');assert.equal(year.textContent,'2031');assert.equal(wrap.style.display,'');
  c.renderExamGoalState('all');assert.equal(wrap.style.display,'none');
  assert.doesNotMatch(html,/id="cd-exam-date">20\d\d|_EXAM_KEY_TO_YEAR/);
});
test('checking a payment never asks for another purchase, free never claims expiry',()=>{
  const source=section('function applyDashboardAccessPolicy(', 'function isIOSReaderApp(');
  const primary={style:{}}, copy={}, classes={add(){},toggle(){},remove(){}};
  const c={window:{},localStorage:{setItem(){}},applyPaidFeatureLocks(){},isIOSReaderApp:()=>false,document:{
    body:{classList:classes},documentElement:{dataset:{}},querySelector:()=>null,
    getElementById:id=>({'free-retention-login':primary,'free-retention-text':copy}[id])}};
  vm.runInNewContext(source,c);
  c.applyDashboardAccessPolicy({state:'invalid_entitlement',tier:'restricted',authenticated:true});
  assert.equal(primary.style.display,'none');
  assert.doesNotMatch(copy.textContent,/已到期/);
  c.applyDashboardAccessPolicy({state:'free_no_serial',tier:'free',authenticated:true});
  assert.equal(primary.style.display,'');
  assert.doesNotMatch(copy.textContent,/已到期/);
  c.applyDashboardAccessPolicy({state:'expired_serial',tier:'free',authenticated:true});
  assert.match(copy.textContent,/已到期/);
});
