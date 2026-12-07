/* ReefBase "Videos" panel: a short, hand-curated list of YouTube videos about a species (site/data/videos/<id>.json).
   Cards show YouTube's still thumbnail only; the player (youtube-nocookie.com) loads when the visitor presses play,
   and only one player runs at a time. Nothing is copied to ReefBase. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getJSON = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  const ID = /^[A-Za-z0-9_-]{11}$/;
  let INDEX = null;
  const docs = {};

  async function mount(speciesId, el) {
    if (!el) return;
    try {
      INDEX ||= await getJSON('data/videos/index.json').catch(() => ({ species: [] }));
      if (!INDEX.species.includes(speciesId)) return;
      docs[speciesId] ||= await getJSON(`data/videos/${speciesId}.json`);
    } catch (e) { console.warn('videos:', e.message); return; }
    if (!el.isConnected) return;
    render(el, docs[speciesId]);
  }

  const watchUrl = (id) => 'https://www.youtube.com/watch?v=' + id;
  const langLabel = (l) => String(l || '').toUpperCase();
  const fmtDate = (d) => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const year = (d) => String(d || '').slice(0, 4);

  function card(v, i) {
    return `
      <li class="vid-item" data-i="${i}">
        <button type="button" class="vid-play" aria-label="Play “${esc(v.title)}” (${esc(v.duration)})">
          <span class="vid-thumb">
            <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer">
            <span class="vid-btn" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
            <span class="vid-dur">${esc(v.duration)}</span>
          </span>
          <span class="vid-meta">
            <b class="vid-title">${esc(v.title)}</b>
            <span class="vid-ch"><span class="vid-lang" lang="${esc(v.lang)}">${esc(langLabel(v.lang))}</span>${esc(v.channel)}${v.published ? ` · ${esc(year(v.published))}` : ''}</span>
            ${v.why ? `<span class="vid-why">${esc(v.why)}</span>` : ''}
          </span>
        </button>
      </li>`;
  }

  function player(v) {
    return `
      <div class="vid-player">
        <iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0" title="${esc(v.title)}"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>
      <div class="vid-cap">
        <span><b>${esc(v.title)}</b><small><span class="vid-lang">${esc(langLabel(v.lang))}</span><a href="${esc(v.channel_url)}" target="_blank" rel="noopener">${esc(v.channel)}</a> · ${esc(v.duration)}</small></span>
        <a class="vid-yt" href="${watchUrl(v.id)}" target="_blank" rel="noopener">Open on YouTube ↗</a>
      </div>`;
  }

  function render(el, doc) {
    const videos = doc.videos.filter((v) => ID.test(v.id));
    if (!videos.length) return;
    el.innerHTML = `
      <section class="panel vid" aria-labelledby="vidTitle">
        <div class="vid-head">
          <h2 id="vidTitle">Videos</h2>
          <span class="vid-src"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor"/><path d="M10 9v6l5-3z" fill="#fff"/></svg>YouTube</span>
        </div>
        <p class="vid-lead">Hand-picked videos about this animal from established reef channels.</p>
        <ul class="vid-list">${videos.map(card).join('')}</ul>
        <div class="vid-foot">Videos belong to their channels. The YouTube player loads only when you press play, in privacy-enhanced mode. List checked ${esc(fmtDate(doc.retrieved))}.</div>
      </section>`;
    const list = el.querySelector('.vid-list');
    list.addEventListener('click', (e) => {
      const b = e.target.closest('.vid-play'); if (!b) return;
      const li = b.closest('.vid-item'), v = videos[+li.dataset.i];
      // one player at a time: put the previous one back to its card
      list.querySelectorAll('.vid-item.playing').forEach((p) => { p.classList.remove('playing'); p.outerHTML = card(videos[+p.dataset.i], +p.dataset.i); });
      const now = list.querySelector(`.vid-item[data-i="${li.dataset.i}"]`);
      now.classList.add('playing');
      now.innerHTML = player(v);
      now.querySelector('iframe').focus();
    });
  }

  window.Videos = { mount };
})();
