// HitMaker (función en segundo plano): letra ya revisada → Mozart → espera → guarda el audio completo y el adelanto (1:30 o la mitad) en el bucket privado.
const H = require('./_lib/hm');
const MAX_WAIT_MS = 11 * 60 * 1000;
const FRIENDLY = 'No pudimos grabar tu canción esta vez. Inténtalo de nuevo en un rato.';

async function fail(id, why, msg) {
    console.error('[hm-bg]', id, why);
    try { await H.patchSong(id, { status: 'failed', error: String(why).slice(0, 300), message: msg || FRIENDLY }); } catch (e) { console.error('[hm-bg] no se pudo marcar fallo', e.message); }
}

exports.handler = async (event) => {
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return { statusCode: 400, body: 'bad json' }; }
    const id = String(b.id || '');
    if (!H.UUID_RE.test(id)) return { statusCode: 400, body: 'invalid' };
    try {
        const claimed = await H.patchSong(id, { status: 'writing' }, { status: 'queued' }); // candado: un solo proceso gasta créditos
        if (!claimed.length) return { statusCode: 200, body: 'already' };
        const song = claimed[0];

        const title = String(song.title || 'Mi canción').slice(0, 80), lyrics = String(song.lyrics || '').slice(0, 2400);
        if (lyrics.length < 60) return await fail(id, 'sin letra'), { statusCode: 200, body: 'no lyrics' };
        await H.patchSong(id, { status: 'composing' });

        let job;
        try {
            const r = await H.mozart('POST', '/songs', { prompt: H.stylePrompt(song.genre), lyrics, title }, 'hm-' + id);
            job = r.job;
            if (!job || !job.id) throw new Error('Mozart no devolvió job');
        } catch (e) {
            return await fail(id, 'mozart crear: ' + e.message, e.status === 402 ? 'El estudio está lleno por hoy. Vuelve mañana.' : e.status === 422 ? 'Esa letra no pasó el filtro de contenido. Prueba de nuevo.' : FRIENDLY), { statusCode: 200, body: 'mozart failed' };
        }
        await H.patchSong(id, { job_id: job.id });

        const t0 = Date.now();
        while (job.status === 'queued' || job.status === 'running') {
            if (Date.now() - t0 > MAX_WAIT_MS) return await fail(id, 'tiempo agotado'), { statusCode: 200, body: 'timeout' };
            await H.sleep(Math.min(15, Math.max(2, job.poll_after_seconds || 5)) * 1000);
            try { job = await H.mozart('GET', '/jobs/' + encodeURIComponent(job.id)); }
            catch (e) { if (e.status && e.status < 500 && e.status !== 429) return await fail(id, 'mozart consultar: ' + e.message), { statusCode: 200, body: 'poll failed' }; }
        }
        if (job.status !== 'succeeded') return await fail(id, 'mozart ' + job.status + ' ' + JSON.stringify(job.error || {}).slice(0, 150)), { statusCode: 200, body: 'job ' + job.status };

        await H.ensureBucket();
        let outs = (job.outputs || []).filter(o => o.type === 'audio' && o.url);
        if (!outs.length) {
            for (const sid of (job.song_ids || []).slice(0, 2)) {
                try { const d = await H.mozart('POST', `/songs/${encodeURIComponent(sid)}/download`, { format: 'mp3' }); if (d.url) outs.push({ url: d.url, content_type: d.content_type }); } catch (e) { console.error('[hm-bg] download', e.message); }
            }
        }
        outs = outs.slice(0, 2);
        let saved = 0;
        for (let i = 0; i < outs.length; i++) {
            const r = await fetch(outs[i].url);
            if (!r.ok) { console.error('[hm-bg] bajar audio', r.status); continue; }
            const audio = Buffer.from(await r.arrayBuffer()), ct = outs[i].content_type || 'audio/mpeg';
            await H.putAudio(H.audioPath(id, `v${i + 1}.mp3`), audio, ct);
            await H.putAudio(H.audioPath(id, `p${i + 1}.mp3`), H.previewHalf(audio, 90).audio, 'audio/mpeg'); // adelanto: lo único que se escucha antes de pagar
            saved++;
        }
        if (!saved) return await fail(id, 'sin audio guardado'), { statusCode: 200, body: 'no audio' };
        await H.patchSong(id, { status: 'ready', previews_ok: true, versions: saved, credits: job.credits_charged == null ? null : Number(job.credits_charged) });
        return { statusCode: 200, body: 'ok' };
    } catch (e) {
        await fail(id, 'inesperado: ' + e.message);
        return { statusCode: 200, body: 'error' };
    }
};
