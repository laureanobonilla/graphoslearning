// «Crea tus canciones»: mi cuenta y mis canciones (con enlaces de ESCUCHA firmados; la descarga solo con la clave).
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    try {
        const u = await C.userFrom(event);
        if (!u) return C.json(401, { error: 'Ingresa de nuevo.' });
        const songs = (await C.sel('cc_songs', { user_id: u.id }, '&order=created_at.asc')).slice(0, 100);
        const out = await Promise.all(songs.map(async (s) => {
            const o = { id: s.id, status: s.status, title: s.title || '', style: s.style, lyrics: s.lyrics || '', message: s.status === 'failed' ? (s.message || 'No salió esta vez.') : '' };
            if (s.status === 'ready') { o.versions = s.versions || 1; o.previewSecs = u.unlocked ? 0 : C.CC_PREVIEW_SECS; o.previews = await Promise.all(Array.from({ length: o.versions }, (_, i) => C.signedUrl(`cc/${s.id}/${u.unlocked ? 'v' : 'p'}${i + 1}.mp3`, 2 * 3600))); }
            return o;
        }));
        const used = songs.filter(s => s.status !== 'failed').length;
        return C.json(200, { user: C.publicUser(u, used), songs: out });
    } catch (e) { console.error('[cc-me]', e.message); return C.json(502, { error: 'No pudimos leer tu cuenta.' }); }
};
