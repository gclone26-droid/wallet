(() => {
  'use strict';

  const KEY = 'wallet.data.v1';
  const $ = (id) => document.getElementById(id);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  // ---------- defaults ----------
  const DEFAULT_CATS = [
    ['food', 'Food & drinks', '🍔', 'expense'], ['groceries', 'Groceries', '🛒', 'expense'],
    ['transport', 'Transport', '🚗', 'expense'], ['bills', 'Bills & utilities', '💡', 'expense'],
    ['housing', 'Housing', '🏠', 'expense'], ['loan', 'Loans', '🏦', 'expense'],
    ['insurance', 'Insurance', '🛡️', 'expense'], ['phone', 'Phone & internet', '📱', 'expense'],
    ['subs', 'Subscriptions', '📺', 'expense'], ['shopping', 'Shopping', '🛍️', 'expense'],
    ['health', 'Health', '💊', 'expense'], ['family', 'Family', '👨‍👩‍👧', 'expense'],
    ['education', 'Education', '📚', 'expense'], ['fun', 'Entertainment', '🎬', 'expense'],
    ['other', 'Other', '📦', 'expense'],
    ['salary', 'Salary', '💼', 'income'], ['bonus', 'Bonus', '🎁', 'income'], ['other-income', 'Other income', '💰', 'income'],
  ].map(([id, name, emoji, type]) => ({ id, name, emoji, type }));

  const FIXED_SUGGESTIONS = [
    ['🏠', 'Rent', 'housing'], ['🏦', 'House loan', 'loan'], ['🚗', 'Car loan', 'loan'], ['🛡️', 'Insurance', 'insurance'],
    ['📱', 'Phone', 'phone'], ['🌐', 'Internet', 'phone'], ['💡', 'Electricity', 'bills'], ['🚰', 'Water', 'bills'],
    ['📺', 'Streaming', 'subs'], ['🎓', 'Study loan', 'loan'], ['👨‍👩‍👧', 'Parents', 'family'], ['💳', 'Credit card', 'loan'],
  ];

  function guessCurrency() {
    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
    const tzMap = {
      'Asia/Kuala_Lumpur': 'MYR', 'Asia/Kuching': 'MYR', 'Asia/Singapore': 'SGD', 'Asia/Jakarta': 'IDR', 'Asia/Makassar': 'IDR',
      'Asia/Jayapura': 'IDR', 'Asia/Pontianak': 'IDR', 'Asia/Bangkok': 'THB', 'Asia/Manila': 'PHP', 'Asia/Ho_Chi_Minh': 'VND',
      'Asia/Brunei': 'BND', 'Europe/Copenhagen': 'DKK', 'Europe/Stockholm': 'SEK', 'Europe/Oslo': 'NOK', 'Europe/London': 'GBP',
      'Asia/Kolkata': 'INR', 'Asia/Calcutta': 'INR', 'Asia/Tokyo': 'JPY', 'Asia/Shanghai': 'CNY', 'Asia/Hong_Kong': 'HKD',
      'Asia/Dubai': 'AED', 'Asia/Riyadh': 'SAR', 'Asia/Karachi': 'PKR', 'Asia/Dhaka': 'BDT', 'Asia/Seoul': 'KRW',
      'Pacific/Auckland': 'NZD', 'Europe/Zurich': 'CHF',
    };
    if (tzMap[tz]) return tzMap[tz];
    if (tz.startsWith('Australia/')) return 'AUD';
    if (/^Europe\/(Berlin|Paris|Amsterdam|Madrid|Rome|Dublin|Vienna|Brussels|Helsinki|Lisbon|Athens|Luxembourg|Tallinn|Riga|Vilnius|Bratislava|Ljubljana)$/.test(tz)) return 'EUR';
    if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit)/.test(tz)) return 'USD';
    return 'USD';
  }
  const CURRENCIES = ['MYR', 'SGD', 'IDR', 'THB', 'PHP', 'VND', 'BND', 'USD', 'EUR', 'GBP', 'DKK', 'SEK', 'NOK', 'CHF', 'AUD', 'NZD', 'CAD', 'INR', 'PKR', 'BDT', 'JPY', 'KRW', 'CNY', 'HKD', 'AED', 'SAR'];

  // ---------- storage ----------
  function fresh() {
    return { v: 1, currency: guessCurrency(), cats: DEFAULT_CATS.map((c) => ({ ...c })), tx: [], fixed: [] };
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.tx) && Array.isArray(d.fixed) && Array.isArray(d.cats)) return d;
    } catch {}
    return fresh();
  }
  let db = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(db));
  save();

  // ---------- money ----------
  let nf, nfShort;
  function setupFormat() {
    try {
      nf = new Intl.NumberFormat(undefined, { style: 'currency', currency: db.currency });
      nfShort = new Intl.NumberFormat(undefined, { style: 'currency', currency: db.currency, notation: 'compact', maximumFractionDigits: 1 });
    } catch {
      nf = nfShort = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  }
  setupFormat();
  const money = (cents) => nf.format((cents || 0) / 100);
  const moneyShort = (cents) => nfShort.format((cents || 0) / 100);
  const currencySymbol = () => {
    try { return nf.formatToParts(0).find((p) => p.type === 'currency').value; } catch { return db.currency; }
  };
  // Accepts "12.50", "12,50", "1,234.50", "1.234,50", "RM 1 200". Returns cents (may be negative) or NaN.
  function parseAmount(str) {
    let s = String(str ?? '').trim();
    const neg = /^\(.*\)$/.test(s) || /^-|-$|−/.test(s);
    s = s.replace(/[^\d.,]/g, '');
    if (!s) return NaN;
    const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
    if (lastDot > -1 && lastComma > -1) {
      const dec = lastDot > lastComma ? '.' : ',';
      s = s.split(dec === '.' ? ',' : '.').join('');
      if (dec === ',') s = s.replace(',', '.');
    } else if (lastComma > -1) {
      s = /,\d{1,2}$/.test(s) && s.split(',').length === 2 ? s.replace(',', '.') : s.replace(/,/g, '');
    } else if ((s.match(/\./g) || []).length > 1) {
      s = s.replace(/\./g, '');
    }
    const n = parseFloat(s);
    if (!isFinite(n)) return NaN;
    return Math.round(n * 100) * (neg ? -1 : 1);
  }
  const centsToInput = (c) => (c ? (c / 100).toFixed(2).replace(/\.00$/, '') : '');

  // ---------- dates ----------
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const thisMonth = () => todayISO().slice(0, 7);
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
  function addMonths(mk, n) {
    const [y, m] = mk.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  const monthDiff = (a, b) => { const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); };
  const monthName = (mk, opts = { month: 'long', year: 'numeric' }) => parseISO(mk + '-01').toLocaleDateString(undefined, opts);
  const daysIn = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  function dayLabel(iso) {
    const t = todayISO();
    if (iso === t) return 'Today';
    const y = new Date(); y.setDate(y.getDate() - 1);
    if (iso === `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`) return 'Yesterday';
    return parseISO(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  }
  const shortDate = (iso) => parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  // ---------- lookups ----------
  const cat = (id) => db.cats.find((c) => c.id === id) || { id, name: 'Other', emoji: '📦', type: 'expense' };
  const catsOf = (type) => db.cats.filter((c) => c.type === type);

  // ---------- commitments ----------
  function isActive(f, mk) {
    if (f.start && mk < f.start) return false;
    if (f.end && mk > f.end) return false;
    return f.freq === 'yearly' ? Number(mk.slice(5)) === f.month : true;
  }
  function dueDate(f, mk) { return `${mk}-${pad(Math.min(f.day, daysIn(mk)))}`; }
  const paymentFor = (f, mk) => db.tx.find((t) => t.fid === f.id && t.forMonth === mk);
  function remainingPayments(f, fromMk) {
    if (!f.end) return null;
    let n = 0;
    for (let mk = fromMk < f.start ? f.start : fromMk; mk <= f.end; mk = addMonths(mk, 1)) if (isActive(f, mk)) n++;
    return n;
  }
  function fixedStatus(f, mk) {
    const pay = paymentFor(f, mk);
    if (pay) return { key: 'paid', label: 'Paid', pay };
    const due = dueDate(f, mk), today = todayISO();
    const days = Math.round((parseISO(due) - parseISO(today)) / 86400000);
    if (days < 0) return { key: 'overdue', label: `Overdue · due ${shortDate(due)}`, due };
    if (days === 0) return { key: 'soon', label: 'Due today', due };
    if (days <= 7) return { key: 'soon', label: `Due in ${days} day${days === 1 ? '' : 's'}`, due };
    return { key: 'upcoming', label: `Due ${shortDate(due)}`, due };
  }
  function monthFixed(mk) {
    const list = db.fixed.filter((f) => isActive(f, mk)).map((f) => ({ f, s: fixedStatus(f, mk) }));
    const order = { overdue: 0, soon: 1, upcoming: 2, paid: 3 };
    list.sort((a, b) => order[a.s.key] - order[b.s.key] || a.f.day - b.f.day);
    const total = list.reduce((n, x) => n + (x.s.pay ? x.s.pay.amount : x.f.amount), 0);
    const paid = list.filter((x) => x.s.pay).reduce((n, x) => n + x.s.pay.amount, 0);
    return { list, total, paid, unpaid: total - paid, paidCount: list.filter((x) => x.s.pay).length };
  }

  // ---------- month numbers ----------
  function monthTotals(mk) {
    const tx = db.tx.filter((t) => t.date.startsWith(mk));
    const income = tx.filter((t) => t.type === 'income').reduce((n, t) => n + t.amount, 0);
    const spent = tx.filter((t) => t.type === 'expense').reduce((n, t) => n + t.amount, 0);
    const fixedSpent = tx.filter((t) => t.type === 'expense' && t.fid).reduce((n, t) => n + t.amount, 0);
    return { tx, income, spent, fixedSpent };
  }

  // ---------- UI state ----------
  let tab = 'home';
  let month = thisMonth();
  let search = '';

  const view = $('view');
  const TITLES = { home: 'Wallet', tx: 'Spending', fixed: 'Commitments', settings: 'Settings' };

  function render() {
    $('pageTitle').textContent = TITLES[tab];
    document.querySelectorAll('.tabbar button[data-tab]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
    $('monthSwitch').hidden = tab === 'settings';
    $('monthLabel').textContent = monthName(month);
    $('monthLabel').classList.toggle('not-now', month !== thisMonth());
    $('fab').setAttribute('aria-label', tab === 'fixed' ? 'Add commitment' : 'Add expense or income');
    ({ home: renderHome, tx: renderTx, fixed: renderFixed, settings: renderSettings })[tab]();
  }

  const txRow = (t) => {
    const c = cat(t.cat);
    const title = t.note || c.name;
    const sign = t.type === 'income' ? '+' : '−';
    return `<button class="row tx-row" data-tx="${t.id}">
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main"><span class="title">${esc(title)}</span>
        <span class="sub">${t.note ? esc(c.name) : ''}${t.fid ? `${t.note ? ' · ' : ''}<span class="badge">Fixed</span>` : ''}</span></span>
      <span class="amt ${t.type}">${sign}${esc(money(t.amount))}</span>
    </button>`;
  };

  function fixedRow({ f, s }, compact) {
    const c = cat(f.cat);
    const shown = s.pay ? s.pay.amount : f.amount;
    let sub = s.label;
    if (!compact) {
      const when = f.freq === 'yearly' ? `Yearly, ${monthName(`2000-${pad(f.month)}`, { month: 'short' })} ${f.day}` : `Monthly on the ${ordinal(f.day)}`;
      const left = remainingPayments(f, month);
      sub = `${when}${f.end ? ` · ${left} left, ends ${monthName(f.end, { month: 'short', year: 'numeric' })}` : ''}`;
    }
    return `<div class="row fixed-row ${s.key}">
      <button class="row-hit" data-fixed="${f.id}" aria-label="Edit ${esc(f.name)}"></button>
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main"><span class="title">${esc(f.name)}</span>
        ${compact ? `<span class="sub wrap status">${esc(s.label)}</span>`
          : `<span class="sub wrap">${esc(sub)}</span><span><span class="pill ${s.key}">${esc(s.key === 'paid' ? `Paid ${shortDate(s.pay.date)}` : s.label)}</span></span>`}</span>
      <span class="right"><span class="amt">${f.variable && !s.pay ? '≈ ' : ''}${esc(money(shown))}</span>
      <button class="pay-btn ${s.key === 'paid' ? 'is-paid' : ''}" data-pay="${f.id}" aria-label="${s.key === 'paid' ? 'Mark as not paid' : 'Mark as paid'}">${s.key === 'paid' ? '✓ Paid' : 'Pay'}</button></span>
    </div>`;
  }

  function renderHome() {
    const t = monthTotals(month);
    const fx = monthFixed(month);
    const left = t.income - t.spent - fx.unpaid;
    const hasIncome = t.income > 0;

    // spending by category
    const byCat = {};
    t.tx.filter((x) => x.type === 'expense').forEach((x) => { byCat[x.cat] = (byCat[x.cat] || 0) + x.amount; });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const maxCat = cats.length ? cats[0][1] : 0;

    // last 6 months
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    const trend = months.map((mk) => ({ mk, ...monthTotals(mk) }));
    const maxTrend = Math.max(1, ...trend.map((x) => x.spent));

    const recent = t.tx.slice().sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created).slice(0, 5);

    view.innerHTML = `
      <section class="hero">
        <p class="hero-label">${hasIncome ? 'Left this month' : 'Spent this month'}</p>
        <p class="hero-value ${hasIncome && left < 0 ? 'neg' : ''}">${esc(money(hasIncome ? left : t.spent))}</p>
        <div class="hero-rows">
          <div><span>Income</span><b>${esc(money(t.income))}</b></div>
          <div><span>Spent</span><b>${esc(money(t.spent))}</b></div>
          <div><span>Still to pay</span><b>${esc(money(fx.unpaid))}</b></div>
        </div>
        ${hasIncome ? '' : '<p class="hero-hint">Add your salary as income to see what\'s left after spending and commitments.</p>'}
      </section>

      <section class="card">
        <header class="card-head"><h2>Fixed commitments</h2><button class="link" data-go="fixed">See all</button></header>
        ${fx.list.length ? `
          <div class="fx-summary">
            <div><b>${fx.paidCount}</b> of ${fx.list.length} paid</div>
            <div>${esc(money(fx.paid))} / ${esc(money(fx.total))}</div>
          </div>
          <div class="meter"><div style="width:${fx.total ? (fx.paid / fx.total) * 100 : 0}%"></div></div>
          <div class="rows">${fx.list.filter((x) => !x.s.pay).map((x) => fixedRow(x, true)).join('') ||
            `<p class="all-paid">All paid for ${esc(monthName(month, { month: 'long' }))} 🎉</p>`}</div>`
        : `<p class="empty-text">Add the payments you make every month (rent, loans, insurance, phone…) once, and they'll show up here every month so you can tick them off.</p>
           <button class="btn secondary" data-add-fixed>＋ Add a commitment</button>`}
      </section>

      <section class="card">
        <header class="card-head"><h2>Where the money went</h2></header>
        ${cats.length ? `<div class="bars">${cats.slice(0, 8).map(([id, v]) => {
          const c = cat(id);
          return `<div class="bar-row"><span class="ic sm">${esc(c.emoji)}</span>
            <div class="bar-main"><div class="bar-top"><span>${esc(c.name)}</span><b>${esc(money(v))}</b></div>
            <div class="bar"><div style="width:${(v / maxCat) * 100}%"></div></div></div></div>`;
        }).join('')}</div>` : '<p class="empty-text">No spending yet this month. Tap ＋ to add an expense.</p>'}
      </section>

      <section class="card">
        <header class="card-head"><h2>Last 6 months</h2><span class="legend"><i class="k-fixed"></i>Fixed <i class="k-other"></i>Other</span></header>
        <div class="trend">${trend.map((x) => `
          <button class="trend-col ${x.mk === month ? 'sel' : ''}" data-month="${x.mk}" aria-label="${esc(monthName(x.mk))}: spent ${esc(money(x.spent))}">
            <span class="trend-val">${x.spent ? esc(moneyShort(x.spent)) : ''}</span>
            <span class="trend-bar" style="height:${(x.spent / maxTrend) * 100}%">
              <span class="seg-other" style="flex:${x.spent - x.fixedSpent}"></span><span class="seg-fixed" style="flex:${x.fixedSpent}"></span>
            </span>
            <span class="trend-lbl">${esc(monthName(x.mk, { month: 'short' }))}</span>
          </button>`).join('')}
        </div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Recent</h2>${recent.length ? '<button class="link" data-go="tx">See all</button>' : ''}</header>
        ${recent.length ? `<div class="rows">${recent.map(txRow).join('')}</div>` : '<p class="empty-text">Nothing recorded this month yet.</p>'}
      </section>`;
  }

  function renderTx() {
    const t = monthTotals(month);
    const q = search.trim().toLowerCase();
    const list = t.tx.filter((x) => !q || `${x.note} ${cat(x.cat).name}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
    const groups = [];
    list.forEach((x) => {
      const g = groups[groups.length - 1];
      if (g && g.date === x.date) g.items.push(x); else groups.push({ date: x.date, items: [x] });
    });
    view.innerHTML = `
      <div class="stat-row">
        <div class="stat"><span>Spent</span><b>${esc(money(t.spent))}</b></div>
        <div class="stat"><span>Income</span><b class="income">${esc(money(t.income))}</b></div>
      </div>
      <input class="search" id="search" type="search" placeholder="Search notes or categories" value="${esc(search)}" aria-label="Search" />
      <div id="txList">${groups.length ? groups.map((g) => {
        const net = g.items.reduce((n, x) => n + (x.type === 'expense' ? x.amount : 0), 0);
        return `<h3 class="day-head"><span>${esc(dayLabel(g.date))}</span><span>${net ? '−' + esc(money(net)) : ''}</span></h3>
          <div class="card rows">${g.items.map(txRow).join('')}</div>`;
      }).join('') : `<p class="empty-text center">${q ? 'Nothing matches your search.' : 'Nothing recorded this month.<br>Tap ＋ to add an expense or income.'}</p>`}</div>`;
    const s = $('search');
    s.addEventListener('input', () => {
      search = s.value;
      const pos = s.selectionStart;
      renderTx();
      const s2 = $('search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
  }

  function renderFixed() {
    const fx = monthFixed(month);
    const inactive = db.fixed.filter((f) => !isActive(f, month)).sort((a, b) => a.name.localeCompare(b.name));
    const monthlyTotal = db.fixed.filter((f) => f.freq === 'monthly' && isActive(f, thisMonth())).reduce((n, f) => n + f.amount, 0);
    view.innerHTML = `
      <div class="summary-card">
        <div><span>Due this month</span><b>${esc(money(fx.total))}</b></div>
        <div><span>Paid</span><b class="income">${esc(money(fx.paid))}</b></div>
        <div><span>Left to pay</span><b class="${fx.unpaid ? 'warn' : ''}">${esc(money(fx.unpaid))}</b></div>
        <div class="meter"><div style="width:${fx.total ? (fx.paid / fx.total) * 100 : 0}%"></div></div>
      </div>
      ${db.fixed.length ? `
        <div class="card rows">${fx.list.map((x) => fixedRow(x, false)).join('') || '<p class="empty-text">No commitments due this month.</p>'}</div>
        ${inactive.length ? `<h3 class="day-head"><span>Not due this month</span></h3>
          <div class="card rows dim">${inactive.map((f) => {
            const c = cat(f.cat);
            const why = f.end && month > f.end ? `Ended ${monthName(f.end, { month: 'short', year: 'numeric' })}`
              : f.start && month < f.start ? `Starts ${monthName(f.start, { month: 'short', year: 'numeric' })}`
              : `Yearly, every ${monthName(`2000-${pad(f.month)}`, { month: 'long' })}`;
            return `<button class="row" data-fixed="${f.id}"><span class="ic">${esc(c.emoji)}</span>
              <span class="main"><span class="title">${esc(f.name)}</span><span class="sub">${esc(why)}</span></span>
              <span class="amt">${esc(money(f.amount))}</span></button>`;
          }).join('')}</div>` : ''}
        <p class="foot-note">Regular monthly commitments: <b>${esc(money(monthlyTotal))}</b> a month · ${esc(money(monthlyTotal * 12))} a year.</p>`
      : `<div class="card"><p class="empty-text">Add the payments you make regularly: rent, loans, insurance, phone bill, subscriptions, money for parents…<br><br>They'll appear every month with a <b>Pay</b> button, so you always know what's paid and what's still coming.</p>
          <button class="btn primary" data-add-fixed>＋ Add your first commitment</button></div>`}`;
  }

  function renderSettings() {
    const names = (() => { try { return new Intl.DisplayNames(undefined, { type: 'currency' }); } catch { return null; } })();
    const curList = CURRENCIES.includes(db.currency) ? CURRENCIES : [db.currency, ...CURRENCIES];
    view.innerHTML = `
      <section class="card">
        <header class="card-head"><h2>Currency</h2></header>
        <div class="fields"><label class="field"><span>Currency</span><select id="setCurrency">
          ${curList.map((c) => `<option value="${c}" ${c === db.currency ? 'selected' : ''}>${c}${names ? ' · ' + esc(names.of(c)) : ''}</option>`).join('')}
        </select></label></div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Categories</h2><button class="link" id="addCat">＋ Add</button></header>
        <p class="group-lbl">Expenses</p>
        <div class="chips">${catsOf('expense').map((c) => `<button class="chip" data-cat="${c.id}">${esc(c.emoji)} ${esc(c.name)}</button>`).join('')}</div>
        <p class="group-lbl">Income</p>
        <div class="chips">${catsOf('income').map((c) => `<button class="chip" data-cat="${c.id}">${esc(c.emoji)} ${esc(c.name)}</button>`).join('')}</div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Excel &amp; backup</h2></header>
        <div class="menu">
          <button id="importCsv"><b>📥 Import from Excel</b><span>In Excel, use File → Save As → CSV, then pick that file here. Needs a Date and an Amount column; Description and Category columns are used if present.</span></button>
          <button id="exportCsv"><b>📤 Export to Excel</b><span>Downloads all your spending and income as a CSV file that opens in Excel.</span></button>
          <button id="backup"><b>💾 Back up everything</b><span>Saves all data (including commitments and categories) to a file. Keep it somewhere safe.</span></button>
          <button id="restore"><b>♻️ Restore from backup</b><span>Replaces what's in the app with a backup file.</span></button>
          <button id="eraseAll" class="danger"><b>🗑️ Erase all data</b><span>Deletes everything stored in this app on this phone.</span></button>
        </div>
      </section>
      <p class="foot-note center">Your data is stored only on this phone. It isn't uploaded anywhere.<br>Back it up now and then so you don't lose it.</p>
      ${isIOS && !isStandalone() ? '<p class="foot-note center">To install: tap <b>Share</b> then <b>Add to Home Screen</b>.</p>' : ''}`;

    $('setCurrency').addEventListener('change', (e) => { db.currency = e.target.value; save(); setupFormat(); showToast(`Currency set to ${db.currency}`); });
    $('addCat').addEventListener('click', () => openCat(null));
    $('importCsv').addEventListener('click', () => $('fileCsv').click());
    $('exportCsv').addEventListener('click', exportCsv);
    $('backup').addEventListener('click', backup);
    $('restore').addEventListener('click', () => $('fileJson').click());
    $('eraseAll').addEventListener('click', () => {
      if (!confirm('Erase ALL data in this app? This cannot be undone (unless you have a backup).')) return;
      db = fresh(); save(); setupFormat(); render(); showToast('All data erased');
    });
  }

  // ---------- global clicks ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-tx],[data-fixed],[data-pay],[data-go],[data-month],[data-add-fixed],[data-cat]');
    if (!el || el.closest('.sheet')) return;
    if (el.dataset.pay) return togglePaid(el.dataset.pay);
    if (el.dataset.tx) return openTx(el.dataset.tx);
    if (el.dataset.fixed) return openFixed(el.dataset.fixed);
    if (el.dataset.go) return setTab(el.dataset.go);
    if (el.dataset.month) { month = el.dataset.month; return render(); }
    if ('addFixed' in el.dataset) return openFixed(null);
    if (el.dataset.cat) return openCat(el.dataset.cat);
  });
  function setTab(t) { tab = t; search = ''; render(); window.scrollTo(0, 0); }
  document.querySelectorAll('.tabbar button[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('prevMonth').addEventListener('click', () => { month = addMonths(month, -1); render(); });
  $('nextMonth').addEventListener('click', () => { month = addMonths(month, 1); render(); });
  $('monthLabel').addEventListener('click', () => { month = thisMonth(); render(); });
  $('fab').addEventListener('click', () => (tab === 'fixed' ? openFixed(null) : openTx(null)));

  // ---------- toast ----------
  let undoFn = null, toastTimer = null;
  function showToast(msg, undo) {
    undoFn = undo || null;
    $('toastText').textContent = msg;
    $('toastUndo').hidden = !undo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; undoFn = null; }, 4500);
  }
  $('toastUndo').addEventListener('click', () => { const u = undoFn; $('toast').hidden = true; undoFn = null; if (u) { u(); save(); render(); } });
  const snapshot = () => JSON.stringify(db);
  const restoreSnap = (s) => () => { db = JSON.parse(s); setupFormat(); };

  // ---------- sheets ----------
  const sheets = ['txSheet', 'fixedSheet', 'paySheet', 'catSheet'].map($);
  function openSheet(el) { el.hidden = false; document.body.classList.add('sheet-open'); }
  function closeSheet(el) {
    el.hidden = true;
    if (sheets.every((s) => s.hidden)) document.body.classList.remove('sheet-open');
  }
  sheets.forEach((s) => {
    s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) closeSheet(s); });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') sheets.filter((s) => !s.hidden).forEach(closeSheet); });
  document.querySelectorAll('.clear-field').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); $(b.dataset.clear).value = ''; }));

  // Transaction sheet
  let txEditing = null, txType = 'expense', txCat = null;
  function defaultDateFor(mk) { return mk === thisMonth() ? todayISO() : `${mk}-01`; }
  function drawTxCats() {
    const list = catsOf(txType);
    if (!list.some((c) => c.id === txCat)) txCat = list[0] && list[0].id;
    $('txCats').innerHTML = list.map((c) => `<button type="button" role="radio" aria-checked="${c.id === txCat}" data-pick="${c.id}">
      <span>${esc(c.emoji)}</span><small>${esc(c.name)}</small></button>`).join('');
    document.querySelectorAll('#txSheet .segmented button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.type === txType)));
  }
  function openTx(id) {
    const t = id && db.tx.find((x) => x.id === id);
    txEditing = t ? t.id : null;
    txType = t ? t.type : 'expense';
    txCat = t ? t.cat : null;
    $('txTitle').textContent = t ? 'Edit' : 'Add';
    $('txCur').textContent = currencySymbol();
    $('txAmount').value = t ? centsToInput(t.amount) : '';
    $('txNote').value = t ? t.note : '';
    $('txDate').value = t ? t.date : defaultDateFor(month);
    $('txDelete').hidden = !t;
    const f = t && t.fid && db.fixed.find((x) => x.id === t.fid);
    $('txLinked').hidden = !f;
    if (f) $('txLinked').textContent = `Payment for “${f.name}” (${monthName(t.forMonth)}). Deleting it marks that month as not paid.`;
    drawTxCats();
    openSheet($('txSheet'));
    if (!t) setTimeout(() => $('txAmount').focus(), 60);
  }
  document.querySelectorAll('#txSheet .segmented button').forEach((b) => b.addEventListener('click', () => { txType = b.dataset.type; drawTxCats(); }));
  $('txCats').addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) { txCat = b.dataset.pick; drawTxCats(); } });
  $('txForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Math.abs(parseAmount($('txAmount').value));
    if (!amount) { $('txAmount').focus(); $('txAmount').classList.add('shake'); setTimeout(() => $('txAmount').classList.remove('shake'), 400); return; }
    const data = { type: txType, amount, cat: txCat, note: $('txNote').value.trim(), date: $('txDate').value || todayISO() };
    if (txEditing) Object.assign(db.tx.find((x) => x.id === txEditing), data);
    else db.tx.push({ id: uid(), created: Date.now(), ...data });
    save();
    if (!data.date.startsWith(month)) month = data.date.slice(0, 7);
    closeSheet($('txSheet')); render();
    showToast(txEditing ? 'Saved' : `${txType === 'income' ? 'Income' : 'Expense'} added`);
  });
  $('txDelete').addEventListener('click', () => {
    const snap = snapshot();
    db.tx = db.tx.filter((x) => x.id !== txEditing);
    save(); closeSheet($('txSheet')); render();
    showToast('Deleted', restoreSnap(snap));
  });

  // Commitment sheet
  let fxEditing = null;
  (() => {
    $('fxDay').innerHTML = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${ordinal(i + 1)} of the month</option>`).join('');
    $('fxMonth').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${esc(monthName(`2000-${pad(i + 1)}`, { month: 'long' }))}</option>`).join('');
    $('fixedSuggest').innerHTML = FIXED_SUGGESTIONS.map(([e, n, c]) => `<button type="button" data-sname="${esc(n)}" data-scat="${c}">${e} ${esc(n)}</button>`).join('');
  })();
  $('fxFreq').addEventListener('change', () => { $('fxMonthRow').hidden = $('fxFreq').value !== 'yearly'; });
  $('fixedSuggest').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $('fxName').value = b.dataset.sname;
    if (db.cats.some((c) => c.id === b.dataset.scat)) $('fxCat').value = b.dataset.scat;
    $('fxVariable').checked = /Electricity|Water|Credit card/.test(b.dataset.sname);
    $('fxAmount').focus();
  });
  function openFixed(id) {
    const f = id && db.fixed.find((x) => x.id === id);
    fxEditing = f ? f.id : null;
    $('fixedTitle').textContent = f ? 'Edit commitment' : 'New commitment';
    $('fixedSuggest').hidden = !!f;
    $('fxCat').innerHTML = catsOf('expense').map((c) => `<option value="${c.id}">${esc(c.emoji)} ${esc(c.name)}</option>`).join('');
    $('fxName').value = f ? f.name : '';
    $('fxAmount').value = f ? centsToInput(f.amount) : '';
    $('fxCat').value = f ? f.cat : (db.cats.find((c) => c.id === 'bills') ? 'bills' : catsOf('expense')[0].id);
    $('fxFreq').value = f ? f.freq : 'monthly';
    $('fxMonth').value = String(f ? f.month || 1 : Number(month.slice(5)));
    $('fxMonthRow').hidden = $('fxFreq').value !== 'yearly';
    $('fxDay').value = String(f ? f.day : 1);
    $('fxStart').value = f ? f.start : month;
    $('fxEnd').value = f ? f.end : '';
    $('fxVariable').checked = f ? !!f.variable : false;
    $('fxDelete').hidden = !f;
    openSheet($('fixedSheet'));
  }
  $('fixedForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Math.abs(parseAmount($('fxAmount').value));
    if (!amount) { $('fxAmount').focus(); return; }
    let start = $('fxStart').value || month, end = $('fxEnd').value || '';
    if (end && end < start) end = start;
    const data = {
      name: $('fxName').value.trim() || 'Commitment', amount, cat: $('fxCat').value,
      freq: $('fxFreq').value, month: Number($('fxMonth').value), day: Number($('fxDay').value),
      start, end, variable: $('fxVariable').checked,
    };
    if (fxEditing) Object.assign(db.fixed.find((x) => x.id === fxEditing), data);
    else db.fixed.push({ id: uid(), created: Date.now(), ...data });
    save(); closeSheet($('fixedSheet')); render();
    showToast(fxEditing ? 'Saved' : `“${data.name}” added`);
  });
  $('fxDelete').addEventListener('click', () => {
    const f = db.fixed.find((x) => x.id === fxEditing);
    if (!f) return;
    const snap = snapshot();
    // Past payments stay in your spending history; they just stop being linked.
    db.tx.forEach((t) => { if (t.fid === f.id) { delete t.fid; delete t.forMonth; } });
    db.fixed = db.fixed.filter((x) => x.id !== f.id);
    save(); closeSheet($('fixedSheet')); render();
    showToast(`“${f.name}” deleted`, restoreSnap(snap));
  });

  // Paying commitments
  let payingId = null;
  // Paying this month's bill: today. Catching up on another month: that month's due date.
  function paidDateDefault(f) { return month === thisMonth() ? todayISO() : dueDate(f, month); }
  function recordPayment(f, amount, date) {
    db.tx.push({ id: uid(), created: Date.now(), type: 'expense', amount, cat: f.cat, note: f.name, date, fid: f.id, forMonth: month });
  }
  function togglePaid(id) {
    const f = db.fixed.find((x) => x.id === id);
    if (!f) return;
    const pay = paymentFor(f, month);
    const snap = snapshot();
    if (pay) {
      db.tx = db.tx.filter((t) => t !== pay);
      save(); render();
      return showToast(`“${f.name}” marked as not paid`, restoreSnap(snap));
    }
    if (f.variable) {
      payingId = id;
      $('payTitle').textContent = `Pay ${f.name}`;
      $('payInfo').textContent = `For ${monthName(month)}. Enter the amount on this month's bill.`;
      $('payCur').textContent = currencySymbol();
      $('payAmount').value = centsToInput(f.amount);
      $('payDate').value = paidDateDefault(f);
      openSheet($('paySheet'));
      setTimeout(() => { $('payAmount').focus(); $('payAmount').select(); }, 60);
      return;
    }
    recordPayment(f, f.amount, paidDateDefault(f));
    save(); render();
    if (navigator.vibrate) navigator.vibrate(10);
    showToast(`“${f.name}” paid · ${money(f.amount)}`, restoreSnap(snap));
  }
  $('payForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = db.fixed.find((x) => x.id === payingId);
    const amount = Math.abs(parseAmount($('payAmount').value));
    if (!f || !amount) { $('payAmount').focus(); return; }
    const snap = snapshot();
    recordPayment(f, amount, $('payDate').value || todayISO());
    save(); closeSheet($('paySheet')); render();
    showToast(`“${f.name}” paid · ${money(amount)}`, restoreSnap(snap));
  });

  // Category sheet
  let catEditing = null;
  function openCat(id) {
    const c = id && db.cats.find((x) => x.id === id);
    catEditing = c ? c.id : null;
    $('catTitle').textContent = c ? 'Edit category' : 'New category';
    $('catEmoji').value = c ? c.emoji : '';
    $('catName').value = c ? c.name : '';
    $('catType').value = c ? c.type : 'expense';
    $('catType').disabled = !!c;
    $('catDelete').hidden = !c || catsOf(c.type).length < 2;
    openSheet($('catSheet'));
  }
  $('catForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('catName').value.trim();
    if (!name) return;
    const emoji = $('catEmoji').value.trim() || '🏷️';
    if (catEditing) Object.assign(db.cats.find((x) => x.id === catEditing), { name, emoji });
    else db.cats.push({ id: uid(), name, emoji, type: $('catType').value });
    save(); closeSheet($('catSheet')); render();
  });
  $('catDelete').addEventListener('click', () => {
    const c = db.cats.find((x) => x.id === catEditing);
    if (!c) return;
    const fallback = catsOf(c.type).find((x) => x.id !== c.id && /other/i.test(x.name)) || catsOf(c.type).find((x) => x.id !== c.id);
    const used = db.tx.filter((t) => t.cat === c.id).length + db.fixed.filter((f) => f.cat === c.id).length;
    if (used && !confirm(`${used} item${used === 1 ? '' : 's'} use “${c.name}”. Move them to “${fallback.name}” and delete the category?`)) return;
    const snap = snapshot();
    db.tx.forEach((t) => { if (t.cat === c.id) t.cat = fallback.id; });
    db.fixed.forEach((f) => { if (f.cat === c.id) f.cat = fallback.id; });
    db.cats = db.cats.filter((x) => x.id !== c.id);
    save(); closeSheet($('catSheet')); render();
    showToast(`“${c.name}” deleted`, restoreSnap(snap));
  });

  // ---------- Excel (CSV) import / export ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const csvCell = (v) => { const s = String(v ?? ''); return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  function exportCsv() {
    const rows = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Currency', 'Commitment']];
    db.tx.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => {
      const f = t.fid && db.fixed.find((x) => x.id === t.fid);
      rows.push([t.date, t.type === 'income' ? 'Income' : 'Expense', cat(t.cat).name, t.note, (t.amount / 100).toFixed(2), db.currency, f ? f.name : '']);
    });
    download(`wallet-${todayISO()}.csv`, '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    showToast(`Exported ${db.tx.length} entries`);
  }
  function backup() {
    download(`wallet-backup-${todayISO()}.json`, JSON.stringify(db, null, 1), 'application/json');
    showToast('Backup saved to your downloads');
  }

  function parseCsv(text) {
    text = text.replace(/^\ufeff/, '');
    const first = text.split(/\r?\n/, 1)[0];
    const count = (ch) => first.split(ch).length - 1;
    const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  function parseDateLoose(s) {
    s = String(s || '').trim();
    let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return mkISO(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s))) {
      let [d, mo, y] = [+m[1], +m[2], +m[3]];
      if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) [d, mo] = [mo, d]; // month-first file
      return mkISO(y, mo, d);
    }
    if (/^\d{5}(\.\d+)?$/.test(s)) { // Excel serial date
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 86400000);
      return mkISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const t = Date.parse(s);
    if (!isNaN(t)) { const d = new Date(t); return mkISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
    return null;
  }
  function mkISO(y, m, d) {
    if (!(y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function importCsv(text) {
    const rows = parseCsv(text);
    if (rows.length < 2) return showToast('That file looks empty.');
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const find = (re) => head.findIndex((h) => re.test(h));
    const iDate = find(/date|tarikh|dato|day|tanggal/);
    const iAmt = find(/amount|amaun|jumlah|total|price|harga|cost|value|beløb|sum|rm\b|nilai|spent|belanja/);
    const iNote = find(/desc|note|item|detail|keterangan|perkara|name|title|memo|tekst|butiran|remark/);
    const iCat = find(/categ|kategori|kategorie|group/);
    const iType = find(/^type$|^jenis$|in\s*\/\s*out|income\s*\/\s*expense/);
    if (iDate < 0 || iAmt < 0) {
      return alert('Couldn\'t find the columns.\n\nThe first row of the file must be headings, with at least a "Date" column and an "Amount" column. "Description" and "Category" columns are used too if you have them.');
    }
    const added = [], newCats = []; let skipped = 0;
    // If the file mixes negative and positive amounts (like a bank statement),
    // negative = spending and positive = income. Otherwise everything is spending.
    const signed = iType < 0 && rows.slice(1).some((r) => parseAmount(r[iAmt]) < 0) && rows.slice(1).some((r) => parseAmount(r[iAmt]) > 0);
    rows.slice(1).forEach((r) => {
      const date = parseDateLoose(r[iDate]);
      let amount = parseAmount(r[iAmt]);
      if (!date || !amount) { skipped++; return; }
      const typeCell = iType >= 0 ? String(r[iType] || '').toLowerCase() : '';
      const type = /income|masuk|pendapatan|gaji|^in$|indtægt/.test(typeCell) || (signed && amount > 0) ? 'income' : 'expense';
      amount = Math.abs(amount);
      let catId = type === 'income' ? 'other-income' : 'other';
      const catName = iCat >= 0 ? String(r[iCat] || '').trim() : '';
      if (catName) {
        const clean = catName.replace(/^\p{Extended_Pictographic}\s*/u, '').toLowerCase();
        let c = db.cats.find((x) => x.type === type && x.name.toLowerCase() === clean) || newCats.find((x) => x.type === type && x.name.toLowerCase() === clean);
        if (!c) { c = { id: uid(), name: catName.slice(0, 24), emoji: '🏷️', type }; newCats.push(c); }
        catId = c.id;
      }
      if (!db.cats.some((c) => c.id === catId) && !newCats.some((c) => c.id === catId)) catId = catsOf(type)[0].id;
      added.push({ id: uid(), created: Date.now(), type, amount, cat: catId, note: iNote >= 0 ? String(r[iNote] || '').trim().slice(0, 80) : '', date });
    });
    if (!added.length) return alert(`No rows could be imported (${skipped} skipped). Check that the Date and Amount columns have values.`);
    const msg = `Import ${added.length} entries${skipped ? ` (${skipped} rows skipped)` : ''}${newCats.length ? ` and ${newCats.length} new categor${newCats.length === 1 ? 'y' : 'ies'}` : ''}?`;
    if (!confirm(msg)) return;
    const snap = snapshot();
    db.cats.push(...newCats);
    db.tx.push(...added);
    save();
    month = added.map((t) => t.date).sort().pop().slice(0, 7);
    setTab('tx');
    showToast(`Imported ${added.length} entries`, restoreSnap(snap));
  }
  $('fileCsv').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) return alert('That\'s an Excel file. In Excel, choose File → Save As → "CSV (Comma delimited)", then import the .csv file.');
    importCsv(await file.text());
  });
  $('fileJson').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (!Array.isArray(d.tx) || !Array.isArray(d.fixed) || !Array.isArray(d.cats)) throw new Error('bad');
      if (!confirm(`Replace everything in the app with this backup (${d.tx.length} entries, ${d.fixed.length} commitments)?`)) return;
      const snap = snapshot();
      db = d; save(); setupFormat(); render();
      showToast('Backup restored', restoreSnap(snap));
    } catch { alert('That file is not a Wallet backup.'); }
  });

  // ---------- misc ----------
  window.addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); setupFormat(); render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.classList.contains('sheet-open') === false) render(); });

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));

  render();
})();
