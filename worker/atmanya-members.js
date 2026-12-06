// Ātmanya Yoga member accounts API (Cloudflare Worker + D1)
// Public endpoints: /api/signup, /api/login, /api/logout
// Authenticated endpoints: /api/me, /api/profile, /api/registration, /api/payment, /api/class

const COOKIE = 'atm_session';
const MAX_AGE = 60 * 60 * 24 * 30;
const ALLOWED_ORIGINS = [
  'https://www.atmanyayoga.in',
  'https://atmanyayoga.in',
  'http://localhost:8765',
  'http://127.0.0.1:8765'
];

function cors(req) {
  const origin = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : 'https://www.atmanyayoga.in',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin'
  };
}

function json(req, data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extra
    }
  });
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}
function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  return bytes;
}

async function hashPassword(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  return toHex(salt) + ':' + toHex(bits);
}

async function verifyPassword(password, stored) {
  if (!stored || stored.indexOf(':') === -1) return false;
  const saltHex = stored.split(':')[0];
  return (await hashPassword(password, saltHex)) === stored;
}

function tokenFrom(req) {
  const cookie = req.headers.get('Cookie') || '';
  const match = cookie.match(/(?:^|;\s*)atm_session=([^;]+)/);
  return match ? match[1] : null;
}

function sessionCookie(token) {
  return COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=None; Domain=.atmanyayoga.in; Max-Age=' + MAX_AGE;
}
function clearCookie() {
  return COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=None; Domain=.atmanyayoga.in; Max-Age=0';
}

async function createSession(env, userId) {
  const token = crypto.randomUUID() + toHex(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, userId, Date.now() + MAX_AGE * 1000).run();
  return token;
}

async function currentUser(req, env) {
  const token = tokenFrom(req);
  if (!token) return null;
  const session = await env.DB.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').bind(token).first();
  if (!session || session.expires_at < Date.now()) return null;
  return await env.DB.prepare('SELECT id, email, name, phone, created_at FROM users WHERE id = ?').bind(session.user_id).first() || null;
}

function text(value) {
  return String(value === undefined || value === null ? '' : value).trim();
}

async function signup(req, env) {
  const b = await req.json();
  const name = text(b.name);
  const email = text(b.email).toLowerCase();
  const password = String(b.password || '');
  const phone = text(b.phone);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    return json(req, { error: 'Please enter your name, a valid email and a password of at least 8 characters.' }, 400);
  }
  if (await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()) {
    return json(req, { error: 'An account with this email already exists. Please sign in.' }, 409);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare('INSERT INTO users (id, email, name, phone, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, email, name, phone, await hashPassword(password), now).run();
  await env.DB.prepare('INSERT INTO profiles (user_id, country, city, time_zone, level, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, '', '', '', '', '', now).run();
  const token = await createSession(env, id);
  return json(req, { user: { id, email, name, phone } }, 201, { 'Set-Cookie': sessionCookie(token) });
}

async function login(req, env) {
  const b = await req.json();
  const email = text(b.email).toLowerCase();
  const password = String(b.password || '');
  const user = await env.DB.prepare('SELECT id, email, name, phone, password_hash FROM users WHERE email = ?').bind(email).first();
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return json(req, { error: 'Incorrect email or password.' }, 401);
  }
  const token = await createSession(env, user.id);
  return json(req, { user: { id: user.id, email: user.email, name: user.name, phone: user.phone } }, 200, { 'Set-Cookie': sessionCookie(token) });
}

async function logout(req, env) {
  const token = tokenFrom(req);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  return json(req, { ok: true }, 200, { 'Set-Cookie': clearCookie() });
}

async function me(req, env) {
  const user = await currentUser(req, env);
  if (!user) return json(req, { error: 'Please sign in to view your account.' }, 401);
  const profile = await env.DB.prepare('SELECT country, city, time_zone, level, notes FROM profiles WHERE user_id = ?').bind(user.id).first() || {};
  const registrations = await env.DB.prepare('SELECT * FROM registrations WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all();
  const payments = await env.DB.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all();
  const classes = await env.DB.prepare('SELECT * FROM classes WHERE user_id = ? ORDER BY created_at DESC').bind(user.id).all();
  return json(req, {
    user, profile,
    registrations: registrations.results || [],
    payments: payments.results || [],
    classes: classes.results || []
  });
}

async function updateProfile(req, env) {
  const user = await currentUser(req, env);
  if (!user) return json(req, { error: 'Please sign in.' }, 401);
  const b = await req.json();
  const name = b.name !== undefined ? text(b.name) : user.name;
  const phone = b.phone !== undefined ? text(b.phone) : (user.phone || '');
  const country = text(b.country);
  const city = text(b.city);
  const timeZone = text(b.time_zone);
  const level = text(b.level);
  const notes = text(b.notes);
  await env.DB.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').bind(name, phone, user.id).run();
  await env.DB.prepare(
    'INSERT INTO profiles (user_id, country, city, time_zone, level, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT(user_id) DO UPDATE SET country = excluded.country, city = excluded.city, time_zone = excluded.time_zone, level = excluded.level, notes = excluded.notes, updated_at = excluded.updated_at'
  ).bind(user.id, country, city, timeZone, level, notes, new Date().toISOString()).run();
  return json(req, { ok: true, user: { name, phone }, profile: { country, city, time_zone: timeZone, level, notes } });
}

const RECORD_FIELDS = {
  registration: { table: 'registrations', fields: ['plan', 'sessions_per_week', 'batch', 'status', 'note'] },
  payment: { table: 'payments', fields: ['plan', 'amount', 'currency', 'method', 'reference', 'status', 'note'] },
  class: { table: 'classes', fields: ['batch', 'schedule', 'meeting_info', 'status', 'note'] }
};

async function addRecord(req, env, kind) {
  const user = await currentUser(req, env);
  if (!user) return json(req, { error: 'Please sign in.' }, 401);
  const config = RECORD_FIELDS[kind];
  const b = await req.json();
  const values = [crypto.randomUUID(), user.id];
  const columns = ['id', 'user_id'];
  for (const key of config.fields) {
    columns.push(key);
    values.push(text(b[key]));
  }
  columns.push('created_at');
  values.push(new Date().toISOString());
  const placeholders = values.map(function () { return '?'; }).join(', ');
  await env.DB.prepare('INSERT INTO ' + config.table + ' (' + columns.join(', ') + ') VALUES (' + placeholders + ')').bind(...values).run();
  return json(req, { ok: true }, 201);
}

async function deleteRecord(req, env, url, kind) {
  const user = await currentUser(req, env);
  if (!user) return json(req, { error: 'Please sign in.' }, 401);
  const id = url.searchParams.get('id');
  if (!id) return json(req, { error: 'Missing id.' }, 400);
  await env.DB.prepare('DELETE FROM ' + RECORD_FIELDS[kind].table + ' WHERE id = ? AND user_id = ?').bind(id, user.id).run();
  return json(req, { ok: true });
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === '/api/signup' && req.method === 'POST') return await signup(req, env);
      if (path === '/api/login' && req.method === 'POST') return await login(req, env);
      if (path === '/api/logout' && req.method === 'POST') return await logout(req, env);
      if (path === '/api/me' && req.method === 'GET') return await me(req, env);
      if (path === '/api/profile' && (req.method === 'POST' || req.method === 'PATCH')) return await updateProfile(req, env);
      for (const kind of Object.keys(RECORD_FIELDS)) {
        const base = '/api/' + kind;
        if (path === base && req.method === 'POST') return await addRecord(req, env, kind);
        if (path === base && req.method === 'DELETE') return await deleteRecord(req, env, url, kind);
      }
      if (path.indexOf('/api/') === 0) return json(req, { error: 'Not found.' }, 404);
      return json(req, { service: 'Ātmanya Yoga member API' });
    } catch (err) {
      return json(req, { error: 'Something went wrong. Please try again.' }, 500);
    }
  }
};
