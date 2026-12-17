/* Dated worked-shift entry and pay-period breakdown. Data stays in the page. */
const datedField = id => document.getElementById('dated-'+id);
const datedMoney = new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'});
const datedMode = () => st.mode==='day'?'day':shiftReg()==='civ'?'civil':'general';
function openDated() {
  const mode=datedMode();
  const cls=A.CLS.find(c=>c.id===st.cid);
  const hire={wk:'Weekly hire',dh:'Daily hire',pt:'Part-time weekly hire',cas:'Casual'}[st.emp];
  const lead=datedField('leading');
  const selected=lead.value;
  lead.replaceChildren(new Option('Select the highest classification',''),...A.CLS.map(c=>new Option(c.label,c.id)));
  if (selected) lead.value=selected;
  lead.required=!!st.lh;
  datedField('leading-row').hidden=!st.lh;
  datedField('spread-row').hidden=mode!=='day';
  datedField('profile').textContent=`${cls.label} · ${A.SECT[st.sector].label} · ${hire} · ${{day:'Day work',general:'Clause 17.1 shiftwork',civil:'Clause 17.2 civil shiftwork'}[mode]}`;
  datedField('eligibility').hidden=mode==='day';
  datedField('context').required=mode!=='day';
  datedField('general-context').hidden=mode!=='general';
  datedField('civil-context').hidden=mode!=='civil';
  datedField('roster-help').textContent=mode==='day' ? ('One line per agreed ordinary window: start, finish. Leave out unpaid breaks. '+(st.emp==='pt'?'If a pro-rata RDO arrangement was agreed under clause 16.9(c), append ,rdo to each window on that day.':st.emp==='cas'?'':'Append ,rdo to each window on an eight-hour day under the clause 16 RDO accrual arrangement.')) : 'One line per agreed shift: start, finish, and optionally unpaid break start, unpaid break finish. Include shifts rostered but not worked due to leave or a public holiday. Enter worked engagements separately so the calculator can test the shifts actually worked.';
  datedField('result').replaceChildren();
  datedField('error').textContent='';
  document.getElementById('dated').hidden=false;
  document.getElementById('sp').hidden=true;
  document.getElementById('s1').style.display='none';
  document.body.classList.add('dated-open');
  datedField('title').focus();
}
datedField('back').addEventListener('click',()=>{
  document.getElementById('dated').hidden=true;
  document.getElementById('sp').hidden=false;
  document.body.classList.remove('dated-open');
  st.step=1;
  render();
});
datedField('example').addEventListener('click',()=>{
  const mode=datedMode();
  const [start,mid,end] = mode==='general'?['13:00','17:00','21:00']:['07:00','11:00','15:00'];
  const line=(d,a,b)=>`${d} ${a},${d} ${b}`;
  datedField('periods').value='2026-07-06,2026-07-12\n2026-07-13,2026-07-19';
  datedField('roster').value=line('2026-07-06',start,mid)+'\n'+line('2026-07-07',start,end);
  datedField('work').value=line('2026-07-06',start,end)+'\n'+line('2026-07-07',start,end);
  datedField('holidays').value='';
  for (const f of ['paid-time','base-rate','payments','protected','cycles']) datedField(f).value='';
  datedField('context').value='2026-07-06,2026-07-19';
  datedField('complete').checked=false;
  datedField('own-request').checked=false;
  datedField('result').replaceChildren();
  datedField('error').textContent='';
});
datedField('form').addEventListener('input',()=>{
  datedField('result').replaceChildren();
  datedField('error').textContent='';
});
datedField('form').addEventListener('submit',event=>{
  event.preventDefault();
  const out=datedField('result');
  out.replaceChildren();
  datedField('error').textContent='';
  try {
    const cls=A.CLS.find(c=>c.id===st.cid);
    const lead=st.lh?A.CLS.find(c=>c.id===datedField('leading').value):cls;
    if (!lead) throw new Error('Select the highest classification supervised.');
    if (st.cid==='l9' && st.sector!=='ecw') throw new Error('ECW 9 is only available for metal and engineering construction.');
    const rb=rateBuild(cls,lead.wk);
    const mode=datedMode();
    const base=datedField('base-rate').value;
    const periods=DatedAward.price({rate:rb.hr,mode,hire:st.emp,casual:st.emp==='cas',derive:true,baseRate:base ? Number(base) : null,
      fare:st.fares?A.FARES:0,firstAid:A.FA[st.fa],multistorey:A.MS[st.ms],spreadStart:datedField('spread').value,
      periods:datedField('periods').value,roster:datedField('roster').value,
      work:datedField('work').value,holidays:datedField('holidays').value,
      paidTime:datedField('paid-time').value,payments:datedField('payments').value,
      context:datedField('context').value,engagementComplete:datedField('complete').checked,
      cycles:mode==='civil'?datedField('cycles').value:'',ownRequest:mode==='civil'&&datedField('own-request').checked,
      protectedWeeks:mode==='general'?datedField('protected').value:''});
    out.append(mkEl('h3',{class:'ch',text:'Calculated pay by period'}),
      mkEl('p',{class:'cs',text:`Ordinary hourly rate: ${datedMoney.format(rb.hr)} · Totals cover entered shifts, paid non-work events and selected worked-day/hour allowances. Stand-alone weekly payments and employer on-costs are separate.`}));
    periods.forEach(period=>{
      const detail=mkEl('details');
      detail.open=periods.length<=4;
      detail.append(mkEl('summary',{text:`${period.from} to ${period.to} · ${datedMoney.format(period.total)}`}));
      detail.append(mkEl('div',{class:'td',text:period.paid===null ? 'Actual gross pay not entered.' :
        `Actual comparable gross ${datedMoney.format(period.paid)} · Paid minus calculated ${period.variance>0?'+':''}${datedMoney.format(period.variance)}`}));
      period.segments.forEach(s=>{
        const minutes=`${Math.floor(s.minutes/60)}h ${s.minutes%60}m`;
        const ts=s.start===s.end?DatedAward.date(s.start):`${DatedAward.stamp(s.start)} → ${DatedAward.stamp(s.end)}`;
        const unit=Number.isFinite(s.hourly)?`${datedMoney.format(s.hourly)}/hr`:`${DatedAward.cents(s.multiplier*100)}%`;
        detail.append(mkEl('div',{class:'td',text:`${ts} · ${s.kind} · ${minutes} at ${unit} · ${datedMoney.format(s.pay)}`}));
      });
      if (!period.segments.length) detail.append(mkEl('div',{class:'td',text:'No worked or paid non-work time entered for this period.'}));
      for (const [label,value] of [['Fares and travel pattern',period.fare],['First aid',period.firstAid],['Multistorey',period.multistorey]]) {
        if (value) detail.append(mkEl('div',{class:'td',text:`${label} · ${datedMoney.format(value)}`}));
      }
      if (period.rdoMinutes) detail.append(mkEl('div',{class:'td',text:`${period.rdoMinutes} minutes accrued towards RDO · ${datedMoney.format(-period.rdoDeferred)} deferred from current pay`}));
      out.append(detail);
    });
    const print=mkEl('button',{class:'bs no-print',text:'Print / Export PDF'});
    print.onclick=()=>window.print();
    out.append(print);
  } catch(error) {
    datedField('error').textContent=error.message;
  }
});
