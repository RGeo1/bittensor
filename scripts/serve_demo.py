"""Serve demo/dist with SPA fallback for local browser checks."""

from __future__ import annotations

import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "demo" / "dist"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if not path.exists() or path.is_dir():
            self.path = "/index.html"
        return super().send_head()

    def log_message(self, _format, *_args):
        pass


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
    print(f"http://127.0.0.1:{port}/  (owner: /owner)")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
