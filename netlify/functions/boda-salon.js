// Fotos y PDF sobre el salón de la boda (Supabase: boda_salon). El navegador nunca ve claves.
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n);
const MAX_B64 = 4400000; // ~3.2 MB de archivo; el límite de Netlify es 6 MB por petición/respuesta
const hits = new Map();
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000); h.push(now); hits.set(ip, h); if (hits.size > 500) for (const [k, v] of hits) if (now - v[v.length - 1] > 60000) hits.delete(k); return h.length > 60; }
async function sb(path, opt = {}) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
}
const COLS = 'id,titulo,nota,mime,nombre_arch,tam,created_at';
const lista = async () => ({ archivos: await sb(`boda_salon?select=${COLS}&order=id.desc`) });
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'json' }); }
    const ip = (event.headers && (event.headers['x-nf-client-connection-ip'] || (event.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
    if (limited(ip)) return json(429, { error: 'demasiadas' });
    try {
        const a = String(b.action || ''), id = Number(b.id);
        if (a === 'list') return json(200, await lista());
        if (a === 'add') {
            const titulo = clean(b.titulo, 100), mime = b.mime === 'application/pdf' ? 'application/pdf' : b.mime === 'image/jpeg' ? 'image/jpeg' : '';
            const datos = String(b.datos || '');
            if (!titulo || !mime || !/^[A-Za-z0-9+\/]+=*$/.test(datos) || datos.length > MAX_B64) return json(400, { error: 'datos' });
            const bin = Buffer.from(datos, 'base64');
            const magic = mime === 'application/pdf' ? bin.slice(0, 4).toString('latin1') === '%PDF' : bin[0] === 0xff && bin[1] === 0xd8;
            if (!magic) return json(400, { error: 'formato' });
            await sb('boda_salon', { method: 'POST', body: JSON.stringify({ id: Date.now() * 10 + Math.floor(Math.random() * 10), titulo, nota: clean(b.nota, 600), mime, nombre_arch: clean(b.nombre_arch, 120), tam: bin.length, datos }) });
            return json(200, await lista());
        }
        if (a === 'get') {
            if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' });
            const r = await sb(`boda_salon?select=mime,datos,nombre_arch&id=eq.${id}`);
            if (!r || !r[0]) return json(404, { error: 'no_existe' });
            return json(200, r[0]);
        }
        if (a === 'update') {
            if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' });
            const titulo = clean(b.titulo, 100); if (!titulo) return json(400, { error: 'datos' });
            await sb(`boda_salon?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ titulo, nota: clean(b.nota, 600) }) });
            return json(200, await lista());
        }
        if (a === 'delete') {
            if (!Number.isSafeInteger(id) || id <= 0) return json(400, { error: 'id' });
            await sb(`boda_salon?id=eq.${id}`, { method: 'DELETE' });
            return json(200, await lista());
        }
        return json(400, { error: 'accion' });
    } catch (e) { console.error('[boda-salon]', e.message); return json(502, { error: 'no_disponible' }); }
};
