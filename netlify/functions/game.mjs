// Live quiz backend: rooms, players and answers in Netlify Blobs.
// One answer = one key, so simultaneous answers never overwrite each other.
import { getStore } from '@netlify/blobs';

const QUESTION_MS = 25000; // 20s on screen + a little grace for slow phones
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => (b % 36).toString(36)).join('');
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

export default async (req) => {
  const store = getStore({ name: 'quiz', consistency: 'strong' });
  const url = new URL(req.url);
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
  const { action } = body;
  const room = clean(body.room, 6).replace(/\D/g, '');
  const getState = async () => room ? await store.get(`s/${room}`, { type: 'json' }) : null;

  if (action === 'create') {
    let code = '';
    for (let i = 0; i < 20; i++) {
      code = String(1000 + Math.floor(Math.random() * 9000));
      if (!(await store.get(`s/${code}`))) break;
    }
    const secret = rid(16);
    await store.setJSON(`s/${code}`, { phase: 'lobby', q: -1, secret, created: Date.now() });
    return json({ room: code, secret });
  }

  const st = await getState();
  if (!st) return json({ error: 'החדר לא נמצא. בדקו את הקוד.' }, 404);

  if (action === 'state') {
    const { secret, ...pub } = st;
    return json({ ...pub, now: Date.now() });
  }

  if (action === 'join') {
    const name = clean(body.name, 24);
    if (!name) return json({ error: 'כתבו שם' }, 400);
    const pid = rid(8);
    await store.set(`p/${room}/${pid}/${encodeURIComponent(name)}`, '1');
    return json({ pid, name });
  }

  if (action === 'answer') {
    const pid = clean(body.pid, 12), q = Number(body.q), choice = Number(body.choice);
    if (st.phase !== 'question' || st.q !== q) return json({ error: 'השאלה כבר נסגרה' }, 409);
    const ms = Date.now() - st.startedAt;
    if (ms > QUESTION_MS) return json({ error: 'הזמן נגמר' }, 409);
    const prev = await store.list({ prefix: `a/${room}/${q}/${pid}/` });
    if (prev.blobs.length) return json({ ok: true, already: true });
    await store.set(`a/${room}/${q}/${pid}/${choice}/${ms}`, '1');
    return json({ ok: true });
  }

  // ---- host only ----
  if (body.secret !== st.secret) return json({ error: 'אין הרשאה' }, 403);

  if (action === 'host') {
    const next = { ...st, phase: clean(body.phase, 10), q: Number(body.q) };
    if (next.phase === 'question') next.startedAt = Date.now();
    for (const k of ['a', 'why', 'top', 'total', 'count', 'key']) if (k in body) next[k] = body[k]; else delete next[k];
    await store.setJSON(`s/${room}`, next);
    return json({ ok: true });
  }

  if (action === 'results') {
    const players = (await store.list({ prefix: `p/${room}/` })).blobs.map(b => {
      const [, , pid, name] = b.key.split('/');
      return { pid, name: decodeURIComponent(name) };
    });
    const answers = (await store.list({ prefix: `a/${room}/` })).blobs.map(b => {
      const [, , q, pid, choice, ms] = b.key.split('/');
      return { q: +q, pid, choice: +choice, ms: +ms };
    });
    return json({ players, answers });
  }

  return json({ error: 'פעולה לא מוכרת' }, 400);
};

export const config = { path: '/api/game' };
