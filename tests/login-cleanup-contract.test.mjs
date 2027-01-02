import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../login.html',import.meta.url),'utf8');
const body=html.slice(html.indexOf('<body'),html.indexOf('<script>',html.indexOf('<body')));
test('login removes redundant labels, fictional version date and oversized legal-symbol decorations',()=>{
 assert.doesNotMatch(body,/STEP 01|BACK FOR ANOTHER|MEMBER ACCESS|MEMBER ·|SERIAL ·|8 DIGITS|v2\.1\.0|2026\.05|UNTIL EXAM|© 2026/);
 assert.doesNotMatch(html,/content:\s*["']§["']/);
 assert.doesNotMatch(html,/\.auth-[lr]::(?:before|after)\s*\{/);
 assert.doesNotMatch(body,/class="float-pill"/);
});
test('cleanup preserves brand, primary serial input, free entry and refund/legal links',()=>{
 assert.match(body,/SOFA&nbsp;ENGINE/);
 assert.match(body,/<label[^>]*for="serial"/);
 assert.match(body,/<input id="serial"/);
 assert.match(body,/<button[^>]*id="btn"[^>]*type="submit"/);
 assert.match(body,/quiz\.html\?free=1&start=1&session=1&count=5/);
 assert.match(body,/購買後 7 天內且序號未啟用可全額退費/);
 for(const target of ['terms.html','terms.html#refund','terms.html#privacy','terms.html#data-deletion'])assert.ok(body.includes(`href="${target}"`));
 assert.match(body,/class="hint payment-recovery" data-ios-reader-hide/);
});
