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
test('annual leave uses rostered hours and a part-day holiday displaces it at NES base',()=>{
 const roster='2026-07-06 07:00,2026-07-06 15:00';
 const r=result('',roster,{rate:40,baseRate:30,paidTime:roster+',annual',holidays:'2026-07-06 11:00,2026-07-06 15:00',fare:22.41});
 eq(r,[308,0]);
 assert.deepEqual(r[0].segments.map(s=>[s.kind,s.minutes]),[['Annual leave',240],['Public holiday absence',240]]);
 assert.equal(r[0].fare,0);
});
test('annual leave compares premiums over the leave episode then allocates to actual periods',()=>{
 const roster='2026-07-10 15:00,2026-07-10 23:00,general150\n2026-07-13 04:30,2026-07-13 12:30,general125';
 const r=result('',roster,{rate:40,baseRate:30,mode:'general',paidTime:'2026-07-10 15:00,2026-07-13 12:30,annual'});
 eq(r,[480,400]);
});
test('personal leave and holiday absence use explicit NES base, never duplicating worked time',()=>{
 const d='2026-07-06 07:00,2026-07-06 15:00';
 const opts={rate:40,baseRate:30,paidTime:d+',personal'};
 eq(result('',d,opts),[240,0]);
 eq(result('',d,{...opts,paidTime:d+',holiday',holidays:'2026-07-06'}),[240,0]);
 assert.throws(()=>result(d,d,opts),/overlap.*work/i);
 assert.throws(()=>result('',d,{...opts,baseRate:null}),/base rate/i);
 assert.throws(()=>result('',d,{...opts,casual:true}),/casual/i);
 assert.throws(()=>result('',d,{...opts,paidTime:d+',holiday'}),/entered public holiday/i);
});
test('an explicitly paid RDO does not earn a worked-day allowance',()=>{
 const r=result('','',{rate:40,paidTime:'2026-07-06 07:00,2026-07-06 14:36,rdo',fare:22.41});
 eq(r,[304,0]); assert.equal(r[0].segments[0].kind,'Paid RDO'); assert.equal(r[0].fare,0);
});
const dayStr = n => `2026-07-${String(n).padStart(2,'0')}`;
const slot = (n,a='13:00',b='21:00') => `${dayStr(n)} ${a},${dayStr(n)} ${b}`;
const derived = {derive:true,context:'2026-07-06,2026-07-19',engagementComplete:true,rate:40};
test('general shift qualification uses dated Monday–Friday roster and includes a public holiday not worked',()=>{
 const days=[6,7,8,9,10].map(n=>slot(n)).join('\n');
 const r=result([6,7,9,10].map(n=>slot(n)).join('\n'),days,{...derived,mode:'general',holidays:'2026-07-08'});
 eq(r,[1920,0]);
 eq(result(slot(6),[6,7,9,10].map(n=>slot(n)).join('\n'),{...derived,mode:'general'}),[600,0]);
 assert.throws(()=>result(slot(6),days,{...derived,mode:'general',context:'2026-07-07,2026-07-19'}),/context/i);
 eq(result(slot(6),[6,7,9,10].map(n=>slot(n)).join('\n'),{...derived,mode:'general',protectedWeeks:'2026-07-06'}),[480,0]);
});
test('general classification derives 125% from legal start-time band',()=>{
 const dates=[6,7,8,9,10].map(n=>slot(n,'11:00','19:00'));
 eq(result(dates.join('\n'),dates.join('\n'),{...derived,mode:'general'}),[2000,0]);
});
test('civil qualifies across pay-period boundaries and retains short-run rates if the run actually ends',()=>{
 const a=[9,10,13,14,15].map(n=>slot(n,'14:00','22:00'));
 eq(result(a[2],a.join('\n'),{...derived,mode:'civil'}),[0,368]);
 eq(result(a[2],a.slice(0,4).join('\n'),{...derived,mode:'civil'}),[0,480]);
 assert.throws(()=>result(a[2],a.slice(0,4).join('\n'),{...derived,mode:'civil',engagementComplete:false}),/context/i);
});
test('civil permanent-night rotation uses working minutes over the supplied cycle',()=>{
 const night = n=>`${dayStr(n)} 20:00,${dayStr(n+1)} 04:00`;
 const nights=[6,7,8,9,10].map(night);
 const d=[slot(13,'07:00','11:00'),slot(14,'07:00','11:00')];
 const opts={...derived,mode:'civil',cycles:'2026-07-06,2026-07-19'};
 eq(result(nights[0],[...nights,...d].join('\n'),opts),[416,0]);
 eq(result(nights[0],[...nights,...d].join('\n'),{...opts,ownRequest:true}),[368,0]);
 assert.throws(()=>result(nights[0],[...nights,...d].join('\n'),{...opts,cycles:''}),/cycle/i);
});
test('reconciliation matches both period boundaries and leaves missing payments unmatched',()=>{
 const a=slot(6,'07:00','15:00'), b=slot(13,'07:00','15:00');
 const opts={rate:40,baseRate:30,paidTime:b+',personal',payments:'2026-07-06,2026-07-12,300.01'};
 const r=result(a,a+'\n'+b,opts);
 eq(r,[320,240]);
 assert.deepEqual(r.map(p=>[p.paid,p.variance]),[[300.01,-19.99],[null,null]]);
 const both=result(a,a+'\n'+b,{...opts,payments:opts.payments+'\n2026-07-13,2026-07-19,300.00'});
 assert.deepEqual(both.map(p=>[p.paid,p.variance]),[[300.01,-19.99],[300,60]]);
 assert.throws(()=>result(a,a,{...opts,paidTime:'',payments:'2026-07-06,2026-07-11,300.01'}),/exact.*period/i);
 assert.throws(()=>result(a,a,{...opts,paidTime:'',payments:opts.payments+'\n'+opts.payments}),/overlap|duplicate/i);
 assert.throws(()=>result(a,a,{...opts,paidTime:'',payments:'2026-07-06,2026-07-12,300.001'}),/cents|amount/i);
});
test('cl 16 RDO roster defers 24 minutes from each 8-hour day before separately paying the RDO',()=>{
 const days=[6,7,8,9].map(n=>slot(n,'07:00','15:00'));
 const r=result(days.join('\n'),days.map(d=>d+',rdo').join('\n'),{rate:40,paidTime:'2026-07-10 07:00,2026-07-10 14:36,rdo',payments:'2026-07-06,2026-07-12,1520.00'});
 eq(r,[1520,0]); assert.equal(r[0].rdoMinutes,96); assert.equal(r[0].variance,0);
});
test('an unpaid Friday absence does not qualify 32 hours for the general five-shift rate',()=>{
 const days=[6,7,8,9,10].map(n=>slot(n));
 eq(result(days.slice(0,4).join('\n'),days.join('\n'),{...derived,mode:'general'}),[2400,0]);
});
test('a worked public holiday within an annual-leave episode is paid once as work',()=>{
 const d=[6,7,8].map(n=>slot(n,'07:00','15:00'));
 const r=result(d[1],d.join('\n'),{rate:40,baseRate:30,holidays:'2026-07-07',paidTime:'2026-07-06 07:00,2026-07-08 15:00,annual'});
 eq(r,[1552,0]); assert.equal(r[0].segments.filter(s=>s.kind==='Public holiday absence').length,0);
});
test('civil emergency work is payable in addition to the accrued off shift',()=>{
 const a=slot(6,'07:00','15:00');
 const r=result(a+',rdo','',{mode:'civil',rate:40,paidTime:a+',offshift,40'});
 eq(r,[960,0]);
});
test('an annual-leave advance can be attributed to its entitlement period without duplicating it',()=>{
 const d=slot(13,'07:00','15:00');
 const r=result('',d,{rate:40,paidTime:d+',annual',payments:'2026-07-13,2026-07-19,300.00,2026-07-10\n2026-07-13,2026-07-19,76.00,2026-07-16'});
 eq(r,[0,376]); assert.deepEqual(r.map(p=>[p.paid,p.variance]),[[null,null],[376,0]]);
});
test('cl 16.9(c) part-time RDO agreement accrues pro rata on agreed ordinary hours',()=>{
 const days=[6,7,8,9].map(n=>slot(n,'07:00','11:00'));
 const roster=days.map(d=>d+',rdo').join('\n');
 const opts={rate:40,hire:'pt',paidTime:'2026-07-10 07:00,2026-07-10 10:48,rdo',payments:'2026-07-06,2026-07-12,760.00'};
 const r=result(days.join('\n'),roster,opts);
 eq(r,[760,0]); assert.equal(r[0].variance,0); assert.equal(r[0].rdoMinutes,48);
 assert.throws(()=>result(days.join('\n'),roster,{...opts,hire:'wk'}),/eight-hour/i);
});
