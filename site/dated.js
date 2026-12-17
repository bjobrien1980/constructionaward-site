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
  function rows(text, name, convert) {
    const data = String(text || '').split(/\r?\n/).flatMap((line, i) => {
      if (!line.trim()) return [];
      const label = `${name}, line ${i+1}`;
      const x = convert(line.split(/[,\t]/).map(c => c.trim()), label);
      if (x.end <= x.start) fail(`${label}: finish must be after start.`);
      return [{...x,label}];
    });
    if (data.length > 400) fail(`${name}: enter no more than 400 lines at a time.`);
    data.sort((a,b) => a.start-b.start);
    data.forEach((x,i) => { if (i && x.start < data[i-1].end) fail(`${x.label}: intervals overlap.`); });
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
      return {start,end:last+DAY,from:c[0],to:c[1],segments:[],fare:0,firstAid:0,multistorey:0};
    });
    if (!periods.length) fail('Enter the actual pay-period dates.');
    const ordinaryByDay = new Map();
    const roster = rows(opts.roster,'Agreed ordinary roster',(c,label) => {
      if (c.length < 2 || c.length > 3) fail(`${label}: enter start,finish and (for shiftwork) rate code.`);
      const start=parseTime(c[0],label), end=parseTime(c[1],label), code=c[2] || (mode === 'day' ? 'day' : '');
      if (!Object.hasOwn(bands[mode],code)) fail(`${label}: select a rate code for this profile.`);
      if (end-start>480) fail(`${label}: agreed ordinary window exceeds 8 hours; split out unpaid breaks.`);
      if (mode === 'day') {
        const day=dayOf(start), n=(ordinaryByDay.get(day)||0)+(end-start);
        if (n>480) fail(`${label}: more than 8 agreed ordinary hours on one day.`);
        ordinaryByDay.set(day,n);
        if (dow(start) === 0 || dow(start) === 6 || clock(start)<spread || end>day+1080) fail(`${label}: outside the agreed Monday–Friday day-work spread.`);
      }
      return {start,end,code};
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
    if (!work.length) fail('Enter at least one worked engagement.');
    const counts = new Map(), workedDays = new Set();
    for (const shift of work) {
      const {start,end,pause,tag} = shift;
      const paid=t=>!pause || t<pause.start || t>=pause.end;
      const friday = new Set();
      // The agreed ordinary shift determines cl 17.1(h), not the first worked
      // minute. Carry across touching windows or exactly the recorded break.
      if (mode==='general' && !tag && dayOf(start)!==dayOf(end-1)) {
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
    return periods.map(p=>({...p, total:cents(p.fare+p.firstAid+p.multistorey+p.segments.reduce((n,x)=>n+x.pay,0))}));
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
