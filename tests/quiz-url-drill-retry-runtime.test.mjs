import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html=readFileSync(new URL('../quiz.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('async function loadQuiz(){'),html.indexOf('const _quizBootReadyContract'));
function harness(mode){
 const requests=[],elements=new Map();
 function el(id){if(!elements.has(id))elements.set(id,{value:id==='lawSelect'?'公司法':id==='artNumInput'?'8':'',style:{},textContent:'',innerHTML:'',classList:{remove(){}},appendChild(){}});return elements.get(id);}
 let payload={detail:'服務暫時不可用'};
 const c={_quizLoading:false,_quizBootReady:true,_pastExamSelectionRevision:0,_pastExamMode:false,_pastExamReloadQueued:false,
   answered:false,wrongMode:false,sessionFinished:false,_articleDrillConsumed:false,_drillParam:true,_curPrChip:'all',_artCache:{},
   _sessionMode:false,total:0,sessionHistory:[],window:{},isFree:true,API:'https://example.invalid',
   document:{getElementById:el,createElement:()=>({setAttribute(){},addEventListener(){}})},
   _quizScopedLaw:law=>law,_clearQuizReturnState(){},captureCurrentQuestionView(){},_stopCountdown(){},hideSessionSummary(){},resetQuizAnswerAnalysis(){},hideQuizAnswerActions(){},
   _ensureArticleCache:async()=>[],_findArticleByUrlParam:async()=>mode==='law-art'?{id:'article-8'}:null,
   _pageIdParamFromUrl:()=>mode==='page'?'article-8':'',_shouldUseUrlArticleDrill:()=>!c._articleDrillConsumed,
   _clearUrlArticleDrillInput(){el('artNumInput').value='';},_authH:()=>({}),
   fetchQuizWithRecentGuard:async url=>{requests.push(url);return payload;},
   quizPayloadUsable:d=>!!d?.question&&Array.isArray(d.options)&&d.options.includes(d.answer),
   formatQuizLoadErrorMessage:s=>s,startSessionTimer(){},updateScore(){},showScratchpadForQuestion(){},
   normalizeQuizArticlePageId:s=>s,rememberRecentQuizArticle(){},rememberRecentQuizArticles(){},quizArticleIdentityAliases:()=>[],getArticleCitationNo:()=> '8',renderQuizCitation(){},
   esc:s=>s,_applyOptionLayout(){},_countdownSeconds:0,_startCountdown(){},focusCurrentQuestion(){}
 };
 vm.createContext(c);vm.runInContext(source,c);
 return {c,requests,el,setPayload:d=>payload=d,load:()=>vm.runInContext('loadQuiz()',c)};
}
for(const mode of ['page','law-art']){
 test(`${mode} first-question failure retains exact article intent until a usable response`,async()=>{
  const h=harness(mode);
  await h.load();assert.equal(h.c._articleDrillConsumed,false);assert.equal(h.el('artNumInput').value,'8');assert.equal(h.c._quizLoading,false);
  await h.load();assert.equal(h.requests.length,2);assert.ok(h.requests.every(u=>new URL(u).searchParams.get('page_id')==='article-8'));
  h.setPayload({question:'mock question',options:['A','B'],answer:'A',page_id:'article-8',law_name:'公司法',title:'第8條'});
  await h.load();assert.equal(h.c._articleDrillConsumed,true);assert.equal(h.el('artNumInput').value,'');assert.equal(h.c.total,1);
  assert.equal(h.el('questionBox').textContent,'mock question');
  await h.load();assert.equal(new URL(h.requests.at(-1)).searchParams.get('law'),'公司法');
 });
}
test('scoping preserves the exact retry article or law alongside canonical exam',()=>{
 const scoped=html.slice(html.indexOf('function _quizScopedApiUrl('),html.indexOf('function quizPayloadUsable('));
 const c={URL,location:{href:'https://example.invalid/quiz.html'},_resolvedQuestionExamKey:()=> 'real_estate_broker'};
 vm.createContext(c);vm.runInContext(scoped,c);
 for(const query of ['page_id=article-8','law='+encodeURIComponent('公司法')]){
  const result=new URL(vm.runInContext(`_quizScopedApiUrl('https://example.invalid/api/quiz?${query}')`,c));
  assert.equal(result.searchParams.get('exam_key'),'real_estate_broker');
  assert.equal(result.searchParams.get('page_id')||result.searchParams.get('law'),query.startsWith('page_id')?'article-8':'公司法');
 }
});
