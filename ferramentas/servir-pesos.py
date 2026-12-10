"""Serves the franco weights from this PC so the app can download them in a test (7.7.0).

    python ferramentas/servir-pesos.py <folder> [--porta 8793]

The folder holds what the app expects at the weights address:
    franco-celular-q4f16_1-MLC/   (the MLC package, for WebLLM in the browser and on the phone)
    franco-pc-Q5_K_M.gguf         (llama.cpp, in the desktop app)
    franco-celular-Q5_K_M.gguf    (llama.cpp, in the desktop app)

In the app, the weights address is then http://127.0.0.1:8793 (or the PC's address on the home
network, with --rede, to test on the phone). WebLLM asks for "<model>/resolve/main/<file>", like on
Hugging Face; that piece is dropped here. Only for tests: nothing is published.
"""
import argparse
import http.server
import os
import re
from functools import partial
from pathlib import Path


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        return super().translate_path(re.sub(r"/resolve/[^/]+/", "/", path, count=1))

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Expose-Headers", "Content-Length")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        if os.environ.get("SERVIR_PESOS_LOG"):
            super().log_message(fmt, *args)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pasta")
    ap.add_argument("--porta", type=int, default=8793)
    ap.add_argument("--rede", action="store_true", help="open to the home network (phone test)")
    a = ap.parse_args()
    root = Path(a.pasta).resolve()
    host = "0.0.0.0" if a.rede else "127.0.0.1"
    server = http.server.ThreadingHTTPServer((host, a.porta), partial(Handler, directory=str(root)))
    print(f"Servindo {root} em http://{host}:{a.porta}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
