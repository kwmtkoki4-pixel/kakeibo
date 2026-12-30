// 計算だけを集めたファイル（画面にもデータベースにも触らない）
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
  const addDay = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
  const KIND = { special: '特別費', fixed: '固定費' };

  // 費目ごとの合計。特別費と固定費は、それぞれ1つにまとめる
  function totals(expenses, cats, ym, maxDay) {
    const out = {};
    for (const e of expenses) {
      if (e.spent_on.slice(0, 7) !== ym || (maxDay && Number(e.spent_on.slice(8)) > maxDay)) continue;
      const c = cats[e.category_id], k = c && c.kind === 'normal' ? c.id : c ? c.kind : 'other';
      out[k] = (out[k] || 0) + e.amount;
    }
    return out;
  }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

  // 記録が丸ごとそろっている最初の月（月の途中から使い始めた月は比較に使わない）
  function firstFullMonth(first) {
    if (!first) return null;
    const ym = first.slice(0, 7);
    return Number(first.slice(8)) <= 3 ? ym : addMonth(ym, 1);
  }

  function analyze({ expenses, cats, ym, today, first, withoutSpecial }) {
    const live = ym === today.slice(0, 7), maxDay = live ? Number(today.slice(8)) : 0;
    const full = firstFullMonth(first);
    const base = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => addMonth(ym, -n)).filter((m) => full && m >= full);
    const now = totals(expenses, cats, ym, maxDay), past = base.map((m) => totals(expenses, cats, m, maxDay));
    const keys = new Set([now, ...past].flatMap(Object.keys));
    if (withoutSpecial) keys.delete('special');
    const rows = [...keys].map((k) => {
      const usual = past.length ? Math.round(past.reduce((a, p) => a + (p[k] || 0), 0) / past.length) : null;
      return { key: k, name: KIND[k] || (cats[k] && cats[k].name) || 'その他', now: now[k] || 0, usual, diff: usual === null ? null : (now[k] || 0) - usual };
    }).sort((a, b) => (base.length ? b.diff - a.diff : b.now - a.now));
    const total = rows.reduce((a, r) => a + r.now, 0), diff = base.length ? rows.reduce((a, r) => a + r.diff, 0) : null;
    return { live, maxDay, base, rows, total, diff, verdict: verdict(rows, diff, total) };
  }

  const yen = (n) => Math.round(n).toLocaleString('ja-JP');
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + yen(Math.abs(n));

  function verdict(rows, diff, total) {
    if (!total) return 'この月の記録はまだありません。';
    if (diff === null) return '比べられる月がまだありません。1か月分の記録がそろうと、増えた理由が出ます。';
    const sp = rows.find((r) => r.key === 'special'), up = rows.find((r) => r.key !== 'special' && r.diff > 0), rest = diff - (sp ? sp.diff : 0);
    if (diff <= 0) return (diff ? 'いつもより抑えられています。' : 'いつもと同じくらいです。') + (up ? 'ただし' + up.name + 'は少し多めです。' : '');
    if (sp && sp.diff > 0 && sp.diff >= diff / 2) return '増えた主な理由は特別費です。それ以外は' + signed(rest) + '円' + (rest > 0 && up ? 'で、' + up.name + 'が一番増えました。' : 'です。');
    return '増えた主な理由は' + (up || sp).name + 'です。';
  }

  // 折半の残り。プラスなら「相手から自分へ」、マイナスなら「自分から相手へ」
  function settlement(t, me, other) {
    const a = t[me], b = t[other];
    if (!a || !b) return 0;
    return Math.trunc((a.paid - b.paid) / 2 + a.sent - a.received) || 0;
  }

  // レシート：印字の金額（税抜・税込どちらでも）を、合計とぴったり合うように割り振る
  function split(items, total, discount) {
    const net = items.reduce((a, i) => a + i.amount, 0), gross = items.reduce((a, i) => a + i.amount * (1 + i.rate / 100), 0), goal = total || Math.round(net);
    const far = (v) => Math.abs(v - (discount || 0) - goal), taxed = far(gross) < far(net), w = items.map((i) => (taxed ? i.amount * (1 + i.rate / 100) : i.amount)), all = taxed ? gross : net;
    if (!(all > 0)) return { each: items.map(() => 0), gap: goal };
    const raw = w.map((v) => v / all * goal), each = raw.map(Math.floor), left = goal - each.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => { each[i]++; });
    return { each, gap: Math.round(goal - (all - (discount || 0))) };
  }

  function csv(rows) {
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  root.Calc = { iso, pad, addMonth, addDay, totals, sum, analyze, firstFullMonth, settlement, split, csv, yen, signed };
})(typeof window === 'undefined' ? globalThis : window);
