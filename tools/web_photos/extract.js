// Paste into the browser console on a Google Images results page (google.com/search?...&udm=2).
// Copies the visible results to the clipboard as JSON: one object per photo with its Google thumbnail,
// the original image, the page it appears on, the site name and the page title.
// Google's page format is undocumented; if this returns 0 results, the format has changed.
(() => {
  const html = [...document.scripts].map((s) => s.textContent).join('\n');
  const re = /\["https:\/\/encrypted-tbn\d\.gstatic\.com\/images\?q(?:=|\x5cu003d)tbn:([A-Za-z0-9_-]+)[^"]*",(\d+),(\d+)\],\["(https?:\/\/[^"]+)",(\d+),(\d+)\][^{]{0,200}\{"2000":\[null,"([^"]*)"[^}]*?"2003":\[null,"[^"]*","([^"]+)","([^"]*)"(?:,[^,\]]*){8},"([^"]*)"/gi;
  const unesc = (s) => s.replace(/\x5cu([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const seen = new Set(); const out = []; let m;
  while ((m = re.exec(html))) {
    const image = unesc(m[4]);
    if (seen.has(image)) continue; seen.add(image);
    out.push({
      morph: '', tbn: m[1], thumb_width: +m[3], thumb_height: +m[2],
      image, width: +m[6], height: +m[5],
      page: unesc(m[8]), site: unesc(m[10]) || m[7], title: unesc(m[9]),
    });
  }
  copy(JSON.stringify(out, null, 1));
  console.log(`Copied ${out.length} results. Set "morph" on the ones to keep, delete the rest, then run tools/web_photos/build.py.`);
})();
