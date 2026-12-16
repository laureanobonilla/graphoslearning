// Lista de invitados de la boda de Kari y Lau (Supabase: boda_invitados y boda_config). El navegador nunca ve claves.
// Cada cambio es una operación sobre UN invitado, así Kari y Lau no se pisan entre sí.
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const LADOS = ['Lau', 'Kari'], NIVELES = ['fijo', 'muy_importante', 'opcional'], ESTADOS = ['pendiente', 'invitado', 'confirmado', 'no_va'];
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);
const hits = new Map();
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000); h.push(now); hits.set(ip, h); if (hits.size > 500) for (const [k, v] of hits) if (now - v[v.length - 1] > 60000) hits.delete(k); return h.length > 90; }
async function sb(path, opt = {}) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
}
const COLS = 'id,lado,nombre,nivel,estado,notas', COLS_INV = COLS + ',telefono,token,invitado_at,respondido_at', COLS_IDI = COLS_INV + ',idioma', IDIOMAS = ['es', 'en'];
const crypto = require('crypto');
const nuevoToken = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = crypto.randomBytes(14); let t = ''; for (let i = 0; i < 14; i++) t += A[b[i] % A.length]; return t; };   // 14 letras/números sin confundibles: imposible de adivinar
const tel = (v) => { const d = String(v == null ? '' : v).replace(/[^\d+]/g, ''); return d.slice(0, 20); };
// invOk / idiOk son false si todavía no se corrió supabase/boda-invitaciones.sql: la lista sigue funcionando con lo que haya. Se reintenta cada minuto, así al correr el SQL no hace falta esperar.
let invOk = true, idiOk = true, reintento = 0;
async function lista() {
    if (Date.now() > reintento && (!invOk || !idiOk)) { invOk = idiOk = true; }
    const falta = (e) => { if (!/column|42703/i.test(e.message)) throw e; reintento = Date.now() + 60000; };
    if (idiOk) { try { return await sb(`boda_invitados?select=${COLS_IDI}&order=id.asc`); } catch (e) { falta(e); idiOk = false; } }
    if (invOk) { try { return await sb(`boda_invitados?select=${COLS_INV}&order=id.asc`); } catch (e) { falta(e); invOk = false; } }
    return sb(`boda_invitados?select=${COLS}&order=id.asc`);
}
async function todo() {
    const [guests, cfg] = await Promise.all([lista(), sb('boda_config?select=valor&clave=eq.cupo')]);
    const cupo = Number(cfg && cfg[0] && cfg[0].valor); return { guests: guests.map((g) => ({ idioma: 'es', ...g })), cupo: Number.isFinite(cupo) && cupo > 0 ? cupo : 80, invitaciones: invOk, idiomas: idiOk };
}
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'json' }); }
    const ip = (event.headers && (event.headers['x-nf-client-connection-ip'] || (event.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
    if (limited(ip)) return json(429, { error: 'demasiadas' });
    try {
        const a = String(b.action || ''), id = Number(b.id);
        if (a === 'list') return json(200, await todo());
        if (a === 'add' || a === 'update') {
            const nombre = clean(b.nombre, 120), lado = LADOS.includes(b.lado) ? b.lado : null, nivel = NIVELES.includes(b.nivel) ? b.nivel : 'opcional', estado = ESTADOS.includes(b.estado) ? b.estado : 'pendiente', notas = clean(b.notas, 400), telefono = tel(b.telefono), idioma = IDIOMAS.includes(b.idioma) ? b.idioma : 'es';
            if (nombre.length < 2 || !lado) return json(400, { error: 'datos' });
            if (idioma === 'en' && !idiOk) return json(409, { error: 'falta_sql' }); // sin la columna `idioma` no se puede guardar inglés: mejor avisar que dejarlo en español en silencio
            if (a === 'add') await sb('boda_invitados', { method: 'POST', body: JSON.stringify({ id: Date.now() * 10 + Math.floor(Math.random() * 10), lado, nombre, nivel, estado, notas, ...(invOk && telefono ? { telefono } : {}), ...(idiOk && idioma !== 'es' ? { idioma } : {}) }) });
            else { if (!Number.isSafeInteger(id)) return json(400, { error: 'id' }); await sb(`boda_invitados?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ lado, nombre, nivel, estado, notas, ...(invOk && b.telefono !== undefined ? { telefono } : {}), ...(idiOk && b.idioma !== undefined ? { idioma } : {}), updated_at: new Date().toISOString() }) }); }
            return json(200, await todo());
        }
        if (a === 'estado' || a === 'nivel' || a === 'idioma') {   // cambios rápidos desde la lista
            const v = String(b.valor || ''); if (a === 'idioma' && !idiOk) return json(409, { error: 'falta_sql' });
            if (!Number.isSafeInteger(id) || !(a === 'estado' ? ESTADOS : a === 'idioma' ? IDIOMAS : NIVELES).includes(v)) return json(400, { error: 'solicitud' });
            await sb(`boda_invitados?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ [a]: v, updated_at: new Date().toISOString() }) });
            return json(200, await todo());
        }
        if (a === 'invitar') {   // crea (una sola vez) el enlace personal; si estaba «pendiente» pasa a «invitado»
            if (!Number.isSafeInteger(id)) return json(400, { error: 'id' });
            if (!invOk) return json(409, { error: 'falta_sql' });
            const g = (await sb(`boda_invitados?select=id,estado,token&id=eq.${id}`))[0]; if (!g) return json(404, { error: 'no_existe' });
            const patch = { updated_at: new Date().toISOString(), invitado_at: new Date().toISOString() };
            if (!g.token) patch.token = nuevoToken();
            if (g.estado === 'pendiente') patch.estado = 'invitado';
            await sb(`boda_invitados?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
            return json(200, await todo());
        }
        if (a === 'cupo') {
            const n = Math.round(Number(b.cupo)); if (!Number.isFinite(n) || n < 1 || n > 2000) return json(400, { error: 'cupo' });
            await sb('boda_config?on_conflict=clave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ clave: 'cupo', valor: n }) });
            return json(200, await todo());
        }
        if (a === 'delete') {
            if (!Number.isSafeInteger(id)) return json(400, { error: 'id' });
            await sb(`boda_invitados?id=eq.${id}`, { method: 'DELETE' });
            return json(200, await todo());
        }
        return json(400, { error: 'accion' });
    } catch (e) { console.error('[boda-invitados]', e.message); return json(502, { error: 'no_disponible' }); }
};
