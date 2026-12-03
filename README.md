# Token Radar — radar-3

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Grandeval/token-radar-01/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Grandeval/token-radar-01/reward.svg)](https://make.fun/c/token-radar-01)

**198 pre-token protocols ranked by expected value — $770.5M of combined expected
value, 40/40 watchlist covered, every number fitted from the snapshot itself.**

This entry ranks the protocols most likely to matter if they ever issue a token,
using a model fitted to the live-token market — not a fixed multiple and not a
hand-picked list. The board covers all 40 watchlist protocols plus 158 early
pre-token protocols below the $50M floor, and it sets aside 144 wrapped, staked,
bridged, versioned and exchange products that are not launch candidates (listed
with their reasons in the dashboard's Set aside tab, not hidden). Every row
carries a 7-step farm plan with costs and times.

## Headline numbers

- **198 rows** on the board (40 watchlist + 158 early), ranks 1–198, all expected
  values distinct and strictly decreasing.
- **$770,489,103** total expected value; **$52,673,494** for rank 1
  (Polymarket International); **$2,408,568** median.
- **Fitted curve:** log(mcap) = 7.7881 + 0.4721 × log(TVL), R² = 0.1434,
  n = 119 live-token comparables.
- **144 set aside** with reasons; **24 live-token comparables** shown by market cap.
- **Dashboard source: 3 files** (HTML + CSS + JS), static, no network.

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

## The model — radar-3

All parameters are computed from the snapshot at runtime; no protocol name is
ever special-cased.

1. **Fitted curve.** Least-squares fit of log(market cap) on log(TVL) over the
   119 live-token protocols with a positive market cap and TVL (CEX excluded):
   `log(mcap) = 7.7881 + 0.4721 × log(TVL)`, R² = 0.1434. The R² is modest — TVL
   alone explains only part of market cap — which is exactly why the model adds
   the factors below instead of pretending the curve is the whole story.
2. **Category factor.** Median residual per category from the curve, shrunk
   k=5 toward 0 (exponentiated). RWA ×1.30, Basis Trading ×1.39, Dexs ×1.14,
   Lending ×0.72, Risk Curators ×1.37 (1 peer, heavily shrunk). A category
   with no live peers gets ×1.00.
3. **Growth.** 7-day TVL change clamped to −60…+120%, weight 0.5:
   `growthMult = 1 + growth/100 × 0.5` (unreported change = 0).
4. **Maturity.** `0.6 + min(age_days, 1095)/1095 × 0.4` (unknown age = 365 days).
5. **Breadth.** `1 + 0.03 × min(chains−1, 4)`.
6. **Implied value** = `max(1, round(exp(curve) × category × growth × maturity
   × breadth))`.
7. **Launch odds.** Empirical share of protocols that already have a token, per
   age bucket × category, shrunk k=10 toward the bucket rate: 0–180d 26.4%,
   180–365d 39.7%, 365–730d 53.7%, 730–1100d 55.0%, >1100d 79.0%. Unknown age
   uses the 365–730d bucket. Clamped to 2–95%.
8. **Expected value** = implied × odds. The board ranks by expected value, and
   `implied_value_usd` in `board.json` **is** the expected value.

The dashboard shows the full decomposition per row (curve value, category
factor, growth, maturity, breadth, odds, expected) and recomputes each row in
the page from the snapshot figures, so the page and `board.json` visibly agree.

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

## Dashboard

Dark terminal theme, static, no network. Header + KPI strip (198 rows, 40/40
watchlist, total and median expected value, snapshot date, model radar-3);
Top 10 spotlight; a sortable board table (rank, protocol, TVL, 7d, age, odds,
expected value) with text search, category, chain, watchlist-only and minimum
TVL filters plus Pre-token / Live token / Set aside tabs; a detail view per
protocol (click a row, or open `#detail=<slug>`); a Methodology panel with the
fitted curve, R², category multiples and launch-odds tables; a category
breakdown of combined expected value; and a footer disclaimer. Hash routing:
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
- Launch odds are cohort rates (how often protocols of that age and category
  already have a token), not a forecast for any single protocol.
- Data: DefiLlama protocol index, snapshot 2026-11-14, floor $50M.

## License

MIT — see [LICENSE](LICENSE).
