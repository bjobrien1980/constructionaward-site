/* Dated MA000020 worked-shift pricing. Times are site-local wall-clock minutes.
   Rate build and employment selection are supplied by the calculator profile. */
(function (root) {
  'use strict';
  const DAY = 1440;
  const bands = {day:{day:1}, general:{general125:1.25,general150:1.5,broken:1.5}, civil:{civil100:1,civil115:1.15,civil130:1.3,civil150:1.5}};
  const cents = value => Math.round((value + 1e-9) * 100) / 100;
  const fail = msg => { throw new Error(msg); };
  const dayOf = t => Math.floor(t / DAY) * DAY;
  const dow = t => new Date(dayOf(t) * 60000).getUTCDay();
  const clock = t => t - dayOf(t);
  const stamp = t => new Date(t * 60000).toISOString().slice(0,16).replace('T',' ');
  const date = t => stamp(t).slice(0,10);
  function parseTime(s, label, dayOnly = false) {
    const rx = dayOnly ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/;
    if (!rx.test(s)) fail(`${label}: use ${dayOnly ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:MM'}.`);
    const expected = dayOnly ? s + ' 00:00' : s.replace('T',' ');
    const n = Date.parse(expected.replace(' ','T') + ':00Z') / 60000;
    if (!Number.isFinite(n) || stamp(n) !== expected) fail(`${label}: invalid date or time.`);
    return n;
  }
  function rows(text, name, convert, allowOverlap = false) {
    const data = String(text || '').split(/\r?\n/).flatMap((line, i) => {
      if (!line.trim()) return [];
      const label = `${name}, line ${i+1}`;
      const x = convert(line.split(/[,\t]/).map(c => c.trim()), label);
      if (x.end <= x.start) fail(`${label}: finish must be after start.`);
      return [{...x,label}];
    });
    if (data.length > 400) fail(`${name}: enter no more than 400 lines at a time.`);
    data.sort((a,b) => a.start-b.start);
    if (!allowOverlap) data.forEach((x,i) => { if (i && x.start < data[i-1].end) fail(`${x.label}: intervals overlap.`); });
    return data;
  }
  function at(list, t) {
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >>> 1; if (list[m].start <= t) lo = m + 1; else hi = m; }
    const x = list[lo-1];
    return x && x.end > t ? x : null;
  }
  function easterSaturday(t) {
    if (dow(t) !== 6) return false;
    const y = new Date(t*60000).getUTCFullYear(), a = y%19, b = Math.floor(y/100), c = y%100;
    const d=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25), g=Math.floor((b-f+1)/3);
    const h=(19*a+b-d-g+15)%30, i=Math.floor(c/4), k=c%4, l=(32+2*e+2*i-h-k)%7;
    const m=Math.floor((a+11*h+22*l)/451), x=h+l-7*m+114;
    return dayOf(t) === Date.UTC(y,Math.floor(x/31)-1,x%31+1)/60000-DAY;
  }
  function price(opts) {
    const {mode,rate,casual} = opts;
    if (!Object.hasOwn(bands,mode) || !Number.isFinite(rate) || rate <= 0) fail('Choose a valid award rate profile.');
    const spreadText=opts.spreadStart || '07:00';
    const spread=Number(spreadText.slice(0,2))*60+Number(spreadText.slice(3));
    if (!/^\d{2}:[0-5]\d$/.test(spreadText) || spread<360 || spread>480) fail('Select a valid agreed day-work start.');
    const periods = rows(opts.periods,'Pay periods',(c,label) => {
      if (c.length !== 2) fail(`${label}: enter first date,last date.`);
      const start=parseTime(c[0],label,true), last=parseTime(c[1],label,true);
      if (last<start) fail(`${label}: last date precedes first date.`);
      if (c[0] < '2026-07-01') fail(`${label}: use a pay period beginning on or after 1 July 2026 for this rate version.`);
      return {start,end:last+DAY,from:c[0],to:c[1],segments:[],fare:0,firstAid:0,multistorey:0,rdoMinutes:0,rdoDeferred:0};
    });
    if (!periods.length) fail('Enter the actual pay-period dates.');
    const ordinaryByDay = new Map();
    const bankByDay = new Map();
    const manualRoster = () => rows(opts.roster,'Agreed ordinary roster',(c,label) => {
      if (c.length < 2 || c.length > 3) fail(`${label}: enter start,finish and optional roster code.`);
      const bank=mode==='day' && c[2]?.toLowerCase()==='rdo';
      const start=parseTime(c[0],label), end=parseTime(c[1],label), code=bank?'day':c[2] || (mode === 'day' ? 'day' : '');
      if (!Object.hasOwn(bands[mode],code)) fail(`${label}: select a rate code for this profile.`);
      if (end-start>480) fail(`${label}: agreed ordinary window exceeds 8 hours; split out unpaid breaks.`);
      if (mode === 'day') {
        const day=dayOf(start), n=(ordinaryByDay.get(day)||0)+(end-start);
        if (n>480) fail(`${label}: more than 8 agreed ordinary hours on one day.`);
        ordinaryByDay.set(day,n);
        if (bankByDay.has(day) && bankByDay.get(day)!==bank) fail(`${label}: tag every ordinary window on an RDO accrual day.`);
        bankByDay.set(day,bank);
        if (dow(start) === 0 || dow(start) === 6 || clock(start)<spread || end>day+1080) fail(`${label}: outside the agreed Monday–Friday day-work spread.`);
      }
      return {start,end,code,bank};
    });
    const holidays = rows(opts.holidays,'Public holidays',(c,label) => {
      if (c.length === 1) {const start=parseTime(c[0],label,true); return {start,end:start+DAY};}
      if (c.length !== 2) fail(`${label}: enter a whole date or start,finish for part-day holidays.`);
      return {start:parseTime(c[0],label),end:parseTime(c[1],label)};
    });
    const work = rows(opts.work,'Worked engagements',(c,label) => {
      const tag=c.length===3 || c.length===5 ? c.pop().toLowerCase() : '';
      if (!['','rdo','recall'].includes(tag) || (c.length!==2 && c.length!==4)) fail(`${label}: enter start,finish, optional break start and finish, and optional rdo or recall tag.`);
      const start=parseTime(c[0],label), end=parseTime(c[1],label);
      if (end-start>DAY) fail(`${label}: one engagement may span at most 24 hours.`);
      let pause=null;
      if (c.length === 4) {
        pause={start:parseTime(c[2],label),end:parseTime(c[3],label)};
        if (!(start<pause.start && pause.start<pause.end && pause.end<end)) fail(`${label}: unpaid break must sit inside the engagement.`);
      }
      return {start,end,pause,tag};
    });
    const paidTime = rows(opts.paidTime,'Paid non-work time',(c,label) => {
      const type=c[2]?.toLowerCase();
      if (!['annual','personal','holiday','rdo','offshift'].includes(type) || c.length!==(type==='offshift'?4:3)) fail(`${label}: enter start,finish,annual|personal|holiday|rdo or start,finish,offshift,hourly rate.`);
      if (casual && type!=='holiday') fail(`${label}: this paid-time type is not available for casual employees.`);
      const start=parseTime(c[0],label), end=parseTime(c[1],label);
      if (end-start>(type==='rdo'||type==='offshift'?480:62*DAY)) fail(`${label}: paid-time interval is too long.`);
      if (type==='rdo' && mode!=='day') fail(`${label}: for a rostered off shift, use offshift and its applicable hourly rate.`);
      const offRate=type==='offshift' ? Number(c[3]) : null;
      if (type==='offshift' && (!Number.isFinite(offRate)||offRate+1e-9<rate)) fail(`${label}: enter the ordinary rate as though the rostered off shift had been worked.`);
      return {start,end,type,offRate};
    },true);
    if (!work.length && !paidTime.length) fail('Enter at least one worked engagement or paid non-work event.');
    const roster=opts.derive && mode!=='day' ? deriveRoster(opts,periods,work,holidays,paidTime) : manualRoster();
    for (const [day,bank] of bankByDay) if (bank) {
      if (casual) fail(`${date(day)}: RDO accrual is not available for casual employees.`);
      if (opts.hire!=='pt' && ordinaryByDay.get(day)!==480) fail(`${date(day)}: standard RDO accrual requires an agreed eight-hour day. An agreed part-time RDO arrangement accrues pro rata under cl 16.9(c).`);
    }
    addPaidTime(paidTime,{mode,rate,baseRate:opts.baseRate,roster,holidays,work,periods});
    const counts = new Map(), workedDays = new Set();
    for (const shift of work) {
      const {start,end,pause,tag} = shift;
      const paid=t=>!pause || t<pause.start || t>=pause.end;
      const friday = new Set();
      // The agreed ordinary shift determines cl 17.1(h), not the first worked
      // minute. Carry across touching windows or exactly the recorded break.
      if (opts.derive && mode==='general' && !tag) {
        for (const window of roster) if (window.fridayNight && window.start<end && start<window.end) friday.add(window);
      } else if (mode==='general' && !tag && dayOf(start)!==dayOf(end-1)) {
        for (let i=0;i<roster.length;i++) {
          const first=roster[i];
          if (first.end<=start || first.start>=end || dow(first.start)!==5 || clock(first.start)<900 || clock(first.start)>=1380 || !['general150','broken'].includes(first.code)) continue;
          friday.add(first);
          let prev=first, ordinaryMinutes=first.end-first.start;
          for (let j=i+1;j<roster.length;j++) {
            const next=roster[j], mins=next.end-next.start;
            const joined=prev.end===next.start || (pause && prev.end===pause.start && next.start===pause.end);
            if (!joined || next.start>=end || next.code!==first.code || ordinaryMinutes+mins>480) break;
            friday.add(next);
            ordinaryMinutes+=mins;
            prev=next;
          }
        }
      }
      const civilDay = mode==='civil' ? civilPremiumDay(start,end,holidays) : null;
      const worked = [];
      let broken=0;
      function minute(t) {
        const interval = tag ? null : at(roster,t);
        const p = at(periods,t);
        if (!p) fail(`${shift.label}: ${stamp(t)} is outside the entered pay periods.`);
        const schedDay = friday.has(interval) ? 5 : dow(t);
        const asSaturday = schedDay===6 || (tag==='rdo' && mode!=='civil' && schedDay!==0);
        const eSat = schedDay===6 && easterSaturday(t);
        const bank = dayOf(t);
        const ct = counts.get(bank) || {ot:0};
        counts.set(bank,ct);
        const ph = at(holidays,t);
        let [kind,m] = ['Ordinary',1];
        const ordinary=!!interval && (mode==='civil' || (schedDay!==0 && schedDay!==6));
        const civilPh = civilDay && civilDay.type==='holiday';
        const civilSun = civilDay && civilDay.type==='sunday';
        const excludeFirst = mode==='civil' && dayOf(t)===dayOf(start) && clock(start)>=1380 && (dow(start)===0 || !!at(holidays,start));
        const isSun = civilSun || (schedDay===0 && !excludeFirst && !(civilDay && civilDay.suppressSunday));
        const phRate=(ph && !excludeFirst && !(civilDay && civilDay.suppressHoliday && ph.start===civilDay.start)) || civilPh || eSat;
        let otBandIndex=null;
        if (phRate) [kind,m]=['Public holiday / Easter Saturday',2.5];
        else if (isSun) [kind,m]=['Sunday',2];
        else if (schedDay===6 && mode==='civil' && ordinary) [kind,m]=['Saturday ordinary shift',1.5];
        else if (!ordinary) {
          if (mode==='civil' || (mode==='general' && !asSaturday)) m=2;
          else {
            otBandIndex=ct.ot;
            m=ct.ot>=120 || (asSaturday && clock(t)>=720)?2:1.5;
          }
          ct.ot++;
          kind=asSaturday?'Saturday overtime':'Overtime';
        } else if (interval.code !== 'day' && interval.code !== 'civil100') {
          kind=interval.code==='broken'?'Broken shift':'Ordinary shift';
          m=interval.code==='broken'?(broken++<120?1.5:2):bands[mode][interval.code];
        }
        if (casual) m+=0.25;

        const list=p.segments, last=list[list.length-1];
        if (last && last.end===t && last.multiplier===m && last.kind===kind && dayOf(last.start)===dayOf(t) && last.line===shift.label) {
          last.end++; last.minutes++; last.pay+=rate*m/60;
        } else list.push({start:t,end:t+1,minutes:1,kind,multiplier:m,pay:rate*m/60,line:shift.label});
        p.multistorey+=(opts.multistorey||0)/60;
        if (ordinary && interval.bank) deferRdo(p,rate);
        const wholePH=!!(phRate && (eSat || civilPh || (ph && ph.start<=dayOf(t) && ph.end>=dayOf(t)+DAY)));
        return {m,kind,p,wholePH,ordinary,otBandIndex};
      }
      for (let t=start;t<end;t++) if (paid(t)) worked.push(minute(t));
      const phCount = worked.filter(x=>x.kind==='Public holiday / Easter Saturday').length;
      const sat = worked.some(x=>x.kind==='Saturday overtime'), sun = worked.some(x=>x.kind==='Sunday' && !x.ordinary);
      const nonPhMin = casual || sun ? 240 : sat || tag==='recall' ? 180 : 0;
      const wholePH=worked.some(x=>x.wholePH);
      // Only a part-day holiday can count adjacent hours under cl 29.11 and 30.2(e).
      const phTop=phCount ? Math.max(0,240-(wholePH?phCount:worked.length)) : 0;
      const top=Math.max(0,nonPhMin-worked.length-phTop);
      if (phTop) {
        const p=worked.find(x=>x.kind==='Public holiday / Easter Saturday').p;
        const m=2.5+(casual?0.25:0);
        p.segments.push({start,end:start,minutes:phTop,kind:'Minimum engagement · Public holiday / Easter Saturday',multiplier:m,pay:rate*m*phTop/60,line:shift.label});
      }
      if (top) {
        // Minimum payment accrues to this engagement, not a future shift/period.
        const p=worked[worked.length-1].p, last=worked[worked.length-1];
        const from=end, onSat=last.kind==='Saturday overtime';
        for (let j=0;j<top;j++) {
          const overtimeBand=last.otBandIndex!==null && (last.otBandIndex+1+j>=120 || (onSat && clock(from)+j>=720));
          const band=overtimeBand ? 2+(casual?0.25:0) : last.m;
          const k='Minimum engagement · '+last.kind;
          const prev=p.segments[p.segments.length-1];
          if (prev.kind===k && prev.multiplier===band && prev.line===shift.label) {prev.minutes++;prev.pay+=rate*band/60;}
          else p.segments.push({start:from,end:from,minutes:1,kind:k,multiplier:band,pay:rate*band/60,line:shift.label});
        }
      }
      if (!workedDays.has(dayOf(start))) {
        workedDays.add(dayOf(start));
        worked[0].p.fare+=opts.fare||0;
        worked[0].p.firstAid+=opts.firstAid||0;
      }
    }
    return reconcile(periods.map(p=>({...p,rdoMinutes:cents(p.rdoMinutes),rdoDeferred:cents(p.rdoDeferred),segments:p.segments.sort((a,b)=>a.start-b.start),total:cents(p.fare+p.firstAid+p.multistorey-p.rdoDeferred+p.segments.reduce((n,x)=>n+x.pay,0))})),opts.payments);
  }
  function deferRdo(period,hourly) {
    period.rdoMinutes+=0.05;
    period.rdoDeferred+=hourly*0.05/60;
  }
  function reconcile(periods,text) {
    const amounts=rows(text,'Actual pay',(c,label)=>{
      if (c.length!==3 && c.length!==4) fail(`${label}: enter first date,last date,gross paid and optional payment date.`);
      const start=parseTime(c[0],label,true),end=parseTime(c[1],label,true)+DAY;
      if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(c[2])) fail(`${label}: enter a non-negative dollar amount with no more than two cents digits.`);
      if (!periods.some(p=>p.start===start && p.end===end)) fail(`${label}: dates must exactly match an entered pay period.`);
      return {start,end,paid:Number(c[2]),paymentDate:c.length===4?parseTime(c[3],label,true):null,label};
    },true);
    const byStart=new Map();
    for (const row of amounts) {
      const bucket=byStart.get(row.start)||{cents:0,dates:new Set()};
      if (bucket.dates.has(null) || bucket.dates.has(row.paymentDate) || (row.paymentDate===null && bucket.dates.size)) fail(`${row.label}: duplicate or mixed aggregate payment entries. Combine payments made on the same date for this period.`);
      bucket.dates.add(row.paymentDate);
      bucket.cents+=Math.round(row.paid*100);
      byStart.set(row.start,bucket);
    }
    return periods.map(p=>{
      const bank=byStart.get(p.start);
      const paid=bank?bank.cents/100:null;
      return {...p,paid,variance:paid===null?null:(Math.round(paid*100)-Math.round(p.total*100))/100};
    });
  }
  function addPaidTime(events,{mode,rate,baseRate,roster,holidays,work,periods}) {
    for (let i=0;i<events.length;i++) for (let j=i+1;j<events.length && events[j].start<events[i].end;j++) {
      const a=events[i],b=events[j];
      const pair=[a.type,b.type].sort().join(',');
      if (pair!=='annual,personal' && pair!=='annual,holiday') fail(`${b.label}: paid events overlap.`);
    }
    const replacesLeave=events.filter(e=>e.type==='personal'||e.type==='holiday');
    const paidBase = label => {
      if (!Number.isFinite(baseRate) || baseRate<=0) fail(`${label}: enter the employee’s NES base rate for paid holiday or personal/carer’s leave.`);
      return baseRate;
    };
    const annualBase=Math.max(rate,Number.isFinite(baseRate)?baseRate:0);
    for (const e of events) {
      const {start,end,label,type}=e, items=[];
      const off=type==='rdo'||type==='offshift';
      if (type==='holiday' && !holidays.some(h=>h.start<=start && end<=h.end)) fail(`${label}: the absence must be inside an entered public holiday.`);
      const schedule=off?[{start,end}]:roster.filter(x=>x.start<end && start<x.end);
      let annualMinutes=0, shiftLoading=0, displacedByWork=0;
      for (const r of schedule) {
        let index=0;
        for (let t=r.start;t<Math.min(end,r.end);t++,index++) {
          if (t<start) continue;
          if (type==='annual' && at(replacesLeave,t)) continue;
          if (!off && mode==='general' && (dow(t)===0||dow(t)===6) && !(r.fridayNight || (dow(t)===6 && dow(r.start)===5 && clock(r.start)>=900 && clock(r.start)<1380 && ['general150','broken'].includes(r.code)))) continue;
          const holiday=!!at(holidays,t), actual=at(work,t);
          if (isPaidWork(actual,t)) {
            if (holiday && (type==='annual'||type==='personal')) { displacedByWork++; continue; }
            if (!(mode==='civil' && type==='offshift' && actual.tag==='rdo')) fail(`${label}: paid non-work time overlaps worked time at ${stamp(t)}.`);
          }
          const period=at(periods,t);
          if (!period) fail(`${label}: ${stamp(t)} is outside the entered pay periods.`);
          if (off && (holiday || at(roster,t))) fail(`${label}: a paid rostered day/off shift must be separate from a public holiday and the ordinary work roster.`);
          if (off) items.push({t,period,kind:type==='rdo'?'Paid RDO':'Paid rostered off shift',hourly:e.offRate||rate});
          else if (holiday || type==='holiday') items.push({t,period,kind:'Public holiday absence',hourly:paidBase(label)});
          else if (type==='personal') items.push({t,period,kind:'Paid personal/carer’s leave',hourly:paidBase(label)});
          else {
            let premium=0;
            const code=r.leaveCode || r.code;
            if (mode==='civil' && dow(t)===6) premium=0.5;
            else if (mode!=='day' && ((dow(t)!==0 && dow(t)!==6) || r.fridayNight)) premium=(code==='broken'?((r.offset||0)+index<120?1.5:2):bands[mode][code])-1;
            else if (mode==='general' && dow(r.start)===5 && clock(r.start)>=900 && clock(r.start)<1380 && ['general150','broken'].includes(code)) premium=(code==='broken'?(index<120?1.5:2):1.5)-1;
            annualMinutes++;
            shiftLoading+=premium*rate;
            items.push({t,period,kind:'Annual leave',premium});
          }
          if (r.bank) items[items.length-1].bank=true;
        }
      }
      if (!items.length && !displacedByWork && !(type==='annual' && replacesLeave.some(x=>x.start<end && start<x.end))) fail(`${label}: no agreed ordinary hours in this absence.`);
      const shiftWins=shiftLoading>annualMinutes*annualBase*0.175;
      for (const {t,period,kind,premium,hourly:fixed,bank} of items) {
        const hourly=fixed ?? annualBase+(shiftWins?premium*rate:annualBase*0.175);
        if (bank) deferRdo(period,hourly);
        const list=period.segments, last=list[list.length-1];
        if (last && last.end===t && last.hourly===hourly && last.kind===kind && dayOf(last.start)===dayOf(t) && last.line===label) {
          last.end++; last.minutes++; last.pay+=hourly/60;
        } else list.push({start:t,end:t+1,minutes:1,kind,hourly,pay:hourly/60,line:label});
      }
    }
  }
  const isPaidWork=(actual,t)=>!!actual && (!actual.pause || t<actual.pause.start || t>=actual.pause.end);
  function deriveRoster(opts,periods,work,holidays,paidTime) {
    const {mode,engagementComplete,ownRequest} = opts;
    const span=(c,label)=>{
      if (c.length!==2) fail(`${label}: enter first date,last date (inclusive).`);
      return {start:parseTime(c[0],label,true),end:parseTime(c[1],label,true)+DAY};
    };
    const context=rows(opts.context,'Roster context',span);
    if (context.length!==1) fail('Enter one complete roster context date range, including off days.');
    const [coverage]=context;
    const shifts=rows(opts.roster,'Agreed shifts',(c,label)=>{
      if (c.length!==2 && c.length!==4) fail(`${label}: enter start,finish and optional unpaid break start,finish.`);
      const start=parseTime(c[0],label),end=parseTime(c[1],label);
      if (start<coverage.start || end>coverage.end) fail(`${label}: shift falls outside the roster context.`);
      if (end-start>480) fail(`${label}: clause 17 ordinary shift spans no more than 8 hours.`);
      let windows=[{start,end,offset:0}];
      if (c.length===4) {
        const a=parseTime(c[2],label),b=parseTime(c[3],label);
        if (!(start<a && a<b && b<end)) fail(`${label}: unpaid break must be inside the shift.`);
        windows=[{start,end:a,offset:0},{start:b,end,offset:a-start}];
      }
      const t=clock(start), mins=windows.reduce((sum,w)=>sum+w.end-w.start,0);
      const band=mode==='civil' ? (t>=360 && t<600?'day':t>=600 && t<1200?'afternoon':'night') :
        (t>=360 && t<660?'day':(t>=270 && t<360)||(t>=660 && t<780)?'early':t>=900 && t<1380?'night':'late');
      if (mode==='general' && band==='day') fail(`${label}: this start time is not a cl 17.1 shift. Use the day-work profile for day work.`);
      return {start,end,band,mins,windows};
    });
    const relevant=x=>periods.some(p=>x.start<p.end && p.start<x.end);
    if (mode==='general') {
      const weeks=new Map();
      const monday=t=>dayOf(t)-((dow(t)+6)%7)*DAY;
      const annual=paidTime.filter(e=>e.type==='annual'), replaced=paidTime.filter(e=>e.type==='personal'||e.type==='holiday');
      const protectedWeeks=new Set(String(opts.protectedWeeks||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(s=>{
        const t=parseTime(s,'Cl 17.1(c) exception week',true);
        if (dow(t)!==1) fail('Enter the Monday date for each confirmed cl 17.1(c) exception.');
        return t;
      }));
      for (const s of shifts) {
        const mon=monday(s.start);
        if (!weeks.has(mon)) weeks.set(mon,new Map());
        const weekday=dow(s.start);
        if (weekday!==0 && weekday!==6) {
          const w=weeks.get(mon);
          if (w.has(weekday)) fail(`${s.label}: enter one ordinary shift per start date.`);
          let actual=0,hypothetical=0,inPeriod=true;
          for (const window of s.windows) for (let t=window.start;t<window.end;t++) {
            if (!at(periods,t)) inPeriod=false;
            const engagement=at(work,t);
            const earned=at(holidays,t) || (isPaidWork(engagement,t) && !engagement.tag);
            if (earned) actual++;
            if (earned || (at(annual,t) && !at(replaced,t))) hypothetical++;
          }
          w.set(weekday,{actual,hypothetical,inPeriod});
        }
      }
      for (const s of shifts) {
        const mon=monday(s.start), w=weeks.get(mon);
        if (relevant(s) && !engagementComplete && !protectedWeeks.has(mon) && (mon<coverage.start || mon+5*DAY>coverage.end)) fail(`${s.label}: roster context must cover Monday to Friday for the five-shift test.`);
        const counts=[...w.values()];
        if (relevant(s) && !protectedWeeks.has(mon) && counts.some(x=>!x.inPeriod)) fail(`${s.label}: enter the pay periods covering all rostered shifts in the Monday–Friday qualification week.`);
        const meets=key=>w.size===5 && counts.every(x=>x[key]>0) && counts.reduce((n,x)=>n+x[key],0)>=2280;
        const qualifies=protectedWeeks.has(mon) || meets('actual');
        s.code=qualifies?(s.band==='early'?'general125':'general150'):'broken';
        s.leaveCode=protectedWeeks.has(mon)||meets('hypothetical')?(s.band==='early'?'general125':'general150'):'broken';
      }
    } else {
      const cycles=rows(opts.cycles,'Civil ordinary-hours cycles',(c,label)=>{
        const x=span(c,label);
        if (![14,21,28].includes((x.end-x.start)/DAY) || x.start<coverage.start || x.end>coverage.end) fail(`${label}: use the actual 2-, 3- or 4-week cycle entirely within the roster context.`);
        return {...x,night:0,total:0};
      });
      for (const s of shifts) for (const w of s.windows) for (const c of cycles) {
        const mins=Math.max(0,Math.min(w.end,c.end)-Math.max(w.start,c.start));
        c.total+=mins;
        if (s.band==='night') c.night+=mins;
      }
      const allNight=engagementComplete && shifts.every(s=>s.band==='night');
      for (let i=0;i<shifts.length;) {
        const first=shifts[i];
        if (first.band==='day') { first.code='civil100'; i++; continue; }
        let j=i+1;
        while (j<shifts.length && shifts[j].band===first.band) j++;
        const last=shifts[j-1], longNight=first.band==='night' && last.end-first.start>28*DAY;
        for (let k=i;k<j;k++) {
          const s=shifts[k], cycle=at(cycles,s.start), edge=i===0||j===shifts.length;
          const night=s.band==='night' && !ownRequest;
          const cycleQualifies=cycle && cycle.night*3>cycle.total*2;
          const permanent=night && (allNight||longNight||cycleQualifies);
          if (relevant(s) && night && !permanent && !cycle) fail(`${s.label}: enter the complete civil ordinary-hours cycle for the night rotation test.`);
          if (relevant(s) && !engagementComplete && edge && !permanent && (j-i<5 || (night && !longNight))) fail(`${s.label}: extend the roster context to establish the start/end of this shift run, or confirm it covers the whole shift engagement.`);
          s.code=permanent?'civil130':j-i<5?'civil150':'civil115';
        }
        i=j;
      }
    }
    return shifts.flatMap(s=>s.windows.map(w=>({...w,code:s.code,leaveCode:s.leaveCode,fridayNight:mode==='general' && s.band==='night' && dow(s.start)===5})));
  }
  function civilPremiumDay(start,end,holidays) {
    if (dayOf(start)===dayOf(end-1)) return null;
    const origin=dayOf(start), next=origin+DAY;
    const h0=at(holidays,origin), h1=at(holidays,next);
    const full=(h,d)=>h && h.start<=d && h.end>=d+DAY;
    if (full(h1,next)) return {type:'holiday'};
    if (dow(next)===0) return {type:'sunday'};
    const first=next-start, second=end-next;
    if (full(h0,origin)) {
      if (clock(start)>=1380) return {suppressHoliday:true,start:h0.start};
      if (first===second) fail('Civil shift has no major portion on either day at a public holiday boundary.');
      if (first>second) return {type:'holiday'};
      return {suppressHoliday:true,start:h0.start};
    }
    if (dow(origin)===0) {
      if (clock(start)>=1380) return {suppressSunday:true};
      if (first===second) fail('Civil shift has no major portion on either day at a Sunday boundary.');
      if (first>second) return {type:'sunday'};
      return {suppressSunday:true};
    }
    return null;
  }
  const api = {price,stamp,date,cents};
  if (typeof module === 'object' && module.exports) module.exports=api;
  else root.DatedAward=api;
})(typeof window === 'undefined' ? globalThis : window);
