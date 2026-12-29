#!/usr/bin/env python3
"""Zero-dependency local server for testing the Builder's Atlas web prototype
on both desktop and iPhone over the same Wi-Fi network.

Usage:
    python3 web/serve.py [port]
"""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import socket
import sys


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    repo_root = Path(__file__).resolve().parent.parent
    handler = partial(SimpleHTTPRequestHandler, directory=str(repo_root))
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)
    lan_ip = get_lan_ip()

    print("Builder's Atlas server running:")
    print(f"  Desktop: http://localhost:{port}/web/")
    print(f"  iPhone:  http://{lan_ip}:{port}/web/  (same Wi-Fi network)")
    print("Press Ctrl+C to stop.")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
        server.server_close()


if __name__ == "__main__":
    main()
