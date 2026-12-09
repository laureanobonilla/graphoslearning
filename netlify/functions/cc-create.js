// «Crea tus canciones»: registra una canción nueva (valida cupo y tope diario). El trabajo lo hace cc-background.
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || '');
    if (!C.UUID_RE.test(id)) return C.json(400, { error: 'Solicitud inválida' });
    const brief = String(b.brief || '').trim().slice(0, 1500), lyricsIn = String(b.lyrics || '').trim().slice(0, 2400);
    const title = String(b.title || '').replace(/["“”]/g, '').trim().slice(0, 80);
    const style = Object.prototype.hasOwnProperty.call(C.SONG_STYLES, b.style) ? b.style : 'Sorpréndeme';
    if (brief.length < 15 && lyricsIn.length < 80) return C.json(400, { error: 'Cuéntame un poco más de la canción: para quién es, qué quieres decir.' });
    try {
        const u = await C.userFrom(event);
        if (!u) return C.json(401, { error: 'Ingresa de nuevo.' });
        if ((await C.sel('cc_songs', { id })).length) return C.json(200, { ok: true, id });
        const used = await C.count('cc_songs', `user_id=eq.${u.id}&status=neq.failed`);
        if (used >= u.quota) return C.json(409, { error: `Ya creaste tus ${u.quota} canciones. Escríbeme para darte tu clave de descarga.` });
        if (await C.count('cc_songs', `user_id=eq.${u.id}&status=in.(queued,writing,composing)`) >= 1) return C.json(409, { error: 'Espera a que termine la canción que se está creando.' });
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        if (await C.count('cc_songs', `created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= C.DAILY_MAX()) return C.json(429, { error: 'Hoy ya se hicieron todas las canciones que puedo preparar. Vuelve mañana.' });
        await C.ins('cc_songs', { id, user_id: u.id, title: title || null, brief: brief || null, style, lyrics_in: lyricsIn || null, status: 'queued' });
        return C.json(200, { ok: true, id });
    } catch (e) { console.error('[cc-create]', e.message); return C.json(502, { error: 'No pudimos empezar tu canción. Inténtalo de nuevo.' }); }
};
