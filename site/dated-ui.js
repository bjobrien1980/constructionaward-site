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
  const codes={day:'No rate code is required for day work.',general:'Rate codes: general125 (qualifying morning or early afternoon), general150 (qualifying afternoon, night or early morning), broken (cl 17.1(d)).',civil:'Rate codes: civil100 (day), civil115 (qualifying afternoon or night), civil130 (permanent night), civil150 (short run under cl 17.2(m)).'};
  datedField('roster-help').textContent='One line per agreed paid ordinary window: start, finish'+(mode==='day'?'.':', rate code. Confirm the shift qualification against the agreed roster.')+' Leave out unpaid breaks. '+codes[mode];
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
  const mode=datedMode(), code={day:'',civil:',civil100',general:',broken'}[mode];
  const [start,mid,end] = mode==='general'?['13:00','17:00','21:00']:['07:00','11:00','15:00'];
  const line=(d,a,b)=>`${d} ${a},${d} ${b}`;
  datedField('periods').value='2026-07-06,2026-07-12\n2026-07-13,2026-07-19';
  datedField('roster').value=line('2026-07-06',start,mid)+code+'\n'+line('2026-07-07',start,end)+code;
  datedField('work').value=line('2026-07-06',start,end)+'\n'+line('2026-07-07',start,end);
  datedField('holidays').value='';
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
    const periods=DatedAward.price({rate:rb.hr,mode:datedMode(),casual:st.emp==='cas',
      fare:st.fares?A.FARES:0,firstAid:A.FA[st.fa],multistorey:A.MS[st.ms],spreadStart:datedField('spread').value,
      periods:datedField('periods').value,roster:datedField('roster').value,
      work:datedField('work').value,holidays:datedField('holidays').value});
    out.append(mkEl('h3',{class:'ch',text:'Worked-shift pay by period'}),
      mkEl('p',{class:'cs',text:`Ordinary hourly rate: ${datedMoney.format(rb.hr)} · Includes selected worked-day/hour allowances. Leave, paid absences, stand-alone weekly payments and employer on-costs are separate.`}));
    periods.forEach(period=>{
      const detail=mkEl('details');
      detail.open=periods.length<=4;
      detail.append(mkEl('summary',{text:`${period.from} to ${period.to} · ${datedMoney.format(period.total)}`}));
      period.segments.forEach(s=>{
        const minutes=`${Math.floor(s.minutes/60)}h ${s.minutes%60}m`;
        const ts=s.start===s.end?DatedAward.date(s.start):`${DatedAward.stamp(s.start)} → ${DatedAward.stamp(s.end)}`;
        detail.append(mkEl('div',{class:'td',text:`${ts} · ${s.kind} · ${minutes} at ${DatedAward.cents(s.multiplier*100)}% · ${datedMoney.format(s.pay)}`}));
      });
      if (!period.segments.length) detail.append(mkEl('div',{class:'td',text:'No worked time entered for this period.'}));
      for (const [label,value] of [['Fares and travel pattern',period.fare],['First aid',period.firstAid],['Multistorey',period.multistorey]]) {
        if (value) detail.append(mkEl('div',{class:'td',text:`${label} · ${datedMoney.format(value)}`}));
      }
      out.append(detail);
    });
    const print=mkEl('button',{class:'bs no-print',text:'Print / Export PDF'});
    print.onclick=()=>window.print();
    out.append(print);
  } catch(error) {
    datedField('error').textContent=error.message;
  }
});
