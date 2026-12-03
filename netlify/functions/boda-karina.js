// Apartado privado de Kari. La contraseña la define Kari la primera vez que entra; se guarda solo como hash (scrypt) y no se puede leer.
// Quien entra recibe un acceso firmado que vence a los 14 días; cada intento fallido suma y, tras 5, se bloquea 15 minutos.
const crypto = require('crypto');
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);
const hits = new Map();
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000); h.push(now); hits.set(ip, h); if (hits.size > 500) for (const [k, v] of hits) if (now - v[v.length - 1] > 60000) hits.delete(k); return h.length > 40; }
async function sb(path, opt = {}) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
}
const CATS = ['vestido', 'zapatos', 'maquillaje', 'velo', 'unas', 'pijama'];
const MIN = 8, DIAS = 14, MAX_FOTOS = 40, MAX_IMG = 1500000;
const hashDe = (pw, salt) => crypto.scryptSync(String(pw), salt, 64).toString('hex');
const firmar = (hash, exp) => exp + '.' + crypto.createHmac('sha256', hash).update('kari:' + exp).digest('hex');
const tokenOk = (tok, hash) => { const [exp, sig] = String(tok || '').split('.'); if (!exp || !sig || !(Number(exp) > Date.now())) return false; const ok = firmar(hash, exp).split('.')[1]; return sig.length === ok.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(ok)); };
const acceso = async () => { const r = await sb('boda_karina_acceso?select=salt,hash,intentos,bloqueo_hasta&id=eq.1'); return r && r[0] ? r[0] : null; };
const nuevoToken = (hash) => firmar(hash, Date.now() + DIAS * 864e5);
const items = () => sb('boda_karina_items?select=id,tipo,categoria,titulo,texto,created_at&order=id.desc');

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'json' }); }
    const ip = (event.headers && (event.headers['x-nf-client-connection-ip'] || (event.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
    if (limited(ip)) return json(429, { error: 'demasiadas' });
    try {
        const a = String(b.action || ''), ac = await acceso();
        if (a === 'estado') return json(200, { configurada: !!ac });
        if (a === 'crear') {   // solo funciona mientras no haya contraseña: la primera persona que entra la define
            if (ac) return json(409, { error: 'ya_existe' });
            const p = String(b.password || ''), p2 = String(b.password2 || '');
            if (p.length < MIN) return json(400, { error: 'corta' });
            if (p !== p2) return json(400, { error: 'distintas' });
            const salt = crypto.randomBytes(16).toString('hex'), hash = hashDe(p, salt);
            await sb('boda_karina_acceso', { method: 'POST', body: JSON.stringify({ id: 1, salt, hash }) });
            return json(200, { token: nuevoToken(hash) });
        }
        if (!ac) return json(401, { error: 'sin_contrasena' });
        if (a === 'entrar') {
            if (ac.bloqueo_hasta && new Date(ac.bloqueo_hasta) > new Date()) return json(429, { error: 'bloqueada', hasta: ac.bloqueo_hasta });
            const h = hashDe(b.password, ac.salt), buena = h.length === ac.hash.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(ac.hash));
            if (!buena) {
                const n = (ac.intentos || 0) + 1, bloquear = n >= 5;
                await sb('boda_karina_acceso?id=eq.1', { method: 'PATCH', body: JSON.stringify({ intentos: bloquear ? 0 : n, bloqueo_hasta: bloquear ? new Date(Date.now() + 15 * 60000).toISOString() : null }) });
                return json(401, { error: bloquear ? 'bloqueada' : 'incorrecta', quedan: bloquear ? 0 : 5 - n });
            }
            if (ac.intentos) await sb('boda_karina_acceso?id=eq.1', { method: 'PATCH', body: JSON.stringify({ intentos: 0, bloqueo_hasta: null }) });
            return json(200, { token: nuevoToken(ac.hash) });
        }
        if (!tokenOk(b.token, ac.hash)) return json(401, { error: 'sesion' });   // todo lo que sigue exige haber entrado
        const id = Number(b.id);
        if (a === 'list') return json(200, { items: await items() });
        if (a === 'foto') {
            if (!Number.isSafeInteger(id)) return json(400, { error: 'id' });
            const r = await sb(`boda_karina_items?select=imagen&id=eq.${id}`); return json(200, { imagen: r && r[0] ? r[0].imagen : null });
        }
        if (a === 'subir') {
            const img = String(b.imagen || ''); const cat = String(b.categoria || ''); if (!CATS.includes(cat)) return json(400, { error: 'categoria' });
            if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > MAX_IMG) return json(400, { error: 'imagen' });
            const n = await sb('boda_karina_items?select=id&tipo=eq.foto'); if ((n || []).length >= MAX_FOTOS) return json(400, { error: 'limite' });
            await sb('boda_karina_items', { method: 'POST', body: JSON.stringify({ id: Date.now() * 10 + Math.floor(Math.random() * 10), tipo: 'foto', categoria: cat, titulo: clean(b.titulo, 120), texto: clean(b.texto, 600), imagen: img }) });
            return json(200, { items: await items() });
        }
        if (a === 'nota') {
            const titulo = clean(b.titulo, 120), texto = clean(b.texto, 4000), cat = String(b.categoria || ''); if (!titulo && !texto) return json(400, { error: 'vacia' });
            if (b.id != null && Number.isSafeInteger(id) && id > 0) await sb(`boda_karina_items?id=eq.${id}&tipo=eq.nota`, { method: 'PATCH', body: JSON.stringify({ titulo, texto }) });
            else { if (!CATS.includes(cat)) return json(400, { error: 'categoria' }); await sb('boda_karina_items', { method: 'POST', body: JSON.stringify({ id: Date.now() * 10 + Math.floor(Math.random() * 10), tipo: 'nota', categoria: cat, titulo, texto }) }); }
            return json(200, { items: await items() });
        }
        if (a === 'editar') {   // cambia la nota de una foto
            if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' });
            await sb(`boda_karina_items?id=eq.${id}&tipo=eq.foto`, { method: 'PATCH', body: JSON.stringify({ titulo: clean(b.titulo, 120), texto: clean(b.texto, 600) }) });
            return json(200, { items: await items() });
        }
        if (a === 'borrar') { if (!Number.isSafeInteger(id)) return json(400, { error: 'id' }); await sb(`boda_karina_items?id=eq.${id}`, { method: 'DELETE' }); return json(200, { items: await items() }); }
        if (a === 'cambiar') {
            const actual = hashDe(b.password, ac.salt); if (!(actual.length === ac.hash.length && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(ac.hash)))) return json(401, { error: 'incorrecta' });
            const p = String(b.nueva || ''), p2 = String(b.nueva2 || ''); if (p.length < MIN) return json(400, { error: 'corta' }); if (p !== p2) return json(400, { error: 'distintas' });
            const salt = crypto.randomBytes(16).toString('hex'), hash = hashDe(p, salt);
            await sb('boda_karina_acceso?id=eq.1', { method: 'PATCH', body: JSON.stringify({ salt, hash, intentos: 0, bloqueo_hasta: null }) });
            return json(200, { token: nuevoToken(hash) });
        }
        return json(400, { error: 'accion' });
    } catch (e) { console.error('[boda-karina]', e.message); return json(502, { error: 'no_disponible' }); }
};
