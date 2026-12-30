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
  const DEFAULT_ACCOUNTS = [
    ['main', 'Main account', '🏦'], ['personal', 'Personal account', '👛'], ['work', 'Working expenses', '💼'],
  ].map(([id, name, emoji]) => ({ id, name, emoji, opening: null }));
  // Older data has no accounts: everything belongs to the main account.
  function withAccounts(d) {
    if (!Array.isArray(d.accounts) || !d.accounts.length) d.accounts = DEFAULT_ACCOUNTS.map((a) => ({ ...a }));
    return d;
  }
  function fresh() {
    return withAccounts({ v: 1, currency: guessCurrency(), cats: DEFAULT_CATS.map((c) => ({ ...c })), tx: [], fixed: [] });
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.tx) && Array.isArray(d.fixed) && Array.isArray(d.cats)) return withAccounts(d);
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
  // A "month" in this app is a period that starts on db.startDay (1 = calendar month,
  // 26 = from the 26th to the 25th of the next month, e.g. payday to payday).
  // Periods are keyed by the YYYY-MM in which they start.
  const startDay = () => Math.min(28, Math.max(1, Number(db.startDay) || 1));
  const periodOf = (iso) => {
    const mk = iso.slice(0, 7);
    return Number(iso.slice(8, 10)) >= startDay() ? mk : addMonths(mk, -1);
  };
  const thisMonth = () => periodOf(todayISO());
  const periodStart = (mk) => `${mk}-${pad(startDay())}`;
  function periodEnd(mk) {
    const next = addMonths(mk, 1);
    if (startDay() === 1) return `${mk}-${pad(daysIn(mk))}`;
    return `${next}-${pad(startDay() - 1)}`;
  }
  const inPeriod = (iso, mk) => iso >= periodStart(mk) && iso <= periodEnd(mk);
  const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
  function addMonths(mk, n) {
    const [y, m] = mk.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }
  const monthDiff = (a, b) => { const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); };
  const monthName = (mk, opts = { month: 'long', year: 'numeric' }) => parseISO(mk + '-01').toLocaleDateString(undefined, opts);
  // How a period is shown: "December 2026", or "26 Dec – 25 Jan" when months start on payday.
  function periodName(mk, short) {
    if (startDay() === 1) return short ? monthName(mk, { month: 'short' }) : monthName(mk);
    const a = parseISO(periodStart(mk)), b = parseISO(periodEnd(mk));
    if (short) return a.toLocaleDateString(undefined, { month: 'short' });
    const f = (d, y) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) });
    return `${f(a)} – ${f(b, true)}`;
  }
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
  const mainAcc = () => db.accounts[0].id;
  const accOf = (t) => (t.acc && db.accounts.some((a) => a.id === t.acc) ? t.acc : mainAcc());
  const acc = (id) => db.accounts.find((a) => a.id === id) || db.accounts[0];
  // Money movement of all entries per account (without the starting balance).
  function accountFlows() {
    const b = {};
    db.accounts.forEach((a) => { b[a.id] = 0; });
    db.tx.forEach((t) => {
      const a = accOf(t);
      if (t.type === 'income') b[a] += t.amount;
      else if (t.type === 'expense') b[a] -= t.amount;
      else if (t.type === 'transfer') { b[a] -= t.amount; if (t.to in b) b[t.to] += t.amount; }
    });
    return b;
  }
  function balances() {
    const f = accountFlows();
    db.accounts.forEach((a) => { f[a.id] += a.opening || 0; });
    return f;
  }
  const accOptions = (sel) => db.accounts.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.emoji)} ${esc(a.name)}</option>`).join('');

  // ---------- commitments ----------
  function isActive(f, mk) {
    if (f.start && mk < f.start) return false;
    if (f.end && mk > f.end) return false;
    if (f.loan) { const st = loanState(f); if (st.paidOff && mk > st.paidOff) return false; }
    return f.freq === 'yearly' ? Number(mk.slice(5)) === f.month : true;
  }
  function dueDate(f, mk) {
    const cm = f.day >= startDay() ? mk : addMonths(mk, 1);
    return `${cm}-${pad(Math.min(f.day, daysIn(cm)))}`;
  }
  const paymentFor = (f, mk) => db.tx.find((t) => t.fid === f.id && t.forMonth === mk);

  // ---------- loans ----------
  // A commitment can be a loan: f.loan = { balance, before, rate (% a year), original }.
  // `balance` is what was owed when it was typed in; `before` lists the payments that
  // already existed then. Every other payment lowers it (after a month's interest, if a rate is set).
  function loanState(f) {
    const L = f.loan, r = (Number(L.rate) || 0) / 1200;
    let bal = L.balance || 0, paidOff = null;
    const before = new Set(L.before || []);
    db.tx.filter((t) => t.fid === f.id && !before.has(t.id) && !(L.setAt && !L.before && t.created <= L.setAt))
      .sort((a, b) => (a.forMonth || '').localeCompare(b.forMonth || '') || a.created - b.created)
      .forEach((t) => {
        if (bal <= 0) return;
        bal = Math.round(bal * (1 + r)) - t.amount;
        if (bal <= 0) paidOff = t.forMonth || periodOf(t.date);
      });
    bal = Math.max(0, bal);
    const now = thisMonth();
    const pay = fixedAmount(f, now);
    let n = null; // payments left
    if (bal === 0) n = 0;
    else if (pay > 0) {
      if (!r) n = Math.ceil(bal / pay);
      else if (bal * r < pay) n = Math.ceil(-Math.log(1 - (r * bal) / pay) / Math.log(1 + r));
      else n = Infinity;
    }
    const first = paymentFor(f, now) ? addMonths(now, 1) : now;
    const lastMk = n > 0 && isFinite(n) ? addMonths(first, n - 1) : null;
    const interestLeft = lastMk && r ? Math.max(0, n * pay - bal) : 0;
    const original = L.original || 0;
    return { bal, n, lastMk, paidOff, interestLeft, original, pct: original ? Math.min(1, Math.max(0, 1 - bal / original)) : null, rate: Number(L.rate) || 0 };
  }
  const loans = () => db.fixed.filter((f) => f.loan);
  // What a commitment asks for in a month: a loan's last instalment is only what's left.
  function dueAmount(f, mk) {
    const amt = fixedAmount(f, mk);
    if (!f.loan) return amt;
    const st = loanState(f);
    const owed = Math.round(st.bal * (1 + st.rate / 1200));
    return st.bal > 0 && owed < amt ? owed : amt;
  }
  function durationText(n) {
    const y = Math.floor(n / 12), m = n % 12;
    return [y ? `${y} yr${y > 1 ? 's' : ''}` : '', m ? `${m} mo` : ''].filter(Boolean).join(' ');
  }
  function loanLine(f, st) {
    if (st.n === 0) return 'Paid off 🎉';
    if (st.n === null) return 'Set the monthly payment to see when it ends';
    if (!isFinite(st.n)) return 'Payment is too low to cover the interest';
    const last = parseISO(dueDate(f, st.lastMk)).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    return `${st.n} payment${st.n > 1 ? 's' : ''} left · last ${last} (${durationText(st.n)})`;
  }

  // Amounts can change over time (e.g. a loan instalment after an OPR change).
  // `changes` holds { from: month, amount } entries; the latest one on or before a month applies.
  function amountAt(base, changes, mk) {
    let a = base || 0;
    (changes || []).slice().sort((x, y) => x.from.localeCompare(y.from)).forEach((c) => { if (c.from <= mk) a = c.amount; });
    return a;
  }
  const fixedAmount = (f, mk) => amountAt(f.amount, f.changes, mk);
  const budgetAmount = (c, mk) => amountAt(c.budget, c.budgetChanges, mk);
  // Set a new amount from month `from` onward ('all' = correct every month).
  function setAmountFrom(obj, baseKey, changesKey, amount, from, firstMk) {
    let ch = (obj[changesKey] || []).filter((c) => c.from !== from);
    if (from === 'all' || (firstMk && from <= firstMk)) {
      obj[baseKey] = amount;
      ch = from === 'all' ? [] : ch.filter((c) => c.from > from);
    } else {
      ch.push({ from, amount });
    }
    obj[changesKey] = ch.sort((a, b) => a.from.localeCompare(b.from));
  }
  const periodShort = (mk) => (startDay() === 1 ? monthName(mk, { month: 'short', year: 'numeric' })
    : parseISO(periodStart(mk)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
  function fromOptions() {
    const opts = [];
    for (let i = -3; i <= 12; i++) {
      const mk = addMonths(month, i);
      opts.push(`<option value="${mk}" ${i === 0 ? 'selected' : ''}>${esc(periodShort(mk))}${mk === thisMonth() ? ' (this month)' : ''}</option>`);
    }
    opts.push('<option value="all">All months (fix a mistake)</option>');
    return opts.join('');
  }
  function historyHtml(base, firstMk, changes, kind) {
    if (!changes || !changes.length) return '';
    return `<p class="group-lbl">Amount history</p>` +
      `<div class="hist-row"><span>${firstMk ? `From ${esc(periodShort(firstMk))}` : 'At first'}</span><b>${esc(money(base))}</b><i></i></div>` +
      changes.map((c) => `<div class="hist-row"><span>From ${esc(periodShort(c.from))}</span><b>${esc(money(c.amount))}</b>` +
        `<button type="button" data-unchange="${kind}:${c.from}" aria-label="Remove this change">✕</button></div>`).join('');
  }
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
    const total = list.reduce((n, x) => n + (x.s.pay ? x.s.pay.amount : dueAmount(x.f, mk)), 0);
    const paid = list.filter((x) => x.s.pay).reduce((n, x) => n + x.s.pay.amount, 0);
    const planned = list.reduce((n, x) => n + (x.s.pay ? fixedAmount(x.f, mk) : dueAmount(x.f, mk)), 0);
    return { list, total, paid, unpaid: total - paid, planned, paidCount: list.filter((x) => x.s.pay).length };
  }

  // ---------- budgets ----------
  // A budget is a monthly limit on an expense category (e.g. Groceries RM 1,000).
  const budgetCats = (mk) => catsOf('expense').filter((c) => budgetAmount(c, mk) > 0);
  function monthBudgets(tx, mk) {
    const spentBy = {};
    tx.filter((t) => t.type === 'expense').forEach((t) => { spentBy[t.cat] = (spentBy[t.cat] || 0) + t.amount; });
    const list = budgetCats(mk).map((c) => ({ c, budget: budgetAmount(c, mk), spent: spentBy[c.id] || 0 }));
    const total = list.reduce((n, x) => n + x.budget, 0);
    const spent = list.reduce((n, x) => n + x.spent, 0);
    const left = list.reduce((n, x) => n + Math.max(0, x.budget - x.spent), 0);
    return { list, total, spent, left };
  }
  // Income recorded this month, or else the expected monthly income from Settings.
  function incomeFor(t) {
    if (t.income > 0) return { amount: t.income, expected: false };
    if (db.salary > 0) return { amount: db.salary, expected: true };
    return null;
  }

  // ---------- month numbers ----------
  function monthTotals(mk) {
    const tx = db.tx.filter((t) => inPeriod(t.date, mk));
    const income = tx.filter((t) => t.type === 'income').reduce((n, t) => n + t.amount, 0);
    const spent = tx.filter((t) => t.type === 'expense').reduce((n, t) => n + t.amount, 0);
    const fixedSpent = tx.filter((t) => t.type === 'expense' && t.fid).reduce((n, t) => n + t.amount, 0);
    return { tx, income, spent, fixedSpent };
  }

  // ---------- UI state ----------
  let tab = 'home';
  let month = thisMonth();
  let search = '';
  let accFilter = '';

  const view = $('view');
  const TITLES = { home: 'Wallet', tx: 'Spending', fixed: 'Monthly plan', settings: 'Settings' };

  function render() {
    if (locked) { view.innerHTML = ''; return; }
    $('pageTitle').textContent = TITLES[tab];
    document.querySelectorAll('.tabbar button[data-tab]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.tab === tab));
    $('monthSwitch').hidden = tab === 'settings';
    $('monthLabel').textContent = periodName(month);
    $('monthLabel').classList.toggle('not-now', month !== thisMonth());
    $('fab').setAttribute('aria-label', tab === 'fixed' ? 'Add commitment' : 'Add expense or income');
    ({ home: renderHome, tx: renderTx, fixed: renderFixed, settings: renderSettings })[tab]();
  }

  // `view` is the account filter on the Spending page ('' = all accounts).
  const txRow = (t, view) => {
    view = typeof view === 'string' ? view : '';
    if (t.type === 'transfer') {
      const a = acc(accOf(t)), b = acc(t.to);
      const sign = view === a.id ? '−' : view === b.id ? '+' : '';
      return `<button class="row tx-row" data-tx="${t.id}">
        <span class="ic">⇄</span>
        <span class="main"><span class="title">${esc(t.note || 'Transfer')}</span>
          <span class="sub">${view === a.id ? `To ${esc(b.emoji)} ${esc(b.name)}` : view === b.id ? `From ${esc(a.emoji)} ${esc(a.name)}`
            : `${esc(a.name)} → ${esc(b.name)}`}</span></span>
        <span class="amt transfer">${sign}${esc(money(t.amount))}</span>
      </button>`;
    }
    const c = cat(t.cat);
    const title = t.note || c.name;
    const sign = t.type === 'income' ? '+' : '−';
    const a = accOf(t);
    const bits = [];
    if (t.note) bits.push(esc(c.name));
    if (!view && a !== mainAcc()) bits.push(`${esc(acc(a).emoji)} ${esc(acc(a).name)}`);
    if (t.fid) bits.push('<span class="badge">Fixed</span>');
    return `<button class="row tx-row" data-tx="${t.id}">
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main"><span class="title">${esc(title)}</span>
        <span class="sub">${bits.join(' · ')}</span></span>
      <span class="amt ${t.type}">${sign}${esc(money(t.amount))}</span>
    </button>`;
  };

  function fixedRow({ f, s }, compact) {
    const c = cat(f.cat);
    const shown = s.pay ? s.pay.amount : dueAmount(f, month);
    let sub = s.label;
    if (!compact) {
      const when = f.freq === 'yearly' ? `Yearly, ${monthName(`2000-${pad(f.month)}`, { month: 'short' })} ${f.day}` : `Monthly on the ${ordinal(f.day)}`;
      const left = remainingPayments(f, month);
      sub = `${when}${f.end ? ` · ${left} left, ends ${monthName(f.end, { month: 'short', year: 'numeric' })}` : ''}`;
      if (f.acc && f.acc !== mainAcc() && db.accounts.some((a) => a.id === f.acc)) sub += ` · from ${acc(f.acc).name}`;
      if (f.loan) { const st = loanState(f); sub += st.n === 0 ? ' · loan paid off 🎉' : ` · ${money(st.bal)} left to pay`; }
    }
    return `<div class="row fixed-row ${s.key}">
      <button class="row-hit" data-fixed="${f.id}" aria-label="Edit ${esc(f.name)}"></button>
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main"><span class="title">${esc(f.name)}</span>
        ${compact ? `<span class="sub wrap status">${esc(s.label)}</span>`
          : `<span class="sub wrap">${esc(sub)}</span><span><span class="pill ${s.key}">${esc(s.key === 'paid' ? `Paid ${shortDate(s.pay.date)}` : s.label)}</span></span>`}</span>
      <span class="right"><span class="amt">${f.variable && !s.pay ? (shown ? '≈ ' + esc(money(shown)) : 'Varies') : esc(money(shown))}</span>
      <button class="pay-btn ${s.key === 'paid' ? 'is-paid' : ''}" data-pay="${f.id}" aria-label="${s.key === 'paid' ? 'Mark as not paid' : 'Mark as paid'}">${s.key === 'paid' ? '✓ Paid' : 'Pay'}</button></span>
    </div>`;
  }

  function budgetRow({ c, budget, spent }) {
    const pct = budget ? spent / budget : 0;
    const state = pct > 1 ? 'over' : pct >= 0.85 ? 'near' : 'ok';
    const note = spent > budget ? `${money(spent - budget)} over budget` : `${money(budget - spent)} left`;
    return `<button class="row budget-row ${state}" data-budget="${c.id}">
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main">
        <span class="bar-top"><span class="title">${esc(c.name)}</span><b>${esc(money(spent))} <small>/ ${esc(money(budget))}</small></b></span>
        <span class="bar"><span style="width:${Math.min(100, pct * 100)}%"></span></span>
        <span class="sub">${esc(note)}</span>
      </span>
    </button>`;
  }

  function accountsCard(t) {
    const bal = balances();
    const spentBy = {};
    t.tx.filter((x) => x.type === 'expense').forEach((x) => { const a = accOf(x); spentBy[a] = (spentBy[a] || 0) + x.amount; });
    const anySet = db.accounts.some((a) => a.opening != null);
    const total = db.accounts.reduce((n, a) => n + (a.opening != null ? bal[a.id] : 0), 0);
    return `<section class="card">
      <header class="card-head"><h2>Accounts</h2><button class="link" data-transfer>⇄ Transfer</button></header>
      <div class="rows">${db.accounts.map((a) => `<button class="row" data-acc="${a.id}">
        <span class="ic">${esc(a.emoji)}</span>
        <span class="main"><span class="title">${esc(a.name)}</span>
          <span class="sub">${spentBy[a.id] ? `Spent ${esc(money(spentBy[a.id]))} ${month === thisMonth() ? 'this month' : 'that month'}` : 'No spending this month'}</span></span>
        ${a.opening != null ? `<span class="amt ${bal[a.id] < 0 ? 'neg' : ''}">${esc(money(bal[a.id]))}</span>` : '<span class="pill upcoming">Set balance</span>'}
      </button>`).join('')}</div>
      ${anySet ? `<div class="fx-summary acc-total"><div>Total balance</div><div><b>${esc(money(total))}</b></div></div>`
        : '<p class="foot-note tight">Tap an account to type in how much is in it now. After that the app keeps the balance up to date.</p>'}
    </section>`;
  }

  function loanRow(f) {
    const st = loanState(f), c = cat(f.cat);
    return `<button class="row budget-row loan-row ${st.n === 0 ? 'done' : 'ok'}" data-loan="${f.id}">
      <span class="ic">${esc(c.emoji)}</span>
      <span class="main">
        <span class="bar-top"><span class="title">${esc(f.name)}</span><b>${esc(money(st.bal))} <small>left</small></b></span>
        ${st.pct != null ? `<span class="bar"><span style="width:${st.pct * 100}%"></span></span>` : ''}
        <span class="sub">${esc(loanLine(f, st))}${st.pct != null && st.n !== 0 ? ` · ${Math.round(st.pct * 100)}% paid` : ''}</span>
      </span>
    </button>`;
  }
  function loansCard(seeAll) {
    const list = loans();
    if (!list.length) return '';
    const total = list.reduce((n, f) => n + loanState(f).bal, 0);
    return `<section class="card">
      <header class="card-head"><h2>Loans</h2>${seeAll ? '<button class="link" data-go="fixed">See all</button>' : ''}</header>
      <div class="fx-summary"><div>Total still owed</div><div><b>${esc(money(total))}</b></div></div>
      <div class="rows">${list.map(loanRow).join('')}</div>
    </section>`;
  }

  function renderHome() {
    const t = monthTotals(month);
    const fx = monthFixed(month);
    const bud = monthBudgets(t.tx, month);
    const inc = incomeFor(t);
    // Fixed commitments count in full for the month (paid or not, due yet or not);
    // everything else spent this month is "other spending".
    const fixedPaidHere = t.tx.filter((x) => x.type === 'expense' && x.fid && x.forMonth === month).reduce((n, x) => n + x.amount, 0);
    const otherSpent = t.spent - fixedPaidHere;
    const left = inc ? inc.amount - fx.total - otherSpent : 0;
    const hasIncome = !!inc;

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
          <div><span>${inc && inc.expected ? 'Income (expected)' : 'Income'}</span><b>${esc(money(inc ? inc.amount : 0))}</b></div>
          <div><span>Fixed commitments${fx.list.length ? `<small>${esc(money(fx.paid))} paid · ${esc(money(fx.unpaid))} to pay</small>` : ''}</span><b>−${esc(money(fx.total))}</b></div>
          <div><span>Other spending</span><b>−${esc(money(otherSpent))}</b></div>
          ${bud.list.length ? `<div><span>Budgets left to spend</span><b>${esc(money(bud.left))}</b></div>` : ''}
        </div>
        ${hasIncome ? (bud.list.length ? `<p class="hero-hint">Free money after budgets: <b>${esc(money(left - bud.left))}</b></p>` : '')
          : '<p class="hero-hint">Set your monthly salary in Settings (or add it as income) to see what\'s left after spending and commitments.</p>'}
      </section>

      ${accountsCard(t)}

      ${loansCard(true)}

      <section class="card">
        <header class="card-head"><h2>Fixed commitments</h2><button class="link" data-go="fixed">See all</button></header>
        ${fx.list.length ? `
          <div class="fx-summary">
            <div><b>${fx.paidCount}</b> of ${fx.list.length} paid</div>
            <div>${esc(money(fx.paid))} / ${esc(money(fx.total))}</div>
          </div>
          <div class="meter"><div style="width:${fx.total ? (fx.paid / fx.total) * 100 : 0}%"></div></div>
          <div class="rows">${fx.list.filter((x) => !x.s.pay).map((x) => fixedRow(x, true)).join('') ||
            `<p class="all-paid">All paid for this month 🎉</p>`}</div>`
        : `<p class="empty-text">Add the payments you make every month (rent, loans, insurance, phone…) once, and they'll show up here every month so you can tick them off.</p>
           <button class="btn secondary" data-add-fixed>＋ Add a commitment</button>`}
      </section>

      ${bud.list.length ? `<section class="card">
        <header class="card-head"><h2>Budgets</h2><button class="link" data-go="fixed">See all</button></header>
        <div class="fx-summary"><div>${esc(money(bud.spent))} of ${esc(money(bud.total))} spent</div><div>${esc(money(bud.left))} left</div></div>
        <div class="rows">${bud.list.slice().sort((a, b) => b.spent / b.budget - a.spent / a.budget).slice(0, 5).map(budgetRow).join('')}</div>
      </section>` : ''}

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
          <button class="trend-col ${x.mk === month ? 'sel' : ''}" data-month="${x.mk}" aria-label="${esc(periodName(x.mk))}: spent ${esc(money(x.spent))}">
            <span class="trend-val">${x.spent ? esc(moneyShort(x.spent)) : ''}</span>
            <span class="trend-bar" style="height:${(x.spent / maxTrend) * 100}%">
              <span class="seg-other" style="flex:${x.spent - x.fixedSpent}"></span><span class="seg-fixed" style="flex:${x.fixedSpent}"></span>
            </span>
            <span class="trend-lbl">${esc(periodName(x.mk, true))}</span>
          </button>`).join('')}
        </div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Recent</h2>${recent.length ? '<button class="link" data-go="tx">See all</button>' : ''}</header>
        ${recent.length ? `<div class="rows">${recent.map((x) => txRow(x)).join('')}</div>` : '<p class="empty-text">Nothing recorded this month yet.</p>'}
      </section>`;
  }

  function renderTx() {
    const t = monthTotals(month);
    if (accFilter && !db.accounts.some((a) => a.id === accFilter)) accFilter = '';
    const q = search.trim().toLowerCase();
    const inAcc = (x) => !accFilter || accOf(x) === accFilter || (x.type === 'transfer' && x.to === accFilter);
    const label = (x) => (x.type === 'transfer' ? `transfer ${acc(accOf(x)).name} ${acc(x.to).name}` : `${cat(x.cat).name} ${acc(accOf(x)).name}`);
    const shown = t.tx.filter(inAcc);
    const list = shown.filter((x) => !q || `${x.note} ${label(x)}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
    const spent = shown.filter((x) => x.type === 'expense').reduce((n, x) => n + x.amount, 0);
    const income = shown.filter((x) => x.type === 'income').reduce((n, x) => n + x.amount, 0);
    const groups = [];
    list.forEach((x) => {
      const g = groups[groups.length - 1];
      if (g && g.date === x.date) g.items.push(x); else groups.push({ date: x.date, items: [x] });
    });
    view.innerHTML = `
      <div class="chips acc-filter" role="group" aria-label="Account">
        <button class="chip" data-accfilter="" aria-pressed="${!accFilter}">All accounts</button>
        ${db.accounts.map((a) => `<button class="chip" data-accfilter="${a.id}" aria-pressed="${accFilter === a.id}">${esc(a.emoji)} ${esc(a.name)}</button>`).join('')}
      </div>
      <div class="stat-row">
        <div class="stat"><span>Spent</span><b>${esc(money(spent))}</b></div>
        <div class="stat"><span>Income</span><b class="income">${esc(money(income))}</b></div>
      </div>
      <input class="search" id="search" type="search" placeholder="Search notes or categories" value="${esc(search)}" aria-label="Search" />
      <div id="txList">${groups.length ? groups.map((g) => {
        const net = g.items.reduce((n, x) => n + (x.type === 'expense' ? x.amount : 0), 0);
        return `<h3 class="day-head"><span>${esc(dayLabel(g.date))}</span><span>${net ? '−' + esc(money(net)) : ''}</span></h3>
          <div class="card rows">${g.items.map((x) => txRow(x, accFilter)).join('')}</div>`;
      }).join('') : `<p class="empty-text center">${q ? 'Nothing matches your search.' : 'Nothing recorded this month.<br>Tap ＋ to add an expense or income.'}</p>`}</div>`;
    const on = view.querySelector('.acc-filter [aria-pressed="true"]');
    if (on && accFilter) on.parentNode.scrollLeft = on.offsetLeft - 16;
    const s = $('search');
    s.addEventListener('input', () => {
      search = s.value;
      const pos = s.selectionStart;
      renderTx();
      const s2 = $('search'); s2.focus(); s2.setSelectionRange(pos, pos);
    });
  }

  function renderFixed() {
    const t = monthTotals(month);
    const fx = monthFixed(month);
    const bud = monthBudgets(t.tx, month);
    const inc = incomeFor(t);
    const planned = fx.planned + bud.total;
    const inactive = db.fixed.filter((f) => !isActive(f, month)).sort((a, b) => a.name.localeCompare(b.name));
    view.innerHTML = `
      <div class="summary-card">
        ${inc ? `<div><span>${inc.expected ? 'Income (expected)' : 'Income'}</span><b class="income">${esc(money(inc.amount))}</b></div>` : ''}
        <div><span>Planned<small>Commitments ${esc(money(fx.planned))} · Budgets ${esc(money(bud.total))}</small></span><b>${esc(money(planned))}</b></div>
        <div><span>Spent so far</span><b>${esc(money(t.spent))}</b></div>
        ${inc ? `<div><span>Balance now<small>After plan: ${esc(money(inc.amount - planned))}</small></span><b class="${inc.amount - t.spent < 0 ? 'neg' : ''}">${esc(money(inc.amount - t.spent))}</b></div>` : ''}
      </div>

      <div class="section-head">
        <h2>Commitments</h2>
        <span>${fx.list.length ? `${fx.paidCount}/${fx.list.length} paid · ${esc(money(fx.unpaid))} to pay` : ''}</span>
        <button class="link" data-add-fixed>＋ Add</button>
      </div>
      ${db.fixed.length ? `
        <div class="card rows">${fx.list.map((x) => fixedRow(x, false)).join('') || '<p class="empty-text pad">No commitments due this month.</p>'}</div>`
      : `<div class="card"><p class="empty-text">Payments you make every month, like loans, rent, the babysitter, school fees or the phone bill. Add them once and they appear every month with a <b>Pay</b> button.</p></div>`}

      <div class="section-head">
        <h2>Loans</h2>
        <span>${loans().length ? `${esc(money(loans().reduce((n, f) => n + loanState(f).bal, 0)))} still owed` : ''}</span>
        <button class="link" data-add-loan>＋ Add</button>
      </div>
      ${loans().length ? `<div class="card rows">${loans().map(loanRow).join('')}</div>`
      : `<div class="card"><p class="empty-text">Track how much is left on each loan and when it will be paid off. Tap a loan commitment (e.g. RHB) and tick <b>This is a loan</b>, or tap ＋ Add.</p></div>`}

      <div class="section-head">
        <h2>Budgets</h2>
        <span>${bud.list.length ? `${esc(money(bud.spent))} of ${esc(money(bud.total))}` : ''}</span>
        <button class="link" id="addBudget">＋ Add</button>
      </div>
      ${bud.list.length ? `<div class="card rows">${bud.list.map(budgetRow).join('')}</div>`
      : `<div class="card"><p class="empty-text">Money you spend bit by bit, like groceries, petrol or food at work. Give each one a monthly limit and see how much is left.</p></div>`}

      ${inactive.length ? `<h3 class="day-head"><span>Not due this month</span></h3>
        <div class="card rows dim">${inactive.map((f) => {
          const c = cat(f.cat);
          const why = f.end && month > f.end ? `Ended ${monthName(f.end, { month: 'short', year: 'numeric' })}`
            : f.start && month < f.start ? `Starts ${monthName(f.start, { month: 'short', year: 'numeric' })}`
            : `Yearly, every ${monthName(`2000-${pad(f.month)}`, { month: 'long' })}`;
          return `<button class="row" data-fixed="${f.id}"><span class="ic">${esc(c.emoji)}</span>
            <span class="main"><span class="title">${esc(f.name)}</span><span class="sub">${esc(why)}</span></span>
            <span class="amt">${esc(money(fixedAmount(f, month)))}</span></button>`;
        }).join('')}</div>` : ''}`;
    $('addBudget').addEventListener('click', () => openCat(null, true));
  }

  function renderSettings() {
    const names = (() => { try { return new Intl.DisplayNames(undefined, { type: 'currency' }); } catch { return null; } })();
    const curList = CURRENCIES.includes(db.currency) ? CURRENCIES : [db.currency, ...CURRENCIES];
    view.innerHTML = `
      <section class="card">
        <header class="card-head"><h2>Money &amp; month</h2></header>
        <div class="fields">
          <label class="field"><span>Currency</span><select id="setCurrency">
            ${curList.map((c) => `<option value="${c}" ${c === db.currency ? 'selected' : ''}>${c}${names ? ' · ' + esc(names.of(c)) : ''}</option>`).join('')}
          </select></label>
          <label class="field"><span>Salary / month</span><input id="setSalary" inputmode="decimal" placeholder="optional" value="${esc(centsToInput(db.salary || 0))}" /></label>
          <label class="field"><span>Month starts</span><select id="setStart">
            ${Array.from({ length: 28 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${d === startDay() ? 'selected' : ''}>${d === 1 ? '1st (calendar month)' : `on the ${ordinal(d)}`}</option>`).join('')}
          </select></label>
        </div>
        <p class="foot-note tight">If you get paid on e.g. the 26th, start the month on the 26th so each month runs from payday to payday.</p>
      </section>

      ${securityCard()}

      <section class="card">
        <header class="card-head"><h2>Accounts</h2><button class="link" id="addAcc">＋ Add</button></header>
        <div class="chips">${db.accounts.map((a) => `<button class="chip" data-acc="${a.id}">${esc(a.emoji)} ${esc(a.name)}</button>`).join('')}</div>
      </section>

      <section class="card">
        <header class="card-head"><h2>Categories</h2><button class="link" id="addCat">＋ Add</button></header>
        <p class="group-lbl">Expenses</p>
        <div class="chips">${catsOf('expense').map((c) => `<button class="chip" data-cat="${c.id}">${esc(c.emoji)} ${esc(c.name)}${budgetAmount(c, thisMonth()) ? ` <small>· ${esc(money(budgetAmount(c, thisMonth())))}</small>` : ''}</button>`).join('')}</div>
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
    $('setSalary').addEventListener('change', (e) => {
      const v = Math.abs(parseAmount(e.target.value)) || 0;
      db.salary = v; save(); e.target.value = centsToInput(v);
      showToast(v ? `Monthly salary set to ${money(v)}` : 'Monthly salary removed');
    });
    $('setStart').addEventListener('change', (e) => {
      db.startDay = Number(e.target.value);
      // Re-file each commitment payment under the month its payment date now falls in.
      db.tx.forEach((t) => { if (t.fid) t.forMonth = periodOf(t.date); });
      save(); month = thisMonth();
      showToast(db.startDay === 1 ? 'Months now follow the calendar' : `Months now start on the ${ordinal(db.startDay)}`);
    });
    $('addCat').addEventListener('click', () => openCat(null));
    $('addAcc').addEventListener('click', () => openAcc(null));
    bindSecurity();
    $('importCsv').addEventListener('click', () => $('fileCsv').click());
    $('exportCsv').addEventListener('click', exportCsv);
    $('backup').addEventListener('click', backup);
    $('restore').addEventListener('click', () => $('fileJson').click());
    $('eraseAll').addEventListener('click', () => {
      if (!confirm('Erase ALL data in this app? This cannot be undone (unless you have a backup).')) return;
      db = fresh(); save(); setupFormat(); month = thisMonth(); render(); showToast('All data erased');
    });
  }

  // ---------- global clicks ----------
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-tx],[data-fixed],[data-pay],[data-go],[data-month],[data-add-fixed],[data-cat],[data-budget],[data-acc],[data-accfilter],[data-transfer],[data-add-loan],[data-loan]');
    if (!el || el.closest('.sheet')) return;
    if (el.dataset.pay) return togglePaid(el.dataset.pay);
    if (el.dataset.tx) return openTx(el.dataset.tx);
    if (el.dataset.fixed) return openFixed(el.dataset.fixed);
    if (el.dataset.go) return setTab(el.dataset.go);
    if (el.dataset.month) { month = el.dataset.month; return render(); }
    if ('addFixed' in el.dataset) return openFixed(null);
    if ('addLoan' in el.dataset) return openFixed(null, { loan: true });
    if (el.dataset.loan) return openLoan(el.dataset.loan);
    if (el.dataset.cat) return openCat(el.dataset.cat);
    if (el.dataset.budget) return openCat(el.dataset.budget, true);
    if (el.dataset.acc) return openAcc(el.dataset.acc);
    if ('accfilter' in el.dataset) { accFilter = el.dataset.accfilter; return renderTx(); }
    if ('transfer' in el.dataset) return openTx(null, null, { transfer: true });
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
  const restoreSnap = (s) => () => { const keep = month; db = JSON.parse(s); setupFormat(); month = keep; };

  // ---------- sheets ----------
  const sheets = ['txSheet', 'fixedSheet', 'paySheet', 'catSheet', 'accSheet', 'loanSheet'].map($);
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
  function drawTxAccounts() {
    const transfer = txType === 'transfer';
    $('txCats').hidden = transfer;
    $('txToRow').hidden = !transfer;
    $('txAccLbl').textContent = transfer ? 'From' : txType === 'income' ? 'Into' : 'Paid from';
    $('txNote').placeholder = transfer ? 'e.g. Pocket money' : txType === 'income' ? 'e.g. Salary December' : 'e.g. Lunch with team';
    if (transfer && $('txTo').value === $('txAcc').value) {
      const other = db.accounts.find((a) => a.id !== $('txAcc').value);
      if (other) $('txTo').value = other.id;
    }
  }
  function defaultDateFor(mk) { return mk === thisMonth() ? todayISO() : periodStart(mk); }
  function drawTxCats() {
    const list = catsOf(txType);
    if (!list.some((c) => c.id === txCat)) txCat = list[0] && list[0].id;
    $('txCats').innerHTML = list.map((c) => `<button type="button" role="radio" aria-checked="${c.id === txCat}" data-pick="${c.id}">
      <span>${esc(c.emoji)}</span><small>${esc(c.name)}</small></button>`).join('');
    document.querySelectorAll('#txSheet .segmented button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.type === txType)));
    drawTxAccounts();
  }
  function openTx(id, presetCat, opts = {}) {
    const t = id && db.tx.find((x) => x.id === id);
    txEditing = t ? t.id : null;
    txType = t ? t.type : opts.transfer ? 'transfer' : presetCat ? cat(presetCat).type : 'expense';
    txCat = t ? t.cat : presetCat || null;
    const from = t ? accOf(t) : opts.acc || (tab === 'tx' && accFilter) || mainAcc();
    $('txAcc').innerHTML = accOptions(from);
    $('txTo').innerHTML = accOptions(t && t.to ? t.to : (db.accounts.find((a) => a.id !== from) || db.accounts[0]).id);
    // A commitment payment can't be turned into a transfer.
    document.querySelector('#txSheet [data-type=transfer]').hidden = !!(t && t.fid) || db.accounts.length < 2;
    $('txTitle').textContent = t ? 'Edit' : txType === 'transfer' ? 'Transfer' : 'Add';
    $('txCur').textContent = currencySymbol();
    $('txAmount').value = t ? centsToInput(t.amount) : '';
    $('txNote').value = t ? t.note : '';
    $('txDate').value = t ? t.date : defaultDateFor(month);
    $('txDelete').hidden = !t;
    const f = t && t.fid && db.fixed.find((x) => x.id === t.fid);
    $('txLinked').hidden = !f;
    if (f) $('txLinked').textContent = `Payment for “${f.name}” (${periodName(t.forMonth)}). Deleting it marks that month as not paid.`;
    drawTxCats();
    openSheet($('txSheet'));
    if (!t) setTimeout(() => $('txAmount').focus(), 60);
  }
  document.querySelectorAll('#txSheet .segmented button').forEach((b) => b.addEventListener('click', () => { txType = b.dataset.type; drawTxCats(); }));
  $('txAcc').addEventListener('change', drawTxAccounts);
  $('txCats').addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) { txCat = b.dataset.pick; drawTxCats(); } });
  $('txForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Math.abs(parseAmount($('txAmount').value));
    if (!amount) { $('txAmount').focus(); $('txAmount').classList.add('shake'); setTimeout(() => $('txAmount').classList.remove('shake'), 400); return; }
    const data = { type: txType, amount, cat: txCat, acc: $('txAcc').value, note: $('txNote').value.trim(), date: $('txDate').value || todayISO() };
    if (txType === 'transfer') {
      data.to = $('txTo').value;
      delete data.cat;
      if (data.to === data.acc) { alert('Pick two different accounts to move money between.'); return; }
    }
    if (txEditing) {
      const t = db.tx.find((x) => x.id === txEditing);
      if (txType !== 'transfer') delete t.to; else delete t.cat;
      Object.assign(t, data);
    } else db.tx.push({ id: uid(), created: Date.now(), ...data });
    save();
    if (!inPeriod(data.date, month)) month = periodOf(data.date);
    closeSheet($('txSheet')); render();
    showToast(txEditing ? 'Saved' : txType === 'transfer'
      ? `Moved ${money(amount)} to ${acc(data.to).name}` : `${txType === 'income' ? 'Income' : 'Expense'} added`);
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
    if (/loan/i.test(b.dataset.sname)) { $('fxIsLoan').checked = true; drawLoanFields(); }
    if ($('fxVariable').checked) $('fxAmount').placeholder = 'estimate (optional)';
    $('fxAmount').focus();
  });
  function drawLoanFields() {
    const on = $('fxIsLoan').checked;
    $('fxLoanFields').hidden = !on; $('fxLoanNote').hidden = !on;
  }
  $('fxIsLoan').addEventListener('change', () => { drawLoanFields(); if ($('fxIsLoan').checked) setTimeout(() => $('fxLoanBal').focus(), 50); });
  function openFixed(id, opts = {}) {
    const f = id && db.fixed.find((x) => x.id === id);
    fxEditing = f ? f.id : null;
    $('fixedTitle').textContent = f ? (f.loan ? 'Edit loan' : 'Edit commitment') : opts.loan ? 'New loan' : 'New commitment';
    const st = f && f.loan ? loanState(f) : null;
    $('fxIsLoan').checked = !!(f ? f.loan : opts.loan);
    $('fxLoanBal').value = st ? centsToInput(st.bal) || '0' : '';
    $('fxLoanRate').value = f && f.loan && f.loan.rate ? String(f.loan.rate) : '';
    $('fxLoanOrig').value = f && f.loan && f.loan.original ? centsToInput(f.loan.original) : '';
    $('fxLoanSummary').hidden = !st;
    if (st) $('fxLoanSummary').textContent = loanLine(f, st) + (st.interestLeft ? ` · about ${money(st.interestLeft)} interest still to pay` : '');
    drawLoanFields();
    $('fixedSuggest').hidden = !!f;
    $('fxCat').innerHTML = catsOf('expense').map((c) => `<option value="${c.id}">${esc(c.emoji)} ${esc(c.name)}</option>`).join('');
    $('fxName').value = f ? f.name : '';
    $('fxAmount').value = f ? centsToInput(fixedAmount(f, month)) : '';
    $('fxFrom').innerHTML = fromOptions();
    $('fxFromRow').hidden = true;
    drawFxHistory(f);
    const pay = f && paymentFor(f, month);
    $('fxPaid').hidden = !pay;
    if (pay) $('fxPaidText').textContent = `${periodName(month)}: paid ${money(pay.amount)} on ${shortDate(pay.date)}.`;
    $('fxCat').value = f ? f.cat : (db.cats.find((c) => c.id === 'bills') ? 'bills' : catsOf('expense')[0].id);
    $('fxAcc').innerHTML = accOptions(f && f.acc ? accOf({ acc: f.acc }) : mainAcc());
    $('fxFreq').value = f ? f.freq : 'monthly';
    $('fxMonth').value = String(f ? f.month || 1 : Number(month.slice(5)));
    $('fxMonthRow').hidden = $('fxFreq').value !== 'yearly';
    $('fxDay').value = String(f ? f.day : 1);
    $('fxStart').value = f ? f.start : month;
    $('fxEnd').value = f ? f.end : '';
    $('fxVariable').checked = f ? !!f.variable : false;
    $('fxDelete').hidden = !f;
    if (!f && opts.loan && db.cats.some((c) => c.id === 'loan' || c.id === 'loans')) $('fxCat').value = db.cats.some((c) => c.id === 'loans') ? 'loans' : 'loan';
    openSheet($('fixedSheet'));
  }
  function drawFxHistory(f) {
    const html = f ? historyHtml(f.amount, f.start, f.changes, 'fx') : '';
    $('fxHistory').innerHTML = html;
    $('fxHistory').hidden = !html;
  }
  // Show "Change from" only when the amount of an existing commitment is edited.
  $('fxAmount').addEventListener('input', () => {
    const f = fxEditing && db.fixed.find((x) => x.id === fxEditing);
    $('fxFromRow').hidden = !f || Math.abs(parseAmount($('fxAmount').value) || 0) === fixedAmount(f, month);
  });
  $('fxPaidEdit').addEventListener('click', () => {
    const f = db.fixed.find((x) => x.id === fxEditing);
    const pay = f && paymentFor(f, month);
    if (pay) { closeSheet($('fixedSheet')); openTx(pay.id); }
  });
  // Removing a scheduled/past amount change (in the commitment or budget sheet).
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-unchange]');
    if (!b) return;
    const [kind, from] = b.dataset.unchange.split(':');
    if (kind === 'fx') {
      const f = db.fixed.find((x) => x.id === fxEditing); if (!f) return;
      f.changes = (f.changes || []).filter((c) => c.from !== from);
      save(); drawFxHistory(f); $('fxAmount').value = centsToInput(fixedAmount(f, month)); $('fxFromRow').hidden = true;
    } else {
      const c = db.cats.find((x) => x.id === catEditing); if (!c) return;
      c.budgetChanges = (c.budgetChanges || []).filter((x) => x.from !== from);
      save(); drawCatHistory(c); $('catBudget').value = centsToInput(budgetAmount(c, month)) || ''; $('catFromRow').hidden = true;
    }
    render();
  });
  $('fixedForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const amount = Math.abs(parseAmount($('fxAmount').value));
    if (!amount && !$('fxVariable').checked) { $('fxAmount').focus(); return; }
    if ($('fxIsLoan').checked && isNaN(parseAmount($('fxLoanBal').value))) { $('fxLoanBal').focus(); $('fxLoanBal').placeholder = 'needed for a loan'; return; }
    let start = $('fxStart').value || month, end = $('fxEnd').value || '';
    if (end && end < start) end = start;
    const data = {
      name: $('fxName').value.trim() || 'Commitment', cat: $('fxCat').value, acc: $('fxAcc').value,
      freq: $('fxFreq').value, month: Number($('fxMonth').value), day: Number($('fxDay').value),
      start, end, variable: $('fxVariable').checked,
    };
    let msg = fxEditing ? 'Saved' : `“${data.name}” added`;
    if (fxEditing) {
      const f = db.fixed.find((x) => x.id === fxEditing);
      Object.assign(f, data);
      if (amount !== fixedAmount(f, month)) {
        const from = $('fxFrom').value || month;
        setAmountFrom(f, 'amount', 'changes', amount, from, f.start);
        msg = from === 'all' ? `New amount ${money(amount)} for all months` : `${money(amount)} from ${periodShort(from)} onward`;
      }
    } else db.fixed.push({ id: uid(), created: Date.now(), amount, changes: [], ...data });
    const f = db.fixed.find((x) => x.id === fxEditing) || db.fixed[db.fixed.length - 1];
    if ($('fxIsLoan').checked) {
      const bal = Math.abs(parseAmount($('fxLoanBal').value));
      const rate = Math.max(0, parseFloat(String($('fxLoanRate').value).replace(',', '.')) || 0);
      const original = Math.abs(parseAmount($('fxLoanOrig').value)) || 0;
      const prev = f.loan ? loanState(f).bal : null;
      if (!f.loan || (!isNaN(bal) && bal !== prev)) {
        f.loan = { balance: isNaN(bal) ? 0 : bal, before: db.tx.filter((t) => t.fid === f.id).map((t) => t.id) };
      }
      Object.assign(f.loan, { rate, original });
    } else delete f.loan;
    save(); closeSheet($('fixedSheet')); render();
    showToast(msg);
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
    db.tx.push({ id: uid(), created: Date.now(), type: 'expense', amount, cat: f.cat, acc: accOf(f), note: f.name, date, fid: f.id, forMonth: month });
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
      $('payInfo').textContent = `For ${periodName(month)}. Enter the amount you paid.`;
      $('payCur').textContent = currencySymbol();
      $('payAmount').value = centsToInput(fixedAmount(f, month));
      $('payDate').value = paidDateDefault(f);
      openSheet($('paySheet'));
      setTimeout(() => { $('payAmount').focus(); $('payAmount').select(); }, 60);
      return;
    }
    const amt = dueAmount(f, month);
    recordPayment(f, amt, paidDateDefault(f));
    save(); render();
    if (navigator.vibrate) navigator.vibrate(10);
    showToast(`“${f.name}” paid · ${money(amt)}`, restoreSnap(snap));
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
  function openCat(id, asBudget) {
    const c = id && db.cats.find((x) => x.id === id);
    catEditing = c ? c.id : null;
    $('catTitle').textContent = c ? (asBudget ? 'Budget' : 'Edit category') : asBudget ? 'New budget' : 'New category';
    $('catEmoji').value = c ? c.emoji : '';
    $('catName').value = c ? c.name : '';
    $('catType').value = c ? c.type : 'expense';
    $('catType').disabled = !!c || !!asBudget;
    $('catBudget').value = c && budgetAmount(c, month) ? centsToInput(budgetAmount(c, month)) : '';
    $('catFrom').innerHTML = fromOptions();
    $('catFromRow').hidden = true;
    drawCatHistory(c);
    $('catBudgetRow').hidden = $('catType').value !== 'expense';
    $('catSpend').hidden = !c || c.type !== 'expense';
    $('catDelete').hidden = !c || catsOf(c.type).length < 2;
    openSheet($('catSheet'));
    if (asBudget && c) setTimeout(() => $('catBudget').focus(), 60);
  }
  $('catType').addEventListener('change', () => { $('catBudgetRow').hidden = $('catType').value !== 'expense'; });
  function drawCatHistory(c) {
    const html = c ? historyHtml(c.budget, '', c.budgetChanges, 'cat') : '';
    $('catHistory').innerHTML = html;
    $('catHistory').hidden = !html;
  }
  $('catBudget').addEventListener('input', () => {
    const c = catEditing && db.cats.find((x) => x.id === catEditing);
    const cur = c ? budgetAmount(c, month) : 0;
    $('catFromRow').hidden = !c || !cur || (Math.abs(parseAmount($('catBudget').value)) || 0) === cur;
  });
  $('catSpend').addEventListener('click', () => { const id = catEditing; closeSheet($('catSheet')); openTx(null, id); });
  $('catForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('catName').value.trim();
    if (!name) return;
    const emoji = $('catEmoji').value.trim() || '🏷️';
    const type = catEditing ? db.cats.find((x) => x.id === catEditing).type : $('catType').value;
    const budget = type === 'expense' ? Math.abs(parseAmount($('catBudget').value)) || 0 : 0;
    if (catEditing) {
      const c = db.cats.find((x) => x.id === catEditing);
      Object.assign(c, { name, emoji });
      const cur = budgetAmount(c, month);
      if (budget !== cur) {
        // A brand-new budget applies to every month; changing an existing one asks from when.
        if (!cur && !(c.budgetChanges || []).length) { c.budget = budget; c.budgetChanges = []; }
        else setAmountFrom(c, 'budget', 'budgetChanges', budget, $('catFrom').value || month, '');
      }
    } else db.cats.push({ id: uid(), name, emoji, type, budget, budgetChanges: [] });
    save(); closeSheet($('catSheet')); render();
  });
  $('catDelete').addEventListener('click', () => {
    const c = db.cats.find((x) => x.id === catEditing);
    if (!c) return;
    const fallback = catsOf(c.type).find((x) => x.id !== c.id && /other|lain/i.test(x.name)) || catsOf(c.type).find((x) => x.id !== c.id);
    const used = db.tx.filter((t) => t.cat === c.id).length + db.fixed.filter((f) => f.cat === c.id).length;
    if (used && !confirm(`${used} item${used === 1 ? '' : 's'} use “${c.name}”. Move them to “${fallback.name}” and delete the category?`)) return;
    const snap = snapshot();
    db.tx.forEach((t) => { if (t.cat === c.id) t.cat = fallback.id; });
    db.fixed.forEach((f) => { if (f.cat === c.id) f.cat = fallback.id; });
    db.cats = db.cats.filter((x) => x.id !== c.id);
    save(); closeSheet($('catSheet')); render();
    showToast(`“${c.name}” deleted`, restoreSnap(snap));
  });

  // Quick loan sheet: just the numbers that matter for a loan.
  let loanEditing = null;
  function openLoan(id) {
    const f = db.fixed.find((x) => x.id === id);
    if (!f || !f.loan) return openFixed(id);
    loanEditing = id;
    const st = loanState(f);
    $('loanTitle').textContent = f.name;
    $('loanHero').innerHTML = `<div class="lbl">Still owed</div>
      <div class="big">${esc(money(st.bal))}</div>
      ${st.pct != null ? `<span class="bar"><span style="width:${st.pct * 100}%"></span></span>` : ''}
      <p>${esc(loanLine(f, st))}${st.pct != null && st.n !== 0 ? ` · ${Math.round(st.pct * 100)}% paid` : ''}</p>
      ${st.interestLeft ? `<p>About ${esc(money(st.interestLeft))} interest still to pay</p>` : ''}`;
    $('lnBal').value = centsToInput(st.bal) || '0';
    $('lnPay').value = centsToInput(fixedAmount(f, thisMonth()));
    $('lnRate').value = f.loan.rate ? String(f.loan.rate) : '';
    $('lnOrig').value = f.loan.original ? centsToInput(f.loan.original) : '';
    openSheet($('loanSheet'));
  }
  $('loanForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = db.fixed.find((x) => x.id === loanEditing);
    if (!f) return;
    const bal = Math.abs(parseAmount($('lnBal').value));
    const pay = Math.abs(parseAmount($('lnPay').value));
    if (isNaN(bal)) { $('lnBal').focus(); return; }
    if (!pay) { $('lnPay').focus(); return; }
    const snap = snapshot();
    if (bal !== loanState(f).bal) f.loan = { ...f.loan, balance: bal, before: db.tx.filter((t) => t.fid === f.id).map((t) => t.id) };
    delete f.loan.setAt;
    f.loan.rate = Math.max(0, parseFloat(String($('lnRate').value).replace(',', '.')) || 0);
    f.loan.original = Math.abs(parseAmount($('lnOrig').value)) || 0;
    // A new monthly payment applies from this month on; earlier months keep the old one.
    if (pay !== fixedAmount(f, thisMonth())) setAmountFrom(f, 'amount', 'changes', pay, thisMonth(), f.start);
    save(); closeSheet($('loanSheet')); render();
    showToast(`“${f.name}” updated`, restoreSnap(snap));
  });
  $('loanMore').addEventListener('click', () => { const id = loanEditing; closeSheet($('loanSheet')); openFixed(id); });

  // Account sheet
  let accEditing = null;
  function openAcc(id) {
    const a = id && db.accounts.find((x) => x.id === id);
    accEditing = a ? a.id : null;
    $('accTitle').textContent = a ? a.name : 'New account';
    $('accEmoji').value = a ? a.emoji : '';
    $('accName').value = a ? a.name : '';
    $('accCur').textContent = currencySymbol();
    $('accBalance').value = a && a.opening != null ? centsToInput(balances()[a.id]) || '0' : '';
    $('accActions').hidden = !a;
    $('accTransfer').hidden = db.accounts.length < 2;
    $('accDelete').hidden = !a || db.accounts.length < 2;
    openSheet($('accSheet'));
    if (!a) setTimeout(() => $('accName').focus(), 60);
  }
  $('accForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('accName').value.trim();
    if (!name) { $('accName').focus(); return; }
    const emoji = $('accEmoji').value.trim() || '🏦';
    const raw = $('accBalance').value.trim();
    const entered = raw === '' ? null : parseAmount(raw);
    if (raw !== '' && isNaN(entered)) { $('accBalance').focus(); return; }
    let a = accEditing && db.accounts.find((x) => x.id === accEditing);
    if (!a) { a = { id: uid(), name, emoji, opening: null }; db.accounts.push(a); }
    Object.assign(a, { name, emoji });
    // Store the starting balance so that, with all entries, the balance is what was typed.
    a.opening = entered == null ? null : entered - (accountFlows()[a.id] || 0);
    save(); closeSheet($('accSheet')); render();
    showToast(accEditing ? 'Saved' : `“${name}” added`);
  });
  $('accTransfer').addEventListener('click', () => { const id = accEditing; closeSheet($('accSheet')); openTx(null, null, { transfer: true, acc: id }); });
  $('accSpending').addEventListener('click', () => { accFilter = accEditing; closeSheet($('accSheet')); setTab('tx'); });
  $('accDelete').addEventListener('click', () => {
    const a = db.accounts.find((x) => x.id === accEditing);
    if (!a || db.accounts.length < 2) return;
    const to = db.accounts.find((x) => x.id !== a.id);
    const n = db.tx.filter((t) => accOf(t) === a.id || t.to === a.id).length;
    if (n && !confirm(`Delete “${a.name}”? Its ${n} entries will move to “${to.name}”.`)) return;
    const snap = snapshot();
    db.tx.forEach((t) => { if (accOf(t) === a.id) t.acc = to.id; if (t.to === a.id) t.to = to.id; });
    db.tx = db.tx.filter((t) => !(t.type === 'transfer' && t.to === accOf(t)));
    db.fixed.forEach((f) => { if (f.acc === a.id) f.acc = to.id; });
    db.accounts = db.accounts.filter((x) => x.id !== a.id);
    if (accFilter === a.id) accFilter = '';
    save(); closeSheet($('accSheet')); render();
    showToast(`“${a.name}” deleted`, restoreSnap(snap));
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
    const rows = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Currency', 'Account', 'To account', 'Commitment']];
    db.tx.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => {
      const f = t.fid && db.fixed.find((x) => x.id === t.fid);
      const type = t.type === 'income' ? 'Income' : t.type === 'transfer' ? 'Transfer' : 'Expense';
      rows.push([t.date, type, t.type === 'transfer' ? '' : cat(t.cat).name, t.note, (t.amount / 100).toFixed(2), db.currency,
        acc(accOf(t)).name, t.type === 'transfer' ? acc(t.to).name : '', f ? f.name : '']);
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
    const iAcc = find(/^account$|^akaun$|^bank$|^konto$/);
    const accByName = (v) => { const n = String(v || '').trim().toLowerCase(); const a = n && db.accounts.find((x) => x.name.toLowerCase() === n); return a ? a.id : mainAcc(); };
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
      if (iType >= 0 && /transfer|pindah/i.test(String(r[iType] || ''))) { skipped++; return; }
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
      if (!db.cats.some((c) => c.id === catId) && !newCats.some((c) => c.id === catId)) {
        catId = (catsOf(type).find((c) => /other|lain/i.test(c.name)) || catsOf(type)[0]).id;
      }
      added.push({ id: uid(), created: Date.now(), type, amount, cat: catId, acc: iAcc >= 0 ? accByName(r[iAcc]) : mainAcc(), note: iNote >= 0 ? String(r[iNote] || '').trim().slice(0, 80) : '', date });
    });
    if (!added.length) return alert(`No rows could be imported (${skipped} skipped). Check that the Date and Amount columns have values.`);
    const msg = `Import ${added.length} entries${skipped ? ` (${skipped} rows skipped)` : ''}${newCats.length ? ` and ${newCats.length} new categor${newCats.length === 1 ? 'y' : 'ies'}` : ''}?`;
    if (!confirm(msg)) return;
    const snap = snapshot();
    db.cats.push(...newCats);
    db.tx.push(...added);
    save();
    month = periodOf(added.map((t) => t.date).sort().pop());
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
      db = withAccounts(d); save(); setupFormat(); month = thisMonth(); render();
      showToast('Backup restored', restoreSnap(snap));
    } catch { alert('That file is not a Wallet backup.'); }
  });

  // ---------- app lock (Face ID / fingerprint) ----------
  // Uses a passkey on this phone: unlocking needs the phone's own Face ID, fingerprint or passcode.
  // It hides the app behind a lock screen; the data itself stays on this phone as before.
  const LOCK_KEY = 'wallet.lock.v1';
  const lockCfg = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)); } catch { return null; } };
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (str) => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
  let locked = false, unlocking = false, hiddenAt = 0, bioOK = null;
  (async () => {
    try { bioOK = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch { bioOK = false; }
    if (tab === 'settings') render();
  })();

  async function enrolLock() {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32),
      rp: { name: 'Wallet' },
      user: { id: rnd(16), name: 'Wallet app lock', displayName: 'Wallet app lock' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none', timeout: 60000,
    } });
    return b64u(cred.rawId);
  }
  async function verifyLock(credId) {
    const challenge = rnd(32);
    const a = await navigator.credentials.get({ publicKey: {
      challenge, allowCredentials: [{ type: 'public-key', id: unb64u(credId) }], userVerification: 'required', timeout: 60000,
    } });
    if (!a || b64u(a.rawId) !== credId) throw new Error('Unknown key');
    const client = JSON.parse(new TextDecoder().decode(a.response.clientDataJSON));
    if (client.type !== 'webauthn.get' || client.challenge !== b64u(challenge)) throw new Error('Bad response');
    // Flag 0x04 = the phone checked the person (Face ID / fingerprint / passcode).
    if (!(new Uint8Array(a.response.authenticatorData)[32] & 0x04)) throw new Error('Not verified');
  }

  function lockNow() {
    if (!lockCfg()) return;
    locked = true;
    sheets.forEach((sh) => { sh.hidden = true; });
    document.body.classList.remove('sheet-open');
    $('toast').hidden = true;
    document.documentElement.classList.add('is-locked');
    $('lockMsg').textContent = '';
    view.innerHTML = '';
  }
  async function unlock(manual) {
    const cfg = lockCfg();
    if (!cfg) { locked = false; document.documentElement.classList.remove('is-locked'); return render(); }
    if (unlocking) return;
    unlocking = true;
    $('lockMsg').textContent = '';
    try {
      await verifyLock(cfg.id);
      locked = false;
      document.documentElement.classList.remove('is-locked', 'privacy');
      render();
    } catch (e) {
      // An automatic prompt can be refused by the phone until the screen is tapped; stay quiet then.
      if (manual) $('lockMsg').textContent = e && e.name === 'NotAllowedError' ? 'Not unlocked. Tap Unlock to try again.' : `Couldn't unlock (${e && e.message ? e.message : 'error'}).`;
    } finally { unlocking = false; }
  }
  $('unlockBtn').addEventListener('click', () => unlock(true));
  $('lockHelp').addEventListener('click', () => {
    if (!confirm('Can\'t unlock?\n\nThe only way in is to erase all Wallet data on this phone. You can then load your backup file again (Settings → Restore from backup).\n\nErase now?')) return;
    if (!confirm('Really erase all Wallet data on this phone?')) return;
    localStorage.removeItem(KEY); localStorage.removeItem(LOCK_KEY); location.reload();
  });

  function securityCard() {
    const cfg = lockCfg();
    if (cfg) {
      const after = cfg.after ?? 60;
      return `<section class="card">
        <header class="card-head"><h2>Security</h2><button class="link" id="lockNowBtn">Lock now</button></header>
        <div class="fields">
          <div class="field"><span>App lock</span><b class="on-label">🔒 On</b></div>
          <label class="field"><span>Lock when I leave for</span><select id="lockAfter">
            ${[[0, 'Any time (lock at once)'], [60, '1 minute'], [300, '5 minutes'], [900, '15 minutes']]
              .map(([v, l]) => `<option value="${v}" ${v === after ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
        </div>
        <button class="btn ghost danger" id="lockOff">Turn off app lock</button>
      </section>`;
    }
    return `<section class="card">
      <header class="card-head"><h2>Security</h2></header>
      <p class="empty-text">Lock Wallet with your phone's <b>Face ID or fingerprint</b>. Anyone who picks up your phone can't open it without you.</p>
      ${bioOK === false ? '<p class="foot-note tight">This phone or browser doesn\'t offer Face ID / fingerprint to apps. Open Wallet from the home screen on an up-to-date phone, with Face ID or a fingerprint set up in the phone\'s settings.</p>'
        : '<button class="btn secondary" id="lockOn">🔒 Turn on app lock</button>'}
    </section>`;
  }
  function bindSecurity() {
    const on = $('lockOn'), off = $('lockOff'), after = $('lockAfter'), now = $('lockNowBtn');
    if (on) on.addEventListener('click', async () => {
      try {
        const id = await enrolLock();
        await verifyLock(id); // make sure unlocking really works before turning the lock on
        localStorage.setItem(LOCK_KEY, JSON.stringify({ id, after: 60, created: Date.now() }));
        render(); showToast('App lock is on 🔒');
      } catch (e) {
        if (e && e.name === 'NotAllowedError') showToast('App lock not turned on');
        else alert(`Couldn't turn on the app lock: ${e && e.message ? e.message : e}`);
      }
    });
    if (off) off.addEventListener('click', async () => {
      try { await verifyLock(lockCfg().id); } catch { return showToast('Not confirmed, app lock stays on'); }
      localStorage.removeItem(LOCK_KEY); render(); showToast('App lock turned off');
    });
    if (after) after.addEventListener('change', () => {
      const cfg = lockCfg(); cfg.after = Number(after.value); localStorage.setItem(LOCK_KEY, JSON.stringify(cfg));
      showToast('Saved');
    });
    if (now) now.addEventListener('click', lockNow);
  }

  document.addEventListener('visibilitychange', () => {
    const cfg = lockCfg();
    if (!cfg || unlocking) return;
    if (document.hidden) {
      hiddenAt = Date.now();
      if (!(cfg.after > 0)) lockNow();
      else document.documentElement.classList.add('privacy'); // blur in the app switcher
    } else {
      document.documentElement.classList.remove('privacy');
      if (!locked && cfg.after > 0 && Date.now() - hiddenAt >= cfg.after * 1000) lockNow();
      if (locked) unlock(false);
    }
  });

  // ---------- misc ----------
  window.addEventListener('storage', (e) => { if (e.key === KEY) { db = load(); setupFormat(); month = thisMonth(); render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !locked && document.body.classList.contains('sheet-open') === false) render(); });

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('installBtn').hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });

  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));

  if (lockCfg()) { lockNow(); unlock(false); } else document.documentElement.classList.remove('is-locked');
  render();
})();
