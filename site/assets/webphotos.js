/* ReefBase "Variants" carousel: curated image-search photos of a species (site/data/web-photos/<id>.json).
   Thumbnails come from the search engine, the enlarged view hotlinks the original image, and every photo
   links to the page it appears on. Nothing is copied to ReefBase. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attribution = (p) => p.credit || p.license ? `<span class="wp-credit">${p.credit ? `© ${esc(p.credit)}` : ''}${p.credit && p.license ? ' · ' : ''}${p.license ? (p.license_url ? `<a href="${esc(p.license_url)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)) : ''}</span>` : '';
  const getJSON = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  let INDEX = null;
  const CHIPS_SHOWN = 8; // "All" plus 7 variants; the rest behind "+N more"
  const docs = {};

  // The species' web-photo file, or null. Cached.
  async function load(speciesId) {
    try {
      INDEX ||= await getJSON('data/web-photos/index.json').catch(() => ({ species: [] }));
      if (!INDEX.species.includes(speciesId)) return null;
      docs[speciesId] ||= await getJSON(`data/web-photos/${speciesId}.json`);
      return docs[speciesId];
    } catch (e) { console.warn('web photos:', e.message); return null; }
  }
  // A variant page shows only the photos of its own morph: the morph id is the variant slug with "_" for "-".
  const morphOf = (slug) => slug.replace(/-/g, '_');

  // Renders the carousel into el; with opts.slug, only that variant's photos. Returns the number of photos shown.
  async function mount(speciesId, el, opts = {}) {
    if (!el) return 0;
    const full = await load(speciesId);
    if (!full || !el.isConnected) return 0;
    let doc = full;
    if (opts.slug) {
      const m = morphOf(opts.slug);
      doc = { ...full, filters: full.filters.filter((f) => f.id === m), photos: full.photos.filter((p) => p.morph === m) };
      if (!doc.photos.length) { renderSearchOnly(el, doc, opts); return 0; }
    }
    render(el, doc, opts);
    return doc.photos.length;
  }

  // First photo of each variant slug, for variant cards that have no photo of their own.
  async function thumbs(speciesId) {
    const doc = await load(speciesId);
    const out = {};
    for (const p of doc?.photos || []) out[p.morph.replace(/_/g, '-')] ||= p;
    return out;
  }

  // Google Images search for the species, or for one variant of it ("purple monster Zoanthus zoanthid coral").
  const searchUrl = (doc, label) => 'https://www.google.com/search?udm=2&q=' + encodeURIComponent(label ? `${label} ${doc.query}` : doc.query);

  // A variant with no screened photos still gets a link to search Google Images for it.
  function renderSearchOnly(el, doc, opts) {
    if (!opts.label) return;
    el.innerHTML = `
      <section class="panel wp">
        <div class="wp-head"><h2>Photos</h2></div>
        <p class="wp-lead">No web photos of this ${opts.slug ? 'variant' : 'species'} are on the page yet.</p>
        <div class="wp-foot"><span></span><a class="wp-more" target="_blank" rel="noopener" href="${esc(searchUrl(doc, opts.label))}">Search Google Images ↗</a></div>
      </section>`;
  }

  function render(el, doc, opts = {}) {
    const state = { doc, morph: 'all' };
    const filters = [{ id: 'all', label: 'All' }, ...doc.filters];
    const count = (id) => (id === 'all' ? doc.photos.length : doc.photos.filter((p) => p.morph === id).length);
    el.innerHTML = `
      <section class="panel wp" aria-labelledby="wpTitle">
        <div class="wp-head">
          <h2 id="wpTitle">${opts.slug || opts.genus ? 'Photos' : 'Variants'}</h2>
          <span class="wp-src"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>${doc.source === 'wikimedia_commons' ? 'Wikimedia Commons' : doc.source === 'inaturalist' ? 'iNaturalist' : 'Google Images'}</span>
        </div>
        <p class="wp-lead">Real photos of this ${opts.slug ? 'variant' : opts.genus ? 'genus' : 'species'} from around the web. Tap one to enlarge it and visit the page it comes from.</p>
        ${doc.filters.length > 1 ? `<div class="wp-chips" role="toolbar" aria-label="Filter by variant">${filters.map((f, i) => `<button type="button" data-morph="${esc(f.id)}" aria-pressed="${f.id === 'all'}"${i >= CHIPS_SHOWN && filters.length > CHIPS_SHOWN + 1 ? ' class="wp-extra"' : ''}>${esc(f.label)} <span>${count(f.id)}</span></button>`).join('')}${filters.length > CHIPS_SHOWN + 1 ? `<button type="button" class="wp-toggle" aria-expanded="false">+${filters.length - CHIPS_SHOWN} more</button>` : ''}</div>` : ''}
        <div class="wp-car">
          <button type="button" class="wp-nav prev" aria-label="Previous photos">‹</button>
          <div class="wp-track" tabindex="0" aria-label="Photos"></div>
          <button type="button" class="wp-nav next" aria-label="Next photos">›</button>
        </div>
        <div class="wp-foot">
          <span>Photos belong to their owners and link to their source. Search results from ${esc(fmtDate(doc.retrieved))}.</span>
          <a class="wp-more" target="_blank" rel="noopener">See more on Google ↗</a>
        </div>
      </section>`;
    const track = el.querySelector('.wp-track');
    const visible = () => doc.photos.filter((p) => state.morph === 'all' || p.morph === state.morph);
    const updateNav = () => {
      el.querySelector('.wp-nav.prev').disabled = track.scrollLeft < 4;
      el.querySelector('.wp-nav.next').disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
    };
    const fill = () => {
      track.innerHTML = visible().map((p, i) => `
        <div class="wp-item"><button type="button" class="wp-card" data-i="${i}" aria-label="Enlarge photo from ${esc(p.site)}">
          <img src="${esc(p.thumb)}" alt="${esc(p.title || p.site)}" loading="lazy" referrerpolicy="no-referrer">
          <span>${esc(p.site)}</span>
        </button>${attribution(p)}</div>`).join('');
      track.scrollLeft = 0;
      const f = doc.filters.find((x) => x.id === state.morph);
      el.querySelector('.wp-more').href = searchUrl(doc, opts.label || (f ? f.label.split(' & ')[0].toLowerCase() : ''));
      requestAnimationFrame(updateNav);
    };
    el.querySelector('.wp-chips')?.addEventListener('click', (e) => {
      const t = e.target.closest('.wp-toggle');
      if (t) {
        const open = e.currentTarget.classList.toggle('open');
        t.setAttribute('aria-expanded', open);
        t.textContent = open ? 'Show fewer' : `+${filters.length - CHIPS_SHOWN} more`;
        return;
      }
      const b = e.target.closest('[data-morph]'); if (!b) return;
      state.morph = b.dataset.morph;
      el.querySelectorAll('.wp-chips button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      fill();
    });
    el.querySelectorAll('.wp-nav').forEach((b) => b.addEventListener('click', () => track.scrollBy({ left: (b.classList.contains('next') ? 1 : -1) * track.clientWidth * 0.85, behavior: 'smooth' })));
    track.addEventListener('scroll', updateNav, { passive: true });
    track.addEventListener('click', (e) => { const c = e.target.closest('.wp-card'); if (c) lightbox(visible(), +c.dataset.i, c); });
    fill();
  }

  const fmtDate = (d) => { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? d : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };

  // ---------- enlarged view
  let box = null, list = [], at = 0, opener = null;
  function lightbox(items, i, from) {
    list = items; opener = from;
    if (!box) {
      box = document.createElement('div');
      box.className = 'wp-lb'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo');
      document.body.appendChild(box);
      box.addEventListener('click', (e) => {
        if (e.target === box || e.target.closest('.wp-lb-x')) close();
        const nav = e.target.closest('[data-go]'); if (nav) show(at + +nav.dataset.go);
      });
      document.addEventListener('keydown', (e) => {
        if (!box.classList.contains('open')) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowRight') show(at + 1);
        else if (e.key === 'ArrowLeft') show(at - 1);
      });
    }
    show(i);
    box.classList.add('open'); document.body.classList.add('wp-noscroll');
    box.querySelector('.wp-lb-x').focus();
  }
  function close() { box.classList.remove('open'); document.body.classList.remove('wp-noscroll'); opener?.focus(); }
  function show(k) {
    at = (k + list.length) % list.length;
    const p = list[at];
    box.innerHTML = `<figure>
        <button type="button" class="wp-lb-x" aria-label="Close">×</button>
        ${p.page ? `<a class="wp-lb-img" href="${esc(p.page)}" target="_blank" rel="noopener" title="Open the page this photo comes from">` : '<div class="wp-lb-img">'}<img src="${esc(p.thumb)}" alt="${esc(p.title || p.site)}" referrerpolicy="no-referrer">${p.page ? '</a>' : '</div>'}
        <figcaption>
          <span class="wp-lb-t">${p.title ? `<b>${esc(p.title)}</b>` : ''}<small>${esc(p.site)} · ${at + 1} of ${list.length}</small>${attribution(p)}</span>
          ${p.page ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">Visit page ↗</a>` : ''}
        </figcaption>
        ${list.length > 1 ? '<button type="button" class="wp-lb-nav l" data-go="-1" aria-label="Previous photo">‹</button><button type="button" class="wp-lb-nav r" data-go="1" aria-label="Next photo">›</button>' : ''}
      </figure>`;
    // sharpen: swap the thumbnail for the original once it loads; keep the thumbnail if the site blocks it
    const img = box.querySelector('.wp-lb-img img'), want = at, hi = new Image();
    hi.referrerPolicy = 'no-referrer';
    hi.onload = () => { if (at === want && hi.naturalWidth > img.naturalWidth) img.src = p.image; };
    hi.src = p.image;
  }

  // The species page's main photo opens here: the species' own photos first (`lead`), then all its web photos,
  // starting at the photo shown (`start`: a lead index, or the image URL of a web photo used as the main photo).
  async function open(speciesId, lead, start, from) {
    const doc = await load(speciesId);
    const items = [...lead, ...(doc?.photos || [])];
    if (!items.length) return;
    const i = typeof start === 'number' ? start : Math.max(0, items.findIndex((p) => p.image === start || p.thumb === start));
    lightbox(items, i, from);
  }

  window.WebPhotos = { mount, thumbs, open };
})();
