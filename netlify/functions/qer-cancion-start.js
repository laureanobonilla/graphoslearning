// «Tu canción»: registra el pedido (valida, aplica límites) y devuelve ok. El trabajo pesado lo hace qer-cancion-background.
const { getReading } = require('./_lib/qer-readings-store');
const { cleanName } = require('./_lib/qer-song');
const { SONG_STYLES, DAILY_MAX, json, UUID_RE, RID_RE, insertSong, getSong, countSongs } = require('./_lib/qer-cancion');
const store = require('./_lib/store');

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || ''), readingId = String(b.readingId || '');
    if (!UUID_RE.test(id) || !RID_RE.test(readingId)) return json(400, { error: 'Solicitud inválida' });
    const wantsName = String(b.name || '').trim() !== '';
    const name = cleanName(b.name);
    if (wantsName && !name) return json(400, { error: 'Escribe solo tu nombre (letras, hasta 30).' });
    const style = Object.prototype.hasOwnProperty.call(SONG_STYLES, b.style) ? b.style : 'Sorpréndeme';
    const anonId = typeof b.anonId === 'string' ? b.anonId.slice(0, 64) : '';
    try {
        const existing = await getSong(id);
        if (existing) return json(200, { ok: true, id, status: existing.status });
        const reading = await getReading(readingId);
        if (!reading || !reading.transcript) return json(404, { error: 'Tu lectura ya no está disponible. Haz el cuestionario de nuevo.' });
        if (reading.free) return json(409, { error: 'Esta vez prefiero no hacerte una canción. Lo importante es que te cuides; si lo necesitas, hay personas que pueden escucharte.' }); // sesiones con señales de crisis
        // Una canción por lectura (si la anterior falló, se permite otra).
        if (await countSongs(`reading_id=eq.${readingId}&status=neq.failed`) > 0) return json(409, { error: 'Ya hay una canción para esta lectura.' });
        // Tope diario: cada canción nueva le cuesta créditos al dueño.
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        if (await countSongs(`created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= DAILY_MAX()) return json(429, { error: 'Hoy ya se hicieron todas las canciones que puedo preparar. Vuelve mañana y la hacemos.' });
        await insertSong({ id, reading_id: readingId, name: name || null, style, anon_id: anonId || null, status: 'queued' });
        try { await store.logEvent(readingId, 'anon', anonId || null, 'song_auto_requested', { style, hasName: !!name, source: 'server' }, null, 'quien-eres'); } catch (_e) { /* no crítico */ }
        return json(200, { ok: true, id, status: 'queued' });
    } catch (err) {
        console.error('[qer-cancion-start]', err.message);
        return json(502, { error: 'No pudimos empezar tu canción. Inténtalo de nuevo en un momento.' });
    }
};
