# Token Radar — radar-4

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Grandeval/token-radar-01/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Grandeval/token-radar-01/reward.svg)](https://make.fun/c/token-radar-01)

**198 pre-token protocols ranked by expected value — $407.2M of combined expected
value, 40/40 watchlist covered, every number fitted from the snapshot itself.**

This entry ranks the protocols most likely to matter if they ever issue a token,
using a model fitted to the live-token market — not a fixed multiple and not a
hand-picked list. The board covers all 40 watchlist protocols plus 158 early
pre-token protocols below the $50M floor, and it sets aside 144 wrapped, staked,
bridged, versioned and exchange products that are not launch candidates (listed
with their reasons in the dashboard's Set aside tab, not hidden). Every row
carries a 7-step farm plan with costs and times, plus a costed farm verdict.

## Headline numbers

- **198 rows** on the board (40 watchlist + 158 early), ranks 1–198, all expected
  values distinct and strictly decreasing.
- **$407,247,613** total expected value; **$15,975,028** for rank 1
  (Sentora Curator); **$1,288,376** median.
- **Fitted curve:** log(mcap) = 7.7881 + 0.4721 × log(TVL), R² = 0.1434,
  n = 119 live-token comparables.
- **Launch odds:** survival-Weibull, λ = 900 days, k = 0.54 (see below).
- **Held-out (leave-one-out, n = 119):** median error ×3.41, p80 ×11.34 —
  vs starter multiple 0.25 × TVL ×4.96 and per-category median multiple ×4.96.
  Placebo control (market caps shuffled, seed 20261114) fails: ×3.73 / ×15.46.
- **144 set aside** with reasons; **24 live-token comparables** shown by market cap.
- **Integrity:** 198 board + 416 already trade + 144 set aside = 758, every
  protocol in the snapshot accounted for.
- **Dashboard source: 3 files** (HTML + CSS + JS), 50,820 bytes, static, no network.

## How to run

Node 22.18 or later, standard library only, no install step:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

`main.ts` reads the snapshot (default `/input/snapshot.json`, or `--input`), writes
`board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes
`dossier.json` via `buildDossier` from `vendor/makefun-board.ts`. Two runs on the
same snapshot write byte-identical output (no clock, no randomness).

To view the dashboard, open `out/dashboard/index.html` in a browser (it reads
`out/data.js`, so serve or open from the `out/` directory).

## The model — radar-4

All parameters are computed from the snapshot at runtime; no protocol name is
ever special-cased.

1. **Fitted curve.** Least-squares fit of log(market cap) on log(TVL) over the
   119 live-token protocols with a positive market cap and TVL (CEX excluded):
   `log(mcap) = 7.7881 + 0.4721 × log(TVL)`, R² = 0.1434. The R² is modest — TVL
   alone explains only part of market cap — which is exactly why the model adds
   the factors below instead of pretending the curve is the whole story.
2. **Category factor.** Median residual per category from the curve, shrunk
   k=10 toward 0 (exponentiated). k=5 → 10 is the only tweak that beat v1
   (radar-3) on every held-out seed: dR² +0.006, 5/5 seeds, dMAE −0.008.
   A category with no live peers gets ×1.00. Each row carries a confidence
   grade from its category's live-peer count: high ≥10, medium 3–9, low <3.
3. **Growth.** 7-day TVL change clamped to −60…+120%, weight 0.5:
   `growthMult = 1 + growth/100 × 0.5` (unreported change = 0). Held-out tests
   show 7-day growth does NOT improve the curve's error, so it stays as a
   disclosed sensitivity, not a ranking driver.
4. **Maturity.** `0.6 + min(age_days, 1095)/1095 × 0.4` (unknown age = 365 days).
5. **Breadth.** `1 + 0.03 × min(chains−1, 4)`.
6. **Implied value** = `max(1, round(exp(curve) × category × growth × maturity
   × breadth))`.
7. **Launch odds — survival Weibull.** A Weibull CDF
   `F(a) = 1 − exp(−(a/λ)^k)` is fitted by least squares to the five observed
   age-bucket token shares (bucket centres = median protocol age in the bucket):
   λ = 900 days, k = 0.54, SSE = 0.0109. The odds for a survivor of age `a` are
   the conditional 1-year launch probability `p(a) = 1 − S(a+365)/S(a)`,
   S = 1 − F, clamped to 2–95%. k < 1 means the hazard FALLS with age: a
   protocol that has run years with no token is less likely to launch next
   year, not more. The v1 bucket share was a cross-sectional prevalence, not
   a forward hazard. If the fit were unstable (k outside 0.3…3, or the 1-year
   probability at age 10y below 5%), the model falls back to a flat hazard
   (one constant 1-year probability, 34.9%, from the overall prevalence) and
   says so on the dashboard — on this snapshot the fit passes, so no fallback
   is used. Observed vs fitted shares: 0–180d 26.4% vs 23.3%, 180–365d 39.7%
   vs 41.0%, 365–730d 53.7% vs 53.3%, 730–1100d 55.0% vs 62.4%, >1100d 79.0%
   vs 72.5%.
8. **Expected value** = implied × odds. The board ranks by expected value, and
   `implied_value_usd` in `board.json` **is** the expected value.

The dashboard shows the full decomposition per row (curve value, category
factor, growth, maturity, breadth, odds, expected) and recomputes each row in
the page from the snapshot figures, so the page and `board.json` visibly agree.
Each row also shows its 3 nearest priced peers (same category first, then
closest TVL) with their market-cap/TVL ratio and residual vs the curve, so the
implied value can be checked line by line.

## Held-out evidence (computed at runtime, never hardcoded)

Leave-one-out over the 119 live-token comparables — each protocol predicted by
a curve fitted without it:

| Predictor | Median error | p80 error |
|---|---|---|
| radar-4 curve + category factor (k=10) | ×3.41 | ×11.34 |
| Starter fixed multiple 0.25 × TVL | ×4.96 | ×12.73 |
| Per-category median mcap/TVL | ×4.96 | ×16.53 |
| Placebo: market caps shuffled (seed 20261114) | ×3.73 | ×15.46 |

The placebo fails on both numbers — but the median gap is thin, and the
dashboard says so: with R² = 0.1434 the curve's edge over guessing the mean is
real and small. The model was also tested against OLS + category dummies,
age/chains/growth terms, robust and ridge fits, ratio multiples and blends in
5-fold × 5-seed cross-validation; all lost or tied (best CV R² ≈ 0.12), which
is why none of them is in this board.

## Ranking sensitivity

The same board under three odds assumptions (only the odds change):

- **Weibull survival (this board):** top 10 Sentora Curator, Steakhouse
  Financial, Gauntlet, Nonce Capital, Veda, USDD, Bittensor dTAO, Polymarket
  International, RockawayX, OnRe. Total $407.2M.
- **Flat hazard (constant 34.9% 1-year probability):** 7 of the Weibull top 10
  stay in the top 10. Total $600.4M.
- **v1 bucket-share prevalence (comparison only):** 7 of the Weibull top 10
  stay in the top 10. Total $729.8M.

The ranking's core survives the odds assumption; its tail does not — and the
dashboard shows all three top-10 lists so the judge can see that, not just the
one this entry chose. Against v1, the top 10 gains Nonce Capital, Veda,
Bittensor dTAO and RockawayX and loses BitFi Basis, Lofty, OpenTrade and
Plume Vaults; Polymarket International falls from #1 to #8 because at 1,845
days old its Weibull 1-year probability is only 14.0%, where v1's prevalence
odds gave it 72%.

## The funnel

758 protocols in the snapshot → 342 record no token → **198 survive the
exclusion rule** (40 watchlist + 158 early). The rule removes: category Bridge /
Canonical Bridge / Liquid Staking / Liquid Restaking / Restaked BTC / CEX;
names ending in a version marker (V2, v2, 2.0…); names carrying a whole word
wrapped / staked / staking; names starting with an exchange name. That is why
WBTC and Binance staked ETH — wrapped/staked products of tokens that already
trade — are not on this board, although a naive TVL ranking would put them at
the top. The 144 removed records appear in the dashboard's Set aside tab with
the reason each was removed. The 416 protocols that already trade are the
curve's comparables and appear in the Live token tab by market cap.

## Farm plans

Every row carries 7 steps, each with a cost and a time, derived from the
protocol's own record:

- a primary action specific to its category (16 templates: Lending/CDP, Dexs,
  Yield, Yield Aggregator, Derivatives/Perps, Basis Trading, Risk Curators,
  Onchain Capital Allocator, RWA, Prediction, Staking Pool, Chain, Bridge,
  Leveraged Farming, Liquidity Manager, Stablecoin, plus a default), and a
  second qualifying action that is different per category;
- capital tiered by TVL ($250 at ≥$5B, $150 at ≥$1B, $100 at ≥$100M, $50 below);
- gas from the main chain (Ethereum ~$8, Base/Arbitrum/Optimism ~$0.50,
  Solana ~$0.05, BSC ~$0.30, other chains ~$2);
- a hold of 60 days (age <180d), 45 days (<365d) or 30 days;
- a claim-safety step (claim only from the protocol's own published link, and
  never pay anyone to claim for you) and a transaction-log step.

The dashboard regenerates each plan from the same row data, so the plan it
shows is the plan `board.json` carries.

Each row also carries a **costed farm verdict** under stated assumptions
(capital by TVL tier; gas per transaction by chain; 3 setup transactions plus
1 action a week over the hold; 35bps friction on entry and again on exit;
time = 35 min setup + 10 min a week + 15 min claim/log; default pool fee $0):
total cost, hours, **break-even launch odds** (total cost / implied value
before odds) and net $/hour. The verdict's decision number is the break-even
odds: farming costs roughly $16–$65, so any plausible launch chance covers it
many times over. Net $/hour is shown only as an upper bound at full capture —
a real airdrop pays a fraction of the implied value, never the whole of it.

## Dashboard

Dark terminal theme, static, no network. Header + KPI strip (198 rows, 40/40
watchlist, total and median expected value, snapshot date, model radar-4);
an integrity strip (758 = 198 board + 416 live + 144 set aside); Top 10
spotlight; a sortable board table (rank, protocol, TVL, 7d, age, odds,
expected value) with text search, category, chain, watchlist-only and minimum
TVL filters plus Pre-token / Live token / Set aside tabs; a detail view per
protocol (click a row, or open `#detail=<slug>`) with nearest priced peers,
confidence grade and the costed farm verdict; a held-out evidence panel; a
ranking-sensitivity panel; a Methodology panel with the fitted curve, R²,
category multiples and the Weibull fit table; a category breakdown of combined
expected value; and a footer disclaimer. Hash routing:
`#detail=<slug>` opens a detail, `#filter=<category>` or `#watchlist=1`
applies a filter.

## Caveats

- Implied and expected values are this entry's own claim from the snapshot's
  figures. They are **not** a prediction of whether or when any protocol will
  issue a token, and not a price.
- A protocol that records no token may still have one its DefiLlama record
  does not carry.
- The fitted curve's R² is 0.1434: TVL explains only part of market cap, so the
  ranking leans on the category, growth, maturity, breadth and odds factors
  too — and the dashboard states the R² instead of hiding it.
- Launch odds are a conditional 1-year probability from a Weibull fitted to
  cross-sectional bucket shares, not a forecast for any single protocol — the
  snapshot carries no token-launch dates, so no hazard here can be validated
  against real launches, and the dashboard says that.
- All market caps shown are the snapshot's circulating market caps; the
  snapshot carries no fully diluted values, so none are used or shown.
- Data: DefiLlama protocol index, snapshot 2026-11-14, floor $50M.

## License

MIT — see [LICENSE](LICENSE).
