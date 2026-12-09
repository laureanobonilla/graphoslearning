// «Tu canción» (función en segundo plano, hasta 15 min): escribe la letra con lo que la persona dijo, pide la canción a Mozart,
// espera el resultado y guarda el audio en un bucket PRIVADO de Supabase. El navegador solo consulta qer-cancion-status.
const { getReading } = require('./_lib/qer-readings-store');
const { generateWithRetries } = require('./_lib/qer-gemini');
const C = require('./_lib/qer-cancion');

const MAX_WAIT_MS = 11 * 60 * 1000;
const FRIENDLY = 'No pudimos crear tu canción esta vez. Inténtalo de nuevo en un rato.';

async function fail(id, why, msg) {
    console.error('[qer-cancion-bg]', id, why);
    try { await C.patchSong(id, { status: 'failed', error: String(why).slice(0, 300), message: msg || FRIENDLY }); } catch (e) { console.error('[qer-cancion-bg] no se pudo marcar fallo', e.message); }
}

exports.handler = async (event) => {
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return { statusCode: 400, body: 'bad json' }; }
    const id = String(b.id || '');
    if (!C.UUID_RE.test(id)) return { statusCode: 400, body: 'invalid' };
    try {
        // Candado: solo un proceso pasa de «queued» a «writing» (evita cobrar créditos dos veces).
        const claimed = await C.patchSong(id, { status: 'writing' }, { status: 'queued' });
        if (!claimed.length) return { statusCode: 200, body: 'already' };
        const song = claimed[0];
        const reading = await getReading(song.reading_id);
        if (!reading) return await fail(id, 'lectura no disponible'), { statusCode: 200, body: 'no reading' };

        // 1) Letra
        let lyr;
        try {
            lyr = await generateWithRetries(C.lyricsPrompt(reading, song.name || '', song.style), C.LYRICS_SCHEMA, C.validLyrics,
                { tag: 'cancion-letra', maxOutputTokens: 2000, deadline: Date.now() + 90000 });
        } catch (e) { return await fail(id, 'letra: ' + e.message), { statusCode: 200, body: 'lyrics failed' }; }
        const title = String(lyr.title).replace(/["“”]/g, '').trim().slice(0, 80);
        const lyrics = String(lyr.lyrics).trim().slice(0, 2400);
        await C.patchSong(id, { status: 'composing', title, lyrics });

        // 2) Mozart: crear
        let job;
        try {
            const r = await C.mozart('POST', '/songs', { prompt: C.SONG_STYLES[song.style] || C.SONG_STYLES['Sorpréndeme'], lyrics, title }, 'qer-' + id);
            job = r.job;
            if (!job || !job.id) throw new Error('Mozart no devolvió job');
        } catch (e) {
            const why = 'mozart crear: ' + e.message;
            return await fail(id, why, e.status === 402 ? 'Hoy no puedo preparar más canciones. Vuelve mañana.' : e.status === 422 ? 'Esa letra no pasó el filtro de contenido. Prueba de nuevo.' : FRIENDLY), { statusCode: 200, body: 'mozart failed' };
        }
        await C.patchSong(id, { job_id: job.id });

        // 3) Esperar
        const t0 = Date.now();
        while (job.status === 'queued' || job.status === 'running') {
            if (Date.now() - t0 > MAX_WAIT_MS) return await fail(id, 'tiempo agotado'), { statusCode: 200, body: 'timeout' };
            await C.sleep(Math.min(15, Math.max(2, job.poll_after_seconds || 5)) * 1000);
            try { job = await C.mozart('GET', '/jobs/' + encodeURIComponent(job.id)); }
            catch (e) { if (e.status && e.status < 500 && e.status !== 429) return await fail(id, 'mozart consultar: ' + e.message), { statusCode: 200, body: 'poll failed' }; }
        }
        if (job.status !== 'succeeded') return await fail(id, 'mozart ' + job.status + ' ' + JSON.stringify(job.error || {}).slice(0, 150)), { statusCode: 200, body: 'job ' + job.status };

        // 4) Guardar el audio (las URLs de Mozart caducan)
        await C.ensureBucket();
        let outs = (job.outputs || []).filter(o => o.type === 'audio' && o.url);
        if (!outs.length) {
            for (const sid of (job.song_ids || []).slice(0, 2)) {
                try { const d = await C.mozart('POST', `/songs/${encodeURIComponent(sid)}/download`, { format: 'mp3' }); if (d.url) outs.push({ url: d.url, content_type: d.content_type }); } catch (e) { console.error('[qer-cancion-bg] download', e.message); }
            }
        }
        outs = outs.slice(0, 2);
        let saved = 0;
        for (let i = 0; i < outs.length; i++) {
            const r = await fetch(outs[i].url);
            if (!r.ok) { console.error('[qer-cancion-bg] bajar audio', r.status); continue; }
            const audio = Buffer.from(await r.arrayBuffer()), ct = outs[i].content_type || 'audio/mpeg';
            await C.putAudio(`${id}/v${i + 1}.mp3`, audio, ct);
            await C.putAudio(`${id}/p${i + 1}.mp3`, C.previewCut(audio), ct);   // adelanto de 45 s: lo único que se escucha antes de pagar
            saved++;
        }
        if (!saved) return await fail(id, 'sin audio guardado'), { statusCode: 200, body: 'no audio' };
        await C.patchSong(id, { status: 'ready', versions: saved, credits: job.credits_charged == null ? null : Number(job.credits_charged) });
        return { statusCode: 200, body: 'ok' };
    } catch (e) {
        await fail(id, 'inesperado: ' + e.message);
        return { statusCode: 200, body: 'error' };
    }
};
