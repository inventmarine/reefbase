/* ReefBase static site: hash router over the public JSON API (site/data/*.json, see docs/api.md). No build step.
   The site reads exactly the files apps read: data/index.json, then each category's path, aliases.json for retired ids. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const portuguese = /^pt(?:-|$)/i.test(navigator.language);
  const unitsKey = 'reefbase-units';
  let usUnits = false;
  try { usUnits = localStorage.getItem(unitsKey) === 'us'; } catch {}
  const inchesFormat = new Intl.NumberFormat(portuguese ? 'pt-BR' : 'en', { maximumFractionDigits: 1, useGrouping: false });

  // ---------- vocab / labels
  const LABEL = {
    care_level: { easy: 'Easy', moderate: 'Moderate', difficult: 'Difficult', expert: 'Expert' },
    temperament: { peaceful: 'Peaceful', semi_aggressive: 'Semi-aggressive', aggressive: 'Aggressive' },
    reef_safe: { yes: 'Reef safe', with_caution: 'With caution', no: 'Not reef safe' },
    level3: { low: 'Low', moderate: 'Moderate', high: 'High' },
    growth: { slow: 'Slow', moderate: 'Moderate', fast: 'Fast' },
    lid: { no: 'Not needed', recommended: 'Recommended', yes: 'Required' },
    origin: { wild: 'Wild', captive_bred: 'Captive-bred', aquacultured: 'Aquacultured', maricultured: 'Maricultured' },
  };
  const SUB = {
    dwarf_angelfish: 'Dwarf angelfish', seahorse_pipefish: 'Seahorses & pipefish', shark_ray: 'Sharks & rays', sps: 'SPS', lps: 'LPS',
    soft: 'Soft corals', zoanthid_palythoa: 'Zoanthids', mushroom: 'Mushrooms', ricordea: 'Ricordea',
    acropora: 'Acropora', montipora: 'Montipora', seriatopora: 'Seriatopora', stylophora: 'Stylophora', anacropora: 'Anacropora', non_photosynthetic: 'Non-photosynthetic',
    host_anemone: 'Host anemones', refugium: 'Refugium', display: 'Display algae', rock_anemone: 'Rock anemones', nudibranch_slug: 'Sea slugs', other: 'Other',
    shrimp: 'Shrimp', mantis_shrimp: 'Mantis shrimp', lobster: 'Lobsters', crab: 'Crabs', hermit_crab: 'Hermit crabs', snail: 'Snails',
    starfish: 'Starfish', brittle_star: 'Brittle stars', urchin: 'Urchins', cucumber: 'Sea cucumbers', clam: 'Tridacna clams', scallop: 'Scallops',
    cephalopod: 'Octopus & squid', worm: 'Tube worms', jellyfish: 'Jellyfish', sponge: 'Sponges', tunicate: 'Sea squirts',
  };
  // categories whose listing is shown in sections, one per subgroup, in this order (unlisted subgroups follow, 'other' last)
  const SECTIONS = {
    invertebrate: ['shrimp', 'crab', 'hermit_crab', 'lobster', 'mantis_shrimp', 'snail', 'starfish', 'brittle_star', 'urchin', 'cucumber',
      'clam', 'scallop', 'nudibranch_slug', 'cephalopod', 'worm', 'jellyfish', 'sponge', 'tunicate'],
  };
  const RANGE = {
    indo_pacific: 'Indo-Pacific', western_pacific: 'Western Pacific', central_pacific: 'Central Pacific', eastern_pacific: 'Eastern Pacific',
    indian_ocean: 'Indian Ocean', red_sea: 'Red Sea', western_atlantic: 'Western Atlantic', caribbean: 'Caribbean', eastern_atlantic: 'Eastern Atlantic',
    mediterranean: 'Mediterranean', great_barrier_reef: 'Great Barrier Reef', coral_sea: 'Coral Sea', south_china_sea: 'South China Sea', hawaii: 'Hawaii',
  };
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '');
  const plural = (w) => (/fish$|s$|anthias$/.test(w) ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
  const subLabel = (s) => SUB[s] || (s ? plural(cap(s)) : '');
  const litres = (l) => { const step = l <= 100 ? 5 : 10; return Math.round(l / step) * step; };
  const length = (cm) => {
    if (!usUnits) return `${cm} cm`;
    const inches = cm * 0.3937;
    const step = inches < 10 ? 0.5 : 1;
    const rounded = Math.round(inches / step) * step;
    return rounded ? `${inchesFormat.format(rounded)} in` : `< ${inchesFormat.format(step)} in`;
  };
  const volume = (l) => {
    if (!usUnits) return `${litres(l)} L`;
    const gallons = l * 0.26417;
    const step = gallons <= 100 ? 5 : 10;
    return `${Math.max(step, Math.round(gallons / step) * step)} ${portuguese ? 'gal (EUA)' : 'US gal'}`;
  };
  const lvl = (v, map) => (v == null ? '' : typeof v === 'object' ? `${map[v.min]}–${map[v.max]}` : map[v]);
  const hi = (v) => (v && typeof v === 'object' ? v.max : v);
  const rangeTxt = (r, unit = '', dp = 0) => (r ? (r.min === r.max ? `${r.min.toFixed(dp)}` : `${r.min.toFixed(dp)}–${r.max.toFixed(dp)}`) + unit : '');

  // ---------- placeholder art (until our own generated images exist)
  const ART = {
    fish: '<svg viewBox="0 0 120 80" fill="none"><path d="M18 40c14-22 52-26 74-6l16-12-4 18 4 18-16-12c-22 20-60 16-74-6Z" fill="#f6a623"/><path d="M48 22c4 10 4 26 0 36M66 20c4 12 4 28 0 40" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/><circle cx="32" cy="36" r="4" fill="#0c2742"/></svg>',
    coral: '<svg viewBox="0 0 120 100" fill="none" stroke="#ff8fb3" stroke-width="7" stroke-linecap="round"><path d="M60 96V52M60 70 40 50V30M60 62l22-20V22M40 40 28 28M82 34l12-12M60 52V18"/><g fill="#ffd36b" stroke="none"><circle cx="40" cy="27" r="6"/><circle cx="82" cy="19" r="6"/><circle cx="60" cy="15" r="6"/><circle cx="26" cy="25" r="5"/><circle cx="96" cy="20" r="5"/></g></svg>',
    invertebrate: '<svg viewBox="0 0 120 90" fill="none" stroke-linecap="round"><path d="M30 60c6-26 40-36 62-22 8 5 10 16 2 22" stroke="#ffb27a" stroke-width="14"/><path d="M36 62c4-8 6-14 6-22M50 60c3-8 4-14 3-24M64 58c2-8 2-14 0-22" stroke="#fff" stroke-width="3" opacity=".7"/><path d="M92 40c12-10 18-24 18-34M90 44c14-4 24-14 28-22" stroke="#ffe0c8" stroke-width="2.5"/><path d="M30 62 14 76M40 66l-8 16M54 66l-2 16" stroke="#ffb27a" stroke-width="4"/><circle cx="90" cy="44" r="3" fill="#2c1208"/></svg>',
    anemone: '<svg viewBox="0 0 120 100" fill="none" stroke-linecap="round" stroke-width="7"><path d="M30 92h60" stroke="#7fe0d3"/><g stroke="#ff9e6b"><path d="M60 86V40"/><path d="M52 86 34 46"/><path d="M68 86l18-40"/><path d="M46 86 20 60"/><path d="M74 86l26-26"/><path d="M56 86 48 34"/><path d="M64 86l8-52"/></g><g fill="#ffd8a8" stroke="none"><circle cx="60" cy="38" r="5"/><circle cx="34" cy="44" r="5"/><circle cx="86" cy="44" r="5"/><circle cx="20" cy="58" r="5"/><circle cx="100" cy="58" r="5"/><circle cx="48" cy="32" r="5"/><circle cx="72" cy="32" r="5"/></g></svg>',
    macroalgae: '<svg viewBox="0 0 120 100" fill="none" stroke="#9be07a" stroke-width="6" stroke-linecap="round"><path d="M60 96c-8-20 10-30 0-50s8-30 0-42"/><path d="M40 96c-10-16 4-26-4-40s4-24-2-34"/><path d="M80 96c8-16-4-26 4-40s-2-26 4-34"/></svg>',
  };
  const art = (group, cls = '') => `<div class="art g-${group} ${cls}">${ART[group] || ART.fish}</div>`;
  const heroOf = (s) => (s.media || []).find((m) => m.role === 'hero');
  // The photo's own aspect ratio; the species-page photo slot reads it as --ar (square when the size is unknown).
  const ratio = (m) => `${m.width || 1200} / ${m.height || 1200}`;
  const LICENCE = { 'CC-BY-4.0': 'CC BY 4.0' };
  // Caption for one photo: the photographer's credit for a real photo, otherwise the AI-generated label.
  const mediaNote = (m) => {
    if (!m) return 'Illustration placeholder. ReefBase\'s own artwork for this species is on the way.';
    const lic = esc(LICENCE[m.license] || m.license);
    if (m.credit) { const n = esc(m.credit.name); return `Photo by ${m.credit.url ? `<a href="${esc(m.credit.url)}" target="_blank" rel="noopener">${n}</a>` : n} (${lic}).`; }
    return `AI-generated image (${lic}).`;
  };
  // Species with this many variants or more show them as a photo grid of linked cards instead of a table.
  const GRID_MIN = 6;
  // Thumbnails of the hero and gallery photos, then one photo per colour variant; clicking one shows it in the main photo slot.
  // Species with a variant grid leave the variant photos out of the gallery: the grid already shows them.
  const photosOf = (s) => {
    const seen = new Set();
    const vs = (s.variants || []).length >= GRID_MIN ? [] : s.variants || [];
    return [
      ...(s.media || []).filter((m) => m.role === 'hero' || m.role === 'gallery').map((m) => ({ m, label: '' })),
      ...vs.flatMap((v) => (v.media || []).filter((m) => m.role === 'hero').map((m) => ({ m, label: v.content?.en?.common_names?.[0] || v.id }))),
    ].filter(({ m }) => !seen.has(m.file) && seen.add(m.file)); // a variant may reuse the species photo
  };
  const vSlug = (s, v) => v.id.slice(s.id.length + 2);
  const vName = (v) => v.content?.en?.common_names?.[0] || v.id;
  // ---------- addresses
  // Pages live at clean paths (s/<id>/, c/fish/?sub=tang, about/...) under the site root, so a copied address
  // previews properly in chat apps. Templates still write "#/..." hrefs; toPath() turns them into paths, and the
  // static copies of index.html built by scripts/build_share_pages.py make a reload on any path work.
  // Old "#/..." addresses keep working: they are rewritten to their path on load.
  const ROOT = (() => {
    const b = document.querySelector('base');
    if (b) return new URL(b.href);
    const u = new URL(location.href); u.hash = ''; u.search = ''; u.pathname = u.pathname.replace(/[^/]*$/, '');
    const el = document.createElement('base'); el.href = u.href; document.head.prepend(el); // keeps data/ and media/ paths right after pushState
    return u;
  })();
  const toPath = (h) => {
    const [path, qs] = h.replace(/^#?\/?/, '').split('?');
    return ROOT.href + (path ? path.replace(/\/?$/, '/') : '') + (qs ? '?' + qs : '');
  };
  const relPath = () => decodeURI(location.pathname).slice(decodeURI(ROOT.pathname).length).replace(/index\.html$/, '');
  const pageKey = () => relPath().split('/').filter(Boolean).slice(0, 2).join('/');
  function navigate(h, replace) {
    const url = toPath(h), sameList = /^(c|search)\b/.test(pageKey()) && new URL(url).pathname === location.pathname, y = window.scrollY;
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    route().then(() => sameList && window.scrollTo(0, y));
  }
  // Rewrites "#/..." hrefs to paths as they appear, and opens site paths without reloading the page.
  const fixLinks = (root) => root.querySelectorAll?.('a[href^="#/"]').forEach((a) => a.setAttribute('href', toPath(a.getAttribute('href'))));
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches('a[href^="#/"]')) n.setAttribute('href', toPath(n.getAttribute('href'))); fixLinks(n); } })))
    .observe(document.documentElement, { childList: true, subtree: true });
  fixLinks(document);
  const ROUTES = /^(s|c|g|search|about|contribute|developers|designer-clownfish|zoanthid-strains|acropora-strains|montipora-strains)(\/|$)/;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const u = new URL(a.href);
    if (u.origin !== ROOT.origin || !u.pathname.startsWith(ROOT.pathname)) return;
    const rel = decodeURI(u.pathname).slice(decodeURI(ROOT.pathname).length);
    if (rel && rel !== 'index.html' && !ROUTES.test(rel)) return; // data/, media/, llms.txt...
    e.preventDefault();
    if (u.href !== location.href) navigate(rel + u.search);
  });
  const vHref = (s, v) => `#/s/${s.id}/v/${vSlug(s, v)}`;
  const isMorph = (v) => v.kind === 'morph';
  const webCardPhoto = (p) => `<div class="art photo web"><img src="${esc(p.thumb)}" alt="${esc(p.title || '')}" loading="lazy" referrerpolicy="no-referrer"></div>`;
  // One variant as a photo card linking to its own page.
  const vcard = (s, v, showParent = false, webPhoto = null) => {
    const m = heroOf(v);
    return `<a class="vcard" href="${vHref(s, v)}" data-sp="${esc(s.id)}" data-slug="${esc(vSlug(s, v))}">${m ? `<div class="art photo"><img src="${esc(m.file)}" alt="${esc(m.alt?.en || vName(v))}" loading="lazy" width="${m.width || 1200}" height="${m.height || 1200}"></div>` : webPhoto ? webCardPhoto(webPhoto) : art(s.group)}
      <span class="vc-b"><b>${esc(vName(v))}</b>${showParent ? `<small>${esc(s.name)}</small>` : ''}</span></a>`;
  };
  // A long variant grid in the left column is cut, at a whole row, so the column ends near the bottom of the
  // right-hand column; a link under it opens the full list. Refits when the photo panels load or the page resizes.
  function fitVariants(root, ownCount) {
    const sp = root.querySelector('.sp'), panel = root.querySelector('.sp-var #variants'), grid = panel?.querySelector('.vgrid');
    if (!sp || !grid) return;
    // Keep the borrowed strain preview visible below the genus record's own cards.
    const cards = [...grid.children].slice(0, ownCount);
    const more = panel.querySelector('.var-more'), info = sp.querySelector('.sp-info');
    let all = false;
    const fit = () => {
      if (!panel.isConnected) { ro.disconnect(); return; }
      cards.forEach((c) => { c.hidden = false; });
      const tops = [...new Set(cards.map((c) => c.offsetTop))];
      const cols = cards.filter((c) => c.offsetTop === tops[0]).length, rows = tops.length;
      let keep = cards.length;
      if (!all && rows > 2) {
        const twoCol = info.getBoundingClientRect().left > panel.getBoundingClientRect().left + 40;
        if (!twoCol) keep = cols * 3;
        else {
          const left = [...sp.children].filter((el) => el !== info).reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0);
          const need = left - (info.lastElementChild || info).getBoundingClientRect().bottom;  // the info box stretches; use its content
          // Row bottoms vary (long names wrap), so keep the number of rows that brings the column closest to the target.
          const bottoms = tops.map((t) => Math.max(...cards.filter((c) => c.offsetTop === t).map((c) => c.offsetTop + c.offsetHeight)));
          let best = rows;
          for (let r = 2; r <= rows; r++) if (Math.abs(bottoms[rows - 1] - bottoms[r - 1] - need) < Math.abs(bottoms[rows - 1] - bottoms[best - 1] - need)) best = r;
          keep = cols * best;
        }
      }
      cards.forEach((c, i) => { c.hidden = i >= keep; });
      more.hidden = keep >= cards.length && !more.hasAttribute('data-overflow');
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(fit));
    more.querySelector('button')?.addEventListener('click', () => { all = true; fit(); });
    [info, sp.querySelector('.sp-web'), sp.querySelector('.sp-vid'), sp.querySelector('.sp-img')].forEach((el) => el && ro.observe(el));
    fit();
  }
  // Cards with no photo of their own show the first web photo: a variant card (named coral strains) that of its
  // variant, a species card (species with no hero, such as the macroalgae) the first standard photo of the species.
  const fillVcardThumbs = async (root) => {
    root.querySelectorAll('img.promo-web[data-web]').forEach(async (img) => {
      for (const id of img.dataset.web.split(' ')) {
        const t = await window.WebPhotos?.thumbs(id);
        const p = t && (t.standard || Object.values(t)[0]);
        if (p) { img.src = p.thumb; img.hidden = false; return; }
      }
    });
    const cards = [...root.querySelectorAll('a.vcard[data-sp], a.card[data-sp]')].filter((a) => !a.querySelector('.photo'));
    const pick = (t, a) => (a.dataset.slug ? t[a.dataset.slug] : t.standard || Object.values(t)[0]);
    for (const sp of new Set(cards.map((a) => a.dataset.sp))) {
      const t = await window.WebPhotos?.thumbs(sp);
      if (!t) continue;
      cards.filter((a) => a.dataset.sp === sp && pick(t, a)).forEach((a) => {
        const p = pick(t, a), ph = a.querySelector('.art');
        if (ph) ph.outerHTML = webCardPhoto(p);
      });
    }
  };
  const thumb = (s, { m, label }, on, cls = 'gal-t') => `<button class="${cls}${on ? ' on' : ''}" data-src="${esc(m.file)}" data-ar="${ratio(m)}" data-alt="${esc(m.alt?.en || s.name)}" data-label="${esc(label)}" data-note="${esc(mediaNote(m))}"${label ? ` title="${esc(label)}"` : ''}><img src="${esc(m.file)}" alt="" loading="lazy"></button>`;
  const gallery = (s) => {
    const ps = photosOf(s);
    if (ps.length < 2) return '';
    return `<div class="gal">${ps.map((p, i) => thumb(s, p, i === 0)).join('')}</div><p class="gal-cap" hidden></p>`;
  };
  // "Suggest an improvement": a GitHub issue form (.github/ISSUE_TEMPLATE/improve-page.yml) prefilled through
  // query parameters named after the form's field ids. The page URL comes from location, so the local preview works too.
  const improveLink = ({ title, id, sci }) => {
    const q = new URLSearchParams({ template: 'improve-page.yml', title: `Improve: ${title} (${id})`, page_url: location.href, species_id: id, scientific_name: sci || '' });
    return `<a class="improve" href="https://github.com/inventmarine/reefbase/issues/new?${q}" target="_blank" rel="noopener"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span><i>AI can make mistakes</i> · <b>Suggest an improvement to this page</b></span></a>`;
  };
  // "Share": copies (or hands to the phone's share sheet) the link-preview page s/<id>/ built at deploy time by
  // scripts/build_share_pages.py. Chat apps never see the #/s/... part of an address, so only that link previews properly.
  const shareBtn = (path, title) => `<button type="button" class="share" data-share="${esc(path)}" data-title="${esc(title)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Share</span></button>`;
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-share]');
    if (!b) return;
    const url = ROOT.href + b.dataset.share;
    const label = b.querySelector('span');
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: b.dataset.title, url });
      await navigator.clipboard.writeText(url);
      label.textContent = 'Link copied';
    } catch (err) {
      if (err?.name === 'AbortError') return;
      window.prompt('Copy this link', url);
    }
    setTimeout(() => { label.textContent = 'Share'; }, 2000);
  });
  // In-page jumps (hash links would trigger the router): any element with data-jump="section-id".
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('div[data-jump]')) e.target.click(); });
  document.addEventListener('click', (e) => {
    if (e.target.closest('a[href]:not([data-jump])')) return; // a real link inside a jump card
    const j = e.target.closest('[data-jump]');
    const t = j && document.getElementById(j.dataset.jump);
    if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.gal-t, .var-t');
    if (!b) return;
    const sp = document.querySelector('.sp-img');
    const img = sp?.querySelector('.hero-img img');
    if (img) { img.src = b.dataset.src; img.alt = b.dataset.alt; img.parentElement.style.setProperty('--ar', b.dataset.ar); }
    const note = sp?.querySelector('.note');
    if (note && b.dataset.note) note.innerHTML = b.dataset.note;
    sp?.querySelectorAll('.gal-t').forEach((x) => x.classList.toggle('on', x.dataset.src === b.dataset.src));
    const cap = sp?.querySelector('.gal-cap');
    if (cap) { cap.textContent = b.dataset.label; cap.hidden = !b.dataset.label; }
    if (b.classList.contains('var-t')) sp?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // A genus record with no hero of its own shows its genus cover on cards: the GENUS_COVER species, else the first
  // species of the genus (A-Z) with a hero, as on the genus page.
  const setGenusCovers = (list) => list.filter((s) => isGenusRec(s) && !heroOf(s)).forEach((s) => {
    const g = genusOf(s);
    s._cover = [list.find((x) => x.id === GENUS_COVER[g]), ...list.filter((x) => genusOf(x) === g && !isGenusRec(x)).sort(SORTS.name)]
      .find((x) => x && heroOf(x));
  });
  const pic = (s, cls = '') => {
    const m = heroOf(s);
    return m ? `<div class="art photo ${cls}" style="--ar:${ratio(m)}"><img src="${esc(m.file)}" alt="${esc(m.alt?.en || s.name)}" loading="lazy" width="${m.width || 1200}" height="${m.height || 1200}"></div>` : art(s.group, cls);
  };

  // ---------- data
  let INDEX = null;
  const cache = {};
  const getJSON = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
  const loadIndex = async () => (INDEX ||= await getJSON('data/index.json'));
  let DEFAULTS = null;
  const loadDefaults = async () => (DEFAULTS ||= await getJSON('data/defaults.json').catch(() => ({ water: {} })));
  const loadCat = async (id) => {
    if (!cache[id]) {
      const c = (await loadIndex()).categories.find((x) => x.id === id);
      cache[id] = c ? (await getJSON(c.path)).map(prep) : [];
      setGenusCovers(cache[id]);
    }
    return cache[id];
  };
  // Retired ids (data/aliases.json): old id -> live species or variant id, or null when withdrawn.
  let ALIASES = null;
  const loadAliases = async () => (ALIASES ||= (await getJSON('data/aliases.json').catch(() => ({ aliases: {} }))).aliases);
  const idHref = (id) => { const [sp, v] = id.split('--'); return v ? `#/s/${sp}/v/${v}` : `#/s/${sp}`; };
  // Sends #/s/<old-id> (or a variant under it) to the live page; true when it did.
  async function followAlias(ids) {
    const al = await loadAliases();
    const hit = ids.find((x) => x && al[x]);
    if (!hit) return false;
    const a = al[hit];
    if (a.replaced_by) { navigate(idHref(a.replaced_by), true); return true; }
    setTitle('Removed');
    app.innerHTML = `<div class="wrap"><div class="empty" style="margin:40px 0">The record <code>${esc(hit)}</code> was removed on ${esc(a.since)}: ${esc(a.reason)} <a href="#/">Go home</a></div></div>`;
    return true;
  }
  const loadAll = async () => (await Promise.all((await loadIndex()).categories.map((c) => loadCat(c.id)))).flat();
  // Search text: lower case, no accents, punctuation and hyphens as spaces ("Peixe-palhaço" -> "peixe palhaco").
  const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Spelling skeleton that hides the commonest typos: doubled letters, ph/f, k/c, y/i, z/s ("micromusa" = "micromussa").
  const skel = (t) => t.replace(/ph/g, 'f').replace(/k/g, 'c').replace(/y/g, 'i').replace(/z/g, 's').replace(/([a-z])\1+/g, '$1');
  // Smallest edit distance (with swapped neighbours) between a and any start of t: "acropra" vs "acropora" = 1, "tangs" vs "tang" = 1.
  const prefixDist = (a, t, max) => {
    let p2 = null, p1 = Array.from({ length: t.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= t.length; j++) {
        let v = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + (a[i - 1] === t[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === t[j - 2] && a[i - 2] === t[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        row.push(v);
      }
      if (Math.min(...row) > max) return max + 1;
      p2 = p1; p1 = row;
    }
    return Math.min(...p1);
  };
  // How far a search word is from the record's names: 0 when it appears exactly inside a name. In forgiving mode,
  // 0.5 when only the spelling skeleton matches, else 1 typo (words of 4-6 letters) or 2 (7 letters or more) at the
  // start of a name word that begins with the same letter. Infinity when it does not match.
  const wordScore = (o, w, forgiving) => {
    if (o._hay.includes(w)) return 0;
    if (!forgiving || w.length < 4) return Infinity;
    if (!o._skel) { o._skel = skel(o._hay); o._tok = [...new Set(o._skel.split(' '))]; }
    const sw = skel(w);
    if (o._skel.includes(sw)) return 0.5;
    const max = w.length >= 7 ? 2 : 1;
    const d = Math.min(...o._tok.map((t) => (t[0] === sw[0] && t.length >= sw.length - max ? prefixDist(sw, t, max) : Infinity)));
    return d <= max ? d : Infinity;
  };
  const textScore = (o, words, forgiving) => words.reduce((n, w) => n + wordScore(o, w, forgiving), 0);
  function prep(s) {
    s.name = s.content?.en?.common_names?.[0] || s.scientific_name;
    s._hay = fold([s.name, s.scientific_name, ...(s.synonyms || []), s.family, s.subgroup, ...(s.other_names || []).map((n) => n.name)].join(' '));
    // Each variant is searchable by every name it is sold under, in every language, plus its parent's names.
    (s.variants || []).forEach((v) => {
      v._hay = fold([...Object.values(v.content || {}).flatMap((c) => c.common_names || []), s.name, s.scientific_name].join(' '));
    });
    s._hay += ' ' + (s.variants || []).map((v) => v._hay).join(' ');
    return s;
  }
  // Variants whose names contain every search word, best matches (the query inside the display name) first.
  const variantHits = (all, q, forgiving) => {
    const words = q.split(' ').filter(Boolean);
    if (!words.length) return [];
    const hits = all.flatMap((s) => (s.variants || []).filter((v) => textScore(v, words, forgiving) < Infinity).map((v) => ({ s, v })));
    const score = ({ v }) => (fold(vName(v)).includes(q) ? 0 : 1) + textScore(v, words, forgiving);
    return hits.sort((a, b) => score(a) - score(b));
  };

  // ---------- components
  function card(s) {
    const c = s.care || {}, t = s.tank_requirements || {};
    const facts = [];
    if (c.care_level) facts.push(`<span class="fact lvl-${hi(c.care_level)}">${lvl(c.care_level, LABEL.care_level)}</span>`);
    if (c.max_size_cm) facts.push(`<span class="fact">${esc(length(c.max_size_cm))}</span>`);
    if (t.min_tank_size) facts.push(`<span class="fact">≥ ${volume(t.min_tank_size)}</span>`);
    return `<a class="card" href="#/s/${s.id}"${heroOf(s) || s._cover ? '' : ` data-sp="${esc(s.id)}"`}>
      <div style="position:relative">${pic(!heroOf(s) && s._cover ? s._cover : s)}<span class="pill cat">${esc(subLabel(s.subgroup || s.group))}</span>
      ${c.reef_safe ? `<span class="pill reef ${c.reef_safe}">${LABEL.reef_safe[c.reef_safe]}</span>` : ''}</div>
      <div class="cb"><span class="nm">${esc(s.name)}</span><span class="sci">${esc(s.scientific_name)}</span><div class="facts">${facts.join('')}</div></div></a>`;
  }
  // The designer clownfish collection: clownfish with captive-bred morphs, the species with the most morphs first.
  const designerOf = (all) => {
    const groups = all.filter((s) => s.subgroup === 'clownfish' && (s.variants || []).some(isMorph))
      .map((s) => ({ s, vs: s.variants.filter(isMorph) }))
      .sort((a, b) => b.vs.length - a.vs.length || a.s.name.localeCompare(b.s.name));
    const count = groups.reduce((n, g) => n + g.vs.length, 0);
    const cover = groups.flatMap((g) => g.vs).map(heroOf).find(Boolean);
    return { groups, count, cover };
  };
  // Strain collections: corals traded under named strains, each strain a morph variant shown with its web photos.
  // Zoanthids group by genus (Zoanthus, Palythoa), Acropora and Montipora by species (millepora, digitata...), most strains first.
  const ZOA_SUB = 'zoanthid_palythoa';
  const STRAIN_COLS = [
    { route: 'zoanthid-strains', title: 'Zoanthid strains', sub: ZOA_SUB, test: (s) => s.subgroup === ZOA_SUB, of: 'zoanthids and palys', by: 'genus', link: 'Genus and care →' },
    { route: 'acropora-strains', title: 'Acropora strains', sub: 'acropora', test: (s) => (s.scientific_name || '').startsWith('Acropora '), of: 'Acropora', by: 'species', link: 'Species and care →' },
    { route: 'montipora-strains', title: 'Montipora strains', sub: 'montipora', test: (s) => (s.scientific_name || '').startsWith('Montipora '), of: 'Montipora', by: 'species', link: 'Species and care →' },
  ];
  const colOf = (s) => STRAIN_COLS.find((c) => c.test(s) && (s.variants || []).some(isMorph));
  const strainsOf = (all, col = STRAIN_COLS[0]) => {
    const groups = all.filter((s) => col.test(s) && (s.variants || []).some(isMorph))
      .map((s) => ({ s, vs: s.variants.filter(isMorph) }))
      .sort((a, b) => b.vs.length - a.vs.length || a.s.name.localeCompare(b.s.name));
    return { groups, count: groups.reduce((n, g) => n + g.vs.length, 0), cover: groups.map((g) => heroOf(g.s)).find(Boolean),
      webIds: groups.map((g) => g.s.id) };
  };
  // The banner that leads from a species or category to its collection page.
  // With no hero to show, webIds names species whose first web photo stands in (filled by fillVcardThumbs).
  const collectionPromo = (href, cover, title, text, webIds) => `<a class="promo" href="${href}">${cover ? `<img src="${esc(cover.file)}" alt="" loading="lazy">` : webIds?.length ? `<img class="promo-web" data-web="${esc(webIds.join(' '))}" alt="" loading="lazy" referrerpolicy="no-referrer" hidden>` : ''}<span><b>${esc(title)}</b><small>${esc(text)}</small></span><i aria-hidden="true">→</i></a>`;
  const strainsPromo = (st, col = STRAIN_COLS[0]) => collectionPromo(`#/${col.route}`, st.cover, col.title, col.by === 'genus'
    ? `${st.count} named strains of ${st.groups.map((g) => g.s.name).join(' and ')}, with real photos of each`
    : (() => { const n = st.groups.filter((g) => g.s.rank !== 'genus').length, g = st.groups.length > n;
        return `${st.count} named strains of ${n} ${col.of} species${g ? ' and the genus' : ''}, with real photos of each`; })(), st.webIds);
  // Genus grouping uses taxonomy first, with the scientific name as a fallback. A genus record
  // ("Stenopus sp.") is the profile for animals sold under the genus name only; the genus page lists the species.
  const genusOf = (s) => s.taxonomy?.genus || (s.scientific_name || '').split(/\s+/)[0];
  const gHref = (g) => `#/g/${encodeURIComponent(g.toLowerCase())}`;
  const isGenusRec = (s) => s.rank === 'genus' || /\ssp\.?$/.test(s.scientific_name || '');
  // The species whose photo stands for its genus: the type species or the one the hobby knows best.
  const GENUS_COVER = { Pseudanthias: 'pseudanthias-squamipinnis', Scolymia: 'scolymia-wellsii', Stenopus: 'stenopus-hispidus', Lysmata: 'lysmata-amboinensis', Zebrasoma: 'zebrasoma-flavescens', Ancylomenes: 'ancylomenes-pedersoni', Odontodactylus: 'odontodactylus-scyllarus', Stenorhynchus: 'stenorhynchus-seticornis', Tubastraea: 'tubastraea-aurea', Anacropora: 'anacropora-sp', Bodianus: 'bodianus-rufus', Cirrhilabrus: 'cirrhilabrus-cyanopleura', Macropharyngodon: 'macropharyngodon-meleagris', Chromis: 'chromis-viridis', Chrysiptera: 'chrysiptera-cyanea', Gobiodon: 'gobiodon-okinawae', Elacatinus: 'elacatinus-oceanops', Pseudochromis: 'pseudochromis-fridmani', Arothron: 'arothron-nigropunctatus', Apogon: 'apogon-townsendi', Fowleria: 'fowleria-isostigma', Synchiropus: 'synchiropus-splendidus', Siganus: 'siganus-vulpinus', Dipsastraea: 'favia-speciosa', Echinophyllia: 'echinophyllia-aspera', Favites: 'favites-pentagona', Hydnophora: 'hydnophora-exesa', Leptastrea: 'leptastrea-purpurea', Lobophyllia: 'lobophyllia-hemprichii', Mycedium: 'mycedium-robokaki', Blastomussa: 'blastomussa-wellsi', Fimbriaphyllia: 'fimbriaphyllia-ancora', Galaxea: 'galaxea-astreata', Leptoseris: 'leptoseris-foliosa', Stylophora: 'stylophora-pistillata', Briareum: 'briareum-violaceum', Sarcophyton: 'sarcophyton-elegans', Sinularia: 'sinularia-brassica', Xenia: 'xenia-elongata', Rhodactis: 'rhodactis-inchoata', Opistognathus: 'opistognathus-aurifrons', Antennarius: 'antennarius-maculatus', Plectorhinchus: 'plectorhinchus-chaetodonoides', Sargocentron: 'sargocentron-tiere', Chiloscyllium: 'chiloscyllium-punctatum' };
  const genusOfAll = (all, g) => {
    const members = all.filter((x) => genusOf(x) === g);
    const species = members.filter((x) => !isGenusRec(x)).sort(SORTS.name);
    const rec = members.find(isGenusRec);
    const cover = [all.find((x) => x.id === GENUS_COVER[g]), ...species].find((x) => x && heroOf(x));
    return { g, members, species, rec, cover };
  };
  async function genusStrains(species) {
    const groups = await Promise.all(species.filter((s) => s.variants?.some(isMorph)).map(async (s) => {
      const morphs = s.variants.filter(isMorph);
      const photos = morphs.some((v) => !heroOf(v)) ? await window.WebPhotos?.thumbs(s.id) : null;
      return morphs.map((v) => ({ s, v, photo: photos?.[vSlug(s, v)] }))
        .filter(({ v, photo }) => heroOf(v) || photo?.thumb);
    }));
    return groups.flat();
  }
  const genusLink = (s, all) => {
    const g = genusOf(s), sci = esc(s.scientific_name);
    return g && all.filter((x) => genusOf(x) === g).length > 1 ? sci.replace(esc(g), `<a class="genus-link" href="${gHref(g)}" title="All ${esc(g)}">${esc(g)}</a>`) : sci;
  };
  const setActiveNav = (id) => document.querySelectorAll('#catnavInner a').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  const setTitle = (t) => (document.title = t ? `${t} · ReefBase` : 'ReefBase · open reef livestock catalog');

  // ---------- pages
  async function home() {
    const idx = await loadIndex();
    const all = await loadAll();
    const total = all.length;
    const families = new Set(all.map((s) => s.family).filter((f) => f && f !== 'Unknown')).size;
    const easy = all.filter((s) => s.group === 'fish' && s.care?.care_level === 'easy' && s.care?.reef_safe === 'yes' && s.care?.temperament === 'peaceful');
    const byPhoto = (a, b) => (heroOf(b) ? 1 : 0) - (heroOf(a) ? 1 : 0);
    const photographed = all.filter(heroOf);
    // Mosaic order: alternate groups so the opening wall mixes fish, corals and invertebrates.
    const buckets = {};
    photographed.forEach((s) => (buckets[s.group] ||= []).push(s));
    const mosaic = [];
    for (let i = 0; mosaic.length < Math.min(15, photographed.length); i++) Object.values(buckets).forEach((b) => b[i] && mosaic.length < 15 && mosaic.push(b[i]));
    const COVER = { fish: 'amphiprion-ocellaris', coral: 'trachyphyllia-geoffroyi', invertebrate: 'lysmata-amboinensis', anemone: 'entacmaea-quadricolor' };
    const coverOf = (cat) => all.find((s) => s.id === COVER[cat] && heroOf(s)) || buckets[cat]?.[0];
    const img = (s, eager) => { const m = heroOf(s); return `<img src="${esc(m.file)}" alt="${esc(m.alt?.en || s.name)}" ${eager ? '' : 'loading="lazy"'}>`; };
    setTitle(''); setActiveNav('');
    app.innerHTML = `
    <section class="h-hero">
      <div class="h-mosaic" aria-hidden="true">${mosaic.map((s, i) => `<a href="#/s/${s.id}" tabindex="-1" class="h-m${i === 0 ? ' big' : ''}">${img(s, i < 6)}</a>`).join('')}</div>
      <div class="h-veil"></div>
      <div class="wrap h-copy">
        <span class="eyebrow">Open reef catalog</span>
        <h1>Every fish, coral and invert, in one open catalog</h1>
        <p>Photos and care data for ${total.toLocaleString()} marine species across ${families} families. Free to browse, free to reuse.</p>
        <div class="h-cta"><a class="btn primary" href="#/c/fish">Browse fish</a><a class="btn light" href="#/c/coral">Browse corals</a><a class="btn light" href="#/search?photo=yes">Species with photos</a></div>
      </div>
    </section>
    <section class="section"><div class="wrap">
      <div class="section-head"><h2>Explore by category</h2></div>
      <div class="h-cats">${idx.categories.map((c) => { const s = coverOf(c.id); return `
        <a class="h-cat" href="#/c/${c.id}">${s ? img(s) : art(c.id)}
          <span class="h-cat-t"><b>${esc(c.label)}</b><small>${c.count.toLocaleString()} species · ${Object.keys(c.subgroups).slice(0, 3).map(subLabel).map(esc).join(', ')}</small></span></a>`; }).join('')}</div>
    </div></section>
    <section class="section"><div class="wrap">
      <div class="section-head"><h2>Photographed species</h2><a href="#/search?photo=yes">See all with photos →</a></div>
      <p class="lead">Profiles with ReefBase's own photos and full care notes.</p>
      <div class="grid">${photographed.map(card).join('')}</div>
    </div></section>
    <section class="section"><div class="wrap">
      <div class="section-head"><h2>Easy, peaceful, reef-safe fish</h2><a href="#/c/fish?care=easy&reef=yes&temp=peaceful">All ${easy.length} →</a></div>
      <p class="lead">Good first fish for a reef tank.</p>
      <div class="grid">${easy.slice().sort(byPhoto).slice(0, 8).map(card).join('')}</div>
    </div></section>
    <section class="section h-data"><div class="wrap"><p>${total.toLocaleString()} species · ${idx.categories.length} categories · open JSON at <a href="data/index.json">data/index.json</a> · updated ${esc(idx.updated_at || '')} · <a href="#/developers">API for developers</a></p></div></section>`;
  }

  // Genera that get their own Group chip as well as their subgroup's (a Ricordea shows under Mushrooms and Ricordea,
  // an Acropora under SPS and Acropora). SPS genera with two or more records each get one.
  const GENUS_SUB = { Ricordea: 'ricordea', Acropora: 'acropora', Montipora: 'montipora', Seriatopora: 'seriatopora', Stylophora: 'stylophora', Anacropora: 'anacropora' };
  const TANK_BANDS = [
    ['100', 100, 25], ['250', 250, 65], ['500', 500, 130], ['1000', 1000, 265], ['over-1000', Infinity, 265],
  ];
  const tankLabel = (key, imperial = usUnits) => {
    const [, limit, gallons] = TANK_BANDS.find(([id]) => id === key);
    const threshold = limit === Infinity ? 1000 : limit;
    const unit = imperial ? (portuguese ? 'gal (EUA)' : 'US gal') : 'L';
    return `${limit === Infinity ? '>' : '≤'} ${imperial ? gallons : threshold} ${unit}`;
  };
  const oldTankKeys = Object.fromEntries(TANK_BANDS.map(([key]) => [tankLabel(key, false), key]));
  const FILTERS = [
    { key: 'photo', title: 'Photo', get: (s) => (heroOf(s) ? 'yes' : null), label: () => 'With photo only' },
    { key: 'sub', title: 'Group', get: (s) => [s.subgroup || 'other', GENUS_SUB[s.scientific_name.split(' ')[0]]].filter(Boolean), label: subLabel, alpha: true },
    { key: 'care', title: 'Care level', get: (s) => hi(s.care?.care_level), label: (v) => LABEL.care_level[v], order: ['easy', 'moderate', 'difficult', 'expert'] },
    { key: 'reef', title: 'Reef safe', get: (s) => s.care?.reef_safe, label: (v) => LABEL.reef_safe[v], order: ['yes', 'with_caution', 'no'] },
    { key: 'temp', title: 'Temperament', get: (s) => s.care?.temperament, label: (v) => LABEL.temperament[v], order: ['peaceful', 'semi_aggressive', 'aggressive'] },
    { key: 'tank', title: portuguese ? 'Volume do aquário' : 'Fits a tank of', get: (s) => tankBand(s.tank_requirements?.min_tank_size), label: tankLabel, order: TANK_BANDS.map(([key]) => key), cumulative: true },
  ];
  const tankBand = (l) => l ? TANK_BANDS.find(([, limit]) => l <= limit)?.[0] : null;
  const SORTS = { name: (a, b) => a.name.localeCompare(b.name), sci: (a, b) => a.scientific_name.localeCompare(b.scientific_name),
    size: (a, b) => (a.care?.max_size_cm ?? 1e9) - (b.care?.max_size_cm ?? 1e9), tank: (a, b) => (a.tank_requirements?.min_tank_size ?? 1e9) - (b.tank_requirements?.min_tank_size ?? 1e9) };

  async function listing(cat, params, isSearch) {
    const idx = await loadIndex();
    const meta = idx.categories.find((c) => c.id === cat);
    const all = isSearch ? await loadAll() : await loadCat(cat);
    if (!isSearch && !meta) return notFound();
    if (params.has('tank')) {
      params.set('tank', params.get('tank').split(',').map((key) => oldTankKeys[key] || key).join(','));
    }
    const q = fold(params.get('q'));
    const sel = Object.fromEntries(FILTERS.map((f) => [f.key, new Set((params.get(f.key) || '').split(',').filter(Boolean))]));
    const sort = params.get('sort') || 'name';
    const by = params.get('by') === 'genus' ? 'genus' : params.get('by') === 'none' ? 'none' : '';
    const words = q.split(' ').filter(Boolean);
    let forgiving = false; // turned on only when the exact spelling finds nothing
    const TANK_ORDER = FILTERS.find((f) => f.key === 'tank').order;
    const passes = (s, skip) => FILTERS.every((f) => {
      if (f.key === skip || !sel[f.key].size) return true;
      const v = f.get(s);
      if (f.cumulative) { const max = Math.max(...[...sel.tank].map((x) => TANK_ORDER.indexOf(x))); return v && TANK_ORDER.indexOf(v) <= max; }
      return [].concat(v ?? []).some((x) => sel[f.key].has(x));
    }) && textScore(s, words, forgiving) < Infinity;
    let list = all.filter((s) => passes(s));
    if (!list.length && words.length) { forgiving = true; list = all.filter((s) => passes(s)); }
    list.sort(SORTS[sort] || SORTS.name);
    // Forgiving results: closest spellings first, then those that match the display name.
    if (forgiving) {
      list.forEach((s) => { s._score = textScore(s, words, true) + (textScore({ _hay: fold(s.name) }, words, true) < Infinity ? 0 : 0.25); });
      list.sort((a, b) => a._score - b._score);
    }
    const title = isSearch ? (q ? `Results for “${params.get('q')}”` : 'All species') : meta.label;
    setTitle(title); setActiveNav(isSearch ? 'all' : cat);

    // "Group by": the category's own sections (Type) where it has them, a flat list, or one section per genus.
    const order = !isSearch && SECTIONS[cat];
    const BYS = [order ? ['', 'Type'] : ['', 'None'], ...(order ? [['none', 'None']] : []), ['genus', 'Genus']];
    const byHtml = `<h3>Group by</h3><div class="chips">${BYS.map(([k, l]) => `<button class="chip ${by === k ? 'on' : ''}" data-by="${k}">${l}</button>`).join('')}</div>`;
    const filterHtml = byHtml + FILTERS.map((f) => {
      const counts = {};
      all.filter((s) => passes(s, f.key)).forEach((s) => [].concat(f.get(s) ?? []).forEach((v) => { counts[v] = (counts[v] || 0) + 1; }));
      const keys = (f.order || Object.keys(counts).sort(f.alpha ? (a, b) => String(f.label(a)).localeCompare(String(f.label(b))) : (a, b) => counts[b] - counts[a])).filter((k) => counts[k] || sel[f.key].has(k));
      if (!keys.length) return '';
      return `<h3>${f.title}</h3><div class="chips">${keys.map((k) => `<button class="chip ${sel[f.key].has(k) ? 'on' : ''}" data-k="${f.key}" data-v="${esc(k)}">${esc(f.label(k))}<small>${counts[k] || 0}</small></button>`).join('')}</div>`;
    }).join('');

    let shown = 0;
    const PAGE = 48;
    // sectioned listing: one section per subgroup while no group filter is chosen
    const byGenus = by === 'genus' && list.length > 0;
    const sectioned = byGenus || (!by && order && !sel.sub.size && list.length > 0);
    // One section per genus with two or more records, A–Z; genera with a single record share a last section.
    const genusSectionsHtml = () => {
      const by = {};
      list.forEach((s) => { const g = genusOf(s) || '?'; (by[g] = by[g] || []).push(s); });
      const multi = Object.keys(by).filter((g) => by[g].length > 1).sort((a, b) => a.localeCompare(b));
      const single = Object.keys(by).filter((g) => by[g].length === 1).flatMap((g) => by[g]);
      return multi.map((g) => `
        <section class="lsec"><div class="panel-head"><h2><i>${esc(g)}</i> <small>${by[g].length}</small></h2>
        <a class="panel-link" href="${gHref(g)}">Genus page →</a></div>
        <div class="grid">${by[g].map(card).join('')}</div></section>`).join('') + (single.length ? `
        <section class="lsec"><div class="panel-head"><h2>One per genus <small>${single.length}</small></h2></div>
        <div class="grid">${single.map(card).join('')}</div></section>` : '');
    };
    const sectionsHtml = () => {
      if (byGenus) return genusSectionsHtml();
      const by = {};
      list.forEach((s) => { const k = s.subgroup || 'other'; (by[k] = by[k] || []).push(s); });
      const rank = (k) => (k === 'other' ? 1e9 : order.includes(k) ? order.indexOf(k) : order.length);
      return Object.keys(by).sort((a, b) => rank(a) - rank(b) || subLabel(a).localeCompare(subLabel(b))).map((k) => `
        <section class="lsec"><div class="panel-head"><h2>${esc(subLabel(k))} <small>${by[k].length}</small></h2>
        <a class="panel-link" href="#/c/${cat}?sub=${esc(k)}">Only ${esc(subLabel(k).toLowerCase())} →</a></div>
        <div class="grid">${by[k].map(card).join('')}</div></section>`).join('');
    };
    const vhits = isSearch ? variantHits(all, q, forgiving) : [];
    const designer = designerOf(all);
    const strains = strainsOf(all);
    // SPS strain collections (Acropora, Montipora) show on the coral list, under SPS and under their genus.
    const acroPromo = !isSearch && cat === 'coral' ? STRAIN_COLS.slice(1).map((c) => ({ c, st: strainsOf(all, c) }))
      .filter(({ c, st }) => st.count && (!sel.sub.size || sel.sub.has('sps') || sel.sub.has(c.sub))).map(({ c, st }) => strainsPromo(st, c)).join('') : '';
    const promo = !isSearch && cat === 'fish' && designer.count && (!sel.sub.size || sel.sub.has('clownfish'))
      ? `<a class="promo" href="#/designer-clownfish">${designer.cover ? `<img src="${esc(designer.cover.file)}" alt="" loading="lazy">` : ''}<span><b>Designer clownfish</b><small>${designer.count} captive-bred morphs of ${designer.groups.length} clownfish, with a photo of each</small></span><i aria-hidden="true">→</i></a>`
      : !isSearch && cat === 'coral' && strains.count && (!sel.sub.size || sel.sub.has(ZOA_SUB)) ? strainsPromo(strains) + acroPromo : acroPromo;
    app.innerHTML = `
      <div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / ${esc(title)}</div><h1>${esc(title)}</h1>
      <p>${isSearch ? 'Searching every category.' : `${meta.count} species`}</p></div></div>
      ${forgiving && list.length ? `<div class="wrap"><p class="fuzzy-note">No exact match for “${esc(params.get('q'))}”. Showing similar spellings.</p></div>` : ''}
      ${vhits.length ? `<div class="wrap"><section class="vhits"><h2>Morphs and variants <small>${vhits.length}</small></h2><div class="vgrid">${vhits.slice(0, 12).map(({ s, v }) => vcard(s, v, true)).join('')}</div></section></div>` : ''}
      <div class="wrap listing">
        <aside class="filters" id="filters">${filterHtml}<button class="btn ghost reset" id="reset">Clear filters</button></aside>
        <div>${promo}
          <div class="toolbar">
            <button class="btn ghost filter-toggle" id="ftoggle">Filters</button>
            <span class="count">${list.length} of ${all.length} species</span>
            <span style="display:flex;gap:8px;flex-wrap:wrap">
              <input type="search" id="within" placeholder="Filter this list…" value="${esc(params.get('q') || '')}">
              <select id="sort"><option value="name">Name A–Z</option><option value="sci">Scientific name</option><option value="size">Adult size ↑</option><option value="tank">Minimum tank ↑</option></select>
            </span>
          </div>
          ${sectioned ? `<div id="sections">${sectionsHtml()}</div>` : '<div class="grid" id="grid"></div>'}
          ${list.length ? '' : '<div class="empty">Nothing matches these filters.</div>'}
          <div class="more"><button class="btn ghost" id="more" hidden>Show more</button></div>
        </div>
      </div>`;
    fillVcardThumbs(app); // variant hits, and the strain banners' stand-in photo
    $('#sort').value = sort;
    if (sectioned) fillVcardThumbs($('#sections'));
    else {
      const grid = $('#grid'), more = $('#more');
      const page = () => { grid.insertAdjacentHTML('beforeend', list.slice(shown, shown + PAGE).map(card).join('')); shown += PAGE; more.hidden = shown >= list.length; fillVcardThumbs(grid); };
      page(); more.onclick = page;
    }

    const go = (mut) => {
      const p = new URLSearchParams(params); mut(p);
      [...p.keys()].forEach((k) => !p.get(k) && p.delete(k));
      const base = isSearch ? '#/search' : `#/c/${cat}`;
      navigate(base + (p.toString() ? '?' + p : ''));
    };
    $('#filters').onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      if (b.dataset.by !== undefined) return go((p) => p.set('by', b.dataset.by));
      const set = new Set(sel[b.dataset.k]); set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v);
      go((p) => p.set(b.dataset.k, [...set].join(',')));
    };
    $('#reset').onclick = () => go((p) => FILTERS.forEach((f) => p.delete(f.key)));
    $('#sort').onchange = (e) => go((p) => p.set('sort', e.target.value));
    let t; $('#within').oninput = (e) => { clearTimeout(t); t = setTimeout(() => go((p) => p.set('q', e.target.value)), 300); };
    $('#ftoggle').onclick = () => $('#filters').classList.toggle('open');
    if (document.activeElement?.id !== 'within' && params.get('q') && !isSearch) $('#within').focus();
  }

  // line icons for the profile card (24px, stroke)
  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    family: I('<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>'),
    genus: I('<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>'),
    care: I('<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
    reef: I('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'),
    temper: I('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>'),
    size: I('<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>'),
    tank: I('<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M3 11c3 1.5 6-1.5 9 0s6 1.5 9 0"/>'),
    zone: I('<path d="M12 3v18"/><path d="m8 7 4-4 4 4M8 17l4 4 4-4"/>'),
    diet: I('<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8M7 7h4"/><path d="M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9"/>'),
    foods: I('<path d="M4 13h16a8 8 0 0 1-16 0z"/><path d="M9 9c0-2 3-2 3-4M14 9c0-2 3-2 3-4"/>'),
    origin: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 2.5 15.2 0 18M12 3c-2.5 2.8-2.5 15.2 0 18"/>'),
    lid: I('<path d="M3 8h18"/><rect x="4" y="8" width="16" height="12" rx="1.5"/><path d="M9 5h6"/>'),
    avail: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>'),
    light: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    par: I('<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>'),
    flow: I('<path d="M3 9c3-2 6 2 9 0s6-2 9 0M3 15c3-2 6 2 9 0s6-2 9 0"/>'),
    place: I('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
    form: I('<path d="M12 21v-8M12 13 7 8M12 13l5-5M7 8V4M17 8V4"/>'),
    growth: I('<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    colour: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>'),
    stings: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
    supp: I('<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>'),
  };

  let articleIndex;
  async function mountArticles(speciesId, el) {
    try {
      const manifest = await loadIndex();
      if (!manifest.files.articles) return;
      articleIndex ||= await getJSON(manifest.files.articles.path);
      if (!articleIndex.species.includes(speciesId)) return;
      const articles = await getJSON(`data/articles/${speciesId}.json`);
      if (!el.isConnected) return;
      const links = articles.filter(({ url }) => /^https?:\/\//i.test(url));
      if (!links.length) return;
      const locale = /^pt(?:-|$)/i.test(navigator.language) ? 'pt-BR' : 'en';
      const title = locale === 'pt-BR' ? 'Artigos em destaque' : 'Featured articles';
      const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
      el.innerHTML = `
        <section class="panel" aria-labelledby="articlesTitle" lang="${locale}">
          <div class="vid-head"><h2 id="articlesTitle">${title}</h2></div>
          <ul class="vid-list">${links.map((article) => `
            <li class="vid-item">
              <a class="vid-play article-link" href="${esc(article.url)}" target="_blank" rel="noopener">
                <span class="vid-meta">
                  <b class="vid-title">${esc(article.title)}</b>
                  <span class="vid-ch">${esc(article.site)} · <time datetime="${esc(article.published)}">${esc(date.format(new Date(article.published)))}</time></span>
                  <span class="vid-why">${esc(article.description[locale])}</span>
                </span>
              </a>
            </li>`).join('')}</ul>
        </section>`;
    } catch (e) {
      console.warn('articles:', e.message);
    }
  }

  async function species(id) {
    const path = location.pathname;
    const all = await loadAll();
    const s = all.find((x) => x.id === id);
    if (!s) return (await followAlias([id])) || notFound();
    const G = genusOfAll(all, genusOf(s));
    const isRec = isGenusRec(s);
    const kin = G.species.filter((x) => x.id !== s.id);
    const borrowed = isRec && kin.length ? await genusStrains(kin) : [];
    if (location.pathname !== path) return;
    const c = s.care || {}, t = s.tank_requirements || {}, en = s.content?.en || {};
    const isCoral = ['coral', 'anemone'].includes(s.group);
    setTitle(s.name); setActiveNav(s.group);
    const tone = { yes: 'good', with_caution: 'warn', no: 'bad', easy: 'good', moderate: 'warn', difficult: 'bad', expert: 'bad' };
    const dot = (k) => (tone[k] ? `<i class="dot ${tone[k]}"></i>` : '');
    const PLACE = { top: 'Top', middle: 'Middle', bottom: 'Bottom / sand bed' };
    const ZONE = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };
    const ag = c.aggression || {}, feed = c.feeding || {};
    const ranges = (s.native_range || []).map((r) => RANGE[r] || cap(r));
    const gen = genusOf(s), genN = all.filter((x) => genusOf(x) === gen).length;
    const items = {
      family: ['Family', s.family && s.family !== 'Unknown' && s.family],
      genus: ['Genus', s.group === 'coral' && gen && !isGenusRec(s) && (genN > 1 ? `<a href="${gHref(gen)}"><i>${esc(gen)}</i> →</a>` : `<i>${esc(gen)}</i>`), true],
      care: ['Care level', c.care_level && dot(hi(c.care_level)) + esc(lvl(c.care_level, LABEL.care_level)), true],
      reef: ['Reef safe', c.reef_safe && dot(c.reef_safe) + esc(LABEL.reef_safe[c.reef_safe]), true],
      temper: ['Temperament', LABEL.temperament[c.temperament]],
      size: [isCoral ? 'Max size' : 'Adult size', c.max_size_cm && (isCoral ? `Colony to ${length(c.max_size_cm)}` : `${length(c.max_size_cm)}`)],
      tank: ['Minimum tank', t.min_tank_size && `${volume(t.min_tank_size)}`],
      zone: ['Swim zone', (c.swim_zone || []).map((z) => ZONE[z] || cap(z)).join(', ')],
      diet: ['Diet', (c.diet || []).map(cap).join(' + ')],
      foods: ['Foods', (feed.foods || []).map((f) => cap(f.replace(/^frozen_/, 'frozen '))).join(', ') + (feed.frequency_per_day ? ` · ${rangeTxt(feed.frequency_per_day)}× a day` : '')],
      origin: ['Origin', ranges.length > 3 ? ranges.slice(0, 3).join(', ') + ' and more' : ranges.join(', ')],
      lid: ['Lid', ['yes', 'recommended'].includes(t.lid_required) && (t.lid_required === 'yes' ? 'Tight lid needed (jumper)' : 'Lid recommended')],
      avail: ['Available as', (s.origin_types || []).map((o) => LABEL.origin[o]).join(', ')],
      light: ['Lighting', lvl(c.lighting, LABEL.level3)],
      par: ['PAR', c.par && rangeTxt(c.par)],
      flow: ['Flow', lvl(c.flow, LABEL.level3)],
      place: ['Placement', (c.placement || []).map((p) => PLACE[p] || cap(p)).join(', ')],
      form: ['Growth form', (c.growth_form || []).map(cap).join(', ')],
      growth: ['Growth rate', lvl(c.growth_rate, LABEL.growth)],
      colour: ['Colour', en.colour || (s.colors || []).map(cap).join(', ')],
      stings: ['Stings neighbours', (ag.sweeper_tentacles || ag.chemical_warfare) && [ag.sweeper_tentacles && 'Sweeper tentacles', ag.chemical_warfare && 'chemical'].filter(Boolean).join(', ') + (ag.spacing_cm ? `, keep ${length(ag.spacing_cm)} clear` : '')],
      supp: ['Supplements', (c.supplements || []).map(cap).join(', ')],
    };
    const ORDER = isCoral
      ? ['family', 'genus', 'care', 'light', 'flow', 'place', 'par', 'temper', 'form', 'size', 'origin', 'growth', 'tank', 'stings', 'supp', 'colour', 'diet']
      : ['family', 'care', 'reef', 'temper', 'size', 'tank', 'zone', 'diet', 'origin', 'avail', 'lid', 'foods'];
    const rows = ORDER.filter((k) => items[k][1]).map((k) => {
      const [label, v, html] = items[k];
      const wide = ['colour', 'diet', 'foods'].includes(k) && String(v).length > 34;
      return `<div class="pc-row${wide ? ' wide' : ''}"><span class="pc-ico">${ICON[k]}</span><div><small>${label}</small><b>${html ? v : esc(v)}</b></div></div>`;
    }).join('');
    const chips = [
      c.care_level && `<span class="chip ${tone[hi(c.care_level)]}">${{ easy: 'Beginner', moderate: 'Intermediate', difficult: 'Advanced', expert: 'Expert only' }[hi(c.care_level)]}</span>`,
      isCoral && c.growth_rate && `<span class="chip">${{ slow: 'Slow grower', moderate: 'Moderate grower', fast: 'Fast grower' }[hi(c.growth_rate)]}</span>`,
      c.reef_safe && `<span class="chip ${tone[c.reef_safe]}">${LABEL.reef_safe[c.reef_safe]}</span>`,
      (s.origin_types || []).some((o) => o !== 'wild') && `<span class="chip">${(s.origin_types || []).includes('captive_bred') ? 'Captive-bred available' : 'Aquacultured available'}</span>`,
      t.lid_required === 'yes' && '<span class="chip warn">Jumper</span>',
    ].filter(Boolean).join('');
    const TEXTS = [['description', 'Overview'], ['care', 'Care'], ['feeding', 'Feeding'], ['behaviour', 'Behaviour']];
    const texts = TEXTS.filter(([k]) => en[k]).map(([k, h]) => `<div class="panel prose-panel"><h2>${h}</h2><p>${esc(en[k])}</p></div>`).join('');
    const vs = s.variants || [];
    const borrowedPreview = borrowed.slice(0, 12);
    const variantCount = vs.length + borrowed.length;
    const col = colOf(s) || (borrowed.length ? STRAIN_COLS.find((c) => c.test(s)) : null);
    const toCollection = s.subgroup === 'clownfish' && vs.some(isMorph) ? '<a class="panel-link" href="#/designer-clownfish">All designer clownfish →</a>'
      : col ? `<a class="panel-link" href="#/${col.route}">All ${col.title.toLowerCase().replace(/acropora|montipora/, (g) => g[0].toUpperCase() + g.slice(1))} →</a>` : '';
    // Species with a strain collection open with a banner to it, so readers find the strains before the care text.
    const topPromo = col ? strainsPromo(strainsOf(all, col), col)
      : s.subgroup === 'clownfish' && vs.some(isMorph) ? (() => { const d = designerOf(all); return collectionPromo('#/designer-clownfish', d.cover, 'Designer clownfish', `${d.count} captive-bred morphs of ${d.groups.length} clownfish, with a photo of each`); })() : '';
    // A variant without its own photo is never shown as a text-only row; named strains always get the card grid,
    // whose cards take their thumbnail from the strain's web photos.
    const vrows = vs.filter(heroOf);
    const variants = !variantCount || (!borrowed.length && vs.length < GRID_MIN && !vrows.length && !col) ? '' : borrowed.length || vs.length >= GRID_MIN || col
      ? `<div class="panel" id="variants"><div class="panel-head"><h2>Variants <small>${variantCount}</small></h2>${toCollection}</div>
        <div class="vgrid">${vs.map((v) => vcard(s, v)).join('')}${borrowedPreview.map(({ s, v, photo }) => vcard(s, v, true, photo)).join('')}</div>
        <div class="var-more" hidden ${col && borrowed.length > borrowedPreview.length ? 'data-overflow' : ''}>${col ? `<a class="panel-link" href="#/${col.route}">See all ${variantCount} ${esc(s.name)} strains →</a>` : `<button type="button" class="panel-link">See all ${borrowedPreview.length + vs.length} variants</button>`}</div></div>`
      : `<div class="panel" id="variants"><div class="panel-head"><h2>Variants</h2>${toCollection}</div><table class="var-table">${vrows.map((v) => { const m = heroOf(v); const name = vName(v); const link = v.content?.en?.description ? `<a href="${vHref(s, v)}">${esc(name)}</a>` : esc(name); return `<tr><td class="var-ph">${m ? thumb(s, { m, label: name }, false, 'var-t') : ''}</td><td>${link}</td><td>${esc(v.content?.en?.summary || '')}</td></tr>`; }).join('')}</table></div>`;
    // A genus record opens with its species, so a reader who knows the animal's species goes straight to it.
    const genusPanel = isRec && kin.length ? `<div class="panel" id="genus"><div class="panel-head"><h2>Species of <i>${esc(G.g)}</i> <small>${kin.length}</small></h2><a class="panel-link" href="${gHref(G.g)}">Genus page →</a></div>
      <p class="note" style="margin:0 0 12px">This page covers animals sold only as <i>${esc(s.scientific_name)}</i>. If you know the species, its own page has the exact care.</p>
      <div class="grid">${kin.map(card).join('')}</div></div>` : '';
    // A genus record with species is an index: no carousel or videos of its own (they belong to the species), and
    // without its own photo it shows the photo of the species that stands for the genus.
    const index = isRec && kin.length > 0;
    const rep = index && !heroOf(s) ? (all.find((x) => x.id === GENUS_COVER[G.g]) || G.cover) : null;
    const stand = rep && heroOf(rep) ? rep : null;
    const shown = (x) => `Shown: <a href="#/s/${x.id}">${esc(x.name)}</a> (<i>${esc(x.scientific_name)}</i>), the best-known species of the genus.`;
    const moreGenus = !isRec && (kin.length || G.rec) ? `<section class="section" style="padding-top:0"><div class="panel-head"><h2 style="font:800 24px var(--display);color:var(--navy)">More <i>${esc(G.g)}</i></h2><a class="panel-link" href="${gHref(G.g)}">Genus page →</a></div><div class="grid">${[...kin, ...(G.rec ? [G.rec] : [])].map(card).join('')}</div></section>` : '';
    const kinIds = new Set([...kin, G.rec].filter(Boolean).map((x) => x.id));
    const related = all.filter((x) => x.id !== s.id && !kinIds.has(x.id) && x.group === s.group && x.subgroup === s.subgroup).slice(0, 4);
    app.innerHTML = `
      <div class="wrap">
        <div class="crumbs" style="color:var(--muted);padding-top:20px"><a href="#/" style="color:var(--navy)">Home</a> / <a href="#/c/${s.group}" style="color:var(--navy)">${esc(INDEX.categories.find((x) => x.id === s.group)?.label || s.group)}</a> / <a href="#/c/${s.group}?sub=${s.subgroup}" style="color:var(--navy)">${esc(subLabel(s.subgroup))}</a></div>
        ${topPromo ? `<div class="sp-promo">${topPromo}</div>` : ''}
        <div class="sp">
          <div class="sp-img">
            <div class="hero-img">${stand ? `<a href="#/s/${stand.id}">${pic(stand)}</a>` : pic(s)}</div>
            ${stand ? '' : gallery(s)}
            <p class="note">${stand ? shown(stand) : mediaNote(heroOf(s))}</p>
          </div>
          ${variants ? `<div class="sp-var">${variants}</div>` : ''}
          ${index ? `<div class="sp-web">${genusPanel}</div>` : '<div class="sp-web" id="webPhotos"></div><div class="sp-vid"><div id="videos"></div><div id="articles"></div></div>'}
          ${s.other_names?.length ? `<div class="sp-names panel"><h2>Also known as</h2><div class="names">${s.other_names.map((n) => `<span>${esc(n.name)}${n.lang && n.lang !== 'en' ? `<i>${esc(n.lang)}</i>` : ''}</span>`).join('')}</div></div>` : ''}
          <div class="sp-info">
            <span class="eyebrow">${esc(subLabel(s.subgroup || s.group))}</span>
            <div class="title-row"><h1>${esc(s.name)}</h1>${shareBtn(`s/${s.id}/`, s.name)}</div>
            <div class="sci">${genusLink(s, all)}${s.authority ? ` <span class="auth">${esc(s.authority)}</span>` : ''}${s.rank === 'genus' ? ' (genus level)' : ''}</div>
            ${s.synonyms?.length ? `<div class="formerly">formerly <i>${s.synonyms.map(esc).join('</i>, <i>')}</i></div>` : ''}
            ${chips ? `<div class="chips">${chips}</div>` : ''}
            ${en.summary ? `<p class="summary">${esc(en.summary)}</p>` : ''}
            <div class="pcard">${rows}</div>
            ${texts}
            ${improveLink({ title: s.name, id: s.id, sci: s.scientific_name })}
            <p class="json-link">Data: <a href="data/${s.group}.json">${s.group}.json</a> · id <code>${s.id}</code></p>
          </div>
        </div>
        ${moreGenus}
        ${related.length ? `<section class="section" style="padding-top:0"><h2 style="font:800 24px var(--display);color:var(--navy)">More ${esc(subLabel(s.subgroup).toLowerCase())}</h2><div class="grid">${related.map(card).join('')}</div></section>` : ''}
      </div>`;
    if (!index) window.WebPhotos?.mount(s.id, $('#webPhotos'));
    fitVariants(app, vs.length);
    // A species with no photo of its own shows its first web photo as the main photo, credited and linked to its page.
    // A genus index tries its representative species' web photo first.
    if (!heroOf(s) && !stand) (async () => {
      const r = rep && await window.WebPhotos?.thumbs(rep.id), fromRep = r && Object.keys(r).length ? r : null;
      const t = fromRep || await window.WebPhotos?.thumbs(s.id);
      const p = t && (t.standard || Object.values(t)[0]);
      const box = app.querySelector('.sp-img');
      if (!p || !box?.isConnected) return;
      const ar = p.width && p.height ? `${p.width}/${p.height}` : '4/3';
      box.querySelector('.hero-img').innerHTML = `<a class="art photo web" style="--ar:${ar}" href="${esc(p.page)}" target="_blank" rel="noopener"><img src="${esc(p.image)}" alt="${esc(p.title || s.name)}" referrerpolicy="no-referrer"></a>`;
      box.querySelector('.hero-img').dataset.wp = fromRep ? rep.id : s.id;     // whose web photos the enlarged view browses
      const img = box.querySelector('.hero-img img');
      img.addEventListener('error', () => { if (img.src !== p.thumb) img.src = p.thumb; }, { once: true });
      const credit = p.credit ? ` · © ${esc(p.credit)}` : '';
      const license = p.license ? ` · ${p.license_url ? `<a href="${esc(p.license_url)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)}` : '';
      box.querySelector('.note').innerHTML = (fromRep ? shown(rep) + ' ' : '') + `Photo: <a href="${esc(p.page)}" target="_blank" rel="noopener">${esc(p.site)}</a>${credit}${license}. Not ReefBase's own photo${index ? '' : '; more under Variants'}.`;
    })();
    fillVcardThumbs(app);
    if (!index) {
      window.Videos?.mount(s.id, $('#videos'));
      mountArticles(s.id, $('#articles'));
    }
    // Tapping the main photo enlarges it; the arrows then go on through the species' web photos.
    const hero = app.querySelector('.sp-img .hero-img');
    if (hero && window.WebPhotos?.open) {
      hero.setAttribute('role', 'button'); hero.tabIndex = 0; hero.setAttribute('aria-label', 'Enlarge photo');
      const enlarge = (e) => {
        const img = hero.querySelector('img'); if (!img) return;   // an illustration placeholder has nothing to enlarge
        e.preventDefault();
        if (hero.querySelector('.web')) return window.WebPhotos.open(hero.dataset.wp || s.id, [], img.src, hero);   // a web photo stands in
        const own = (s.media || []).filter((m) => m.role === 'hero' || m.role === 'gallery').map((m) => ({
          thumb: m.file, image: m.file, page: '', title: m.alt?.en || s.name,
          site: 'ReefBase' + (m.credit ? ` · photo by ${m.credit.name}` : m.generation ? ' · AI-generated image' : '') }));
        const k = own.findIndex((p) => img.getAttribute('src') === p.thumb);
        window.WebPhotos.open(index ? (rep?.id || s.id) : s.id, own.length ? own : [{ thumb: img.src, image: img.src, page: '', title: img.alt, site: 'ReefBase' }], Math.max(0, k), hero);
      };
      hero.addEventListener('click', enlarge);
      hero.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') enlarge(e); });
    }
  }

  // One variant: its photo, names, how it differs from the wild form, and a link back to the species for care.
  async function variantPage(id, slug) {
    const all = await loadAll();
    const s = all.find((x) => x.id === id);
    const v = s && (s.variants || []).find((x) => vSlug(s, x) === slug);
    if (!v) {
      if (await followAlias([`${id}--${slug}`])) return;
      // A retired species id with the variant now under the replacing species.
      const a = (await loadAliases())[id];
      const t = a?.replaced_by && all.find((x) => x.id === a.replaced_by);
      if (t && (t.variants || []).some((x) => x.id === `${t.id}--${slug}`)) return navigate(`#/s/${t.id}/v/${slug}`, true);
      return (await followAlias([id])) || notFound();
    }
    const en = v.content?.en || {}, pt = v.content?.['pt-BR'] || {};
    const name = vName(v), m = heroOf(v);
    const designer = s.subgroup === 'clownfish' && isMorph(v);
    const strainCol = isMorph(v) && colOf(s);
    const sessile = ['coral', 'anemone'].includes(s.group); // coral morphs are named trade strains, not bred lines
    setTitle(name); setActiveNav(s.group);
    const KIND = { morph: sessile ? 'Named strain' : 'Bred morph', cultivar: 'Cultivar', life_stage: 'Life stage', sex: 'Sex', locality: 'Locality form' };
    const chips = [
      v.kind && `<span class="chip">${KIND[v.kind] || cap(v.kind)}</span>`,
      v.origin_type && `<span class="chip">${LABEL.origin[v.origin_type]}</span>`,
      s.rank === 'hybrid' && '<span class="chip warn">Hybrid</span>',
    ].filter(Boolean).join('');
    const aka = [...(en.common_names || []).slice(1).map((n) => ({ n })), ...(pt.common_names || []).map((n) => ({ n, lang: 'pt-BR' }))];
    const over = [
      v.care?.care_level && `Care level: ${lvl(v.care.care_level, LABEL.care_level)}`,
      v.care?.max_size_cm && `Adult size: ${length(v.care.max_size_cm)}`,
      v.tank_requirements?.min_tank_size && `Minimum tank: ${volume(v.tank_requirements.min_tank_size)}`,
    ].filter(Boolean);
    const sibs = (s.variants || []).filter((x) => x !== v);
    const crumb = (h, t) => `<a href="${h}" style="color:var(--navy)">${esc(t)}</a>`;
    app.innerHTML = `
      <div class="wrap">
        <div class="crumbs" style="color:var(--muted);padding-top:20px">${crumb('#/', 'Home')} / ${crumb(`#/c/${s.group}`, INDEX.categories.find((x) => x.id === s.group)?.label || s.group)} / ${designer ? crumb('#/designer-clownfish', 'Designer clownfish') : strainCol ? crumb(`#/${strainCol.route}`, strainCol.title) : crumb(`#/c/${s.group}?sub=${s.subgroup}`, subLabel(s.subgroup))} / ${crumb(`#/s/${s.id}`, s.name)}</div>
        <div class="sp">
          <div class="sp-img">
            <div class="hero-img">${m ? `<div class="art photo" style="--ar:${ratio(m)}"><img src="${esc(m.file)}" alt="${esc(m.alt?.en || name)}" width="${m.width || 1200}" height="${m.height || 1200}"></div>` : art(s.group)}</div>
            <p class="note">${m ? mediaNote(m) : 'No photo of this variant yet.'}</p>
          </div>
          <div class="sp-web" id="webPhotos"></div>
          ${aka.length ? `<div class="sp-names panel"><h2>Also sold as</h2><div class="names">${aka.map(({ n, lang }) => `<span>${esc(n)}${lang ? `<i>${esc(lang)}</i>` : ''}</span>`).join('')}</div></div>` : ''}
          <div class="sp-info">
            <span class="eyebrow">${designer ? 'Designer clownfish' : strainCol ? strainCol.title.replace(/s$/, '') : 'Variant'}</span>
            <div class="title-row"><h1>${esc(name)}</h1>${shareBtn(`s/${s.id}/v/${vSlug(s, v)}/`, name)}</div>
            <div class="sci">${esc(s.scientific_name)} · variant of <a href="#/s/${s.id}">${esc(s.name)}</a></div>
            ${chips ? `<div class="chips">${chips}</div>` : ''}
            ${en.summary ? `<p class="summary">${esc(en.summary)}</p>` : ''}
            ${v.originator ? `<p class="originator">Strain originated by ${v.originator.url ? `<a href="${esc(v.originator.url)}" target="_blank" rel="noopener">${esc(v.originator.name)}</a>` : esc(v.originator.name)}</p>` : ''}
            ${en.description ? `<div class="panel prose-panel"><h2>${sessile ? 'About this strain' : 'How it differs from the wild form'}</h2><p>${esc(en.description)}</p></div>` : ''}
            <div class="panel prose-panel"><h2>Care</h2><p>${over.length ? `This variant differs from the species in: ${over.map(esc).join('; ')}. ` : ''}Tank, feeding and behaviour are the same as for the ${esc(s.name.toLowerCase())}.</p>
              <p><a class="btn ghost" href="#/s/${s.id}">${esc(s.name)} care guide →</a></p></div>
            ${improveLink({ title: `${name}, variant of ${s.name}`, id: v.id, sci: s.scientific_name })}
            <p class="json-link">Data: <a href="data/${s.group}.json">${s.group}.json</a> · id <code>${v.id}</code></p>
          </div>
        </div>
        ${sibs.length ? `<section class="section" style="padding-top:0"><h2 style="font:800 24px var(--display);color:var(--navy)">More ${esc(s.name.toLowerCase())} variants</h2><div class="vgrid">${sibs.map((x) => vcard(s, x)).join('')}</div></section>` : ''}
      </div>`;
    fillVcardThumbs(app);
    // Web photos of the strain show under its own photo; a strain without one shows them in place of the empty slot.
    window.WebPhotos?.mount(s.id, $('#webPhotos'), { slug, label: name.replace(/\s+(zoanthids?|zoas?|palys?|palythoas?|acropora|acros?|montipora|montis?)$/i, '') }).then((n) => { if (n && !m) app.querySelector('.sp-img')?.setAttribute('hidden', ''); });
  }

  // Every designer clownfish morph, grouped by parent species, plus the hybrid crosses.
  async function designerPage() {
    const all = await loadAll();
    const { groups, count } = designerOf(all);
    const hybrids = all.filter((s) => s.subgroup === 'clownfish' && s.rank === 'hybrid' && (heroOf(s) || s.content?.en?.description));
    setTitle('Designer clownfish'); setActiveNav('fish');
    const jump = groups.map(({ s, vs }) => `<button class="chip" data-jump="dc-${s.id}">${esc(s.name)}<small>${vs.length}</small></button>`).join('');
    app.innerHTML = `
      <div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / <a href="#/c/fish">Fish</a> / <a href="#/c/fish?sub=clownfish">Clownfish</a> / Designer clownfish</div>
        <h1>Designer clownfish</h1>
        <p>${count} captive-bred colour and pattern morphs, grouped by species. A morph is cared for exactly like its species; open one to see how it differs from the wild form.</p></div></div>
      <div class="wrap dc">
        <div class="chips dc-jump">${jump}${hybrids.length ? '<button class="chip" data-jump="dc-hybrids">Hybrid crosses</button>' : ''}</div>
        ${groups.map(({ s, vs }) => `<section class="dc-sec" id="dc-${s.id}">
          <div class="dc-head"><h2><a href="#/s/${s.id}">${esc(s.name)}</a></h2><span class="sci">${esc(s.scientific_name)}</span>${s.rank === 'hybrid' ? '<span class="chip warn">Hybrid</span>' : ''}<a class="panel-link" href="#/s/${s.id}">Species and care →</a></div>
          <div class="vgrid">${vs.map((v) => vcard(s, v)).join('')}</div></section>`).join('')}
        ${hybrids.length ? `<section class="dc-sec" id="dc-hybrids"><div class="dc-head"><h2>Hybrid crosses</h2><span class="sci">crosses between two clownfish species</span></div><div class="grid">${hybrids.map(card).join('')}</div></section>` : ''}
      </div>`;
  }

  // One genus: its species across categories, and the genus record for animals sold under the genus name only.
  async function genusPage(slug) {
    const all = await loadAll();
    const g = genusOf(all.find((x) => genusOf(x).toLowerCase() === decodeURIComponent(slug)) || {});
    if (!g) return notFound();
    const { species, rec, cover, members } = genusOfAll(all, g);
    const first = members[0];
    const cat = INDEX.categories.find((x) => x.id === first.group);
    const fams = [...new Set(members.map((x) => x.family).filter((f) => f && f !== 'Unknown'))];
    // Every variant and named strain in the genus (the genus record's strains first), so the genus page lists all
    // the animals the genus record and its species pages show.
    const VMAX = 24;
    const vars = [...(rec ? [rec] : []), ...species].flatMap((x) => (x.variants || []).map((v) => ({ s: x, v })));
    setTitle(g); setActiveNav(first.group);
    app.innerHTML = `
      <div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / <a href="#/c/${first.group}">${esc(cat?.label || first.group)}</a> / <a href="#/c/${first.group}?by=genus">By genus</a> / <i>${esc(g)}</i></div>
        <h1><i>${esc(g)}</i></h1>
        <p>${species.length} species in the genus${fams.length ? ` · ${fams.map(esc).join(', ')}` : ''}</p></div></div>
      <div class="wrap dc">
        ${rec ? collectionPromo(`#/s/${rec.id}`, heroOf(rec) || cover && heroOf(cover), `Sold as ${rec.scientific_name}?`, `${rec.name}: care for animals sold under the genus name only`) : ''}
        <div class="grid" style="margin-top:20px">${species.map(card).join('')}</div>
        ${vars.length ? `<section class="vhits"><h2>Variants and strains <small>${vars.length}</small></h2>
          <div class="vgrid">${vars.map(({ s, v }) => vcard(s, v, true)).join('')}</div>
          ${vars.length > VMAX ? `<button type="button" class="btn ghost" id="gvMore" style="margin-top:12px">Show all ${vars.length}</button>` : ''}</section>` : ''}
      </div>`;
    // Long variant lists (designer clownfish) start collapsed.
    const vg = app.querySelector('.vhits .vgrid');
    if (vg && vars.length > VMAX) {
      [...vg.children].slice(VMAX).forEach((c) => { c.hidden = true; });
      $('#gvMore').onclick = (e) => { [...vg.children].forEach((c) => { c.hidden = false; }); e.target.remove(); fillVcardThumbs(vg); };
    }
    fillVcardThumbs(app);
  }

  // Every named strain of one collection: zoanthids grouped by genus, Acropora and Montipora by species.
  const STRAIN_INTRO = {
    'zoanthid-strains': (n) => `${n} named strains of zoanthids and palys, grouped by genus. Strain names are trade names, applied loosely, and colours shift with lighting. A strain is cared for exactly like its genus; open one to see real photos of it.`,
    'acropora-strains': (n) => `${n} named strains of Acropora, grouped by the species they are sold as; strains whose species is not settled sit under the genus. Strain names are trade names, applied loosely, and colours shift with lighting. A strain is cared for like its species; open one to see real photos of it.`,
    'montipora-strains': (n) => `${n} named strains of Montipora, grouped by the species they are sold as; strains whose species is not settled sit under the genus. Strain names are trade names, applied loosely, and colours shift with lighting. A strain is cared for like its species; open one to see real photos of it.`,
  };
  async function strainsPage(col = STRAIN_COLS[0]) {
    const all = await loadAll();
    const { groups, count } = strainsOf(all, col);
    setTitle(col.title); setActiveNav('coral');
    const jump = groups.map(({ s, vs }) => `<button class="chip" data-jump="dc-${s.id}">${esc(s.name)}<small>${vs.length}</small></button>`).join('');
    app.innerHTML = `
      <div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / <a href="#/c/coral">Corals</a> / <a href="#/c/coral?sub=${col.sub}">${esc(subLabel(col.sub))}</a> / ${esc(col.title)}</div>
        <h1>${esc(col.title)}</h1>
        <p>${STRAIN_INTRO[col.route](count)}</p></div></div>
      <div class="wrap dc">
        ${groups.length > 1 ? `<div class="chips dc-jump">${jump}</div>` : ''}
        ${groups.map(({ s, vs }) => `<section class="dc-sec" id="dc-${s.id}">
          <div class="dc-head"><h2><a href="#/s/${s.id}">${esc(s.name)}</a></h2><span class="sci">${esc(s.scientific_name)}</span><a class="panel-link" href="#/s/${s.id}">${s.rank === 'genus' ? 'Genus and care →' : col.link}</a></div>
          <div class="vgrid">${vs.map((v) => vcard(s, v)).join('')}</div></section>`).join('')}
      </div>`;
    fillVcardThumbs(app);
  }

  function about() {
    setTitle('About'); setActiveNav('');
    app.innerHTML = `<div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / About</div><h1>About ReefBase</h1><p>An open, community-built catalog for reef keepers.</p></div></div>
    <div class="wrap"><div class="prose">
      <h2>What it is</h2><p>ReefBase is an open catalog of reef aquarium livestock, with equipment to follow. Each species has structured care facts (care level, temperament, reef safety, adult size, minimum tank size and water ranges). The catalog data uses metric units.</p>
      <h2>Open data</h2><p>The catalog is plain JSON, and those files are a public API: this website reads the same files apps do. Each category is one file: start from <a href="data/index.json"><code>data/index.json</code></a>. Records follow the <a href="schema/species.schema.json">ReefBase species schema</a>. Data, texts and ReefBase's own images are licensed CC BY 4.0, the code MIT. See <a href="#/developers">Developers</a> for how to use them in an app.</p>
      <h2>Original content</h2><p>Descriptions and images are written and generated for ReefBase. Curated profiles have full texts in English and Portuguese and their own photo; the other records are basic fact records, with a short summary generated from the facts and a placeholder illustration.</p>
      <h2>Visitor statistics</h2><p>The published site uses Google Analytics to count visits and see which pages people read. It sets Google's analytics cookies and collects no account or contact details; ReefBase has no sign-in.</p>
      <h2>Photos from the web</h2><p>Some species pages have a <b>Variants</b> carousel with real photos found through Google Images, to show how much one species varies in colour and named strains. Those photos are not ReefBase's: they belong to their owners, are shown from the search engine's thumbnails and link back to the page they appear on. To have a photo removed, see <a href="#/about" data-jump="contact">Contact and takedowns</a>.</p>
      <h2 id="contact">Contact and takedowns</h2><p>Questions, corrections and removal requests go through GitHub issues. If a photo or text on ReefBase is yours and was published without your permission, <a href="https://github.com/inventmarine/reefbase/issues/new?template=takedown.yml" target="_blank" rel="noopener">open a takedown request</a>. Name the page and the item, and say why it should come down. The item is hidden while the request is checked.</p><p>Contributed photos are licensed under CC BY 4.0 by their photographers, who keep the copyright. A contributor can ask for their photo to be removed from ReefBase at any time.</p>
      <h2>Status</h2><p>This is a beta version. Most records are basic fact records drawn from reference data and are being replaced by curated profiles one by one; their facts may be incomplete or wrong. Corrections are welcome: see <a href="#/contribute">how to contribute</a>.</p>
    </div></div>`;
  }
  function contribute() {
    setTitle('Contribute'); setActiveNav('');
    const ok = (t) => `<li class="c-ok">${t}</li>`, no = (t) => `<li class="c-no">${t}</li>`;
    app.innerHTML = `<div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / Contribute</div><h1>How to contribute</h1><p>ReefBase grows with photos and profiles from reef keepers. Here is how to add yours.</p></div></div>
    <div class="wrap">
      <div class="c-ways">
        <div class="c-way" data-jump="photos" role="link" tabindex="0"><b>Share your photos</b><span>Real photos of animals in your own tank. This helps the most: every species page should have a real photo next to the generated one.</span></div>
        <div class="c-way" data-jump="profiles" role="link" tabindex="0"><b>Write species profiles</b><span>Use Claude Code to research a species, write its profile, and send it as a pull request.</span></div>
        <div class="c-way" data-jump="fixes" role="link" tabindex="0"><b>Fix a fact</b><span>Found a wrong care level, size or name? Use <i>Suggest an improvement</i> on the page, or change the JSON record yourself with a <a href="https://github.com/inventmarine/reefbase/pulls" target="_blank" rel="noopener">pull request on GitHub</a>.</span></div>
      </div>
      <div class="prose">
        <h2 id="photos">Share your photos</h2>
        <p>Every photo is checked by a person before it appears on the site. Accepted photos are published under your name.</p>
        <h3>What makes a good catalog photo</h3>
        <ul class="c-list">
          ${ok('One animal or one coral colony, sharp, filling most of the frame')}
          ${ok('Daylight or white light, or say in the notes that the photo is blue-lit')}
          ${ok('Fish and shrimp from the side; corals from the side or at a low angle')}
          ${ok('At least 1200 px on the short side, JPEG, PNG, HEIC or WebP')}
          ${no('Photos you did not take yourself, including store or website photos')}
          ${no('People, faces, hands, text, logos or watermarks')}
        </ul>
        <h3>The terms, in plain words</h3>
        <ul>
          <li>You took the photo, or you have the photographer's permission to share it under these terms.</li>
          <li>You keep the copyright. You license the photo to everyone under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, the same licence as the rest of ReefBase, credited to the name you give. This licence cannot be withdrawn for copies already made, but we remove a photo from ReefBase if you ask.</li>
          <li>We may crop, resize and compress your photo, and we may decline it without giving a reason.</li>
          <li>We remove location and camera data (EXIF) from every photo before it is stored.</li>
          <li>If you see your own photo here without permission, <a href="https://github.com/inventmarine/reefbase/issues/new?template=takedown.yml" target="_blank" rel="noopener">open a takedown request</a> and we take it down.</li>
        </ul>
        <p class="c-soon"><b>Send your photo through GitHub.</b> The <i>Share a photo</i> form asks for the species, your credit name and the licence; drag your photo into it and submit. You need a free GitHub account. The photo is public on GitHub as soon as you submit, so remove location data first if your camera stores it.</p>
        <p><a class="c-btn" href="https://github.com/inventmarine/reefbase/issues/new?template=share-photo.yml" target="_blank" rel="noopener">Share a photo on GitHub</a></p>

        <h2 id="profiles">Write species profiles with Claude Code</h2>
        <p>Profiles are written with <a href="https://claude.com/claude-code" target="_blank" rel="noopener">Claude Code</a> and a repeatable command, so every profile follows the same rules: facts checked against WoRMS and FishBase, original text and metric units.</p>
        <ol class="c-steps">
          <li>Fork and clone the ReefBase repository, and install Claude Code.</li>
          <li>Pick a species that has no profile yet. Its id is the last part of its page address, for example <code>chaetomorpha-sp</code>.</li>
          <li>In the repository, run <code>/create-profile &lt;species-id&gt;</code>. Claude researches the species, writes <code>data/species/&lt;group&gt;/&lt;id&gt;.json</code> and checks it against the schema and for originality.</li>
          <li>Read what it wrote. You are the reviewer: correct anything you know is wrong from your own experience.</li>
          <li>Open a pull request. A maintainer reviews it before it goes live.</li>
        </ol>
        <p>Generating the hero image needs a Google Gemini API key and costs about US$0.05 per image. You can skip the image: send the text only, and the image is made after the merge.</p>

        <h2 id="fixes">Fix a fact</h2>
        <p>Spotted a mistake? Use the <b>Suggest an improvement</b> button above the data link on any species or variant page: it opens a GitHub issue with the page, the id and the scientific name already filled in, so you only write what is wrong, the correction and your source. AI can make mistakes, and most texts here were drafted with it, so these reports matter.</p>
        <p>Each species page links to its JSON record at the bottom. To change it yourself, edit <code>data/species/&lt;group&gt;/&lt;id&gt;.json</code> and open a <a href="https://github.com/inventmarine/reefbase/pulls" target="_blank" rel="noopener">pull request on GitHub</a>. Records must pass <a href="schema/species.schema.json"><code>site/schema/species.schema.json</code></a>.</p>

        <h2>House rules</h2>
        <ul>
          <li>No shop names, prices or links in texts, records or photos.</li>
          <li>Write facts that a typical hobbyist can rely on. When sources disagree, say which value you chose and why in the pull request.</li>
          <li>Be kind in reviews and issues.</li>
        </ul>
      </div>
    </div>`;
  }
  // Developers: the JSON files are the API. Counts and dates come from the live manifest.
  async function developers() {
    const idx = await loadIndex();
    setTitle('Developers'); setActiveNav('');
    const B = idx.base_url;
    const row = (path, what, n) => `<tr><td><a href="${esc(path)}"><code>${esc(path)}</code></a></td><td>${what}</td><td>${n == null ? '' : n.toLocaleString()}</td></tr>`;
    const pre = (t) => `<pre><code>${esc(t)}</code></pre>`;
    const f = idx.files;
    app.innerHTML = `<div class="page-head"><div class="wrap"><div class="crumbs"><a href="#/">Home</a> / Developers</div><h1>Developers and AI agents</h1><p>The catalog is a public API made of static JSON files. This website reads exactly the files your app reads.</p></div></div>
    <div class="wrap"><div class="prose dev">
      <h2>Base URL</h2>
      <p><code>${esc(B)}</code> · API version <b>${idx.api_version}</b> · data updated ${esc(idx.updated_at)}</p>
      <p>Every path in the API, including the <code>file</code> of a media item, is relative to the base URL: a full URL is <code>base_url + path</code>. No key, no sign-up. Files are served with CORS (<code>Access-Control-Allow-Origin: *</code>), gzip and ETags.</p>
      <h2>Files</h2>
      <div class="api-wrap"><table class="api-table"><thead><tr><th>Path</th><th>What</th><th>Records</th></tr></thead><tbody>
        ${row('data/index.json', 'Manifest: version, date, license, schemas, files and counts. Start here.')}
        ${idx.categories.map((c) => row(c.path, `${esc(c.label)}: one array of species records with their variants (${Object.entries(c.profiles).map(([k, n]) => `${n} ${k}`).join(', ')})`, c.count)).join('')}
        ${row(f.changes.path, 'Every live id with its category, <code>updated_at</code>, a content hash and variant ids, plus retired ids. Use it to sync.', f.changes.count)}
        ${row(f.aliases.path, 'Retired id → live id (or <code>null</code>).', f.aliases.count)}
        ${row(f.defaults.path, 'Water parameters per group, for records that do not list their own.')}
        ${row(f.web_photos.path, 'Species with web photos at <code>data/web-photos/&lt;id&gt;.json</code> (third-party, links only).', f.web_photos.count)}
        ${row(f.videos.path, 'Species with videos at <code>data/videos/&lt;id&gt;.json</code> (third-party, YouTube ids only).', f.videos.count)}
        ${f.articles ? row(f.articles.path, 'Species with featured articles at <code>data/articles/&lt;id&gt;.json</code> (links, attribution and bilingual descriptions).', f.articles.count) : ''}
      </tbody></table></div>
      <p>JSON Schemas (Draft 2020-12): ${Object.entries(idx.schemas).map(([k, p]) => `<a href="${esc(p)}">${esc(k)}</a>`).join(' · ')}. Also: <a href="openapi.json">openapi.json</a> · <a href="llms.txt">llms.txt</a> · <a href="https://github.com/inventmarine/reefbase/blob/main/docs/api.md" target="_blank" rel="noopener">docs/api.md</a>.</p>
      <h2>Records</h2>
      <p>A record is one species (or a genus-level <i>sp.</i> entry, or a hybrid) with its care facts, names and texts per language, media and nested <code>variants</code> (colour morphs, cultivars, sexes). The field <code>profile</code> says how complete it is: <code>curated</code> is a hand-written profile with checked facts, texts in English and Portuguese and usually a photo; <code>basic</code> is a fact record generated from reference data with a template summary. The display name is <code>content.&lt;locale&gt;.common_names[0]</code>. Units are metric. See the <a href="https://github.com/inventmarine/reefbase/blob/main/docs/data-model.md" target="_blank" rel="noopener">data model</a>.</p>
      <h2>Fetch</h2>
      ${pre(`const BASE = '${B}';
const index = await (await fetch(BASE + 'data/index.json')).json();
const fish = await (await fetch(BASE + index.categories.find((c) => c.id === 'fish').path)).json();
const clown = fish.find((s) => s.id === 'amphiprion-ocellaris');
const hero = clown.media.find((m) => m.role === 'hero');
console.log(clown.content.en.common_names[0], hero && BASE + hero.file);`)}
      ${pre(`curl -s ${B}data/index.json
curl -s --compressed ${B}data/fish.json | jq '.[] | select(.id == "amphiprion-ocellaris")'`)}
      <h2>Keeping a copy in sync</h2>
      <ol>
        <li>Download the category files once and store the records. Store ReefBase ids in your own data (a livestock entry points to <code>amphiprion-ocellaris</code> or a variant such as <code>amphiprion-ocellaris--snowflake</code>).</li>
        <li>Later, fetch <code>data/changes.json</code> (about 30 kB gzipped). Re-download only the categories that hold a record whose <code>hash</code> differs from yours, or that has an id you do not have. Send the stored <code>ETag</code> as <code>If-None-Match</code> to get a cheap <code>304</code> when nothing changed.</li>
        <li>Resolve any stored id that is no longer live through <code>data/aliases.json</code> (also listed in <code>changes.json</code> under <code>removed</code>). An alias always points straight to a live id, or to <code>null</code> when a record was withdrawn with nothing to replace it.</li>
        <li>Check <code>api_version</code> in the manifest. It only goes up on a breaking change; new fields, files and enum values can appear at any time, so ignore what you do not know.</li>
      </ol>
      <h2>Ids are permanent</h2>
      <p>A species or variant id, once published, never changes and is never deleted. When a species is reclassified, it keeps its id, and the new name goes in <code>scientific_name</code> while the old one moves to <code>synonyms</code> and <code>other_names</code> (kind <code>former</code>). Ids changed or removed before this rule are in <code>aliases.json</code>, and the website follows them too: <a href="#/s/premnas-biaculeatus"><code>#/s/premnas-biaculeatus</code></a> opens the maroon clownfish.</p>
      <h2>License and attribution</h2>
      <p>Data, texts and ReefBase's own images (media items with <code>generation</code>) are licensed <a href="${esc(idx.license.data.url)}" target="_blank" rel="noopener">CC BY 4.0</a>; the code is <a href="${esc(idx.license.code.url)}" target="_blank" rel="noopener">MIT</a>. Credit ReefBase where you show the data, for example: <code>${esc(idx.license.attribution)}</code>.</p>
      <p><b>Third-party material is not covered.</b> ${esc(idx.license.third_party)}</p>
      <h2>Caching and fair use</h2>
      <p>The API is served as static files on Cloudflare Pages and is subject to Cloudflare Pages usage limits. Data changes a few times a week at most. Please cache locally and sync at most daily instead of fetching on every app start, and do not hotlink large numbers of images from end-user devices without caching them.</p>
      <h2>For AI agents</h2>
      <p>Read <a href="llms.txt"><code>llms.txt</code></a>, then the manifest. For a single species, look its id up in <code>changes.json</code> to find its category file.</p>
    </div></div>`;
  }
  function notFound() { setTitle('Not found'); app.innerHTML = '<div class="wrap"><div class="empty" style="margin:40px 0">Not found. <a href="#/">Go home</a></div></div>'; }

  // ---------- router
  async function route({ keepScroll = false } = {}) {
    const path = relPath();
    const params = new URLSearchParams(location.search);
    const parts = path.split('/').filter(Boolean);
    try {
      if (!parts.length) await home();
      else if (parts[0] === 'c') await listing(parts[1], params, false);
      else if (parts[0] === 'search') await listing(null, params, true);
      else if (parts[0] === 's' && parts[2] === 'v') await variantPage(parts[1], parts[3]);
      else if (parts[0] === 's') await species(parts[1]);
      else if (parts[0] === 'g' && parts[1]) await genusPage(parts[1]);
      else if (parts[0] === 'designer-clownfish') await designerPage();
      else if (STRAIN_COLS.some((c) => c.route === parts[0])) await strainsPage(STRAIN_COLS.find((c) => c.route === parts[0]));
      else if (parts[0] === 'about') about();
      else if (parts[0] === 'contribute') contribute();
      else if (parts[0] === 'developers') await developers();
      else notFound();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<div class="wrap"><div class="empty" style="margin:40px 0">Could not load the catalog data (${esc(e.message)}). If you opened this file directly, serve the folder over HTTP instead, e.g. <code>python3 -m http.server</code>.</div></div>`;
    }
    if (!keepScroll) window.scrollTo(0, 0);
  }
  window.addEventListener('popstate', () => route());
  // An old "#/..." address (bookmarks, links shared before paths): show it at its path.
  window.addEventListener('hashchange', () => location.hash.startsWith('#/') && navigate(location.hash, true));

  // ---------- chrome
  const units = $('#displayUnits');
  units.setAttribute('aria-label', portuguese ? 'Unidades de medida' : 'Display units');
  units.options[0].textContent = portuguese ? 'Métrico' : 'Metric';
  units.options[1].textContent = portuguese ? 'EUA' : 'US';
  units.value = usUnits ? 'us' : 'metric';
  units.onchange = () => {
    usUnits = units.value === 'us';
    try { localStorage.setItem(unitsKey, units.value); } catch {}
    route({ keepScroll: true });
  };
  $('#searchForm').onsubmit = (e) => { e.preventDefault(); const q = $('#searchInput').value.trim(); navigate('#/search' + (q ? '?q=' + encodeURIComponent(q) : '')); };
  loadIndex().then((idx) => {
    $('#catnavInner').innerHTML = idx.categories.map((c) => `<a href="#/c/${c.id}" data-id="${c.id}">${esc(c.label)}<span>${c.count}</span></a>`).join('') + '<a href="#/search" data-id="all">All species</a>';
    $('#statusNote').innerHTML = 'Beta version · the catalog is under construction. Check <a href="#/contribute">how to contribute</a>.';
  }).catch(() => {});
  if (location.hash.startsWith('#/')) history.replaceState(null, '', toPath(location.hash));
  route();
})();
