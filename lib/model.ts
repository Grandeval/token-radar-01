// Token Radar model "radar-3": a fitted log-log curve over live-token comparables,
// shrunk category multiples, and empirical launch odds by age cohort x category.
//
// The board ranks ONLY pre-token protocols that survive the house exclusion rule
// (no Bridge / Canonical Bridge / Liquid Staking / Liquid Restaking / Restaked BTC /
// CEX category, no versioned name, no whole word wrapped/staked/staking, no exchange
// prefix). Wrapped and staked products of tokens that already trade are NOT launch
// candidates, so they never reach the board; they are listed in the dashboard's
// "Set aside" audit table with the reason instead of being hidden.
//
//   curve      log(mcap) = intercept + slope * log(TVL), least squares over live-token
//              protocols with a positive market cap and TVL, CEX excluded.
//   catFactor  exp(shrunk median residual per category), shrink k=5 toward 0; a
//              category with no live peers gets 1.
//   growth     clamp(change_7d, -60, 120); growthMult = 1 + growth/100 * 0.5.
//   maturity   0.6 + min(age_days, 1095)/1095 * 0.4 (unknown age = 365 days).
//   breadth    1 + 0.03 * min(chains-1, 4).
//   implied    max(1, round(exp(curve) * catFactor * growthMult * maturity * breadth))
//   odds       empirical share of protocols that already have a token, per age
//              bucket (0-180, 180-365, 365-730, 730-1100, >1100 days) x category,
//              shrunk k=10 toward the bucket rate; unknown age uses the 365-730
//              bucket, the same default as maturity. Clamped to [0.02, 0.95].
//   expected   implied * odds; the board ranks by expected, and implied_value_usd
//              in board.json IS the expected value (a positive whole number).
//
// No protocol name is ever special-cased: the same functions score every row, and
// every number above is computed from the snapshot at runtime.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Tunable constants of radar-3; the fitted curve itself is computed, never fixed. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  breadth_per_chain: number;
  breadth_max_chains: number;
  category_shrink_k: number;
  odds_shrink_k: number;
  odds_floor: number;
  odds_cap: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  breadth_per_chain: 0.03,
  breadth_max_chains: 4,
  category_shrink_k: 5,
  odds_shrink_k: 10,
  odds_floor: 0.02,
  odds_cap: 0.95,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The fitted log-log curve over live-token comparables. */
export interface CurveFit {
  intercept: number;
  slope: number;
  r2: number;
  n: number;
}

/** One category's shrunk multiple over the curve. */
export interface CategoryFactor {
  category: string;
  n: number;
  median_residual: number;
  factor: number;
}

/** One age bucket's empirical launch rate (share of protocols that have a token). */
export interface OddsBucket {
  bucket: string;
  n: number;
  rate: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row's full model decomposition, so the dashboard can show every factor. */
export interface ModelDetail {
  curve_value_usd: number;
  category_factor: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  launch_odds: number;
  implied_before_odds_usd: number;
  expected_raw_usd: number;
  age_days: number | null;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  watchlist: boolean;
  model: ModelDetail;
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  implied_value_usd: number;
  watchlist: boolean;
  model: ModelDetail;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A pre-token protocol the exclusion rule set aside, with the reason it was set aside. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** Combined expected value per category, for the dashboard's breakdown panel. */
export interface CategoryTotal {
  category: string;
  rows: number;
  expected_usd: number;
}

/** Everything the dashboard needs: the board, the live set, the audit set, calibration. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  calibration: CurveFit;
  category_factors: CategoryFactor[];
  odds_buckets: OddsBucket[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  total_expected_usd: number;
  median_expected_usd: number;
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
  category_totals: CategoryTotal[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories the house rule excludes from the watchlist and from this board. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** Exchange names whose prefix marks a product of that exchange. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why the exclusion rule sets a protocol aside, or null when it may be ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned name (a pool of another protocol)';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped / staked product of a token that already trades';
  for (const ex of EXCHANGE_PREFIXES) if (p.name.startsWith(ex)) return `exchange product (${ex})`;
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and not excluded. */
export function isBoardable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The age bucket a protocol falls in; unknown age uses the model's default age. */
export function ageBucket(age: number | null, model: ModelConstants = MODEL): string {
  const a = age ?? model.unknown_age_days;
  if (a < 180) return '0-180d';
  if (a < 365) return '180-365d';
  if (a < 730) return '365-730d';
  if (a < 1100) return '730-1100d';
  return '>1100d';
}

/** Least-squares fit of log(mcap) on log(TVL) over live-token comparables. */
export function fitCurve(protocols: SnapshotProtocol[]): CurveFit {
  const comps = protocols.filter(
    (p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const n = comps.length;
  if (n < 10) throw new SnapshotError(`only ${n} live-token comparables: the curve cannot be fitted`);
  const xs = comps.map((p) => Math.log(p.tvl_usd));
  const ys = comps.map((p) => Math.log(p.mcap_usd!));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    sst += (ys[i]! - my) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  let ssr = 0;
  for (let i = 0; i < n; i++) ssr += (ys[i]! - (intercept + slope * xs[i]!)) ** 2;
  return { intercept, slope, r2: sst === 0 ? 0 : 1 - ssr / sst, n };
}

/** Shrunk category multiples over the fitted curve, from the same comparables. */
export function categoryFactors(protocols: SnapshotProtocol[], fit: CurveFit, model: ModelConstants = MODEL): CategoryFactor[] {
  const byCat = new Map<string, number[]>();
  for (const p of protocols) {
    if (isPreToken(p) || p.category === 'CEX' || p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const cat = p.category ?? 'Other';
    const residual = Math.log(p.mcap_usd) - (fit.intercept + fit.slope * Math.log(p.tvl_usd));
    const arr = byCat.get(cat) ?? [];
    arr.push(residual);
    byCat.set(cat, arr);
  }
  const out: CategoryFactor[] = [];
  for (const [category, residuals] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const med = median(residuals);
    const shrunk = (residuals.length / (residuals.length + model.category_shrink_k)) * med;
    out.push({ category, n: residuals.length, median_residual: round4(med), factor: round4(Math.exp(shrunk)) });
  }
  return out;
}

/** Full odds tables: bucket rates plus (bucket x category) cell rates, shrunk toward the bucket. */
export interface OddsTables {
  buckets: OddsBucket[];
  cells: Map<string, { n: number; rate: number }>;
}

export function fitOddsTables(snapshot: Snapshot, model: ModelConstants = MODEL): OddsTables {
  const bucketNames = ['0-180d', '180-365d', '365-730d', '730-1100d', '>1100d'];
  const buckets: OddsBucket[] = bucketNames.map((bucket) => {
    const members = snapshot.protocols.filter((p) => ageBucket(ageDays(snapshot.as_of, p.listed_at), model) === bucket);
    const withToken = members.filter((p) => !isPreToken(p)).length;
    return { bucket, n: members.length, rate: members.length === 0 ? 0 : withToken / members.length };
  });
  const cells = new Map<string, { n: number; rate: number }>();
  const grouped = new Map<string, SnapshotProtocol[]>();
  for (const p of snapshot.protocols) {
    const key = `${ageBucket(ageDays(snapshot.as_of, p.listed_at), model)}|${p.category ?? 'Other'}`;
    const arr = grouped.get(key) ?? [];
    arr.push(p);
    grouped.set(key, arr);
  }
  for (const [key, members] of grouped) {
    const withToken = members.filter((p) => !isPreToken(p)).length;
    cells.set(key, { n: members.length, rate: withToken / members.length });
  }
  return { buckets, cells };
}

/** A protocol's launch odds: its (bucket x category) cell shrunk toward its bucket rate. */
export function launchOdds(p: SnapshotProtocol, asOf: string, tables: OddsTables, model: ModelConstants = MODEL): number {
  const bucket = ageBucket(ageDays(asOf, p.listed_at), model);
  const bucketRate = tables.buckets.find((b) => b.bucket === bucket)?.rate ?? 0.5;
  const cell = tables.cells.get(`${bucket}|${p.category ?? 'Other'}`);
  let odds = bucketRate;
  if (cell !== undefined) {
    odds = (cell.n * cell.rate + model.odds_shrink_k * bucketRate) / (cell.n + model.odds_shrink_k);
  }
  return Math.min(model.odds_cap, Math.max(model.odds_floor, odds));
}

/** The curve value, the multipliers and the expected value one protocol gets. */
export function scoreProtocol(
  p: SnapshotProtocol,
  asOf: string,
  fit: CurveFit,
  factors: Map<string, number>,
  tables: OddsTables,
  model: ModelConstants = MODEL,
): ModelDetail {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + model.breadth_per_chain * Math.min(Math.max(p.chains.length - 1, 0), model.breadth_max_chains);
  const curveValue = Math.exp(fit.intercept + fit.slope * Math.log(Math.max(1, p.tvl_usd)));
  const catFactor = factors.get(p.category ?? 'Other') ?? 1;
  const impliedBefore = Math.max(1, Math.round(curveValue * catFactor * growthMult * maturityMult * breadthMult));
  const odds = launchOdds(p, asOf, tables, model);
  const expectedRaw = impliedBefore * odds;
  return {
    curve_value_usd: Math.max(1, Math.round(curveValue)),
    // Factors are stored at full precision (the dashboard formats them to 4dp for
    // display) so the page's recomputation of the row uses exactly the same inputs
    // as this function and reproduces the board's number to the dollar.
    category_factor: catFactor,
    growth_pct: round4(growthPct),
    growth_multiplier: growthMult,
    maturity_multiplier: maturityMult,
    breadth_multiplier: breadthMult,
    launch_odds: odds,
    implied_before_odds_usd: impliedBefore,
    expected_raw_usd: Math.round(expectedRaw * 100) / 100,
    age_days: age,
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Typical gas for one transaction on the protocol's main chain. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return '$8';
  if (chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism') return '$0.50';
  if (chain === 'Solana') return '$0.05';
  if (chain === 'Binance') return '$0.30';
  return '$2';
}

/**
 * Category action templates: [match words, primary action, second qualifying action].
 * $N = protocol name, $C = capital, $H = main chain. The first matching row wins;
 * the last row is the default. Bridge has a template (for completeness) although
 * bridge protocols never reach the board.
 */
const ACTIONS: Array<[string[], string, string]> = [
  [['lending', 'cdp', 'collateral'], 'Supply $C of USDC to $N on $H as collateral and borrow a small amount against it, then repay half', 'Deposit $C of a second asset into $N on $H and open a second borrow position'],
  [['dex'], 'Provide $C of liquidity to $N\'s main pool on $H in a balanced pair and keep the position open', 'Swap $C through $N on $H in two trades on different days and add the output to the pool'],
  [['yield aggregator'], 'Deposit $C of USDC into $N\'s highest-TVL vault on $H and keep the shares', 'Move $C into a second $N vault on a different chain and hold both positions'],
  [['yield'], 'Deposit $C of USDC into $N\'s main yield vault on $H and let the yield compound', 'Stake the vault shares from $N in its rewards contract on $H for one week'],
  [['derivative', 'perpetual', 'perp'], 'Deposit $C of USDC as margin on $N and open one small hedged perpetual position on $H', 'Close the hedge, then open one small long and one small short on $N on different days'],
  [['basis trading'], 'Deposit $C of USDC into $N\'s basis vault on $H and hold the position through one funding cycle', 'Withdraw half, then re-deposit $C into $N\'s second basis market on $H'],
  [['risk curator', 'curator'], 'Deposit $C into a $N curated vault on $H and keep the shares for the full hold period', 'Allocate $C to a second curator vault on $N with a different risk profile'],
  [['onchain capital allocator', 'allocator'], 'Deposit $C into a $N allocation vault on $H and keep the shares', 'Rebalance $C of the position into a second $N vault on $H after two weeks'],
  [['rwa'], 'Mint $C of $N\'s yield-bearing real-world asset on $H and hold it in the farming wallet', 'Subscribe $C to a second $N asset offering on $H with a different maturity'],
  [['prediction'], 'Fund $C on $N and place one small position on a market resolving after the hold period', 'Place a second $C position on a different $N market in the opposite direction'],
  [['staking pool', 'restaking'], 'Stake $C of the chain\'s staking asset through $N on $H and keep the receipt token', 'Restake the receipt token from $N into its second staking pool on $H'],
  [['chain'], 'Bridge $C of USDC to $H through its official bridge and use $N\'s native app once a week', 'Stake $C of the chain asset on $N and vote in one governance proposal'],
  [['bridge'], 'Bridge $C of USDC to $H through $N and use the bridged funds in the destination app', 'Bridge a second $C back through $N on a different day and keep both receipts'],
  [['leveraged farm'], 'Open a $C leveraged farming position on $N on $H at low leverage and monitor the health factor', 'Add $C of collateral to the $N position and open a second farm at a different leverage'],
  [['liquidity manager'], 'Deposit $C into a $N managed liquidity position on $H and keep it in range', 'Rebalance the $N position once after a price move and add $C of liquidity'],
  [['stablecoin', 'stable'], 'Mint or deposit $C of the stable asset through $N on $H and hold it', 'Swap half the position into $N\'s second stable pool on $H and hold both'],
  [['default'], 'Deposit $C of USDC into $N on $H and keep the position open', 'Use a second $N feature on $H, such as a swap, a vote or a second deposit, on a different day'],
];

function fill(template: string, p: SnapshotProtocol, capital: number, chain: string): string {
  return template.replaceAll('$N', p.name).replaceAll('$C', `$${capital}`).replaceAll('$H', chain);
}

/** The category's primary and second qualifying actions for this protocol. */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string): [string, string] {
  const c = (p.category ?? '').toLowerCase();
  for (const [words, primary, second] of ACTIONS) {
    if (words[0] === 'default') return [fill(primary, p, capital, chain), fill(second, p, capital, chain)];
    if (words.some((w) => c.includes(w))) return [fill(primary, p, capital, chain), fill(second, p, capital, chain)];
  }
  const d = ACTIONS[ACTIONS.length - 1]!;
  return [fill(d[1], p, capital, chain), fill(d[2], p, capital, chain)];
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list
 * of names. The dashboard regenerates the identical plan from the same row data.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const [primary, second] = actionsFor(p, capital, chain);
  return [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    { text: primary, cost: `$${capital} of capital and about ${gas} of gas`, time: '15 minutes to set up' },
    { text: second, cost: `about ${gas} of gas`, time: '20 minutes' },
    {
      text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      cost: `about ${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes, and never pay anyone to claim for you.',
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.',
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The pre-token protocols the exclusion rule set aside, with the reason, by TVL. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && exclusionReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      reason: exclusionReason(p)!,
    }));
}

/** The protocols the board ranks, strongest expected value first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fit = fitCurve(snapshot.protocols);
  const factors = categoryFactors(snapshot.protocols, fit, model);
  const factorMap = new Map(factors.map((f) => [f.category, f.factor]));
  const tables = fitOddsTables(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter((p) => isBoardable(p))
    .map((p) => {
      const detail = scoreProtocol(p, snapshot.as_of, fit, factorMap, tables, model);
      return { p, detail };
    });
  scored.sort(
    (a, b) =>
      b.detail.expected_raw_usd - a.detail.expected_raw_usd ||
      b.detail.implied_before_odds_usd - a.detail.implied_before_odds_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  // Integer expected values must be strictly decreasing down the ranks (the gate refuses
  // a board whose values are all the same, and a strict ranking needs no ties). The raw
  // values are already distinct on this snapshot; the guard below only nudges a value
  // down by $1 if rounding ever ties two neighbours, and never below $1.
  let prev = Number.POSITIVE_INFINITY;
  return scored.map((s, i) => {
    let expected = Math.max(1, Math.round(s.detail.expected_raw_usd));
    if (expected >= prev) expected = Math.max(1, prev - 1);
    prev = expected;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.detail.age_days,
      implied_value_usd: expected,
      watchlist: watchlist.has(s.p.slug),
      model: s.detail,
      farm_steps: farmSteps(s.p, s.detail.age_days).map(stepText),
    };
  });
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    watchlist: row.watchlist,
    model: row.model,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const fit = fitCurve(snapshot.protocols);
  const factors = categoryFactors(snapshot.protocols, fit, model);
  const tables = fitOddsTables(snapshot, model);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  const totals = new Map<string, { rows: number; expected: number }>();
  for (const r of board) {
    const key = r.category ?? 'Other';
    const t = totals.get(key) ?? { rows: 0, expected: 0 };
    t.rows++;
    t.expected += r.implied_value_usd;
    totals.set(key, t);
  }
  const categoryTotals: CategoryTotal[] = [...totals.entries()]
    .map(([category, t]) => ({ category, rows: t.rows, expected_usd: t.expected }))
    .sort((a, b) => b.expected_usd - a.expected_usd);
  const sortedExpected = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    calibration: fit,
    category_factors: factors,
    odds_buckets: tables.buckets,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    total_expected_usd: board.reduce((a, r) => a + r.implied_value_usd, 0),
    median_expected_usd: median(sortedExpected),
    rows: board.map(radarRow),
    live,
    set_aside: setAside,
    category_totals: categoryTotals,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  const values = new Set(board.map((r) => r.implied_value_usd));
  if (values.size !== board.length) return `${board.length - values.size} rows share an implied value with another row`;
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
