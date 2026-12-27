import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../checkout.html',import.meta.url),'utf8');
test('checkout explains first purchase and renewal without mailbox timing promises',()=>{
 assert.match(source,/付款確認後，登入資料會寄到這個信箱/);
 assert.match(source,/續費沿用原序號/);
 assert.match(source,/未收到請檢查垃圾郵件/);
 assert.match(source,/hi@sofaengine\.org/);
 assert.doesNotMatch(source,/通常\s*5\s*分鐘|僅寄送一次/);
});
test('checkout does not render expired countdown from historical exam catalog',()=>{
 assert.doesNotMatch(source,/id="ck-exam-days"/);
 assert.doesNotMatch(source,/api\.renderCountdown\(/);
});

test('checkout does not invent an unimplemented 30-day activation cutoff',()=>{
 assert.doesNotMatch(source,/序號寄出後\s*30\s*日內須啟用/);
 assert.match(source,/權益期限依購買方案與會員中心顯示/);
});
