import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html=readFileSync(new URL('../login.html',import.meta.url),'utf8');
const magic=html.slice(html.indexOf('(async function autoLoginFromMagicToken(){'),html.indexOf('async function doLogin()'));
const serial=html.slice(html.indexOf('async function doLogin()'),html.indexOf('(function autoLoginFromSerialQuery'));
async function run(response, mode='magic'){
  const saved=new Map([['sofa_uid','old'],['sofa_token','old-token'],['sofa_access_policy','{"paid":true}']]);
  const errors=[];
  const c={URLSearchParams, location:{search:'?t=example',pathname:'/login.html'},API:'https://example.invalid',
    fetch:async()=>response, btn:{},hintEl:{},serialEl:{value:'ABCDEFGH'},errEl:{classList:{remove(){}}},
    showErr:m=>errors.push(m),localStorage:{setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
    window:{location:{}},history:{replaceState(){}},markStudyLocalProgressForLogin(){},dashboardTargetAfterLogin:()=> 'dashboard.html'};
  vm.createContext(c);
  await vm.runInContext(mode==='magic'?magic:`${serial}; doLogin()`,c);
  return {saved,errors,target:c.window.location.href,btn:c.btn};
}
for(const body of [null,{}, {ok:true,uid:'new'}, {ok:true,uid:'new',token:''}]){
  test(`magic malformed success keeps prior identity: ${JSON.stringify(body)}`,async()=>{
    const r=await run({ok:true,status:200,json:async()=>body});
    assert.equal(r.saved.get('sofa_uid'),'old');assert.equal(r.saved.get('sofa_token'),'old-token');
    assert.equal(r.target,undefined);assert.match(r.errors[0],/回應不完整/);assert.equal(r.btn.disabled,false);
  });
}
for(const mode of ['magic','serial']){
  for(const policy of [undefined, 'invalid', []]){
    test(`${mode} successful identity change removes absent or malformed old policy: ${JSON.stringify(policy)}`,async()=>{
      const r=await run({ok:true,status:200,json:async()=>({ok:true,uid:'new',token:'new-token',access_policy:policy})},mode);
      assert.equal(r.saved.get('sofa_uid'),'new');assert.equal(r.saved.get('sofa_token'),'new-token');
      assert.equal(r.saved.has('sofa_access_policy'),false);assert.equal(r.target,'dashboard.html');
    });
  }
  test(`${mode} retains returned policy on valid success`,async()=>{
    const r=await run({ok:true,status:200,json:async()=>({ok:true,uid:'new',token:'new-token',access_policy:{paid:false}})},mode);
    assert.deepEqual(JSON.parse(r.saved.get('sofa_access_policy')),{paid:false});
  });
}
test('magic HTML gateway error remains retryable and preserves prior identity',async()=>{
  const r=await run({ok:false,status:503,json:async()=>{throw Error('HTML')}});
  assert.match(r.errors[0],/不需重新購買/);assert.equal(r.saved.get('sofa_uid'),'old');assert.equal(r.btn.disabled,false);
});
