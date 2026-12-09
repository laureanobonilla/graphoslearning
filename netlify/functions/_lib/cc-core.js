// «Crea tus canciones» (paquetes): cuentas sencillas, canciones creadas con Mozart, descarga con CLAVE que da el dueño.
// El dueño cobra por fuera (SINPE o un link de PayPal), y entonces entrega la clave de descarga de esa cuenta.
// Variables: MOZART_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY, GEMINI_API_KEY,
//   CC_ADMIN_KEY (clave del panel del dueño), CC_UNLOCK_SECRET (secreto con el que se calculan las claves de descarga),
//   CC_DEFAULT_QUOTA (canciones por cuenta, 15 por defecto), CC_DAILY_MAX (opcional: sin tope si no se define).
const crypto = require('crypto');
const Q = require('./qer-cancion');

const DEFAULT_QUOTA = () => { const n = parseInt(process.env.CC_DEFAULT_QUOTA || '15', 10); return n > 0 ? n : 15; };
const DAILY_MAX = () => { const n = parseInt(process.env.CC_DAILY_MAX || '', 10); return Number.isFinite(n) && n >= 0 ? n : Infinity; }; // sin tope si no se define
const json = Q.json;

function cfg() {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');
    return { url: url.replace(/\/$/, ''), key };
}
const H = (key, extra) => Object.assign({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, extra || {});
const q = (where) => Object.entries(where || {}).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`).join('&');

async function ins(table, row) {
    const { url, key } = cfg();
    const res = await fetch(`${url}/rest/v1/${table}`, { method: 'POST', headers: H(key, { Prefer: 'return=minimal' }), body: JSON.stringify(row) });
    if (!res.ok) throw Object.assign(new Error(`Supabase ${table} ${res.status}: ${await res.text()}`), { status: res.status });
}
async function sel(table, where, extra) {
    const { url, key } = cfg();
    const res = await fetch(`${url}/rest/v1/${table}?${q(where)}${extra || ''}&select=*`, { headers: H(key) });
    if (!res.ok) throw new Error(`Supabase ${table} ${res.status}: ${await res.text()}`);
    return res.json();
}
async function upd(table, where, patch, extraWhere) {
    const { url, key } = cfg();
    const res = await fetch(`${url}/rest/v1/${table}?${q(where)}${extraWhere || ''}`, { method: 'PATCH', headers: H(key, { Prefer: 'return=representation' }), body: JSON.stringify(patch) });
    if (!res.ok) throw new Error(`Supabase ${table} ${res.status}: ${await res.text()}`);
    return res.json();
}
async function count(table, filter) {
    const { url, key } = cfg();
    const res = await fetch(`${url}/rest/v1/${table}?select=id&${filter}`, { headers: H(key, { Prefer: 'count=exact', Range: '0-0' }) });
    if (!res.ok) throw new Error(`Supabase ${table} ${res.status}: ${await res.text()}`);
    const m = /\/(\d+)$/.exec(res.headers.get('content-range') || '');
    return m ? parseInt(m[1], 10) : 0;
}

// ---- contraseñas y sesiones ----
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
async function newSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    await ins('cc_sessions', { token_hash: sha(token), user_id: userId, expires_at: new Date(Date.now() + 30 * 864e5).toISOString() });
    return token;
}
async function userFrom(event) {
    const h = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
    const m = /^Bearer ([0-9a-f]{64})$/.exec(h);
    if (!m) return null;
    const s = (await sel('cc_sessions', { token_hash: sha(m[1]) }))[0];
    if (!s || new Date(s.expires_at) < new Date()) return null;
    return (await sel('cc_users', { id: s.user_id }))[0] || null;
}
const isAdmin = (event) => {
    const k = process.env.CC_ADMIN_KEY, h = event.headers && (event.headers['x-admin-key'] || event.headers['X-Admin-Key']);
    return !!k && k.length >= 8 && !!h && safeEq(h, k);
};

// ---- clave de descarga: se calcula a partir del id de la cuenta (el dueño puede volver a verla cuando quiera) ----
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function unlockCode(userId) {
    const secret = process.env.CC_UNLOCK_SECRET;
    if (!secret || secret.length < 8) throw new Error('Falta CC_UNLOCK_SECRET');
    const d = crypto.createHmac('sha256', secret).update('cc:' + userId).digest();
    let s = ''; for (let i = 0; i < 8; i++) s += ALPHA[d[i] % ALPHA.length];
    return s.slice(0, 4) + '-' + s.slice(4);
}
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})$/, '$1-$2');

// Nombre de usuario: lo da el dueño; se guarda en minúsculas (columna email, que ya es única).
const normUser = (v) => { const n = String(v || '').trim().toLowerCase().replace(/\s+/g, ' '); return /^[\p{L}\p{N}._@ -]{2,40}$/u.test(n) ? n : ''; };
const CC_PREVIEW_SECS = Number(process.env.CC_PREVIEW_SECS) > 0 ? Number(process.env.CC_PREVIEW_SECS) : 60;
const publicUser = (u, used) => ({ id: u.id, email: u.email, quota: u.quota, used, unlocked: !!u.unlocked });
module.exports = Object.assign({}, Q, { DEFAULT_QUOTA, DAILY_MAX, json, ins, sel, upd, count, hashPw, sha, safeEq, EMAIL_RE, normUser, CC_PREVIEW_SECS, newSession, userFrom, isAdmin, unlockCode, normCode, publicUser });
