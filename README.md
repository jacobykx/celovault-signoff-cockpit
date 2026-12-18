# CeloVault Sign-off Cockpit (prototype)

A clickable prototype of the fix: a tiered, rules-based compliance sign-off with an audit trail.
It is a single file, `cockpit.html`. It needs no network or CDN (the Inter font is embedded in the file), and makes no AI or API calls.

**Live version:** https://jacobykx.github.io/celovault-signoff-cockpit/

**Look:** it matches the pitch deck. It opens in dark; press **D**, or the ☀ / ☾ button top right, to switch to light. The choice is remembered, and `?theme=light` in the address opens it in light.

**Open it:** double-click `cockpit.html` (Chrome or Edge recommended). Every load is identical and the data is synthetic, generated from a fixed seed (`20261218`).

## Before you present (2 minutes)

1. Turn Wi-Fi off and open `cockpit.html` once to confirm it loads.
2. Set browser zoom to 100% (`Ctrl/Cmd + 0`) and go full screen (`F11`, or `Ctrl+Cmd+F` on a Mac).
   The layout is built for 1440×900 and 1600×900. In a smaller window it scales down to fit rather than scrolling.
3. Click **Reset demo** (top right). This restores the queue, the rules and the audit log. Reloading the page does the same.

## 90-second click path

| Time | Click | What they see | Line |
|---|---|---|---|
| 0:00 | (the queue is already open) | KPI strip: **60 held**, **19 past day 10**, **Tier A 70%**, on-time **61.4% → 65.4%** | "Each row is a customer who has paid in and has a card, and is waiting for a second sign-off." |
| 0:10 | Click **APP-26-040012** (2nd row, green **A**, 4.2 d late) | Case detail: all six rules ✓, "Recommended: auto-clear now" | "Every rule passes, and the rules are Compliance's, not ours." |
| 0:20 | Click **Auto-clear** | Row moves to the bottom as cleared. Held 60 → 59, breaches 19 → 18. Audit log, top entry: `Auto-cleared · AC-A1 · Action Flow AF-01 · rules v1.0` | "The Action Flow clears it and writes the evidence: time, rule version, reason code, who acted." |
| 0:30 | Click **APP-26-030786** (top row, red **C**, "AML open (manual)") | The Auto-clear button reads **Blocked by R2, R3, R5**. A blue box poses the control question | "AML screening is still open on this one, so the rules will never auto-clear it." |
| 0:40 | Click **Escalate to MLRO** | Audit entry: `Escalated to MLRO · ES-C3 · Analyst CMP-07` | "Risky cases still get a person, and now there is a deadline." |
| 0:50 | In **Tier A rules**, click **$5K** next to R1 (or drag the slider) | Tier A **70% → 62%** (modelled at 60%), on-time **65.4% → 65.3%**, value **$313K → $284K**. Rule set becomes **v1.1 · draft, needs MLRO sign-off**. The audit log records the rule change | "Compliance turns the dial. Tighter rules mean fewer auto-clears and less value, and the trade-off is visible." |
| 1:10 | Click **$10K** to put it back (optional) | Back to 70% / $313K | |
| 1:15 | Click **Download CSV** (audit log header) | Saves `celovault_signoff_audit_log_PROTOTYPE.csv` | "This is what the MLRO reviews: every automated and human decision." |

If they ask for more:
- **Explain rules** (top right), or click any rule row in Case detail or any R-number in the rules panel, opens *What each rule tests*. Each rule shows what it tests, why, the data it uses, what happens if it fails, and how many held cases it keeps out of Tier A today. With a case selected, it also shows that case's own pass or fail. Clicking R2 on **APP-26-030786** is the quickest way to answer "why was this blocked?".
- **Low / Base / High** (Impact header) switches the value assumptions.
- **R2 switch off** shows the share rising to 75% with a red "Not advised" warning, which is the control discussion.
- **Ask Apollo** (top right) opens three scripted questions. *Which held cases can clear today?* has a "Show Tier A cases" button.
- **Auto-clear all Tier A** runs the Action Flow on every Tier A case. Held drops to 18, with one audit entry per case.

The `screenshots/` folder has each step of this path at 1440×900, so you can rehearse from it.

## What comes from the data, and what is illustrative

**From your analysis (CeloVault event data, 60.0K applications over 24 months, or Celonis value model):**
- 61.4% on-time activation today. The 10-day promise.
- The hold hits 13.7% of applications (~4,100 a year). It adds 4.8 days, or 6.5 days if escalated.
- 36% of held cases are on time vs 65% of the rest, which costs 4.0 points. The 16.5% manual-touch KPI does not count the hold.
- The control-question figures: 21.6% approved and 13.4% with an account opened before AML clears, and 1.2% activated before it clears. These are shown as *to verify*, not as a finding.
- The lookup from Tier A share to on-time % and late customers avoided (30% → 64.8 / 1,015 … 90% → 65.8 / 1,312). These are modelled re-runs on the event data.
- The value formulas: 2,550 analyst hours, $1,258 per customer kept. The Low/Base/High inputs ($50/60/70 an hour, +25/50/100% volume, 5/10/15 pts attrition, 50/70/80% share) are your stated assumptions. Totals are $149K / $313K / $525K.
- The signal rates used to calibrate the synthetic queue (manual AML ~16.5%, document re-request ~11.3%, fraud ~2%, PEP/EDD ~3%, AML open at account opening ~13%).

**Illustrative (prototype only):**
- All 60 held cases: IDs, deposits, waiting times, signals and "time to day 10". They are synthetic and seeded. The queue size and the 70/18/12 split under default rules were calibrated on purpose.
- The "Average wait" and "Deadline breaches" KPIs. They are computed from the synthetic queue, so they are a snapshot of cases still waiting, not the 4.8-day average.
- The tier rules (R1–R6), the $10,000 default threshold and what puts a case in Tier C (PEP/EDD, fraud review, or AML still open under manual review). In reality these are written and owned by Compliance and the MLRO.
- Rule version numbers, reason codes (`AC-A1`, `ES-C3`, `RC-01`, …), actor names (`Action Flow AF-01`, `Analyst CMP-07`) and every audit entry.
- The rule explanations' rationale text (the *Why* and *Data* lines) is a proposal for Compliance to confirm. Only the percentages quoted in them come from the analysis.
- The Apollo panel. Its answers are pre-written and labelled *Illustrative mock-up: scripted, no live AI*. Two answers insert counts from the synthetic queue.
- The look and layout. This is not Celonis's product interface.

**One thing to have ready:** the Low/Base/High toggle changes the money assumptions but keeps the Tier A share from the live rules. So at the default 70%, Low shows **$188K** and High **$479K**. The deck's **$149K / $525K** use their own shares (50% and 80%), and they are always shown on the "Deck cases at 50 / 70 / 80%" line under the total. Base is $313K either way.

## How it works

- Tier A means every *active* rule passes: R1 deposit ≤ threshold, R2 AML screening not open (ON by default), R3 no manual AML review, R4 no fraud review, R5 at most one document re-request, R6 no PEP/EDD flag.
- Cases that fail a rule go to Tier C if they have a PEP/EDD flag, a fraud review, or AML still open under manual review. Otherwise they go to Tier B, which gets a 1-day review deadline.
- The Tier A share is calculated over all 60 held cases, rounded to the nearest 10%, and used in the lookup and value formulas. Outside 30–90% the Impact panel says it is out of the modelled range.
- Under default rules the split is 42 / 11 / 7 (70% / 18% / 12%). R2 blocks 3 cases that would otherwise clear, out of 8 with AML open. Switching off any single rule raises Tier A, and lowering R1 to $5K drops it to 62%.

## Tests

```bash
node test/cockpit.test.js
```

This checks the lookup values, that Low/Base/High are exactly $149K / $313K / $525K, that Tier A is 65–75% under default rules, that the data is identical on each load, the signal rates, that every rule moves the share, and that the file has no network calls.

```bash
DSF=2 node test/browser-check.js
```

This one is optional and needs Playwright. It opens the page in headless Chromium with all network blocked and checks for no page scroll, no clipped text and no panel overflow at 1440×900, 1600×900 and 1366×768 (scaled). It then runs the click path above, checks the Explain drawer, downloads the CSV and saves screenshots to `screenshots/`.
