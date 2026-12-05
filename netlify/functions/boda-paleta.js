// Paleta de colores de la boda de Kari y Lau (Supabase: boda_paleta y boda_config['paleta_nota']). El navegador nunca ve claves.
// Cada cambio es una operación sobre UN color, así Kari y Lau no se pisan entre sí.
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const ROLES = ['principal', 'secundario', 'acento', 'neutro', 'evitar'];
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
const COLS = 'id,nombre,hex,rol,uso,notas';
async function todo() {
    const [colores, cfg, ft] = await Promise.all([sb(`boda_paleta?select=${COLS}&order=id.asc`), sb('boda_config?select=valor&clave=eq.paleta_nota'), sb('boda_config?select=valor&clave=eq.paleta_foto')]);
    return { colores, nota: cfg && cfg[0] && typeof cfg[0].valor === 'string' ? cfg[0].valor : '', foto: ft && ft[0] && typeof ft[0].valor === 'string' ? ft[0].valor : '' };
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
            const nombre = clean(b.nombre, 60), hex = String(b.hex || '').trim().toLowerCase(), rol = ROLES.includes(b.rol) ? b.rol : 'principal', uso = clean(b.uso, 200), notas = clean(b.notas, 400);
            if (nombre.length < 1 || !/^#[0-9a-f]{6}$/.test(hex)) return json(400, { error: 'datos' });
            if (a === 'add') await sb('boda_paleta', { method: 'POST', body: JSON.stringify({ id: Date.now() * 10 + Math.floor(Math.random() * 10), nombre, hex, rol, uso, notas }) });
            else { if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' }); await sb(`boda_paleta?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ nombre, hex, rol, uso, notas, updated_at: new Date().toISOString() }) }); }
            return json(200, await todo());
        }
        if (a === 'nota') {
            await sb('boda_config?on_conflict=clave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ clave: 'paleta_nota', valor: clean(b.nota, 1500) }) });
            return json(200, await todo());
        }
        if (a === 'foto') {
            const f = String(b.foto || '');
            if (f && (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(f) || f.length > 900000)) return json(400, { error: 'foto' });
            await sb('boda_config?on_conflict=clave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ clave: 'paleta_foto', valor: f }) });
            return json(200, await todo());
        }
        if (a === 'delete') {
            if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' });
            await sb(`boda_paleta?id=eq.${id}`, { method: 'DELETE' });
            return json(200, await todo());
        }
        return json(400, { error: 'accion' });
    } catch (e) { console.error('[boda-paleta]', e.message); return json(502, { error: 'no_disponible' }); }
};
