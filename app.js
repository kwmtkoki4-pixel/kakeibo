// 画面。入力された文字は必ず文字として表示する（HTMLとしては扱わない）
(() => {
  const C = window.Calc, { yen, signed } = C, app = document.getElementById('app'), toastBox = document.getElementById('toast');
  const KINDS = [['normal', '普段'], ['special', '特別費'], ['fixed', '固定費']], KNAME = Object.fromEntries(KINDS);
  const today = () => C.iso(new Date());
  const blank = () => ({ id: null, newId: null, priv: false, date: today(), digits: '', kind: 'normal', cat: null, memo: '', payer: D ? D.me : null, forr: null, adding: false, newCat: '' });
  let api, D = null, cats = {}, loadedOn = '';
  const S = { tab: 'in', busy: false, ym: null, ex: false, open: null, f: null, view: 'us', filter: 'all', lym: null, pay: null, rc: null, todo: { title: '', when: 0, at: '', who: null }, set: null, rec: null, mode: 'pie', q: '' };

  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.'), el = name === 'svg' || name === 'path' ? document.createElementNS('http://www.w3.org/2000/svg', name) : document.createElement(name || 'div');
    if (cls.length) el.setAttribute('class', cls.join(' '));
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'css') for (const [a, b] of Object.entries(v)) el.style[a] = b;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c);
    return el;
  }
  const icon = (d) => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d }));
  const pick = (cls, on, text, fn, extra) => h('button' + cls, { type: 'button', 'aria-pressed': String(!!on), onclick: fn, ...extra }, text);
  const btn = (cls, text, fn, extra) => h('button' + cls, { type: 'button', onclick: fn, ...extra }, text);
  const name = (id) => (id === null ? '共通' : String(id).startsWith('name:') ? id.slice(5) : (D.members.find((m) => m.user_id === id) || { name: '？' }).name);
  const other = () => D.members.find((m) => m.user_id !== D.me) || null;
  const full = (ym) => ym.slice(0, 4) + '年' + mon(ym);
  const ymon = (ym) => (ym.slice(0, 4) === today().slice(0, 4) ? '' : ym.slice(0, 4) + '年') + mon(ym);
  const allMonths = () => { const cur = today().slice(0, 7), low = C.addMonth(cur, -6), old = D.expenses.reduce((a, e) => (e.spent_on < a ? e.spent_on : a), cur).slice(0, 7), out = []; for (let m = old < low ? old : low; m <= cur; m = C.addMonth(m, 1)) out.push(m); return out; };
  const label = (s) => { const [y, m, d] = s.split('-').map(Number); return (y === new Date().getFullYear() ? '' : y + '年') + m + '月' + d + '日（' + '日月火水木金土'[new Date(y, m - 1, d).getDay()] + '）'; };
  // 費目のアイコン。設定で変えたものを優先し、無ければ名前から選ぶ
  const ICONS = [[/食費|食料|スーパー|自炊/, '🛒'], [/外食|レストラン|ランチ|昼食/, '🍽️'], [/日用/, '🧻'], [/こども|子ども|子供|保育|育児/, '🧸'], [/交通|電車|バス/, '🚃'], [/光熱|電気|ガス|水道/, '💡'], [/娯楽|趣味|エンタ/, '🎬'], [/ショッピング|買い物|服/, '🛍️'], [/車ローン/, '🚙'], [/駐車/, '🅿️'], [/^車/, '🚗'], [/家電/, '🔌'], [/祝|プレゼント|贈/, '🎁'], [/旅行/, '✈️'], [/医療|病院|薬/, '🏥'], [/家賃/, '🏠'], [/住まい|住宅|家具/, '🛋️'], [/保険/, '☂️'], [/通信|ネット|携帯|スマホ/, '📶'], [/貯金|貯蓄/, '🏦'], [/臨時/, '💥'], [/ペット|犬|猫/, '🐾'], [/美容/, '💇'], [/本|勉強|教育|学/, '📚'], [/サブスク|動画/, '📺'], [/税/, '🧾']];
  const guess = (n) => (ICONS.find(([re]) => re.test(n)) || [0, '🏷️'])[1];
  const ico = (c) => (c && (c.icon || guess(c.name))) || '🏷️';
  const KICON = { special: '✨', fixed: '📌' };
  const kari = () => h('span.kari', null, '仮');
  const mon = (ym) => Number(ym.slice(5)) + '月';
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const num = (s) => Number(String(s).normalize('NFKC').replace(/[^\d]/g, ''));

  let timer;
  function toast(text, undo) {
    clearTimeout(timer);
    toastBox.replaceChildren(h('span', null, text), ...(undo ? [btn('', '元に戻す', () => { hide(); run(undo, 'もとに戻しました'); })] : []));
    toastBox.className = 'on'; timer = setTimeout(hide, undo ? 7000 : 4500);
  }
  const hide = () => { toastBox.className = ''; };
  function reason(e) {
    const m = String((e && e.message) || e);
    if (/\bgone\b/.test(m)) return '相手が先に変更か削除をしたようです。最新の状態に更新しました。';
    if (/permission|権限|アクセス/i.test(m)) return 'スプレッドシートを開く権限がありません。共有の設定を確認してください。';
    if (/Invalid login/i.test(m)) return 'メールアドレスかパスワードが違います。';
    if (/not confirmed/i.test(m)) return 'メールアドレスが未確認です。設定手順の「2」で Auto Confirm User を選んで作り直してください。';
    if (/password/i.test(m) && e.status === 422) return '別のパスワードにしてください（前と同じものや、短いものは使えません）。';
    if (/fetch|network|load failed|timeout/i.test(m)) return '通信できませんでした。電波を確認して、もう一度お試しください。';
    if (/foreign key/i.test(m)) return 'ほかの記録で使われているため、変更できません。';
    return 'うまくいきませんでした（' + m + '）';
  }
  // 保存は1つずつ。二重タップでも2回は保存しない
  async function run(fn, done, undo) {
    if (S.busy) return false;
    S.busy = true; app.classList.add('busy');
    try {
      await fn();
      try { await load(); } catch (e) { draw(); toast('保存しましたが、画面を更新できませんでした。開き直してください。'); return true; }
      draw(); if (done) toast(typeof done === 'function' ? done() : done, undo);
      return true;
    } catch (e) {
      if (/\bgone\b/.test(String(e && e.message))) { try { await load(); draw(); } catch { /* 次に開いたとき更新される */ } }
      toast(reason(e)); return false;
    } finally { S.busy = false; app.classList.remove('busy'); }
  }
  async function load() {
    const turn = ++turns, d = await api.load();
    if (turn !== turns) return; // 後から始めた読み込みや保存のほうが新しい
    apply(d);
  }
  let turns = 0, hasPast = false, pastOn = '';
  function apply(d) {
    D = d; loadedOn = today(); hasPast = !api.past;
    const old = !d.outsider && api.past && api.past();
    if (old) { const from = d.since || C.addMonth(today().slice(0, 7), -11) + '-01'; hasPast = old.since === from; d.expenses = d.expenses.concat(old.list.filter((e) => e.spent_on < from)); }
    if (!d || d.outsider) return;
    cats = Object.fromEntries(d.categories.map((c) => [c.id, c]));
    if (!S.f) S.f = blank();
    if (!S.ym) S.ym = S.lym = today().slice(0, 7);
  }

  /* ---- 分析 ---- */
  // 円グラフ。色は費目ごとに固定し、月が変わっても同じ費目は同じ色にする
  const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], GRAY = '#9aa1b1';
  function donut(a) {
    const order = ['fixed', ...D.categories.filter((c) => c.kind === 'normal' && c.sort < 900).slice(0, 6).map((c) => c.id), 'special'];
    const color = (k) => COLORS[order.indexOf(k)] || GRAY, pct = (v) => { const p = v / a.total * 100; return p < 1 ? '1%未満' : Math.round(p) + '%'; };
    const icn = (k) => KICON[k] || ico(cats[k] || { name: 'その他' }), rows = a.rows.filter((r) => r.now > 0 && !order.includes(r.key));
    const slices = order.map((k) => ({ c: color(k), i: icn(k), v: (a.rows.find((r) => r.key === k) || { now: 0 }).now })), rest = a.total - slices.reduce((x, y) => x + y.v, 0);
    slices.push({ c: GRAY, i: rows.length === 1 ? icn(rows[0].key) : '🏷️', v: rest });
    const M = 150, R = 88, W = 50, len = 2 * Math.PI * R, svg = h('svg.donut', { viewBox: '0 0 300 300', role: 'img', 'aria-label': '費用の内訳の円グラフ。金額は下の一覧にあります' }), ns = (t, p, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const [k, v] of Object.entries(p)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };
    const put = (x, y, size, text, fill, w) => svg.append(ns('text', { x, y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': w || 700, fill, stroke: 'none' }, text));
    let at = 0; const small = [];
    const live = slices.filter((x) => x.v > 0);
    for (const x of live) {
      const f = x.v / a.total, gap = live.length > 1 ? Math.min(2, f * len / 3) : 0, t = (at + f / 2) * 2 * Math.PI, p = pct(x.v);
      svg.append(ns('circle', { cx: M, cy: M, r: R, fill: 'none', stroke: x.c, 'stroke-width': W, 'stroke-dasharray': Math.max(0, f * len - gap) + ' ' + len, 'stroke-dashoffset': -at * len, transform: 'rotate(-90 150 150)' }));
      if (f >= 0.08) { const cx = M + R * Math.sin(t), cy = M - R * Math.cos(t); put(cx, cy, 18, x.i, '#000'); put(cx, cy + 16, 14, p, ['#f2a600', '#ee7fac', '#00b894', '#f47230', GRAY].includes(x.c) ? '#0b0b0b' : '#ffffff'); }
      else small.push({ t, i: x.i, p });
      at += f;
    }
    // 細い部分は外側に出す。近いもの同士は重ならないように離す
    const need = 0.26; small.forEach((x) => { x.s = x.t; });
    for (let n = 0; n < 40; n++) for (let k = 1; k < small.length; k++) { const d = need - (small[k].s - small[k - 1].s); if (d > 0.001) { small[k].s += d / 2; small[k - 1].s -= d / 2; } }
    small.forEach((x) => { const o = R + W / 2, g = (r, t) => [M + r * Math.sin(t), M - r * Math.cos(t)], [x1, y1] = g(o + 1, x.t), [x2, y2] = g(o + 8, x.s), [cx, cy] = g(o + 21, x.s); svg.append(ns('path', { d: 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, stroke: '#9aa1b1', 'stroke-width': 1.5, fill: 'none' })); put(cx, cy, 13, x.i, '#000'); put(cx, cy + 12, 11, x.p.replace('未満', '↓'), '#17213a'); });
    put(M, 143, 13, S.ex ? '特別費を除く' : '合計', '#56607a', 500); put(M, 166, 21, yen(a.total), '#17213a', 800);
    return { svg, color, pct };
  }
  function viewAna() {
    const now = today(), cur = now.slice(0, 7), months = allMonths();
    const a = C.analyze({ expenses: D.expenses, cats, ym: S.ym, today: now, first: D.first, withoutSpecial: S.ex });
    const by = {}; D.expenses.forEach((e) => { (by[e.spent_on.slice(0, 7)] = by[e.spent_on.slice(0, 7)] || []).push(e); });
    const parts = months.map((m) => { const t = C.totals(by[m] || [], cats, m), sp = S.ex ? 0 : t.special || 0, fx = t.fixed || 0; return { m, sp, fx, no: C.sum(t) - (t.special || 0) - fx }; });
    const top = Math.max(1, ...parts.map((p) => p.sp + p.fx + p.no)), px = (v) => Math.round(v / top * 84) + 'px', max = Math.max(1, ...a.rows.map((r) => Math.abs(r.diff ?? r.now)));
    const items = (k) => D.expenses.filter((e) => { const c = cats[e.category_id]; return e.spent_on.slice(0, 7) === S.ym && (!a.maxDay || Number(e.spent_on.slice(8)) <= a.maxDay) && (c && c.kind === 'normal' ? c.id : c ? c.kind : 'other') === k; }).sort((x, y) => y.amount - x.amount);
    const D1 = donut(a), pie = S.mode === 'pie';
    return [
      h('div.top', null,
        h('div.small', null, (a.live ? label(now).replace(/（.*/, '') + 'まで' : ymon(S.ym) + 'の支出') + (S.ex ? '（特別費を除く）' : '')),
        h('h1.num', null, yen(a.total), h('small', null, '円')),
        h('div.diff.num', null, a.diff === null ? '比べる月はまだありません' : 'いつもより ' + signed(a.diff) + '円'),
        h('div.months', { onscroll: (e) => { S.mx = e.target.scrollLeft; }, tabindex: '-1' }, parts.map((p) => h('button', { type: 'button', 'aria-pressed': String(p.m === S.ym), 'aria-label': ymon(p.m) + ' ' + yen(p.sp + p.fx + p.no) + '円', onclick: () => go({ ym: p.m, open: null }) },
          h('span.stack', null, h('span.s1', { css: { height: px(p.sp) } }), h('span.s2', { css: { height: px(p.no) } }), h('span.s3', { css: { height: px(p.fx) } })), h('span', null, mon(p.m)), h('span.yr', null, p.m.endsWith('-01') || p.m === months[0] ? p.m.slice(0, 4) + '年' : '')))),
        h('div.legend', null, [['s1', '特別費'], ['s2', '普段'], ['s3', '固定費']].map(([c, t]) => h('span', null, h('i.' + c), t)), h('span.swipe', null, hasPast ? '← 横にスライドで過去' : '過去を読み込み中…'))),
      h('p.verdict', null, a.verdict),
      h('div.seg.g2', null, pick('', pie, '内訳', () => go({ mode: 'pie', open: null })), pick('', !pie, 'いつもとの差', () => go({ mode: 'diff', open: null }))),
      pie && a.total > 0 && D1.svg,
      h('div', null, pick('.btn', S.ex, S.ex ? '特別費も含めて見る' : '特別費を除いて見る', () => go({ ex: !S.ex }))),
      a.rows.length > 0 && h('div', null,
        h('div.row.between.small', null, h('span', null, pie || a.diff === null ? '金額' : 'いつもとの差'), h('span', null, '押すと明細')),
        h('div.list', null, (pie ? a.rows.filter((r) => r.now).sort((x, y) => y.now - x.now) : a.rows).map((r) => { const v = r.diff ?? r.now, open = S.open === r.key, list = open ? items(r.key) : []; return h('div', null,
          pie ? h('button.pierow', { type: 'button', 'aria-expanded': String(open), onclick: () => go({ open: open ? null : r.key }) }, h('i', { css: { background: D1.color(r.key) } }), h('span', null, (KICON[r.key] || ico(cats[r.key])) + ' ' + r.name), h('span.num', null, yen(r.now) + '円'), h('span.num.small', null, D1.pct(r.now))) :
          h('button.diffrow' + (r.diff > 0 ? '.up' : ''), { type: 'button', 'aria-expanded': String(open), onclick: () => go({ open: open ? null : r.key }) }, h('span', null, (KICON[r.key] || ico(cats[r.key] || { name: r.name })) + ' ' + r.name), h('span.bar', { css: { width: Math.abs(v) / max * 100 + '%' } }), h('span.num', null, r.diff === null ? yen(v) : signed(v), r.diff !== null && r.usual > 0 && h('small', null, (r.diff > 0 ? '+' : r.diff < 0 ? '−' : '±') + Math.round(Math.abs(r.diff) / r.usual * 100) + '%'))),
          open && h('div.detail', null, h('div.row.between.small', null, h('span', null, '今回 ' + yen(r.now) + '円'), r.usual !== null && h('span', null, 'いつも ' + yen(r.usual) + '円')),
            list.length ? list.map((e) => h('div.row.between', null, h('span', null, Number(e.spent_on.slice(8)) + '日 ' + (e.memo || cats[e.category_id].name), e.provisional && kari()), h('span.num', null, yen(e.amount)))) : h('span', null, 'この月の記録はありません'))); }))),
      a.base.length > 0 && h('p.small', null, '「いつも」は、直前の' + a.base.length + 'か月（' + full(a.base[a.base.length - 1]) + '〜' + full(a.base[0]) + '）の平均です。' + (a.live ? '今月は、各月の' + a.maxDay + '日時点どうしで比べています。' : ''))];
  }

  /* ---- 入力 ---- */
  const people = () => [D.me, ...(other() ? [other().user_id] : [])];
  function burden(f) {
    if (f.payer === null) return '共通のお金なので、精算には入りません';
    if (f.forr === null) return name(f.payer) + 'が払って、ふたりで半分ずつ負担';
    return f.forr === f.payer ? name(f.payer) + 'の分を自分で払ったので、精算には入りません' : name(f.payer) + 'が立て替えて、' + name(f.forr) + 'が全額負担';
  }
  // 同じ費目で最近よく使ったメモ
  function often(cat) {
    const since = C.addDay(today(), -180), n = {};
    D.expenses.forEach((e) => { if (e.category_id === cat && e.memo && e.spent_on >= since && e.memo.length <= 10 && !/【/.test(e.memo) && !e.id.startsWith('rc-')) n[e.memo] = (n[e.memo] || 0) + 1; });
    return Object.entries(n).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => m);
  }
  const editExpense = (e) => { hide(); const c = cats[e.category_id]; S.f = { ...blank(), id: e.id, date: e.spent_on, digits: String(e.amount), kind: c.kind, cat: c.id, memo: e.memo, payer: e.paid_by, forr: e.paid_for || null, kari: !!e.provisional }; go({ tab: 'in' }); };
  // 最初の画面の一番上：今の貸し借りと、レシートのボタン
  function topRow() {
    const o = other(), due = o ? C.settlement(D.totals, D.me, o.user_id) : 0;
    return h('div.toprow', null,
      o && h('button.owe' + (due ? '' : '.zero'), { type: 'button', onclick: () => go({ tab: 'pay', pay: null }) }, h('span', null, h('span.small', null, due ? '貸し借り　' + (due > 0 ? name(o.user_id) + ' → ' + name(D.me) : name(D.me) + ' → ' + name(o.user_id)) : '貸し借りなし'), h('b.num', null, due ? yen(Math.abs(due)) + '円' : '精算済み')), h('span', { 'aria-hidden': 'true' }, '›')),
      D.ai && api.receipt && h('label.shot', null, h('span', { 'aria-hidden': 'true' }, '📷'), 'レシート', h('input', { type: 'file', id: 'shot', accept: 'image/*', 'aria-label': 'レシートを撮る', onchange: (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) readReceipt(file); } })));
  }
  async function shrink(file) {
    let src; try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { const url = URL.createObjectURL(file); try { src = new Image(); src.src = url; await src.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); } }
    const w = src.naturalWidth || src.width, hh = src.naturalHeight || src.height, k = Math.min(1, 2400 / Math.max(w, hh)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  }
  async function readReceipt(file, img) {
    const r = (S.rc = { reading: true, careful: !!img }); go({ tab: 'in' });
    try {
      r.img = img || await shrink(file).catch(() => { throw new Error('写真を開けませんでした。撮り直してください'); });
      const x = await api.receipt(r.img, r.careful);
      if (S.rc !== r) return; // 途中でやめた
      const sums = C.split(x.items, x.total, x.discount), first = (D.categories.find((c) => c.kind === 'normal' && !c.hidden) || {}).id;
      Object.assign(r, { reading: false, store: x.store, date: x.date || today(), noDate: !x.date, total: x.total || sums.each.reduce((a, b) => a + b, 0), discount: x.discount, items: x.items.map((i) => ({ ...i, cat: cats[i.cat] ? i.cat : first, sure: i.sure && !!cats[i.cat] })), payer: D.me, forr: null, ids: {} });
      if (S.tab === 'in') draw(); else toast('レシートを読み取りました。「入力」で確認してください');
    } catch (e) { if (S.rc !== r) return; S.rc = null; draw(); toast(reason(e)); }
  }
  function viewReceipt() {
    const r = S.rc, set = (o) => { Object.assign(r, o); draw(); }, stop = () => { S.rc = null; draw(); };
    if (r.reading) return [h('div.form', null, h('h1', null, 'レシートを読んでいます…'), h('p', null, r.careful ? '丁寧に読み直しています。少し時間がかかります。' : '10秒ほどかかります。このままお待ちください。'), btn('.btn', 'やめる', stop))];
    const { each, gap } = C.split(r.items, r.total, r.discount), groups = {};
    r.items.forEach((i, n) => { if (i.cat !== 'skip' && each[n]) groups[i.cat] = (groups[i.cat] || 0) + each[n]; });
    const gs = Object.entries(groups).sort((a, b) => b[1] - a[1]), sum = gs.reduce((a, g) => a + g[1], 0), off = Math.abs(gap) > Math.max(10, r.total * 0.02), ks = KINDS.filter(([k]) => k !== 'fixed');
    const save = () => {
      if (!r.date || r.date > today()) return toast('日付を選んでください');
      const list = gs.map(([c, amount]) => ['insert', (r.ids[c] = r.ids[c] || uuid()), { spent_on: r.date, amount, category_id: c, memo: r.store.trim(), paid_by: r.payer, paid_for: r.payer === null ? null : r.forr, provisional: false }]);
      run(async () => { await api.batch(list); S.rc = null; }, list.length + '件・' + yen(sum) + '円を記録しました', () => api.batch(list.map(([, id]) => ['remove', id, null])));
    };
    return [h('div.row.between', null, h('h1', null, 'レシートを確認'), btn('.btn', 'やめる', stop)),
      off && h('div.note.peach', null, h('span.strong', null, '読み取った商品の合計が、レシートと' + yen(Math.abs(gap)) + '円ずれています'), h('span.small', null, '合計か商品の読み間違いがあるかもしれません。下の金額を確かめるか、読み直してください。')),
      h('div.list', null, gs.map(([c, v]) => h('div.row.between.rg', null, h('span.strong', null, ico(cats[c]) + ' ' + cats[c].name), h('b.num', null, yen(v) + '円')))),
      h('div.g2', null, h('label', null, '店の名前（メモ）', h('input', { id: 'rstore', maxlength: 60, value: r.store, oninput: (e) => { r.store = e.target.value; } })), h('label', null, '合計（税込）', h('input', { id: 'rtotal', inputmode: 'numeric', value: yen(r.total), onchange: (e) => { const n = num(e.target.value); if (n > 0 && n < 1e8) set({ total: n }); else draw(); } }))),
      h('label', null, r.noDate ? '日付（読めなかったので今日にしています）' : '日付', h('input', { type: 'date', id: 'rdate', value: r.date, max: today(), onchange: (e) => { r.date = e.target.value; r.noDate = false; } })),
      whoBox(r, set),
      h('h2', null, '商品（' + r.items.length + '点）'), h('p.small', null, '費目が違うときは、右の欄で選び直してください。金額は税込に直し、合計に合わせています。'),
      h('div.list', null, r.items.map((i, n) => h('div.ritem' + (i.sure ? '' : '.unsure') + (i.cat === 'skip' ? '.off' : ''), null, h('span', null, h('span', null, i.name), h('b.num', null, yen(each[n]) + '円')),
        h('select', { 'aria-label': i.name + 'の費目', onchange: (e) => { i.cat = e.target.value; i.sure = true; draw(); } }, ks.map(([k, t]) => h('optgroup', { label: t }, D.categories.filter((c) => c.kind === k && (!c.hidden || c.id === i.cat)).map((c) => h('option', { value: c.id, selected: c.id === i.cat }, ico(c) + ' ' + c.name)))), h('option', { value: 'skip', selected: i.cat === 'skip' }, '記録しない'))))),
      !r.careful && r.img && btn('.btn', 'うまく読めていないので、丁寧に読み直す', () => readReceipt(null, r.img)),
      h('div.bar1', null, btn('.btn.big', gs.length ? gs.length + '件・' + yen(sum) + '円を記録' : '記録する商品がありません', save, { disabled: !gs.length }))];
  }
  const whoBox = (f, set) => h('div.who', null, h('div.pair', null, h('span.strong', null, '誰が払った？'), h('div.seg.g3', null, people().map((u) => pick('', f.payer === u, name(u), () => set({ payer: u }))), pick('', f.payer === null, '共通', () => set({ payer: null, forr: null })))),
    f.payer !== null && h('div.pair', null, h('span.strong', null, '誰のため？'), h('div.seg.g3', null, pick('', f.forr === null, 'ふたり', () => set({ forr: null })), people().map((u) => pick('', f.forr === u, name(u), () => set({ forr: u }))))),
    h('p.small', null, burden(f)));
  function viewIn() {
    if (S.rc) return viewReceipt();
    const f = S.f, set = (o) => { Object.assign(f, o); draw(); }, kind = f.kind;
    const list = D.categories.filter((c) => c.kind === kind && (!c.hidden || c.id === f.cat));
    if (!list.some((c) => c.id === f.cat)) f.cat = list[0] ? list[0].id : null;
    const addCat = () => {
      const n = f.newCat.trim(), hit = D.categories.find((c) => c.kind === kind && c.name === n);
      if (!n) return;
      if (hit) return run(async () => { if (hit.hidden) await api.update('categories', hit.id, { hidden: false }); Object.assign(f, { adding: false, cat: hit.id }); }, '「' + n + '」を選びました');
      const id = kind + ':' + n;
      run(async () => { await api.insert('categories', { id, kind, name: n, sort: 100, icon: guess(n) }); Object.assign(f, { adding: false, newCat: '', cat: id }); }, '費目「' + n + '」を追加しました');
    };
    const go1 = btn('.btn.big', '', save), paint = () => { const v = Number(f.digits || 0), ok = v > 0 && f.cat; go1.disabled = !ok; go1.textContent = ok ? cats[f.cat].name + 'に ' + yen(v) + '円を' + (f.kari ? '確定' : f.id ? '保存' : '記録') : '金額を入れてください'; };
    paint();
    const karis = f.id ? [] : D.expenses.filter((e) => e.provisional), memos = f.id ? [] : often(f.cat);
    return [
      !f.id && topRow(),
      karis.length > 0 && h('div.note.peach', null, h('span.strong', null, '仮の金額で記録中（請求が来たら直してください）'), karis.map((e) => h('div.row.between', null, h('span', null, (e.memo || cats[e.category_id].name) + '　', h('span.num', null, yen(e.amount) + '円'), kari()), btn('.btn', '確定する', () => editExpense(e), { 'aria-label': (e.memo || cats[e.category_id].name) + 'の金額を確定する' })))),
      h('div.row.between', null, btn('.icon', '‹', () => set({ date: C.addDay(f.date, -1) }), { 'aria-label': '前の日' }),
        h('label.date', null, h('span', null, (f.id ? '変更：' : f.date === today() ? '今日 ' : '') + label(f.date)), h('input', { type: 'date', id: 'date', value: f.date, max: today(), 'aria-label': '日付', onclick: (e) => { try { e.target.showPicker(); } catch { /* iPhoneでは押すだけで開く */ } }, onchange: (e) => { if (e.target.value && e.target.value <= today()) set({ date: e.target.value }); } })),
        btn('.icon', '›', () => set({ date: C.addDay(f.date, 1) }), { 'aria-label': '次の日', disabled: f.date >= today() })),
      h('div.money', null, h('input', { id: 'amount', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '0', 'aria-label': '金額', value: f.digits ? yen(Number(f.digits)) : '', oninput: (e) => { f.digits = String(num(e.target.value) || '').slice(0, 8); e.target.value = f.digits ? yen(Number(f.digits)) : ''; paint(); } }), h('span', null, '円')),
      f.kari && h('p.small', null, '仮の金額です。正しい金額に直して保存すると確定します。'),
      h('div.seg.g3', null, KINDS.map(([k, t]) => pick('', f.kind === k, t, () => set({ kind: k, cat: null, adding: false })))),
      h('div.g5', null, list.map((c) => pick('.btn.cat' + (c.name.length > 4 && c.name.length < 8 ? '.long' : ''), f.cat === c.id, [h('span.emo', { 'aria-hidden': 'true' }, ico(c)), h('span', null, c.name)], () => set({ cat: c.id }))), btn('.btn.cat.add', [h('span.emo', { 'aria-hidden': 'true' }, '＋'), h('span', null, '追加')], () => set({ adding: true, newCat: '' }), { 'aria-label': '費目を追加' })),
      f.adding && h('div.row', null, h('input', { id: 'newcat', class: 'grow', maxlength: 10, placeholder: '新しい費目（例：ペット）', 'aria-label': '新しい費目', value: f.newCat, oninput: (e) => { f.newCat = e.target.value; } }), btn('.btn.main', '追加', addCat), btn('.icon', '×', () => set({ adding: false }), { 'aria-label': 'やめる' })),
      h('input', { id: 'memo', maxlength: 60, placeholder: 'メモ（店名など）', 'aria-label': 'メモ', value: f.memo, oninput: (e) => { f.memo = e.target.value; } }),
      memos.length > 0 && h('div.chips', null, memos.map((m) => pick('.chip', f.memo === m, m, () => set({ memo: f.memo === m ? '' : m })))),
      whoBox(f, set),
      h('div.bar1', null, go1),
      f.id && h('div.g2', null, btn('.btn', 'やめる', () => { S.f = blank(); go({ tab: 'list' }); }), btn('.btn.bad', 'この記録を削除', removeEntry))];
  }
  function entry() {
    const f = S.f;
    return { spent_on: f.date, amount: Number(f.digits), category_id: f.cat, memo: f.memo.trim(), paid_by: f.payer, paid_for: f.payer === null ? null : f.forr };
  }
  function save() {
    const f = S.f, table = f.priv ? 'private_expenses' : 'expenses', row = entry(), c = cats[f.cat];
    if (f.id) return run(async () => { await api.update(table, f.id, row); S.f = blank(); S.tab = 'list'; }, f.kari ? '金額を確定しました' : '変更を保存しました');
    // 失敗して押し直しても二重にならないよう、同じ番号で送る
    f.newId = f.newId || uuid();
    const id = f.newId, keep = { priv: f.priv, kind: f.kind, date: f.date, payer: f.payer, forr: f.forr };
    run(async () => { await api.insert(table, { id, ...row }); S.f = { ...blank(), ...keep }; }, () => {
      if (f.priv) return '自分だけの支出に記録しました。';
      const a = C.analyze({ expenses: D.expenses, cats, ym: row.spent_on.slice(0, 7), today: today(), first: D.first }), r = a.rows.find((x) => x.key === (c.kind === 'normal' ? c.id : c.kind));
      return '記録しました。' + (r && r.diff !== null ? r.name + 'はいつもより' + signed(r.diff) + '円' : c.name + ' ' + yen(row.amount) + '円');
    }, () => api.remove(table, id));
  }
  function removeEntry() {
    const f = S.f, table = f.priv ? 'private_expenses' : 'expenses', old = (f.priv ? D.mine : D.expenses).find((e) => e.id === f.id);
    const back = { id: old.id, spent_on: old.spent_on, amount: old.amount, category_id: old.category_id, memo: old.memo, ...(f.priv ? {} : { paid_by: old.paid_by, paid_for: old.paid_for, provisional: old.provisional }) };
    run(async () => { await api.remove(table, f.id); S.f = blank(); S.tab = 'list'; }, '削除しました', () => api.insert(table, back));
  }

  /* ---- 明細と精算 ---- */
  function viewList() {
    const cur = today().slice(0, 7), src = D.expenses.filter((e) => e.spent_on.slice(0, 7) === S.lym);
    const month = S.filter === 'all' ? src : src.filter((e) => cats[e.category_id].kind === S.filter), used = src.filter((e) => cats[e.category_id].kind === 'normal').reduce((a, e) => a + e.amount, 0), left = D.house.budget - used;
    const o = other(), due = o ? C.settlement(D.totals, D.me, o.user_id) : 0, from = due > 0 ? o.user_id : D.me, to = due > 0 ? D.me : o && o.user_id;
    const edit = editExpense, q = S.q.trim().toLowerCase(), found = q ? D.expenses.filter((e) => (e.memo + ' ' + cats[e.category_id].name).toLowerCase().includes(q)) : [];
    const list = q ? found : month, line = (e) => { const c = cats[e.category_id]; return h('button.tx', { type: 'button', onclick: () => edit(e) }, h('b.num' + (q ? '.dt' : ''), null, q ? (e.spent_on.slice(0, 4) === today().slice(0, 4) ? '' : e.spent_on.slice(2, 4) + '/') + Number(e.spent_on.slice(5, 7)) + '/' + Number(e.spent_on.slice(8)) : String(Number(e.spent_on.slice(8))), !q && h('small', null, '日')), h('span.row', null, h('span.emo', { 'aria-hidden': 'true' }, ico(c)), h('span', null, h('div', null, e.memo || c.name, e.provisional && kari()), h('div.small' + (c.kind === 'special' ? '.hot' : ''), null, (c.kind === 'special' ? '特別費・' : '') + c.name + '・' + name(e.paid_by) + (e.paid_for ? '（' + name(e.paid_for) + 'の分）' : '')))), h('span.num', null, yen(e.amount))); };
    const find = h('form.row', { onsubmit: (e) => { e.preventDefault(); go({ q: document.getElementById('q').value }); } }, h('input', { id: 'q', type: 'search', class: 'grow', placeholder: 'メモや費目で検索', 'aria-label': '明細を検索', value: S.q }), h('button.btn.main', { type: 'submit' }, '検索'), q && btn('.icon', '×', () => go({ q: '' }), { 'aria-label': '検索をやめる' }));
    if (q) return [h('h1', null, '「' + S.q.trim() + '」の記録'), find, h('p', null, yen(found.length) + '件・合計 ', h('span.strong.num', null, yen(found.reduce((a, e) => a + e.amount, 0)) + '円')), found.length ? h('div.list', null, found.slice(0, 200).map(line)) : h('p.small', null, '見つかりませんでした。')];
    return [
      h('div.row.between', null, btn('.icon', '‹', () => go({ lym: C.addMonth(S.lym, -1) }), { 'aria-label': '前の月', disabled: S.lym <= allMonths()[0] }), h('h1', null, ymon(S.lym) + 'の明細'), btn('.icon', '›', () => go({ lym: C.addMonth(S.lym, 1) }), { 'aria-label': '次の月', disabled: S.lym >= cur })),
      D.house.budget ? h('div', null, h('div.row.between', null, h('span', null, left >= 0 ? '普段の予算 残り' : '普段の予算 超過'), h('span.mid.num', null, yen(Math.abs(left)) + '円')), h('div.meter' + (left < 0 ? '.over' : ''), null, h('i', { css: { width: Math.min(100, used / D.house.budget * 100) + '%' } })), h('div.small', null, yen(D.house.budget) + '円のうち ' + yen(used) + '円を使用')) : h('p.small', null, '普段の支出 ' + yen(used) + '円。予算は「設定」で決められます。'),
      h('div.note.peach', null, !o ? h('span', null, 'もう1人がまだアプリを開いていません。開くと精算額が出ます。') : [
        h('div.row.between', null, h('span.strong', null, due ? name(from) + 'から' + name(to) + 'へ ' + yen(Math.abs(due)) + '円' : '貸し借りなし（精算済み）'), btn('.btn', '精算を見る', () => go({ tab: 'pay', pay: null })))]),
      h('div.g4', null, [['all', 'すべて'], ...KINDS].map(([k, t]) => pick('.btn', S.filter === k, t, () => go({ filter: k })))),
      find,
      list.length ? h('div.list', null, list.map(line)) : h('p.small', null, '記録はまだありません。'),
      list.length > 0 && h('p.small', null, '押すと、変更や削除ができます。')];
  }

  /* ---- ToDo ---- */
  const sat = () => { const d = new Date(), n = (6 - d.getDay() + 7) % 7 || 7; return C.addDay(today(), n); };
  const WHEN = [['期限なし', () => null], ['今日19時', () => today() + 'T19:00'], ['明日9時', () => C.addDay(today(), 1) + 'T09:00'], ['土曜10時', () => sat() + 'T10:00'], ['日時を選ぶ', () => S.todo.at || null]];
  function viewTodo() {
    const t = S.todo, set = (o) => { Object.assign(t, o); draw(); }, who = [null, D.me, ...(other() ? [other().user_id] : [])], now = Date.now();
    const key = (x) => (x.due_at ? new Date(x.due_at).getTime() : Infinity), open = D.todos.filter((x) => !x.done_at).sort((a, b) => (key(a) === key(b) ? 0 : key(a) - key(b))), done = D.todos.filter((x) => x.done_at).sort((a, b) => (a.done_at < b.done_at ? 1 : -1)).slice(0, 10);
    const line = (x) => { const d = x.due_at && new Date(x.due_at), late = !x.done_at && d && d.getTime() < now; return h('div.todo' + (x.done_at ? '.done' : ''), null,
      h('button.check', { type: 'button', 'aria-pressed': String(!!x.done_at), 'aria-label': x.title + 'を完了にする', onclick: () => run(() => api.update('todos', x.id, { done_at: x.done_at ? null : new Date().toISOString() })) }, h('span', null, x.done_at ? '✓' : '')),
      h('div', null, h('div.t.strong', null, x.title), h('div.small' + (late ? '.late' : ''), null, (late ? '期限切れ・' : '') + (d ? label(C.iso(d)) + ' ' + d.getHours() + ':' + C.pad(d.getMinutes()) + '・' : '') + (x.assignee ? name(x.assignee) : 'ふたり'))),
      btn('.icon', '×', () => { const { id, title, due_at, assignee, done_at } = x; run(() => api.remove('todos', id), '削除しました', () => api.insert('todos', { id, title, due_at, assignee, done_at })); }, { 'aria-label': x.title + 'を削除' })); };
    const add = () => { const title = t.title.trim(), at = WHEN[t.when][1](); if (!title) return toast('やることを入力してください'); if (t.when === 4 && !at) return toast('日時を選んでください');
      run(async () => { await api.insert('todos', { id: uuid(), title, due_at: at ? new Date(at).toISOString() : null, assignee: t.who }); S.todo = { title: '', when: 0, at: '', who: t.who }; }, '追加しました'); };
    return [h('h1', null, 'ふたりのToDo'),
      h('div.note', null, h('input', { id: 'todo', maxlength: 60, placeholder: 'やることを追加', 'aria-label': 'やること', value: t.title, oninput: (e) => { t.title = e.target.value; } }),
        h('div.g3', null, WHEN.map(([n], i) => pick('.btn', t.when === i, n, () => set({ when: i })))),
        h('span.strong', null, '誰がやる？'), h('div.seg.g3', null, who.map((u) => pick('', t.who === u, u ? name(u) : 'ふたり', () => set({ who: u })))),
        t.when === 4 && h('input', { type: 'datetime-local', id: 'at', 'aria-label': '日時', value: t.at, onchange: (e) => { t.at = e.target.value; } }), btn('.btn.main', '追加する', add)),
      h('div.list', null, open.length ? open.map(line) : h('p.small', null, 'やることはありません。')), done.length > 0 && [h('h2', null, '終わったこと'), h('div.list', null, done.map(line))],
      h('p.small', null, '通知はまだ届きません。忘れたくないものは、iPhoneのリマインダーにも入れてください。')];
  }

  /* ---- 過去の記録（Spend Together のCSV） ---- */
  /* ---- 精算（貸し借りと送金） ---- */
  function viewPay() {
    const o = other(); if (!o) return [h('h1', null, '精算'), h('p', null, 'もう1人がまだ登録されていません。')];
    const A = D.me, B = o.user_id, due = C.settlement(D.totals, A, B), amt = Math.abs(due), from = due > 0 ? B : A, to = due > 0 ? A : B, p = S.pay, set = (x) => { Object.assign(p, x); draw(); };
    const all = D.settlements, open = all.find((s) => s.id.startsWith('open-')), sent = all.filter((s) => s !== open), half = (u) => yen(Math.round(D.totals[u].paid / 2)) + '円', moved = (u) => yen(sent.filter((s) => s.from_user === u).reduce((a, s) => a + s.amount, 0)) + '円';
    const row = (t, a, b) => h('div.payrow', null, h('span', null, t), h('b.num', null, a), h('b.num', null, b)), way = (a, b) => name(a) + ' → ' + name(b);
    if (p) {
      const save = () => {
        const n = num(p.amount); if (!(n > 0 && n < 1e8)) return toast('金額を入れてください');
        if (!p.date || p.date > today()) return toast('日付を選んでください');
        // 開始時の貸し借り：「AがBに返す」は、「BからAに渡っている」のと同じ
        const f = p.open ? p.to : p.from, t = p.open ? p.from : p.to;
        p.newId = p.newId || (p.open ? 'open-' : '') + uuid();
        run(async () => { await api.insert('settlements', { id: p.newId, settled_on: p.date, from_user: f, to_user: t, amount: n }); S.pay = null; }, p.open ? 'これまでの貸し借りを登録しました' : '送金を記録しました');
      };
      return [h('h1', null, p.open ? 'これまでの貸し借り' : '送金を記録'),
        p.open && h('p', null, '前のアプリに残っている、まだ返していない金額を入れてください。'),
        h('div.who', null, h('span.strong', null, p.open ? '誰が返す？' : '誰が送った？'), h('div.seg.g2', null, [[A, B], [B, A]].map(([a, b]) => pick('', p.from === a, way(a, b), () => set({ from: a, to: b }))))),
        h('label', null, '金額', h('input', { id: 'pamount', inputmode: 'numeric', value: p.amount, placeholder: '0', oninput: (e) => { const n = num(e.target.value); p.amount = e.target.value = n ? yen(n) : ''; } })),
        !p.open && h('label', null, '送った日', h('input', { id: 'pdate', type: 'date', value: p.date, max: today(), onchange: (e) => { p.date = e.target.value; } })),
        h('div.g2', null, btn('.btn', 'やめる', () => go({ pay: null })), btn('.btn.main', p.open ? '登録' : '送金を記録', save))];
    }
    return [h('div.row', null, btn('.icon', '‹', () => go({ tab: 'in' }), { 'aria-label': '戻る' }), h('h1', null, '精算')),
      h('div.note' + (due ? '.peach' : '.blue'), null, h('span', null, due ? '今の貸し借り' : '今の貸し借りはありません'), h('div.row.between', null, h('span.strong', null, due ? way(from, to) : '精算済み'), h('span.big.num', null, yen(amt) + '円')), h('span.small', null, due ? name(from) + 'が' + yen(amt) + '円送ると、負担がちょうど同じになります。' : '負担はちょうど同じです。')),
      btn('.btn.main', '送金を記録', () => go({ pay: { from, to, amount: amt ? yen(amt) : '', date: today() } })),
      h('h2', null, '計算のもと'),
      h('div.list', null, row('', name(A), name(B)), open && row('開始時に返す額', open.to_user === A ? yen(open.amount) + '円' : '0円', open.to_user === B ? yen(open.amount) + '円' : '0円'), row('相手の分を立て替え', half(A), half(B)), row('送金した額', moved(A), moved(B))),
      h('p.small', null, '「ふたり」の支払いは半分、「相手の分」は全額を、立て替えとして数えます。前のアプリから取り込んだ記録は、ここには入りません。'),
      h('h2', null, '送金の履歴'),
      sent.length ? h('div.list', null, sent.map((s) => h('div.pay', null, h('div', null, h('div.strong', null, way(s.from_user, s.to_user)), h('div.small', null, label(s.settled_on).replace(/（.*/, '')), s.note && h('span.tag' + (s.note === '精算済み' ? '.done' : ''), null, s.note.replace(/\d+/, (n) => yen(Number(n))))), h('b.num', null, yen(s.amount) + '円'), btn('.icon', '×', () => { run(() => api.remove('settlements', s.id), '送金の記録を消しました', () => api.insert('settlements', { id: s.id, settled_on: s.settled_on, from_user: s.from_user, to_user: s.to_user, amount: s.amount })); }, { 'aria-label': yen(s.amount) + '円の送金を消す' })))) : h('p.small', null, 'まだありません。送金したら「送金を記録」を押してください。'),
      h('h2', null, 'これまでの貸し借り'),
      open ? h('div.row.between', null, h('span', null, '開始時：' + way(open.to_user, open.from_user) + ' ' + yen(open.amount) + '円'), btn('.btn', '取り消す', () => run(() => api.remove('settlements', open.id), '開始時の貸し借りを取り消しました')))
        : [h('p.small', null, '前のアプリで残っている貸し借りがあれば、引き継げます。登録しないと0円から始まります。'), btn('.btn.add', '＋ これまでの貸し借りを登録', () => go({ pay: { open: true, from: A, to: B, amount: '', date: today() } }))]];
  }

  /* ---- 固定費 ---- */
  function viewFix() {
    const r = S.rec, ym = today().slice(0, 7), set = (o) => { Object.assign(r, o); draw(); }, list = [...D.recurring].sort((a, b) => a.day - b.day);
    const next = (x) => { const [y, m] = x.next_month.split('-').map(Number); return x.next_month.slice(0, 7) + '-' + C.pad(Math.min(x.day, new Date(y, m, 0).getDate())); };
    const done = (x) => D.expenses.some((e) => e.spent_on.slice(0, 7) === ym && (e.id.startsWith('rc-' + x.id + '-') || (e.category_id === x.category_id && e.memo === x.memo)));
    const per = (f) => Math.round(list.filter(f).reduce((a, x) => a + x.amount / (x.every || 1), 0));
    const EVERY = [[1, '毎月'], [2, '2か月ごと'], [3, '3か月ごと'], [6, '半年ごと'], [12, '1年ごと']], cyc = (x) => (EVERY.find(([v]) => v === (x.every || 1)) || [0, x.every + 'か月ごと'])[1];
    if (r) {
      const opts = D.categories.filter((c) => !c.hidden || c.id === r.cat).sort((a, b) => (b.kind === 'fixed') - (a.kind === 'fixed'));
      const saveRec = () => {
        const amount = num(r.amount), day = num(r.day);
        if (!(amount > 0 && amount < 1e8)) return toast(r.kari ? '仮の金額を入れてください' : '金額を入れてください');
        if (!r.cat) return toast('費目を選んでください');
        if (!(day >= 1 && day <= 31)) return toast('日付は1〜31で入れてください');
        const row = { category_id: r.cat, memo: r.memo.trim(), amount, day, paid_by: r.payer, every: r.every, provisional: r.kari };
        run(async () => { if (r.id) await api.update('recurring', r.id, row); else { r.newId = r.newId || uuid(); await api.insert('recurring', { id: r.newId, ...row, next_month: C.addMonth(ym, r.next ? 1 : 0) + '-01' }); } S.rec = null; }, '固定費を保存しました');
      };
      return [h('h1', null, r.id ? '固定費を変更' : '固定費を登録'),
        h('label', null, '名前', h('input', { id: 'rmemo', maxlength: 60, placeholder: '例：保育料', value: r.memo, oninput: (e) => { r.memo = e.target.value; } })),
        h('div.who', null, h('span.strong', null, '金額は？'), h('div.seg.g2', null, pick('', !r.kari, '毎回同じ', () => set({ kari: false })), pick('', r.kari, '毎回変わる', () => set({ kari: true }))), r.kari && h('p.small', null, '仮の金額で記録し「仮」と表示します。請求が来たら、入力画面で確定できます。')),
        h('div.g2', null, h('label', null, r.kari ? '仮の金額' : '金額', h('input', { id: 'ramount', inputmode: 'numeric', value: r.amount, oninput: (e) => { r.amount = e.target.value; } })), h('label', null, '何日に払う？', h('input', { id: 'rday', inputmode: 'numeric', maxlength: 2, value: r.day, oninput: (e) => { r.day = e.target.value; } }))),
        h('div.g2', null, h('label', null, '間隔', h('select', { id: 'revery', onchange: (e) => { r.every = Number(e.target.value); } }, EVERY.map(([v, t]) => h('option', { value: v, selected: r.every === v }, t)))), h('label', null, '費目', h('select', { id: 'rcat', onchange: (e) => { r.cat = e.target.value; } }, !r.cat && h('option', { value: '', selected: true }, '選んでください'), opts.map((c) => h('option', { value: c.id, selected: r.cat === c.id }, ico(c) + ' ' + c.name))))),
        h('div.who', null, h('span.strong', null, '誰が払う？'), h('div.seg.g3', null, people().map((u) => pick('', r.payer === u, name(u), () => set({ payer: u }))), pick('', r.payer === null, '共通', () => set({ payer: null }))), h('p.small', null, burden({ payer: r.payer, forr: null }))),
        !r.id && h('div.who', null, h('span.strong', null, 'いつから？'), h('div.seg.g2', null, pick('', !r.next, '今月分から', () => set({ next: false })), pick('', r.next, '来月分から', () => set({ next: true })))),
        h('div.g2', null, btn('.btn', 'やめる', () => go({ rec: null })), btn('.btn.main', '保存', saveRec)),
        r.id && btn('.btn.bad', 'この固定費をやめる', () => run(async () => { await api.remove('recurring', r.id); S.rec = null; }, '固定費をやめました。記録済みの分は残ります。'))];
    }
    return [h('h1', null, '毎月の固定費'),
      list.length > 0 && h('div.note.blue', null, h('div.row.between', null, h('span', null, '1か月あたり 約'), h('span.mid.num', null, yen(per(() => true)) + '円')), h('div.small', null, '金額が同じもの ' + yen(per((x) => !x.provisional)) + '円 ＋ 仮の金額 ' + yen(per((x) => x.provisional)) + '円')),
      list.length ? h('div.list', null, list.map((x) => { const c = cats[x.category_id]; return h('button.tx', { type: 'button', onclick: () => go({ rec: { id: x.id, cat: x.category_id, memo: x.memo, amount: yen(x.amount), day: String(x.day), payer: x.paid_by, every: x.every || 1, kari: !!x.provisional } }) },
        h('b.num', null, String(x.day), h('small', null, '日')), h('span.row', null, h('span.emo', { 'aria-hidden': 'true' }, ico({ ...c, ...(c.icon ? {} : { name: x.memo && guess(x.memo) !== '🏷️' ? x.memo : c.name }) })), h('span', null, h('div', null, x.memo || c.name), h('div.small', null, cyc(x) + '・' + name(x.paid_by)), h('div.small', null, (done(x) ? mon(ym) + '分は記録済み・' : '') + '次回 ' + Number(next(x).slice(5, 7)) + '/' + Number(next(x).slice(8))))), h('span.num', null, x.provisional && kari(), yen(x.amount))); })) : h('p.small', null, 'まだ登録がありません。家賃や保育料などを登録すると、自動で記録されます。'),
      btn('.btn.add', '＋ 固定費を登録', () => go({ rec: { id: null, cat: null, memo: '', amount: '', day: '1', payer: D.me, every: 1, kari: false, next: false } })),
      h('p.small', null, '決めた日を過ぎてアプリを開くと、自動で記録されます。押すと変更できます。「仮」の金額は、確定するたびに前回の金額に変わります。')];
  }

  /* ---- CSV ---- */
  async function saveCsv() {
    const who = (id) => (id === null || id === undefined ? '共通' : name(id));
    const rows = [['日付', '種類', '費目', '金額', 'メモ', '誰が払った', '誰のため', '状態'], ...[...D.expenses].sort((a, b) => (a.spent_on < b.spent_on ? -1 : 1)).map((e) => { const c = cats[e.category_id] || { kind: 'normal', name: 'その他' }; return [e.spent_on, KNAME[c.kind], c.name, e.amount, e.memo, who(e.paid_by), e.paid_for ? name(e.paid_for) : 'ふたり', e.provisional ? '仮' : '']; })];
    const file = new File([C.csv(rows)], '家計簿_' + today() + '.csv', { type: 'text/csv' });
    if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast('書き出せませんでした'); } return; }
    const a = h('a', { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('CSVを書き出しました');
  }

  /* ---- 設定 ---- */
  function viewSet() {
    const me = D.members.find((m) => m.user_id === D.me), s = (S.set = S.set || { name: me.name, budget: D.house.budget ? yen(D.house.budget) : '', kind: 'normal', edit: null, cname: '' }), set = (o) => { Object.assign(s, o); draw(); };
    const field = (id, k, extra) => h('input', { id, value: s[k], oninput: (e) => { s[k] = e.target.value; }, ...extra });
    return [h('h1', null, '設定'),
      h('label', null, '自分の表示名', h('div.row', null, field('myname', 'name', { maxlength: 10 }), btn('.btn.main', '保存', () => { const n = s.name.trim(); if (n) run(() => api.update('members', D.me, { name: n }), '表示名を保存しました'); }))),
      h('label', null, '普段の支出の予算（月）', h('div.row', null, field('budget', 'budget', { inputmode: 'numeric', placeholder: '例：140000' }), btn('.btn.main', '保存', () => { const b = num(s.budget); if (b > 99999999) return toast('金額が大きすぎます'); run(() => api.update('households', D.house.id, { budget: b }), '予算を保存しました'); }))),
      h('h2', null, '費目の名前とアイコン'), h('div.seg.g3', null, KINDS.map(([k, t]) => pick('', s.kind === k, t, () => set({ kind: k, edit: null })))),
      h('div.list', null, D.categories.filter((c) => c.kind === s.kind).map((c) => s.edit === c.id ? h('div.row', { css: { padding: '8px 0' } }, field('cicon', 'cicon', { maxlength: 8, class: 'emoin', 'aria-label': 'アイコン（絵文字）' }), field('cname', 'cname', { maxlength: 10, class: 'grow', 'aria-label': '費目の名前' }), btn('.btn.main', '保存', () => { const n = s.cname.trim(); if (n) run(async () => { await api.update('categories', c.id, { icon: s.cicon.trim(), name: n }); s.edit = null; }, '費目を変えました'); }), btn('.icon', '×', () => set({ edit: null }), { 'aria-label': 'やめる' }))
        : h('div.row.between', { css: { padding: '6px 0' } }, h('span.strong' + (c.hidden ? '.small' : ''), null, ico(c) + ' ' + c.name + (c.hidden ? '（非表示）' : '')), h('span.row', null, btn('.btn', '変更', () => set({ edit: c.id, cname: c.name, cicon: ico(c) }), { 'aria-label': c.name + 'の名前とアイコンを変える' }), btn('.btn', c.hidden ? '表示する' : '隠す', () => { if (!c.hidden && D.categories.filter((x) => x.kind === c.kind && !x.hidden).length < 2) return toast('最後の1つは隠せません'); run(() => api.update('categories', c.id, { hidden: !c.hidden })); }))))),
      
      h('h2', null, 'CSVで書き出す'), h('p.small', null, 'すべての記録を1つのファイルにします。ExcelやNumbersで開けます。'), btn('.btn', hasPast ? 'CSVを書き出す（' + yen(D.expenses.length) + '件）' : '過去の記録を読み込み中…', saveCsv, { disabled: !hasPast }),
      h('h2', null, '記録の保存先'), h('p.small', null, '記録は、このアプリのスプレッドシートに保存されています。金額やメモは表で直接直せます。費目や表示名を変えるときは、表ではなく、この画面から変えてください。控えが必要なときは、スプレッドシートの「ファイル」→「ダウンロード」で保存できます。')];
  }

  /* ---- 全体 ---- */
  const TABS = [['in', '入力', 'M12 5v14M5 12h14', viewIn], ['ana', '分析', 'M4 20V11M10 20V4M16 20v-7M21 20H3', viewAna], ['list', '明細', 'M5 6h14M5 12h14M5 18h9', viewList], ['pay', '精算', 'M4 8h15l-4-4M20 16H5l4 4', viewPay], ['fix', '固定費', 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4', viewFix], ['todo', 'ToDo', 'M4 12l5 5L20 6', viewTodo], ['set', '設定', 'M4 8h9M19 8h1M4 16h1M11 16h9M13 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0', viewSet]];
  let drawn = '';
  const go = (o) => { Object.assign(S, o); draw(); };
  function draw() {
    if (!D) return message('読み込めませんでした。');
    if (D.outsider) return message('この家計簿には登録されていません。');
    const old = app.querySelector('main'), at = old && drawn === S.tab ? old.scrollTop : 0, focus = document.activeElement && document.activeElement.id;
    const main = h('main', null, api.demo && S.tab !== 'ana' && h('div.demo', null, 'お試しモード：数字は架空で、閉じると消えます'), TABS.find((t) => t[0] === S.tab)[3]());
    app.replaceChildren(main, h('nav', { 'aria-label': '画面' }, TABS.filter(([k]) => k !== 'pay').map(([k, n, d]) => h('button', { type: 'button', 'aria-pressed': String(S.tab === k), onclick: () => { if (S.tab === 'in' && S.f.id && k !== 'in') S.f = blank(); go({ tab: k, rec: null, set: null, pay: null, q: '' }); } }, icon(d), n))));
    main.scrollTop = at; drawn = S.tab;
    const ms = main.querySelector('.months');
    if (ms) { const w = ms.scrollWidth; if (S.mx === undefined || S.mx === null) S.mx = w; else if (S.mw && S.mw !== w) S.mx += w - S.mw; S.mw = w; ms.scrollLeft = S.mx; }
    if (focus && focus !== 'app') { const el = document.getElementById(focus); if (el) el.focus({ preventScroll: true }); }
  }
  function message(text, out) { app.replaceChildren(h('main', null, h('div.form', null, h('h1', null, 'ふたりの家計簿'), h('p', null, text), btn('.btn.main', 'もう一度開く', () => { app.replaceChildren(h('p.wait', null, '読み込んでいます…')); start(); })))); }
  async function start() {
    api = window.openData();
    if (!api) return askKey();
    const last = api.last && api.last();
    if (last) { try { apply(last); draw(); } catch { D = null; S.f = null; } }
    if (D) return refresh(true);
    try { await load(); draw(); loadPast(); } catch (e) { if (/badkey/.test(String(e && e.message))) return askKey('この専用リンクは使えなくなっています。新しいリンクを貼ってください。'); message(reason(e)); }
  }
  function askKey(text) {
    const input = h('input', { id: 'key', placeholder: '専用リンクを貼る', 'aria-label': '専用リンク', autocomplete: 'off', autocapitalize: 'off' });
    app.replaceChildren(h('main', null, h('div.form', null, h('h1', null, 'ふたりの家計簿'), h('p', null, text || '自分の専用リンクから開いてください。リンクをコピーしてあるときは、ここに貼っても開けます。'), input, btn('.btn.main', '開く', () => { if (!window.Key.use(input.value)) return toast('専用リンクの全体を貼ってください'); app.replaceChildren(h('p.wait', null, '読み込んでいます…')); start(); }))));
  }
  // 開き直したとき、相手の記録を取り込む。入力中の内容は消さない
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !D || D.outsider || api.demo || S.busy) return;
    refresh(false);
  });
  // 前の内容を出したまま、裏で最新にする。入力中の内容は消さない
  async function refresh(first) {
    const was = loadedOn, before = JSON.stringify(D);
    app.classList.add('sync');
    try { await load(); if (D && was !== today() && S.f && !S.f.id && !S.f.digits) { S.f = blank(); S.ym = S.lym = today().slice(0, 7); } const el = document.activeElement; if (JSON.stringify(D) !== before || was !== today()) { if (!el || !/INPUT|SELECT/.test(el.tagName)) draw(); } }
    catch (e) {
      if (/badkey/.test(String(e && e.message))) { D = null; return askKey('この専用リンクは使えなくなっています。新しいリンクを貼ってください。'); }
      if (first) toast('最新の内容に更新できませんでした。前回の内容を表示しています。');
    } finally { app.classList.remove('sync'); }
    loadPast();
  }
  // 古い記録は、画面が使えるようになってから裏で読む
  async function loadPast() {
    if (!api.getPast || !D || D.outsider || (hasPast && pastOn === today())) return;
    const typing = () => { const el = document.activeElement; return S.busy || (el && /INPUT|SELECT/.test(el.tagName)); };
    try { await api.getPast(); pastOn = today(); const from = D.since || C.addMonth(today().slice(0, 7), -11) + '-01', had = hasPast ? D.expenses.length : -1; hasPast = true; D.expenses = D.expenses.filter((e) => e.spent_on >= from).concat(api.past().list.filter((e) => e.spent_on < from)); if (!typing() && (S.tab === 'ana' || S.tab === 'list' || S.tab === 'set') && had !== D.expenses.length) draw(); } catch { /* 次に開いたときに読む */ }
  }
  window.addEventListener('hashchange', () => location.reload());
  start();
})();
