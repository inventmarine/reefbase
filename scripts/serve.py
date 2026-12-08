#!/usr/bin/env python3
"""Local web server for the site, with page addresses that survive a reload.

The site uses clean paths (s/<id>/, c/coral/, about/...). On GitHub Pages every path has its own copy of
index.html (scripts/build_share_pages.py, built at deploy time). Locally this server does the same job without a
build: a page path, or any missing file without an extension, gets the current site/index.html with a
<base href="/"> so assets and data load from the root. Everything else is served as files.

Usage: python3 scripts/serve.py [--port 8000] [--bind 127.0.0.1] [--dir site]
"""
import argparse, functools, os, re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROUTES = re.compile(r'^/(s|c|g|search|about|contribute|developers|designer-clownfish|zoanthid-strains)(/|$)')


class Handler(SimpleHTTPRequestHandler):
    def send_app(self):
        page = open(os.path.join(self.directory, 'index.html'), 'rb').read()
        page = page.replace(b'<head>\n', b'<head>\n<base href="/">\n', 1)
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(page)))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(page)

    def route_request(self):
        path = self.path.split('?', 1)[0].split('#', 1)[0]
        if ROUTES.match(path):
            return True  # always the current app, never a stale built copy
        local = self.translate_path(path)
        return not os.path.exists(local) and '.' not in os.path.basename(path.rstrip('/'))

    def do_GET(self):
        if self.route_request():
            return self.send_app()
        super().do_GET()

    def do_HEAD(self):
        if self.route_request():
            return self.send_app()
        super().do_HEAD()

    def end_headers(self):
        # Local previews change all the time; let the browser revalidate.
        if not any(h.startswith(b'Cache-Control') for h in getattr(self, '_headers_buffer', [])):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *args):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8000)
    ap.add_argument('--bind', default='127.0.0.1')
    ap.add_argument('--dir', default='site')
    a = ap.parse_args()
    handler = functools.partial(Handler, directory=os.path.abspath(a.dir))
    print(f'ReefBase site on http://{a.bind}:{a.port}/ from {os.path.abspath(a.dir)}', flush=True)
    ThreadingHTTPServer((a.bind, a.port), handler).serve_forever()


if __name__ == '__main__':
    main()
