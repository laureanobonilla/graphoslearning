// Invitación personal de la boda de Kari y Lau. Público, pero SOLO con el token del invitado (14 caracteres al azar).
// Devuelve únicamente el nombre; nunca la lista, el lado, las notas ni el teléfono. El invitado solo puede confirmar o declinar.
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
const TOKEN_RE = /^[a-z0-9]{10,20}$/;
const hits = new Map();
function limited(ip) { const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 60000); h.push(now); hits.set(ip, h); if (hits.size > 500) for (const [k, v] of hits) if (now - v[v.length - 1] > 60000) hits.delete(k); return h.length > 30; }
async function sb(path, opt = {}) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { ...opt, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(opt.headers || {}) } });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : null;
}
// Cuántas personas hay en el renglón (misma regla que la lista de invitados): «Ana y Luis», «Andrés e Ingrid», «Ana, Luis», «Ana & Luis», «Ana + Luis» = 2; «Ana +1» = 2.
function espacios(nombre) {
    let s = String(nombre || '').trim(), extra = 0;
    s = s.replace(/\+\s*(\d{1,2})\b/g, (_, d) => { extra += Number(d); return ' '; });
    const partes = s.split(/\s*[,;&\/+]\s*|\s+(?:y|e)\s+/iu).filter((x) => /\p{L}/u.test(x));
    return Math.max(1, partes.length) + extra;
}
exports.handler = async (event) => {
    const ip = (event.headers && (event.headers['x-nf-client-connection-ip'] || (event.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
    if (limited(ip)) return json(429, { error: 'demasiadas' });
    let t, accion = '';
    if (event.httpMethod === 'GET') t = String((event.queryStringParameters || {}).t || '');
    else if (event.httpMethod === 'POST') { let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'json' }); } t = String(b.t || ''); accion = String(b.accion || ''); }
    else return { statusCode: 405, body: 'Method Not Allowed' };
    if (!TOKEN_RE.test(t)) return json(404, { error: 'no_existe' });
    try {
        let g;
        try { g = (await sb(`boda_invitados?select=id,nombre,estado,idioma&token=eq.${t}`))[0]; }
        catch (e) { if (!/column|42703/i.test(e.message)) throw e; g = (await sb(`boda_invitados?select=id,nombre,estado&token=eq.${t}`))[0]; }   // todavía sin la columna idioma: español
        if (!g) return json(404, { error: 'no_existe' });
        if (accion === 'confirmar' || accion === 'no_va') {
            const estado = accion === 'confirmar' ? 'confirmado' : 'no_va';
            await sb(`boda_invitados?id=eq.${g.id}`, { method: 'PATCH', body: JSON.stringify({ estado, respondido_at: new Date().toISOString(), updated_at: new Date().toISOString() }) });
            return json(200, { nombre: g.nombre, estado, espacios: espacios(g.nombre), idioma: g.idioma === 'en' ? 'en' : 'es' });
        }
        return json(200, { nombre: g.nombre, estado: g.estado, espacios: espacios(g.nombre), idioma: g.idioma === 'en' ? 'en' : 'es' });
    } catch (e) { console.error('[boda-invitacion]', e.message); return json(502, { error: 'no_disponible' }); }
};
