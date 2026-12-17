// MA000020 calculator — numerical harness + DOM smoke (Node + jsdom).
// Run: node harness.js [path-to-html]
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");
const file = process.argv[2] || __dirname + "/site/index.html";
const html = fs.readFileSync(file, "utf8").replace(/<script src="(dated(?:-ui)?\.js)"><\/script>/g,
  (_, name) => `<script>${fs.readFileSync(path.join(path.dirname(file),name),"utf8")}</script>`);

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("FAIL:", msg); } };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= (tol ?? 0.01), msg + ` (got ${a}, want ${b})`);

function boot() {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true });
  const w = dom.window;
  w.print = () => {};
  return { w, E: s => w.eval(s) };
}
const DEF = {
  step:1, cid:"l3", sector:"gen", mode:"day", lh:0, tool:0, ug:false, elec:false, ac:false, icp:false,
  fa:0, ms:0, fares:false, tid:"mf38", sdow:0, sLen:7.6, cwk:1, cpat:null, pnOvr:null, nsOvr:null, swOvr:null,
  tfr:null, wph:13, pp:"fn", emp:"wk", ptHrs:null,
};
const { w, E } = boot();
function run(o) { E("Object.assign(st," + JSON.stringify({ ...DEF, ...o }) + ")"); return E("compute()"); }
const HR3 = (1119.10 + 67.15) / 38;

/* T1 — rate build */
let R = run({});
near(R.hr, HR3, 1e-9, "T1.1 L3 weekly hire hourly");
R = run({ cid:"l1a" }); near(R.hr, (1013.50 + 67.15) / 38, 1e-9, "T1.2 L1(a)");
R = run({ cid:"l9", sector:"ecw" }); near(R.hr, (1309.50 + 67.15) / 38, 1e-9, "T1.3 ECW9");
R = run({ sector:"res" }); near(R.hr, (1119.10 + 53.72) / 38, 1e-9, "T1.4 residential industry allowance");
R = run({ tool:1, ug:true, elec:true, ac:true, icp:true });
near(R.hr, (1119.10 + 67.15 + 41.22 + 20.14 + 35.81 + 88.41 + 52.60) / 38, 1e-9, "T1.5 weekly hire all inclusions");
R = run({ lh:2 }); near(R.hr, (1119.10 + 67.15 + 0.053 * 1119.10) / 38, 1e-9, "T1.6 leading hand 2–5");
/* daily hire */
R = run({ emp:"dh" });
near(R.RB.ftjWk, 1223.91, 1e-9, "T1.7 daily hire FTJ weekly (rounded)");
near(R.hr, 32.21, 1e-9, "T1.8 daily hire hourly (rounded)");
R = run({ emp:"dh", tool:4, ug:true });
const fw = Math.round((1119.10 + 67.15 + 21.59 + 20.14) * 52 / 50.4 * 100) / 100;
near(R.RB.ftjWk, fw, 1e-9, "T1.9 daily hire tool + underground");
near(R.hr, Math.round(fw / 38 * 100) / 100, 1e-9, "T1.10 daily hire hourly incl tool+ug");
R = run({ emp:"dh", lh:4, elec:true, ac:true, icp:true });
near(R.hr, 32.21 + 0.09 * 1119.10 * 52 / 50.4 / 38 + 35.81 / 38, 1e-9, "T1.11 daily hire LH + licence");
near(R.alwFlat, 88.41 + 52.60, 1e-9, "T1.12 daily hire a/c + plant as flat weekly");

/* T2 — day worker scenarios */
R = run({});
near(R.stot, 38 * HR3, 1e-6, "T2.1 M–F 7.6h week");
near(R.alP * 52, 4 * 0.175 * 38 * HR3, 1e-6, "T2.2 leave loading 17.5%");
near(R.ty, 52 * 38 * HR3 + 4 * 0.175 * 38 * HR3, 1e-6, "T2.3 annual — baseline");
near(R.phP, 0, 1e-9, "T2.4 day worker PH not worked, no OT lost");
R = run({ tid:"rdo19", sLen:8, cwk:4 });
near(R.oh, 8, 1e-9, "T2.5 RDO cycle 8 ordinary hours/day");
near(R.stot, 152 * HR3, 1e-6, "T2.6 RDO cycle pay = 152 ordinary hrs");
R = run({ tid:"mf10", sLen:10 });
near(R.oh, 7.6, 1e-9, "T2.7 10h days → 7.6 ordinary");
near(R.stot, 5 * (7.6 + 2 * 1.5 + 0.4 * 2) * HR3, 1e-6, "T2.8 10h days OT 150/200");
R = run({ tid:"6d10", sLen:10 });
near(R.stot, (5 * 11.4 + 2 * 1.5 + 8 * 2) * HR3, 1e-6, "T2.9 Saturday all overtime 150 x2 / 200");
R = run({ tid:"custom", cwk:1, cpat:["D","D","D","D","O","O","D"], sLen:10 });
near(R.oh, 8, 1e-9, "T2.10 8h daily ordinary cap");
near(R.woh, 32, 1e-9, "T2.11 capped weekly ordinary");
near(R.stot, (4 * (8 + 2 * 1.5) + 10 * 2) * HR3, 1e-6, "T2.12 Sunday 200% day worker");

/* T3 — casual (additive) */
R = run({ emp:"cas" });
near(R.stot, 38 * 1.25 * HR3, 1e-6, "T3.1 casual ordinary 125%");
near(R.alP, 0, 1e-9, "T3.2 casual no leave");
ok(R.phP < 0, "T3.3 casual PH not worked removes pay");
R = run({ emp:"cas", tid:"6d10", sLen:10 });
near(R.stot, (5 * (7.6 * 1.25 + 2 * 1.75 + 0.4 * 2.25) + 2 * 1.75 + 8 * 2.25) * HR3, 1e-6, "T3.4 casual OT 175/225");
R = run({ emp:"cas", mode:"shift", tid:"n5", sLen:8 });
near(R.stot, 5 * (7.6 * 1.75 + 0.4 * 2.25) * HR3, 1e-6, "T3.5 casual cl 17.1 night 175% additive");

/* T4 — cl 17.1 shiftwork */
R = run({ mode:"shift", tid:"n5", sLen:8 });
near(R.stot, 5 * (7.6 * 1.5 + 0.4 * 2) * HR3, 1e-6, "T4.1 night 150% + OT 200% flat");
ok(R.S.weeks.length === 1 && R.S.weeks[0].ok, "T4.2 five-shift test passes");
ok(R.alMethod === "shift", "T4.3 leave loading — shift loadings win");
near(R.loadB, 5 * 7.6 * 0.5 * HR3, 1e-6, "T4.4 loadB value");
near(R.phDet.incW, (7.6 * (2.5 - 1.5) + 0.4 * (2.5 - 2)) * HR3, 1e-6, "T4.5 PH worked increment");
near(R.phDet.worked, 13 * 5 / 7, 1e-9, "T4.6 PH worked count");
R = run({ mode:"shift", tid:"n5", sLen:7 });
ok(!R.S.weeks[0].ok, "T4.7 35h week → broken");
near(R.stot, 5 * (2 * 1.5 + 5 * 2) * HR3, 1e-6, "T4.8 broken shifts 150/200");
R = run({ mode:"shift", tid:"custom", cwk:1, cpat:["M","M","M","M","M","O","O"], sLen:8 });
near(R.stot, 5 * (7.6 * 1.25 + 0.4 * 2) * HR3, 1e-6, "T4.9 morning shift 125%");
R = run({ mode:"shift", tid:"custom", cwk:1, cpat:["N","N","N","D","D","O","O"], sLen:8 });
ok(!R.S.weeks[0].ok, "T4.10 3 nights + 2 days → broken");
near(R.stot, (3 * (2 * 1.5 + 5.6 * 2 + 0.4 * 2) + 2 * (7.6 + 0.4 * 1.5)) * HR3, 1e-6, "T4.11 broken nights + day work");
R = run({ mode:"shift", tid:"custom", cwk:1, cpat:["N","N","N","D","D","O","O"], sLen:8, nsOvr:true });
ok(R.S.weeks[0].ok, "T4.12 override qualifies");
R = run({ mode:"shift", tid:"7d7n", sLen:12, cwk:4 });
ok(R.S.weeks.every(w => w.ok), "T4.13 7N block Mon–Fri qualifies");
const satN = R.rows.find(r => r.s === "N" && r.dow === 5);
near(satN.pay, (2 * 1.5 + 10 * 2) * HR3, 1e-6, "T4.14 Saturday night at weekend OT rates (cl 17.1(h))");
ok(R.S.swAuto, "T4.15 continuous shiftworker suggested");
ok(R.nes === 5, "T4.16 5 weeks leave");
R = run({ mode:"shift", tid:"7d7n", sLen:12, cwk:4, swOvr:false });
ok(R.nes === 4, "T4.17 continuous override off");

/* T5 — cl 17.2 civil shiftwork */
R = run({ sector:"civ", mode:"shift", tid:"n5", sLen:8 });
ok(R.S.permN && R.S.pnLimb === "(i)", "T5.1 permanent night limb (i)");
near(R.stot, 5 * (7.6 * 1.3 + 0.4 * 2) * HR3, 1e-6, "T5.2 permanent night 130%");
R = run({ sector:"civ", mode:"shift", tid:"rot3", sLen:8, cwk:3 });
ok(!R.S.permN, "T5.3 rotating not permanent");
ok(R.S.nsRuns.length === 1 && R.S.nsRuns[0].ok && R.S.nsRuns[0].len === 10, "T5.4 A+N run of 10 qualifies");
near(R.stot, (5 * (7.6 + 0.8) + 10 * (7.6 * 1.15 + 0.8)) * HR3, 1e-6, "T5.5 civil rotating cycle");
R = run({ sector:"civ", mode:"shift", tid:"custom", cwk:1, cpat:["A","A","A","D","D","O","O"], sLen:8 });
ok(R.S.nsRuns[0].len === 3 && !R.S.nsRuns[0].ok, "T5.6 3 afternoons fail");
near(R.stot, (3 * (7.6 * 1.5 + 0.8) + 2 * (7.6 + 0.8)) * HR3, 1e-6, "T5.7 failing run 150%");
R = run({ sector:"civ", mode:"shift", tid:"custom", cwk:1, cpat:["D","D","D","D","D","D","D"], sLen:8 });
near(R.oh, 38 / 7, 1e-9, "T5.8 civil ordinary on all 7 days");
const civSat = R.rows.find(r => r.dow === 5), civSun = R.rows.find(r => r.dow === 6);
near(civSat.ordPay, (38 / 7) * 1.5 * HR3, 1e-6, "T5.9 civil Saturday 150% ordinary");
near(civSun.pay, 8 * 2 * HR3, 1e-6, "T5.10 civil Sunday 200%");
near(R.loadB, (38 / 7) * 0.5 * HR3, 1e-6, "T5.11 civil Saturday counts as cl 17 loading");
R = run({ sector:"civ", mode:"shift", tid:"custom", cwk:1, cpat:["M","M","O","O","O","O","O"], sLen:8 });
ok(R.rows[0].s === "D", "T5.12 civil maps Morning tile to day shift");

/* T6 — optimiser invariants */
const combos = [
  {}, { tid:"mf10", sLen:10 }, { tid:"6d10", sLen:10 }, { mode:"shift", tid:"n5", sLen:10 },
  { mode:"shift", tid:"7d7n", sLen:12, cwk:4 }, { sector:"civ", mode:"shift", tid:"rot3", sLen:10, cwk:3 },
  { sector:"civ", mode:"shift", tid:"fifo", sLen:12, cwk:3 }, { emp:"cas", tid:"6d10", sLen:10 },
  { tid:"custom", cwk:1, cpat:["D","D","D","D","O","O","D"], sLen:10 },
];
combos.forEach((c, i) => {
  const r = run(c);
  ok(r.optTy <= r.ty + 1e-6, "T6." + i + " opt ≤ std");
  const hS = r.rows.reduce((s, x) => s + x.ordHrs + x.otHrs, 0), hO = r.optRows.reduce((s, x) => s + x.ordHrs + x.otHrs, 0);
  near(hO, hS, 1e-6, "T6." + i + " hours conserved");
  const oS = r.rows.reduce((s, x) => s + x.ordHrs, 0), oO = r.optRows.reduce((s, x) => s + x.ordHrs, 0);
  near(oO, oS, 1e-6, "T6." + i + " ordinary pool equal");
  ok(r.optRows.every(x => x.ordHrs <= 8 + 1e-9), "T6." + i + " opt daily cap");
});
// hand-checked: Mon–Sat 10h day worker — optimiser cannot beat std (Sat ineligible, weekdays symmetric)
R = run({ tid:"6d10", sLen:10 });
near(R.optTy, R.ty, 1e-6, "T6.h1 symmetric roster opt = std");
// 12h weekday + Sunday roster — std 8 ord on each weekday (cap) so opt equals
// civil 7-day: opt shifts ordinary to Sunday (200 ord vs 200 OT = 0 saving) — weekday saving higher
R = run({ sector:"civ", mode:"shift", tid:"custom", cwk:1, cpat:["D","D","D","D","D","D","D"], sLen:8 });
near(R.optRows.filter(x => x.dow < 5).reduce((s, x) => s + x.ordHrs, 0), 38, 1e-6, "T6.h2 civil opt puts ordinary on weekdays");

/* T7 — allowances & leave mechanics */
R = run({ fares:true, fa:2, ms:2 });
const lv = 48 / 52;
near(R.alwFare, 22.41 * 5 * lv, 1e-9, "T7.1 fares per day × (52−4)/52");
near(R.alwFA, 6.38 * 5 * lv, 1e-9, "T7.2 first aid per day");
near(R.alwMS, 0.91 * 38 * lv, 1e-9, "T7.3 multistorey per hour");
near(R.alwOte, (6.38 * 5 + 0.91 * 38) * lv, 1e-9, "T7.4 OTE excludes fares");
R = run({ tid:"mf10", sLen:10 });
ok(R.alP < 0, "T7.5 negative leave adjustment with rostered OT");
R = run({ emp:"pt", ptHrs:19 });
near(R.oh, 3.8, 1e-9, "T7.6 part-time pro rata ordinary");
near(R.lBase, 19 * HR3, 1e-9, "T7.7 part-time leave base");
ok(run({ emp:"pt", ptHrs:null }) === null, "T7.8 part-time without hours returns null");
R = run({ tid:"6d10", sLen:10 });
// day worker PH idle on OT roster: loses OT
ok(R.phP < 0, "T7.10 day worker PH loses rostered OT");

/* T8 — DOM smoke */
function dom() {
  const { w, E } = boot();
  const d = w.document;
  const txt = () => d.querySelector(".w").textContent;
  const click = t => { const b = [...d.querySelectorAll("button")].find(x => x.textContent.trim() === t); if (!b) throw new Error("no button " + t); b.click(); };
  ok(/Award classification/.test(txt()), "T8.1 step 1 renders");
  ok(d.querySelectorAll(".cb").length === 12, "T8.2 12 classifications");
  click("Civil construction"); click("Shiftworker");
  ok(/cl 17.2/.test(txt()), "T8.3 civil shift note");
  click("Daily hire");
  ok(/follow-the-job/.test(txt()), "T8.4 daily hire note");
  click("Project an annual roster →");
  ok(/Select your roster/.test(txt()), "T8.5 step 2");
  click("Rotating 5D / 5A / 5N (8h, Mon–Fri)");
  ok(/Five successive/.test(txt()), "T8.6 civil status card");
  click("Custom roster…");
  ok(d.querySelectorAll(".tile").length > 7, "T8.7 custom grid");
  click("Rotating 5D / 5A / 5N (8h, Mon–Fri)");
  click("Calculate entitlements →");
  ok(/Estimated Annual Award Entitlement/.test(txt()), "T8.8 step 3");
  ok(/follow-the-job loading, rounded/.test(txt()), "T8.9 daily hire rate build");
  ok(!d.querySelector(".tfrinp"), "T8.10 projection cannot clear a salary");
  [...d.querySelectorAll(".tog")].forEach(t => t.click());
  ok(!d.getElementById("phtb"), "T8.11 no averaged PH pay-period test");
  ok(/Total employment cost/.test(txt()), "T8.12 on-costs");
  ok(d.querySelectorAll(".dt").length === 2, "T8.13 day-by-day tables");
  ok(!/NaN|undefined|Infinity/.test(txt()), "T8.14 no NaN/undefined");
  ok(!/MA000010|Manufacturing|MA000002|Clerks/.test(d.querySelector(".w").textContent), "T8.15 no donor award text");
  E("st.step=1"); E("render()");
  click("General building & construction"); click("Weekly hire");
  const sel = [...d.querySelectorAll("select")];
  ok(sel.length >= 4, "T8.16 allowance selects");
  E("st.cid='l9'; render()");
  ok(/ECW \(metal and engineering construction sector\) classification only/.test(txt()), "T8.17 L9 sector warning");
  E("st.step=3; st.emp='cas'; st.mode='shift'; st.tid='7d7n'; st.sLen=12; render()");
  ok(/Five-shift test/.test(txt()) && !/NaN|undefined/.test(txt()), "T8.18 gen shift casual step 3");
  E("st.emp='pt'; st.ptHrs=24; st.mode='day'; st.tid='rdo19'; st.sLen=8; render()");
  ok(/Part-time 24h\/wk/.test(txt()) && !/NaN|undefined/.test(txt()), "T8.19 part-time step 3");
  ok(d.querySelector(".rpt").textContent.includes("constructionaward.briefer.com.au"), "T8.20 report header");
}
dom();

/* T9 — dated workflow through the actual page controls. */
{
  const {w,E}=boot(), d=w.document;
  E("st.fares=false;render()");
  [...d.querySelectorAll('button')].find(b=>b.textContent==='Price dated shifts →').click();
  ok(!d.getElementById('dated').hidden,'T9.1 dated workflow opens');
  d.getElementById('dated-example').click();
  const form=d.getElementById('dated-form');
  const submit=()=>form.dispatchEvent(new w.Event('submit',{cancelable:true}));
  submit();
  const result=d.getElementById('dated-result');
  ok(/\$593\.13/.test(result.textContent),'T9.2 part-time oracle through form');
  ok(/2026-07-13 to 2026-07-19 · \$0\.00/.test(result.textContent),'T9.3 empty pay period stays separate');
  d.getElementById('dated-roster').value+='\n2026-07-13 07:00,2026-07-13 15:00';
  d.getElementById('dated-paid-time').value='2026-07-13 07:00,2026-07-13 15:00,personal';
  d.getElementById('dated-base-rate').value='30';
  d.getElementById('dated-payments').value='2026-07-06,2026-07-12,580.00\n2026-07-13,2026-07-19,250.00';
  submit();
  ok(/Personal|personal/.test(result.textContent) && /\$240\.00/.test(result.textContent),'T9.6 paid absence included in dated total');
  ok(/Paid minus calculated -\$13\.13/.test(result.textContent) && /Paid minus calculated \+\$10\.00/.test(result.textContent),'T9.7 independent period payment variances');
  d.getElementById('dated-periods').value='2026-07-13,2026-07-19';
  submit();
  ok(!result.textContent && /outside/.test(d.getElementById('dated-error').textContent),'T9.4 no stale result after invalid dates');
  d.getElementById('dated-back').click();
  ok(d.getElementById('dated').hidden && /Award classification/.test(d.getElementById('s1').textContent),'T9.5 profile remains accessible');
  w.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
