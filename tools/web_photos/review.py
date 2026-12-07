#!/usr/bin/env python3
"""Local review page for web-photo candidates.

  python3 tools/web_photos/review.py DIR [--config tools/web_photos/species.json] [--port 8750]

DIR holds one folder per species with candidates.json (from search.py) and, when screened, screened.json
(or screen-numbers.json keyed by sheet tile number, mapped through sheets/index.json):
  {"<image url>": {"keep": true, "morph": "green", "confidence": "high|medium|low", "reason": "..."}}
The page shows every candidate with the AI's call. Click a photo to keep or reject it, pick its colour, then Save:
that writes DIR/<id>/curated.json, the input for build.py.
A variant need not be a colour: "+ new variant…" adds a named one (a hobbyist strain, a grade), saved in DIR/<id>/variants.json. Saved decisions win over the AI's on reload.
"""
import argparse, json, os, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PAGE = r'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Web photo review</title><style>
:root{--ink:#13233a;--muted:#5f6b7a;--line:#e6dfd1;--navy:#12355b;--ok:#1d8a54;--bad:#c93a3a;--warn:#c77d06}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,-apple-system,sans-serif;color:var(--ink);background:#f6eee0}
header{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line);padding:10px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
header h1{font-size:16px;margin:0}select,button{font:inherit;padding:6px 10px;border-radius:8px;border:1.5px solid var(--line);background:#fff}
button.primary{background:var(--navy);color:#fff;border-color:var(--navy);font-weight:600}
.stat{color:var(--muted)}.stat b{color:var(--ink)}.saved{color:var(--ok);font-weight:600}
main{padding:14px 16px 60px}h2{font-size:15px;margin:22px 0 8px;display:flex;gap:8px;align-items:baseline}h2 small{color:var(--muted);font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.c{background:#fff;border-radius:10px;overflow:hidden;border:3px solid transparent;position:relative}
.c.keep{border-color:var(--ok)}.c.drop{opacity:.45}.c img{width:100%;aspect-ratio:1;object-fit:cover;display:block;cursor:pointer;background:#ddd}
.c .m{padding:6px 7px;font-size:11.5px;display:grid;gap:3px}.c .t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted)}
.c select{padding:2px 4px;font-size:12px;width:100%}.c .newv{padding:3px 5px;font-size:12px;width:100%;border:1.5px solid var(--navy);border-radius:6px}.c a{color:var(--navy)}
.badge{position:absolute;top:6px;left:6px;font:700 10.5px system-ui;padding:2px 7px;border-radius:99px;color:#fff;background:#0009}
.badge.high{background:var(--ok)}.badge.medium{background:var(--warn)}.badge.low{background:var(--bad)}
.why{font-size:11px;color:var(--muted);font-style:italic}.logo{position:absolute;top:6px;right:6px;font:700 10.5px system-ui;padding:2px 7px;border-radius:99px;color:#fff;background:#7a3fb0}
</style></head><body>
<header><h1>Web photo review</h1><select id="sp"></select><span class="stat" id="stat"></span>
<label><input type="checkbox" id="onlyKeep"> kept only</label><button class="primary" id="save">Save</button><span id="msg"></span></header>
<main id="main"></main>
<script>
const $=s=>document.querySelector(s); let S=null, D={};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function list(){const r=await (await fetch('api/species')).json();
 $('#sp').innerHTML=r.map(s=>`<option value="${s.id}">${s.id} — ${s.candidates} cand${s.screened?' · screened':''}${s.curated?' · ✔ saved '+s.kept:''}</option>`).join('');
 const want=location.hash.slice(1); if(want) $('#sp').value=want; load($('#sp').value);}
async function load(id){location.hash=id; S=await (await fetch('api/s/'+id)).json(); D={};
 for(const c of S.candidates){const cur=S.curated?.[c.image], ai=S.screened?.[c.image];
  D[c.image]=cur?{keep:true,morph:cur}:(S.curated?{keep:false,morph:ai?.morph||c.query_morph||''}:{keep:!!ai?.keep,morph:ai?.morph||c.query_morph||''});}
 render();}
function render(){const only=$('#onlyKeep').checked; const groups={};
 for(const c of S.candidates){const d=D[c.image]; if(only&&!d.keep)continue; const fresh=!S.screened&&!S.curated; const g=d.keep?(d.morph||'(no colour)'):(fresh?'searched: '+(c.query_morph||'species name'):'rejected'); (groups[g]=groups[g]||[]).push(c);}
 const order=[...S.filters.map(f=>f.id),'(no colour)','searched: species name',...S.filters.map(f=>'searched: '+f.id),'rejected'];
 const opt=m=>['',...S.filters.map(f=>f.id)].map(f=>`<option ${f===m?'selected':''} value="${f}">${f?esc(S.filters.find(x=>x.id===f).label):'— variant —'}</option>`).join('')+'<option value="__new">+ new variant…</option>';
 $('#main').innerHTML=order.filter(g=>groups[g]).map(g=>`<h2>${esc(S.filters.find(f=>f.id===g)?.label||g)} <small>${groups[g].length}</small></h2><div class="grid">${groups[g].map(c=>{const d=D[c.image],ai=S.screened?.[c.image];
  return `<div class="c ${d.keep?'keep':(!S.screened&&!S.curated?'':'drop')}" data-k="${esc(c.image)}">${ai?`<span class="badge ${ai.confidence||''}">AI ${ai.keep?'keep':'no'}${ai.confidence?' · '+ai.confidence:''}</span>`:''}${ai?.logo?'<span class="logo">logo</span>':''}
  <img loading="lazy" referrerpolicy="no-referrer" src="https://encrypted-tbn0.gstatic.com/images?q=tbn:${esc(c.tbn)}" title="click: keep / reject">
  <div class="m"><select>${opt(d.morph)}</select><span class="t" title="${esc(c.title)}">${esc(c.title)}</span><span class="t"><a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.site)}</a> · searched: ${esc(c.query_morph||'base')}</span>${ai?.reason?`<span class="why">${esc(ai.reason)}</span>`:''}</div></div>`}).join('')}</div>`).join('');
 const kept=Object.values(D).filter(d=>d.keep); $('#stat').innerHTML=`<b>${kept.length}</b> kept of ${S.candidates.length} · `+S.filters.map(f=>`${esc(f.label)} <b>${kept.filter(d=>d.morph===f.id).length}</b>`).join(' · ');}
$('#main').addEventListener('click',e=>{const img=e.target.closest('img');if(!img)return;const k=img.closest('.c').dataset.k;D[k].keep=!D[k].keep;if(D[k].keep&&!D[k].morph){}render();$('#msg').textContent='';});
$('#main').addEventListener('change',e=>{if(e.target.tagName!=='SELECT')return;const k=e.target.closest('.c').dataset.k;let v=e.target.value;
 if(v==='__new'){const inp=document.createElement('input');inp.type='text';inp.placeholder='Variant name, then Enter';inp.className='newv';
  e.target.replaceWith(inp);inp.focus();let done=false;
  const commit=ok=>{if(done)return;done=true;const name=inp.value.trim();
   if(ok&&name){const id=name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'variant';
    if(!S.filters.some(f=>f.id===id))S.filters.push({id,label:name,added:true});D[k].morph=id;D[k].keep=true;$('#msg').textContent='';}
   render();};
  inp.addEventListener('keydown',ev=>{if(ev.key==='Enter')commit(true);if(ev.key==='Escape')commit(false);});
  inp.addEventListener('blur',()=>commit(true));return;}
 D[k].morph=v;if(e.target.value)D[k].keep=true;render();$('#msg').textContent='';});
$('#sp').onchange=e=>load(e.target.value); $('#onlyKeep').onchange=render;
$('#save').onclick=async()=>{const bad=Object.values(D).filter(d=>d.keep&&!d.morph).length; if(bad){$('#msg').textContent=bad+' kept photo(s) have no variant';return;}
 const body={}; for(const [k,d] of Object.entries(D)) if(d.keep) body[k]=d.morph;
 const r=await fetch('api/s/'+S.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({picks:body,filters:S.filters.filter(f=>f.added).map(({id,label})=>({id,label}))})});
 $('#msg').innerHTML=r.ok?'<span class="saved">Saved</span>':'Save failed'; list();};
list();
</script></body></html>'''


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('dir'); ap.add_argument('--config', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'species.json'))
    ap.add_argument('--port', type=int, default=8750)
    a = ap.parse_args()
    root = os.path.abspath(a.dir)
    cfg = {s['id']: s for s in json.load(open(a.config))['species']}

    def jload(*p):
        f = os.path.join(root, *p)
        return json.load(open(f)) if os.path.exists(f) else None

    def screened(sid):
        """screened.json, or the screening agents' screen-numbers.json mapped through sheets/index.json."""
        s = jload(sid, 'screened.json')
        if s is not None:
            return s
        nums, idx = jload(sid, 'screen-numbers.json'), jload(sid, 'sheets', 'index.json')
        if nums is None or idx is None:
            return None
        return {idx[n]: v for n, v in nums.items() if n in idx}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *x): pass

        def send(self, code, body, ctype='application/json'):
            b = body.encode() if isinstance(body, str) else body
            self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

        def do_GET(self):
            self.path = self.path.split('?', 1)[0]
            if self.path in ('/', '/index.html'):
                return self.send(200, PAGE, 'text/html; charset=utf-8')
            if self.path == '/api/species':
                out = []
                for sid in cfg:
                    c = jload(sid, 'candidates.json')
                    if c is None: continue
                    cur = jload(sid, 'curated.json')
                    out.append({'id': sid, 'candidates': len(c), 'screened': screened(sid) is not None,
                                'curated': cur is not None, 'kept': len(cur or [])})
                return self.send(200, json.dumps(out))
            m = re.fullmatch(r'/api/s/([a-z0-9-]+)', self.path)
            if m and m.group(1) in cfg:
                sid = m.group(1)
                cur = jload(sid, 'curated.json')
                filters = [dict(zip(('id', 'label'), f.split(':', 1))) for f in cfg[sid]['filters'].split(',')]
                filters += [dict(f, added=True) for f in (jload(sid, 'variants.json') or []) if f['id'] not in {x['id'] for x in filters}]
                return self.send(200, json.dumps({'id': sid, 'filters': filters, 'candidates': jload(sid, 'candidates.json') or [],
                                                  'screened': screened(sid),
                                                  'curated': {c['image']: c['morph'] for c in cur} if cur is not None else None}))
            self.send(404, '{}')

        def do_POST(self):
            m = re.fullmatch(r'/api/s/([a-z0-9-]+)', self.path)
            if not (m and m.group(1) in cfg):
                return self.send(404, '{}')
            sid = m.group(1)
            body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            picks = body.get('picks', body) if isinstance(body.get('picks'), dict) else body
            if 'filters' in body:  # variants added on the page (named strains, grades...), kept per species
                with open(os.path.join(root, sid, 'variants.json'), 'w') as f:
                    json.dump(body['filters'], f, indent=1, ensure_ascii=False)
            cands = jload(sid, 'candidates.json') or []
            curated = [dict(c, morph=picks[c['image']]) for c in cands if c['image'] in picks]
            with open(os.path.join(root, sid, 'curated.json'), 'w') as f:
                json.dump(curated, f, indent=1, ensure_ascii=False)
            self.send(200, json.dumps({'kept': len(curated)}))

    print(f'review page: http://127.0.0.1:{a.port}/')
    ThreadingHTTPServer(('127.0.0.1', a.port), H).serve_forever()


if __name__ == '__main__':
    main()
