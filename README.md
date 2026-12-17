# Building and Construction General On-site Award Entitlements Calculator (MA000020)

Browser calculator for the **Building and Construction General On-site
Award 2020 [MA000020]**. The dated workflow prices worked engagements
against agreed ordinary hours and totals the priced components by actual
pay period. The separate annual projection uses a repeating roster pattern.

| | |
|---|---|
| **Version** | v2 |
| **Files** | `site/index.html`, `site/dated.js`, `site/dated-ui.js` (no runtime packages; inputs stay in the browser) |
| **Deployment** | `constructionaward.briefer.com.au` |
| **Rates effective** | 1 July 2026 — PR799301 (minimum rates & wage-related allowances), PR799458 (expense-related allowances) |
| **Engine lineage** | Annual projection ported from the Manufacturing (MA000010) calculator v1; dated pricing is separate. |
| **Siblings** | Mining (MA000011, blue) · Hydrocarbons (MA000062, teal) · Black Coal (MA000001, wine) · Manufacturing (MA000010, copper) · Clerks (MA000002, ink violet) · **Building & Construction (MA000020, site olive)** |

---

## Purpose and framing

### Dated worked-shift pricing

- Choose the employee profile and select **Price dated shifts**. Enter inclusive
  pay-period dates, the dated agreed ordinary windows, and actual engagements
  (including any unpaid break). Enter applicable holidays and substitutions.
  Append `,rdo` for work on an unbanked RDO or `,recall` for a qualifying recall.
- The engine intersects paid time with the roster, prices the resulting rate
  segments and totals each period separately. Shiftwork users supply the
  applicable clause 17 code. Payment periods should reflect clause 20.
- These are worked-shift totals, not a total payroll obligation or a salary/BOOT
  determination. Annual leave, paid absences, accrued RDOs or rostered off shifts,
  weekly amounts outside the hourly rate and special rates are separate.
  Times are local wall-clock values; changes at daylight-saving transitions
  are not modelled. Use the 1 July 2026 rate version only when applicable.

### Annual projection

The annual projection is a repeating-pattern estimate. It does not use actual
dates or provide a salary clearance. The scope and modelling below refer to
this projection unless noted otherwise.

## Scope

**In scope.** All twelve cl 19.1(a) adult classifications — CW/ECW 1(a)–(d),
CW/ECW 2–8, ECW 9 (metal & engineering construction only, with a UI warning);
four sectors (general building, residential, civil, metal & engineering
construction), which set the industry allowance and the shiftwork regime;
weekly hire (full-time, part-time), **daily hire** (cl 19.3(a) follow-the-job
loading) and casual; day workers (cl 16) and shiftworkers under **cl 17.1**
(general/residential/ECW) or **cl 17.2** (civil); allowances — industry (cl 22),
tool (cl 21.1, five trade tiers), underground (cl 23.2(a)), electrician's
licence (cl 23.8), air-conditioning/refrigeration (cl 23.7), in charge of plant
(cl 23.9), leading hand (cl 19.2), multistorey (cl 23.3(e)), first aid
(cl 23.6) and fares and travel pattern allowance (cl 26.1); roster cycles of
1–16 whole weeks, including the 19-day-month RDO cycle.

**Out of scope (v1).** Apprentices, school-based apprentices and trainees; lift
industry (cl 42); forepersons and supervisors (cl 43); carpenter-divers; piece
rates; higher duties; crane capacity adjustment; cl 23.10 special rates; laser
safety officer; part-week underground rate; multistorey service-core and
non-storey-structure rates; meal allowances; inclement weather; living away
from home; travel time and distant work; accident pay; minimum engagements and
call-outs; RDO-work Saturday rates (cl 16.6); the cl 30.1(b) after-noon Saturday
and cl 30.1(c) Easter Saturday rules; the cl 17.2 rostered off shift accrual,
8-in-9 roster rule and midnight/major-portion rules.

## Legal architecture

### Rate model

```
weekly hire:  ordinary hourly rate = (cl 19.1 weekly + industry + tool + underground
                                      + a/c-refrigeration + licence + in charge of plant
                                      + leading hand amount) ÷ 38          (cl 2, 19.3(b))
daily hire:   ordinary hourly rate = round¢( round¢((weekly + industry + tool + underground) × 52/50.4) ÷ 38 )
                                     + leading hand × 52/50.4 ÷ 38 + licence ÷ 38   (cl 19.3(a), 19.2(b))
```

Schedule B marks industry, tool, underground and licence allowances as
all-purpose. The a/c-refrigeration and in-charge-of-plant amounts are not, but
cl 19.3(b) builds them into the weekly-hire hourly rate; for daily hire
(absent from the cl 19.3(a) list) they are paid as flat weekly amounts. The
leading hand percentage is applied to the employee's own rate (cl 19.2(a)'s
"highest classification supervised" limb is flagged, not modelled). Weekly-hire
quotients are unrounded; daily-hire rates are rounded to the cent as cl 19.3(a)(ii)
requires (L3 general: $1,223.91/wk → $32.21/hr). Casual loading is **additive**:
25 points on every percentage (125%, 175%, 225%, PH 275% — cl 12.4–12.6),
applied to shift loadings by extension (flagged).

### Penalty and overtime matrices

| | Day worker (cl 16) | cl 17.1 shiftworker | cl 17.2 civil shiftworker |
|---|---|---|---|
| Ordinary hours | Mon–Fri, 8/day, 38 avg (RDO accrual) | Mon–Fri, 8/shift | any day, ≤ 8/shift, 38 avg |
| Weekday ordinary | 100% | morning/early aft 125% · aft/night/early morning 150% — if 5 continuous shifts Mon–Fri; else broken 150% first 2h / 200% | day 100% · aft/night 115% · permanent night 130% · < 5 successive aft/nights 150% |
| Weekday OT | 150% first 2h / 200% (cl 29.4(a)) | 200% flat (cl 17.1(i)) | 200% flat (cl 17.2(i)) |
| Saturday | wholly OT: 150% first 2h / 200% (cl 30.1(a)) | weekend OT rates (cl 17.1(h)) | 150% ordinary (cl 17.2(k)); OT 200% |
| Sunday | 200% (cl 30.1(d)) | 200% | 200% |
| Public holiday | 250% (cl 29.9, 30.1(e)) | 250% | 250% |

A daily ordinary-hours ceiling of 8 applies throughout (cl 16.2, 16.8,
16.9(a), 16.10, 17.1(e), 17.2(c)(ii)); excess is overtime.

### Roster-derived statuses (all with manual overrides)

1. **cl 17.1 five-shift test** — per calendar week, all five weekdays on shift
   tiles and ≥ 38 ordinary hours, otherwise broken-shift pricing.
2. **cl 17.2(n) permanent night** — three limbs, suite algorithm (nights only;
   > 4-week night block with wrap; < 1/3 off nights).
3. **cl 17.2(m) five successive shifts** — runs of afternoons/nights (day
   shifts break, off days do not, wrap-around); failing runs at 150%.
4. **Continuous shiftworker (cl 2, 31.1(b))** — 5th week of leave, suggested
   where the roster includes Saturday and Sunday shifts with afternoon/night work.

### Allocations

Equal-hours and alternative marginal-cost scenarios are reported with per-day
rate segments. Neither changes the agreed ordinary hours in the dated workflow.

### Annual leave — cl 31

NES 4 weeks (5 for a continuous shiftworker). Leave pay: ordinary hours at the
ordinary hourly rate; loading the greater of 17.5% or the cl 17 shift loadings
on rostered ordinary hours (cl 31.2(c)) — civil Saturday 150% counts, weekend
overtime does not. Leave is an adjustment to 52 weeks of roster pay (negative
where the roster carries overtime/weekend work).

### Public holidays, allowances, on-costs

The annual projection uses a holiday count (default 13 PH/yr). Per-day/per-hour
flat allowances are scaled to (52 − leave weeks)/52.
On-costs note that construction LSL is usually funded by state portable schemes.

## Rates provenance

FWC consolidated MA000020 incorporating amendments to 1 July 2026 (PR799301,
PR799458): cl 19.1(a) weekly rates (L1(a) $1,013.50 … ECW 9 $1,309.50; the
published hourly column reconciles to weekly ÷ 38), industry $67.15 / $53.72
residential, tool $41.22 / $34.10 / $29.26 / $21.59 / $9.89, underground
$20.14, licence $35.81, a/c-refrigeration $88.41, in charge of plant $52.60,
leading hand 2.4 / 5.3 / 6.7 / 9.0%, multistorey $0.77–$2.24/hr, first aid
$4.03 / $6.38 per day, fares $22.41 per day.

## Testing

`harness.js` — Node + jsdom: rate build-up for
weekly and daily hire (incl. the rounded follow-the-job oracle), day-worker
scenarios (RDO cycle, 10h days, Saturday/Sunday OT, 8h cap), additive casual
rates, cl 17.1 shift/broken/morning pricing and weekend substitution, cl 17.2
permanent night / five-successive / civil weekend rates, optimiser invariants
across nine combinations, allowance and leave mechanics, and a DOM smoke sweep
(all steps, toggles, on-costs, day-by-day, no NaN, no donor-award text),
and dated form submission. `dated-harness.cjs` covers dated pricing,
weekends, worked holidays, unpaid breaks and pay cut-offs.

Run: `npm install --no-save --package-lock=false jsdom@26.1.0 && node --test dated-harness.cjs && node harness.js`.

GitHub Pages deploys only `site/` from `main`. The custom hostname is configured
in the repository's Pages settings. Preview locally with
`python3 -m http.server --bind 127.0.0.1 --directory site`.

---

For information purposes only. Not legal advice. Refer to the Building and
Construction General On-site Award 2020 [MA000020] and the Fair Work Ombudsman
for authoritative guidance. © 2026 Briefer Pty Ltd.
