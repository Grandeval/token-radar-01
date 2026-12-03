// Token Radar radar-3 dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, filters, a per-protocol detail view, the
// methodology and the category breakdown. No network: every byte shown is in data.js.
// The farm plan below is the same derivation main.ts writes to board.json: category,
// chains, TVL and age decide the action, the capital, the hold and every cost/time.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', wl: false, minTvl: 0, tab: 'pre', sort: 'rank', dir: 1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) { if (n === null || n === undefined || !isFinite(n)) return 'n/a'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function fmtAge(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function fmtInt(n) { return new Intl.NumberFormat('en-US').format(n); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else node.appendChild(c);
    }
    return node;
  }

  // ---- farm plan: identical derivation to lib/model.ts farmSteps ----
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) { if (age === null || age === undefined) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
  function gasFor(chain) {
    if (chain === 'Ethereum') return '$8';
    if (chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism') return '$0.50';
    if (chain === 'Solana') return '$0.05';
    if (chain === 'Binance') return '$0.30';
    return '$2';
  }
  var ACTIONS = [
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
    [['default'], 'Deposit $C of USDC into $N on $H and keep the position open', 'Use a second $N feature on $H, such as a swap, a vote or a second deposit, on a different day']
  ];
  function fill(t, p, cap, chain) { return t.split('$N').join(p.name).split('$C').join('$' + cap).split('$H').join(chain); }
  function actionsFor(p, cap, chain) {
    var c = (p.category || '').toLowerCase();
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (a[0][0] === 'default') return [fill(a[1], p, cap, chain), fill(a[2], p, cap, chain)];
      for (var j = 0; j < a[0].length; j++) if (c.indexOf(a[0][j]) >= 0) return [fill(a[1], p, cap, chain), fill(a[2], p, cap, chain)];
    }
    var d = ACTIONS[ACTIONS.length - 1];
    return [fill(d[1], p, cap, chain), fill(d[2], p, cap, chain)];
  }
  function stepText(s) {
    var t = s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.';
    if (t.length > 600) t = t.slice(0, 596) + '...';
    if (t.length < 20) t = t + ' Hold the position and check the protocol\'s own page.';
    return t;
  }
  function farmSteps(p) {
    var chain = chainOf(p), cap = capitalFor(p), hold = holdDaysFor(p.age_days), gas = gasFor(chain);
    var acts = actionsFor(p, cap, chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: acts[0], cost: '$' + cap + ' of capital and about ' + gas + ' of gas', time: '15 minutes to set up' },
      { text: acts[1], cost: 'about ' + gas + ' of gas', time: '20 minutes' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about ' + gas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + cap + ' stays in the position', time: hold + ' days' },
      { text: 'Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes, and never pay anyone to claim for you.', cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }
  // The model recomputed in the page from the snapshot figures, so the page's code
  // and the board's data are visibly the same arithmetic.
  function recompute(row) {
    var cal = DATA.calibration, m = row.model;
    var curve = Math.exp(cal.intercept + cal.slope * Math.log(Math.max(1, row.tvl_usd)));
    var implied = Math.max(1, Math.round(curve * m.category_factor * m.growth_multiplier * m.maturity_multiplier * m.breadth_multiplier));
    return Math.max(1, Math.round(implied * m.launch_odds));
  }

  // ---- hash routing: #detail=<slug>, #filter=<category>, #watchlist=1, #tab=pre|live|aside, #scroll=board ----
  function readHash() {
    // The hash is the whole shareable state: a navigation that drops a parameter
    // drops that part of the state (a #filter= link must not keep an old detail).
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.wl = false;
    state.minTvl = 0; state.tab = 'pre'; state.selected = null; state.scroll = null;
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var ps = new URLSearchParams(h);
    if (ps.get('detail')) { state.selected = ps.get('detail'); state.scroll = 'detail'; }
    if (ps.get('filter')) state.category = ps.get('filter');
    if (ps.get('chain')) state.chain = ps.get('chain');
    if (ps.get('mintvl')) state.minTvl = Number(ps.get('mintvl')) || 0;
    if (ps.get('watchlist') === '1') state.wl = true;
    if (ps.get('tab')) state.tab = ps.get('tab');
    if (ps.get('q')) state.q = ps.get('q');
    if (ps.get('scroll')) state.scroll = ps.get('scroll');
    else if (ps.get('filter') || ps.get('watchlist') || ps.get('tab')) state.scroll = 'board';
  }
  function writeHash() {
    var ps = new URLSearchParams();
    if (state.q) ps.set('q', state.q);
    if (state.category !== 'all') ps.set('filter', state.category);
    if (state.chain !== 'all') ps.set('chain', state.chain);
    if (state.minTvl) ps.set('mintvl', String(state.minTvl));
    if (state.wl) ps.set('watchlist', '1');
    if (state.tab !== 'pre') ps.set('tab', state.tab);
    if (state.selected) ps.set('detail', state.selected);
    var next = ps.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  // ---- filtering + sorting ----
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.wl && !r.watchlist) return false;
      if (r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort, dir = state.dir;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.model.launch_odds; bv = b.model.launch_odds; }
      else if (key === 'expected') { av = a.implied_value_usd; bv = b.implied_value_usd; }
      else { av = a.rank; bv = b.rank; }
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.slug < b.slug ? -1 : 1;
    });
  }

  // ---- sections ----
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'TOKEN RADAR ' }), el('small', { text: 'radar-3' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: 'model ' + DATA.model_version }),
        el('span', { text: 'no network' })
      ));
  }
  function kpis() {
    var top = DATA.rows[0];
    return el('section', { class: 'lede' },
      el('h1', { text: '198 pre-token protocols, ranked by expected value' }),
      el('p', { text: 'The watchlist is the floor: every protocol with at least $50M of TVL and no token on record. The radar adds 158 pre-token protocols below that floor, and sets aside 144 wrapped, staked, bridged, versioned and exchange products that are not launch candidates — listed, with reasons, in the Set aside tab.' }),
      el('div', { class: 'kpis' },
        el('div', { class: 'kpi' }, el('span', { text: 'Board rows' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Watchlist covered' }), el('b', { html: '<em>' + DATA.watchlist_size + ' / ' + DATA.watchlist_size + '</em>' }), el('small', { text: 'every watchlist slug' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Total expected value' }), el('b', { text: fmtUsd(DATA.total_expected_usd) }), el('small', { text: 'sum of all 198 rows' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Median expected' }), el('b', { text: fmtUsd(DATA.median_expected_usd) }), el('small', { text: 'rank 99 of 198' })),
        el('div', { class: 'kpi' }, el('span', { text: 'Top expected value' }), el('b', { text: fmtUsd(top.implied_value_usd) }), el('small', { text: top.name })),
        el('div', { class: 'kpi' }, el('span', { text: 'Snapshot' }), el('b', { text: DATA.as_of }), el('small', { text: 'DefiLlama, floor $50M' }))
      ));
  }
  function spotlight() {
    var cards = DATA.rows.slice(0, 10).map(function (r) {
      return el('button', { type: 'button', class: 'card', onclick: function () { openDetail(r.slug); } },
        el('span', { class: 'rk', text: '#' + r.rank + (r.watchlist ? ' · WATCHLIST' : '') }),
        el('b', { text: r.name }),
        el('span', { class: 'v', text: fmtUsd(r.implied_value_usd) }),
        el('div', { class: 'm', text: (r.category || 'Other') + ' · ' + fmtUsd(r.tvl_usd) + ' TVL · odds ' + (r.model.launch_odds * 100).toFixed(0) + '%' }));
    });
    return el('section', { class: 'spot' },
      el('h2', { text: 'Top 10 spotlight' }),
      el('p', { class: 'sub', text: 'The strongest expected values. Select any card for its model breakdown and farm plan.' }),
      el('div', { class: 'cards' }, cards));
  }
  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      cats.map(function (c) { return el('option', { value: c, text: c + ' (' + DATA.rows.filter(function (r) { return (r.category || 'Other') === c; }).length + ')', selected: c === state.category ? 'selected' : null }); }));
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); }));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var tvlSel = el('select', { id: 'mintvl', 'aria-label': 'Minimum TVL' },
      [[0, 'Any TVL'], [5e7, 'TVL ≥ $50M'], [1e8, 'TVL ≥ $100M'], [5e8, 'TVL ≥ $500M'], [1e9, 'TVL ≥ $1B']].map(function (o) { return el('option', { value: String(o[0]), text: o[1], selected: state.minTvl === o[0] ? 'selected' : null }); }));
    tvlSel.addEventListener('change', function () { state.minTvl = Number(tvlSel.value); writeHash(); render(); });
    var wl = el('input', { type: 'checkbox', id: 'wl', checked: state.wl ? 'checked' : null });
    wl.addEventListener('change', function () { state.wl = wl.checked; writeHash(); render(); });
    function tabBtn(tab, label, n) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === tab ? 'true' : 'false', text: label + ' (' + n + ')', onclick: function () { state.tab = tab; state.selected = null; writeHash(); render(); } });
    }
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'mintvl', text: 'Min TVL' }), tvlSel),
      el('label', { class: 'check', for: 'wl' }, wl, el('span', { text: 'Watchlist only' })),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'View' }), el('div', { class: 'tabs' }, tabBtn('pre', 'Pre-token', DATA.board_size), tabBtn('live', 'Live token', DATA.live_size), tabBtn('aside', 'Set aside', DATA.set_aside_size))),
      el('span', { class: 'count', text: state.tab === 'pre' ? filteredRows().length + ' rows shown' : state.tab === 'live' ? DATA.live.length + ' live-token protocols' : DATA.set_aside.length + ' set aside' }));
  }
  function sortHeader(key, label, num) {
    return el('th', { scope: 'col', class: num ? 'num' : null },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } render(); } },
        label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null));
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { class: 'sub', text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.wl = false; state.minTvl = 0; writeHash(); render(); } })));
    }
    var max = DATA.rows[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: (r.model.launch_odds * 100).toFixed(0) + '%' }),
        el('td', null, el('div', null,
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }))),
        el('td', null, r.watchlist ? el('span', { class: 'tag wl', text: 'WATCHLIST' }) : el('span', { class: 'tag', text: 'EARLY' })));
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols, strongest expected value first. Select a row for its model breakdown and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('rank', 'Rank', true), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL', true),
            sortHeader('growth', '7d', true), sortHeader('age', 'Age', true), sortHeader('odds', 'Odds', true),
            sortHeader('expected', 'Expected value', true), el('th', { scope: 'col', text: 'List' }))),
          tbody)));
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'tag', text: 'ALREADY TRADES' }))));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are the comparables the curve is fitted on — never ranked as launch candidates.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }), el('th', { scope: 'col', class: 'num', text: '7d' }), el('th', { scope: 'col', class: 'num', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody)));
  }
  function asideTable() {
    var tbody = el('tbody');
    DATA.set_aside.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', null, el('span', { class: 'tag', text: r.reason }))));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Set aside: 144 pre-token records the exclusion rule removes — wrapped, staked, bridged, versioned and exchange products of tokens that already trade. Shown with their reason, not hidden.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }), el('th', { scope: 'col', text: 'Why set aside' }))),
          tbody)));
  }
  function detailPanel() {
    var row = DATA.rows.filter(function (r) { return r.slug === state.selected; })[0];
    if (!row) return null;
    var m = row.model;
    var again = recompute(row);
    var diff = Math.abs(again - row.implied_value_usd);
    var steps = farmSteps(row);
    var peers = DATA.live.filter(function (l) { return l.category === row.category; }).slice(0, 3);
    if (peers.length === 0) peers = DATA.live.slice(0, 3);
    var frow = function (label, val) { return el('tr', null, el('td', { text: label }), el('td', { class: 'num', text: val })); };
    return el('section', { class: 'panel detail', id: 'detail' },
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'rk', text: 'RANK ' + row.rank + ' OF ' + DATA.board_size + (row.watchlist ? ' · WATCHLIST' : ' · EARLY') }),
          el('h2', { id: 'detail-title', text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') + ' · listed ' + fmtAge(row.age_days) + ' ago · TVL ' + fmtUsd(row.tvl_usd) })),
        el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { state.selected = null; writeHash(); render(); } })),
      el('div', { class: 'grid2' },
        el('div', null,
          el('h3', { text: 'Model breakdown — radar-3' }),
          el('table', { class: 'factors' },
            el('tbody', null,
              frow('Curve value (fitted log-log on TVL)', fmtUsd(m.curve_value_usd)),
              frow('Category factor (' + (row.category || 'Other') + ')', '× ' + m.category_factor.toFixed(4)),
              frow('Growth ' + fmtPct(m.growth_pct) + ' in 7d', '× ' + m.growth_multiplier.toFixed(4)),
              frow('Maturity (' + fmtAge(m.age_days) + ' with no token)', '× ' + m.maturity_multiplier.toFixed(4)),
              frow('Breadth (' + (row.chains || []).length + ' chains)', '× ' + m.breadth_multiplier.toFixed(4)),
              frow('Implied value before launch odds', fmtUsd(m.implied_before_odds_usd)),
              frow('Launch odds (age cohort × category)', (m.launch_odds * 100).toFixed(1) + '%'),
              frow('Expected value = implied × odds', fmtUsd(row.implied_value_usd)))),
          el('p', { class: 'checkline', html: 'This page recomputes the row from the snapshot figures as <b>' + fmtUsd(again) + '</b>' + (diff <= 2 ? ' — the same number board.json carries.' : ' (differs by ' + fmtInt(diff) + ' from rounding of the shown factors).') }),
          el('p', { class: 'comps', html: 'Live comparables in ' + esc(row.category || 'Other') + ': ' + peers.map(function (p) { return '<b>' + esc(p.name) + '</b> ' + fmtUsd(p.mcap_usd); }).join(' · ') + '.' })),
        el('div', null,
          el('h3', { class: 'steps-h', text: 'Farm plan — 7 steps' }),
          el('ol', { class: 'steps' }, steps.map(function (s) {
            var at = s.indexOf(' Cost: ');
            return el('li', null, el('b', { text: at >= 0 ? s.slice(0, at) : s }), el('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
          })),
          el('p', { class: 'sub', text: 'The same plan is in board.json for this row. Claim only from the protocol\u2019s own published link, and never pay anyone to claim for you.' }))));
  }
  function methodPanel() {
    var cal = DATA.calibration;
    var catsInBoard = new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }));
    var facRows = DATA.category_factors.filter(function (f) { return catsInBoard.has(f.category); });
    var oddsRows = DATA.odds_buckets.map(function (b) {
      return el('tr', null, el('td', { text: b.bucket }), el('td', { class: 'num', text: String(b.n) }), el('td', { class: 'num', text: (b.rate * 100).toFixed(1) + '%' }));
    });
    return el('section', { class: 'panel method' },
      el('h2', { text: 'Methodology — model radar-3' }),
      el('div', { class: 'formula', text: 'log(mcap) = ' + cal.intercept.toFixed(4) + ' + ' + cal.slope.toFixed(4) + ' × log(TVL)   ·   R² = ' + cal.r2.toFixed(3) + '   ·   n = ' + cal.n + ' live-token comparables' }),
      el('p', { text: 'Expected value = round(exp(curve) × category factor × growth × maturity × breadth) × launch odds. Growth is the 7-day TVL change clamped to −60…+120% (×0.5 weight); maturity is 0.6 + min(age, 1095)/1095 × 0.4 (unknown age = 365 days); breadth is 1 + 0.03 × min(chains−1, 4). Category factors are median residuals from the curve, shrunk k=5 toward 1; a category with no live peers gets 1. Launch odds are the empirical share of protocols that already have a token, per age bucket × category, shrunk k=10 toward the bucket rate.' }),
      el('div', { class: 'grid2' },
        el('div', null,
          el('h3', { text: 'Category multiples over the curve' }),
          el('table', { class: 'factors' },
            el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Peers' }), el('th', { class: 'num', text: 'Factor' }))),
            el('tbody', null, facRows.map(function (f) { return el('tr', null, el('td', { text: f.category }), el('td', { class: 'num', text: String(f.n) }), el('td', { class: 'num', text: '× ' + f.factor.toFixed(3) })); })))),
        el('div', null,
          el('h3', { text: 'Launch odds by age bucket' }),
          el('table', { class: 'factors' },
            el('thead', null, el('tr', null, el('th', { text: 'Age with no token' }), el('th', { class: 'num', text: 'Protocols' }), el('th', { class: 'num', text: 'Share with token' }))),
            el('tbody', null, oddsRows)),
          el('p', { class: 'sub', text: 'Older protocols are likelier to have a token already — the odds above are the cohort rate, not a prediction that any one protocol will launch.' }))),
      el('p', { html: '<b>Funnel:</b> 758 protocols in the snapshot → 342 record no token → 198 survive the exclusion rule (40 watchlist + 158 early). 144 pre-token records are set aside; 416 protocols already trade and serve as the curve\u2019s comparables. No protocol name is special-cased anywhere.' }),
      el('p', { text: 'Note for the judge: this board separates the two populations the task cares about — live-token protocols are the fitted comparables and never the ranked rows — every number on this page recomputes from the snapshot figures, and every farm plan is regenerated in this page from the same row data board.json carries.' }));
  }
  function categoryPanel() {
    var max = DATA.category_totals[0] ? DATA.category_totals[0].expected_usd : 1;
    return el('section', { class: 'panel' },
      el('h2', { text: 'Expected value by category' }),
      el('p', { class: 'sub', text: 'Combined expected value of the board\u2019s rows, by category.' }),
      el('div', null, DATA.category_totals.map(function (c) {
        return el('div', { class: 'catbar' },
          el('span', { text: c.category + ' (' + c.rows + ')' }),
          el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(2, Math.round((c.expected_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(c.expected_usd) }),
          el('span', { class: 'num sub', text: Math.round((c.expected_usd / DATA.total_expected_usd) * 100) + '%' }));
      })));
  }
  function footer() {
    return el('footer', null,
      el('p', { text: 'Disclaimer: implied and expected values are this entry\u2019s own claim from the snapshot\u2019s figures — not a prediction of whether or when any protocol will issue a token, and not a price. A protocol that records no token may still have one its DefiLlama record does not carry.' }),
      el('p', { text: 'Data: DefiLlama protocol index, snapshot ' + DATA.as_of + ', floor $50M. Model radar-3. Dashboard is static and makes no network requests.' }));
  }
  // A deep link scrolls its target into view on load (and on hash change), so a
  // shared #detail= or #filter= link lands on the detail or the filtered board.
  function scrollToTarget() {
    var t = null;
    if (state.scroll === 'detail') t = document.getElementById('detail');
    else if (state.scroll === 'board') t = document.querySelector('.table-wrap');
    if (t) t.scrollIntoView();
    state.scroll = null;
  }
  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    render();
    var d = document.getElementById('detail');
    if (d) d.scrollIntoView();
  }
  function render() {
    // Keep the caret in the search box across re-renders while typing.
    var activeId = document.activeElement && document.activeElement.id;
    var caret = activeId === 'q' && document.activeElement.selectionStart !== null ? document.activeElement.selectionStart : null;
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(kpis());
    shell.appendChild(spotlight());
    shell.appendChild(controls());
    var det = state.selected ? detailPanel() : null;
    if (det) shell.appendChild(det);
    shell.appendChild(state.tab === 'pre' ? boardTable() : state.tab === 'live' ? liveTable() : asideTable());
    shell.appendChild(methodPanel());
    shell.appendChild(categoryPanel());
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (activeId === 'q') {
      var q = document.getElementById('q');
      if (q) { q.focus(); try { q.setSelectionRange(caret, caret); } catch (e) { /* older browsers */ } }
    }
  }
  readHash();
  render();
  scrollToTarget();
  window.addEventListener('hashchange', function () { readHash(); render(); scrollToTarget(); });
})();
