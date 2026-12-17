const assert = require('node:assert/strict');
const {test} = require('node:test');
const {price} = require('./site/dated.js');
const period = '2026-07-06,2026-07-12\n2026-07-13,2026-07-19';
const settings = {mode:'day', rate:1186.25/38, casual:false, periods:period, roster:'', work:'', holidays:''};
const result = (work, roster='', opts={}) => price({...settings, work, roster, ...opts});
const eq = (r, values) => assert.deepEqual(r.map(p=>p.total),values);
const near = (a,b) => assert.ok(Math.abs(a-b)<0.001,`${a} != ${b}`);
test('agreed 4+8, actual 8+8: price the first day’s four overtime hours without reallocating',() => {
 const r=result('2026-07-06 07:00,2026-07-06 15:00\n2026-07-07 07:00,2026-07-07 15:00','2026-07-06 07:00,2026-07-06 11:00\n2026-07-07 07:00,2026-07-07 15:00');
 eq(r,[593.13,0]); assert.equal(r[0].segments.filter(s=>s.kind==='Overtime').reduce((sum,s)=>sum+s.minutes,0),240);
});
test('actual week with Saturday overtime is not blended into the light week',()=>{
 const ordinary=[6,7,8,9,10,13,14,15,16].map(d=>`2026-07-${String(d).padStart(2,'0')} 07:00,2026-07-${String(d).padStart(2,'0')} 15:00`).join('\n');
 const r=result(ordinary+'\n2026-07-11 07:00,2026-07-11 15:00',ordinary);
 eq(r,[1716.94,998.95]); assert.ok(r[0].total>70000/52 && r[1].total<70000/52);
});
test('ordinary window does not turn time outside the supplied day-work spread into ordinary hours',()=>{
 const w='2026-07-06 06:00,2026-07-06 14:00';
 assert.throws(()=>result(w,w),/spread/);
 const r=result(w,w,{spreadStart:'06:00'}); eq(r,[249.74,0]);
});
test('noon Saturday and minimum engagement; Saturday-only casual still prices',()=>{
 eq(result('2026-07-11 12:00,2026-07-11 20:00','',{casual:true}),[561.91,0]);
 eq(result('2026-07-11 11:00,2026-07-11 12:00'),[171.69,0]);
});
test('unpaid break does not consume the overtime band',()=>{
 const r=result('2026-07-06 07:00,2026-07-06 11:00,2026-07-06 08:00,2026-07-06 09:00');
 eq(r,[156.09,0]); assert.deepEqual(r[0].segments.filter(s=>s.multiplier===1.5).map(s=>s.minutes),[60,60]);
});
test('public holiday work supersedes weekend rates only inside the supplied holiday interval',()=>{
 eq(result('2026-07-11 09:00,2026-07-11 17:00','',{rate:40,holidays:'2026-07-11 12:00,2026-07-11 16:00'}),[680,0]);
});
test('civil Saturday overtime and dated Sunday boundary retain their rate, split at actual cut-off',()=>{
 eq(result('2026-07-11 14:00,2026-07-11 23:00','2026-07-11 14:00,2026-07-11 22:00,civil115',{mode:'civil',rate:40}),[560,0]);
 eq(result('2026-07-12 19:00,2026-07-13 03:00','2026-07-12 19:00,2026-07-13 03:00,civil115',{mode:'civil',rate:40}),[400,240]);
});
test('Friday ordinary night shift stays Friday for general weekend penalties',()=>{
 eq(result('2026-07-10 20:00,2026-07-11 04:00','2026-07-10 20:00,2026-07-11 04:00,general150',{mode:'general',rate:40}),[480,0]);
});
test('periods must cover every worked minute, do not overlap and parse strictly',()=>{
 assert.throws(()=>result('2026-07-20 07:00,2026-07-20 08:00'),/outside/);
 assert.throws(()=>result('2026-07-06 07:00,2026-07-06 08:00','',{periods:'2026-07-06,2026-07-13\n2026-07-13,2026-07-19'}),/overlap/);
 assert.throws(()=>result('2026-07-32 07:00,2026-07-32 08:00'),/date/);
 assert.throws(()=>result('2026-07-06 07:00,2026-07-06 09:00\n2026-07-06 08:00,2026-07-06 10:00'),/overlap/);
});
test('civil afternoon and night qualification is taken from the agreed roster, not invented by dividing hours',()=>{
 eq(result('2026-07-06 14:00,2026-07-06 22:00','2026-07-06 14:00,2026-07-06 22:00,civil150',{mode:'civil',rate:40}),[480,0]);
 eq(result('2026-07-06 20:00,2026-07-07 04:00','2026-07-06 20:00,2026-07-07 04:00,civil130',{mode:'civil',rate:40}),[416,0]);
});
test('dated fare is once per worked day even with a split shift; idle day is not payable fare',()=>{
 eq(result('2026-07-06 07:00,2026-07-06 09:00\n2026-07-06 12:00,2026-07-06 14:00','2026-07-06 07:00,2026-07-06 14:00\n2026-07-07 07:00,2026-07-07 14:00',{rate:40,fare:22.41}),[182.41,0]);
});
test('adjacent work counts towards a part-day holiday minimum, not a whole-day holiday minimum',()=>{
 const w='2026-07-12 22:00,2026-07-13 02:00';
 eq(result(w,'',{rate:40,holidays:'2026-07-12'}),[400,120]);
 eq(result(w,'',{rate:40,holidays:'2026-07-12 20:00,2026-07-13 00:00'}),[200,120]);
});
test('broken shift overtime band continues through midnight',()=>{
 const w='2026-07-06 22:00,2026-07-07 04:00';
 eq(result(w,w+',broken',{mode:'general',rate:40}),[440,0]);
});
test('seamless roster windows on either side of midnight preserve Friday night status',()=>{
 const w='2026-07-10 20:00,2026-07-11 04:00';
 eq(result(w,'2026-07-10 20:00,2026-07-11 00:00,general150\n2026-07-11 00:00,2026-07-11 04:00,general150',{mode:'general',rate:40}),[480,0]);
});
test('pre-shift overtime does not reclassify agreed Friday night ordinary work',()=>{
 const w='2026-07-10 19:00,2026-07-11 04:00';
 eq(result(w,'2026-07-10 20:00,2026-07-11 04:00,general150',{mode:'general',rate:40}),[560,0]);
});
test('an explicitly unpaid break does not sever the agreed Friday night ordinary work',()=>{
 const w='2026-07-10 20:00,2026-07-11 04:00,2026-07-10 23:30,2026-07-11 00:00';
 const ordinary='2026-07-10 20:00,2026-07-10 23:30,general150\n2026-07-11 00:00,2026-07-11 04:00,general150';
 eq(result(w,ordinary,{mode:'general',rate:40}),[450,0]);
});
test('civil Sunday 23:00 start is not a Sunday shift under cl 17.2(l)(ii)',()=>{
 const w='2026-07-12 23:00,2026-07-13 01:00';
 eq(result(w,w+',civil115',{mode:'civil',rate:40}),[46,46]);
});
test('worked weekday RDO uses Saturday rates, and weekday recall has its own minimum',()=>{
 eq(result('2026-07-07 13:00,2026-07-07 16:00,rdo','',{rate:40}),[240,0]);
 eq(result('2026-07-07 13:00,2026-07-07 14:00,recall','',{rate:40}),[200,0]);
 eq(result('2026-07-07 13:00,2026-07-07 14:00,recall','',{rate:40,mode:'civil'}),[240,0]);
});
