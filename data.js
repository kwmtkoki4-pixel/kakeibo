// データの読み書き。config.js が空なら、保存されない「お試しモード」で動く
(function () {
  const C = window.Calc, SPAN = 11;
  const since = () => C.addMonth(C.iso(new Date()).slice(0, 7), -SPAN) + '-01';

  // スプレッドシートとのやり取り。書き込みの返事に最新の状態が入っているので、それを次の読み込みに使う
  function gas(key) {
    const call = async (fn, ...args) => {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), fn === 'receipt' ? 120000 : 45000);
      let out;
      try {
        // 合鍵はURLではなく本文で送る（通信の記録に残さないため）
        const res = await fetch(window.API, { method: 'POST', body: JSON.stringify({ key, fn, args }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: stop.signal });
        out = JSON.parse(await res.text());
      } catch { throw new Error('NetworkError: 通信できませんでした'); } finally { clearTimeout(timer); }
      if (!out.ok) { if (out.error === 'badkey') forget(); throw new Error(out.error); }
      if (out.data && out.data.expenses) try { localStorage.setItem(SAVED, JSON.stringify({ k: key, d: out.data })); } catch { /* 控えを残せないときは、毎回読み込む */ }
      return out.data;
    };
    // 前回の内容の控え。開いた瞬間に出すためだけに使い、鍵が違えば使わない
    const SAVED = 'futari-kakeibo-last', PAST = 'futari-kakeibo-past', forget = () => { try { localStorage.removeItem(SAVED); localStorage.removeItem(PAST); } catch { /* なし */ } };
    let fresh = null;
    const write = async (op, table, id, row) => { fresh = await call('write', op, table, id, row); if (past && ((table === 'expenses' && (past.rows.some((r) => r[0] === id) || (row && row.spent_on && row.spent_on < past.since))) || (table === 'categories' && row && row.name))) await getPast(); };
    // 直近12か月より前の記録。めったに変わらないので、控えを使い、開くたびに裏で1回だけ取り直す
    let past = null;
    const okPast = (x) => x && typeof x.since === 'string' && Array.isArray(x.rows) && Array.isArray(x.dict);
    async function getPast() { const x = await call('older'); if (!okPast(x)) throw new Error('過去の記録を読めませんでした'); past = x; try { localStorage.setItem(PAST, JSON.stringify({ k: key, d: x })); } catch { /* 控えなしでも動く */ } }
    try { const x = JSON.parse(localStorage.getItem(PAST) || 'null'); if (x && x.k === key && okPast(x.d)) past = x.d; } catch { /* こわれた控えは使わない */ }
    return {
      demo: false, getPast,
      receipt: (img, careful) => call('receipt', img, !!careful),
      async batch(list) { fresh = await call('batch', list); if (past && list.some(([, , x]) => x && x.spent_on < past.since)) await getPast(); },
      past: () => (past ? { since: past.since, list: past.rows.map(([id, spent_on, c, amount, memo, by, to, kari]) => ({ id, spent_on, category_id: past.dict[c], amount, memo, paid_by: past.dict[by], paid_for: past.dict[to], provisional: !!kari })) } : null),
      last() { try { const x = JSON.parse(localStorage.getItem(SAVED) || 'null'); if (x && x.k === key && x.d && Array.isArray(x.d.expenses) && Array.isArray(x.d.members) && Array.isArray(x.d.categories)) return x.d; } catch { /* こわれた控えは使わない */ } forget(); return null; },
      async load() { if (fresh) { const d = fresh; fresh = null; return d; } return call('load'); },
      insert: (t, row) => write('insert', t, row.id, row),
      update: (t, id, patch) => write('update', t, id, patch),
      remove: (t, id) => write('remove', t, id, null),
      async importHistory(x) { fresh = await call('importHistory', x); return fresh.imported; },
    };
  }

  // 合鍵：専用リンクの # の後ろ。ホーム画面に追加したときも残るよう、アドレスはそのままにする
  const KEY = /^[\w-]{40,60}$/, STORE = 'futari-kakeibo-key';
  const pick = (text) => { const m = /#k=([\w-]+)/.exec(String(text)); return m && KEY.test(m[1]) ? m[1] : ''; };
  window.Key = {
    get() { const k = pick(location.hash); if (k) { try { localStorage.setItem(STORE, k); } catch { /* 保存できない設定でも、リンクからは開ける */ } return k; } try { return KEY.test(localStorage.getItem(STORE) || '') ? localStorage.getItem(STORE) : ''; } catch { return ''; } },
    use(text) { const k = pick(text); if (!k) return false; try { localStorage.setItem(STORE, k); } catch { /* 同上 */ } history.replaceState(null, '', '#k=' + k); return true; },
  };

  function demo() {
    const today = C.iso(new Date()), ym = today.slice(0, 7), A = 'demo-a', B = 'demo-b';
    let n = 0;
    const id = () => 'd' + ++n;
    const cat = (kind, names, owner = null) => names.map((name, i) => ({ id: id(), kind, name, owner, sort: i, hidden: false }));
    const db = {
      members: [{ user_id: A, name: '夫', sort: 1 }, { user_id: B, name: '妻', sort: 2 }], households: [{ id: 'h', budget: 140000 }],
      categories: [...cat('normal', ['食費', '外食', '日用品', 'こども', '交通', '光熱費', '娯楽']), ...cat('special', ['車', '家電', 'お祝い', '旅行', '医療', 'その他']), ...cat('fixed', ['家賃', '保険', '通信', '駐車場'])],
      expenses: [], recurring: [], settlements: [], todos: [],
    };
    const find = (kind, name) => db.categories.find((c) => c.kind === kind && c.name === name).id;
    const put = (m, day, kind, name, amount, memo, paid_by) => { const spent_on = m + '-' + C.pad(day); if (spent_on <= today) db.expenses.push({ id: id(), spent_on, amount, category_id: find(kind, name), memo, paid_by }); };
    for (let back = 6; back >= 0; back--) {
      const m = C.addMonth(ym, -back), w = [0, 900, -700, 400, -300, 600, 0][back];
      [['家賃', 110000], ['保険', 14000], ['通信', 12000], ['駐車場', 12000]].forEach(([c, v]) => put(m, 1, 'fixed', c, v, '', null));
      [2, 6, 10, 14, 18, 22, 26].forEach((d, i) => put(m, d, 'normal', '食費', 7400 + w + i * 90, 'スーパー', i % 2 ? A : B));
      [[5, 4200, 'ファミレス'], [12, 5100, '焼肉'], [21, 5700, '寿司']].forEach(([d, v, t], i) => put(m, d, 'normal', '外食', v + w, t, i ? A : B));
      [[4, 4600], [16, 6300]].forEach(([d, v]) => put(m, d, 'normal', '日用品', v + w, 'ドラッグストア', B));
      [[8, 8200, '服'], [20, 9600, 'おむつ']].forEach(([d, v, t]) => put(m, d, 'normal', 'こども', v + w, t, B));
      put(m, 9, 'normal', '交通', 8800 + w, 'ガソリン', A); put(m, 25, 'normal', '光熱費', 15600 + w, '電気とガス', null); put(m, 15, 'normal', '娯楽', 10800 + w, '映画と本', A);
      if (back === 4) put(m, 11, 'special', '旅行', 30000, '帰省', A);
      if (back === 1) { put(m, 7, 'special', '車', 58000, '車検', A); put(m, 19, 'special', '家電', 15000, '修理', B); put(m, 23, 'normal', '外食', 12000, '記念日の食事', A); }
    }
    [['家賃', '家賃', 'fixed', 110000, 27, null, false], ['保育料', 'こども', 'normal', 20000, 5, B, true], ['水道代', '光熱費', 'normal', 5600, 14, A, true, 2]].forEach(([memo, c, kind, amount, day, paid_by, provisional, every]) => db.recurring.push({ id: id(), memo, category_id: find(kind, c), amount, day, paid_by, provisional, every: every || 1, next_month: C.addMonth(ym, 1) }));
    db.expenses.push({ id: id(), spent_on: today, amount: 15600, category_id: find('normal', '光熱費'), memo: 'ガス代', paid_by: A, paid_for: null, provisional: true });
    const at = (d, h) => new Date(C.addDay(today, d) + 'T' + C.pad(h) + ':00:00').toISOString();
    db.todos.push({ id: id(), title: 'ごみ袋を買う', due_at: at(0, 19), assignee: B, done_at: null }, { id: id(), title: '役所の書類を出す', due_at: at(1, 9), assignee: A, done_at: null }, { id: id(), title: '年末の買い出しリスト', due_at: null, assignee: null, done_at: null });
    const order = (a, b) => (a.spent_on < b.spent_on ? 1 : a.spent_on > b.spent_on ? -1 : 0);
    const copy = (v) => JSON.parse(JSON.stringify(v));
    return {
      demo: true, async importHistory() { throw new Error('お試しモードでは取り込めません'); }, async session() { return {}; }, async signIn() {}, async signOut() {}, async setPassword() {},
      async load() {
        const t = {};
        for (const u of [A, B]) t[u] = { paid: 0, sent: 0, received: 0 };
        db.expenses.forEach((e) => { if (e.paid_by && e.spent_on.slice(0, 7) === ym) t[e.paid_by].paid += !e.paid_for ? e.amount : e.paid_for === e.paid_by ? 0 : e.amount * 2; });
        db.settlements.forEach((s) => { t[s.from_user].sent += s.amount; t[s.to_user].received += s.amount; });
        return copy({ me: A, members: db.members, house: db.households[0], categories: db.categories, expenses: db.expenses.sort(order), recurring: db.recurring, settlements: [...db.settlements].reverse(), todos: db.todos, totals: t, first: db.expenses.map((e) => e.spent_on).sort()[0] });
      },
      async insert(table, row) { db[table].unshift(copy({ id: id(), owner: null, hidden: false, sort: 100, done_at: null, ...row })); },
      async update(table, key, patch) { Object.assign(db[table].find((r) => (r.user_id || r.id) === key), patch); },
      async remove(table, key) { db[table] = db[table].filter((r) => r.id !== key); },
    };
  }

  window.openData = () => { if (location.hash === '#demo') return demo(); const k = window.Key.get(); return k ? gas(k) : null; };
})();
