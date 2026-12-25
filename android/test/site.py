"""A tiny punkrose for the emulator: one page that makes sound, and the feed that the widget reads."""
import json, math, struct, sys, zlib
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = "k" * 43
SONGS = [("Street Lamp Radio", "The Quiet Corner", (245, 133, 177)), ("Paper Boats", "Lake Day", (90, 160, 220))]
seen = {"song": 0, "paused": None, "feeds": 0, "refused": 0, "opened": 0}


def wav(seconds=20, rate=8000):
    data = b"".join(struct.pack("<h", int(9000 * math.sin(2 * math.pi * 330 * i / rate))) for i in range(seconds * rate))
    return b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(data)) + data


def png(colour, size=300):
    rows = b"".join(b"\0" + b"".join(bytes(int(c * (1 - (x + y) / size / 4)) for c in colour) for x in range(size)) for y in range(size))
    part = lambda name, body: struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(rows)) + part(b"IEND", b"")


SOUND = wav()
PAGE = """<!doctype html><title>Test punkrose</title><meta name=viewport content="width=device-width"><h1>Test punkrose</h1>
<button id=p style="font-size:40px">Start music</button> <a id=c style="font-size:40px" href="intent://connect#Intent;scheme=punkrose;package=fm.punkrose.widget.test;S.key=%s;end">Connect</a>
<audio id=a loop src=/sound.wav></audio><script>
const tell = () => fetch('/told?paused=' + a.paused);
p.onclick = () => a.play(); a.onplay = a.onpause = tell;
navigator.mediaSession.metadata = new MediaMetadata({ title: 'Street Lamp Radio', artist: 'The Quiet Corner' });
navigator.mediaSession.setActionHandler('play', () => a.play()); navigator.mediaSession.setActionHandler('pause', () => a.pause());
</script>""" % KEY


class Site(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def answer(self, status, kind, body):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/":
            seen["opened"] += 1
            return self.answer(200, "text/html", PAGE.encode())
        if path == "/sound.wav":
            return self.answer(200, "audio/wav", SOUND)
        if path == "/told":
            seen["paused"] = "true" in self.path
        elif path == "/next":
            seen["song"] = 1
        elif path.startswith("/cover"):
            return self.answer(200, "image/png", png(SONGS[int(path[6])][2]))
        elif path == "/api/widget/feed":
            if self.headers.get("Authorization") != "Bearer " + KEY:
                seen["refused"] += 1
                return self.answer(401, "application/json", b"{}")
            seen["feeds"] += 1
            title, artist, _ = SONGS[seen["song"]]
            ends = (datetime.now(timezone.utc) + timedelta(minutes=3)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
            song = {"title": title, "artist": artist, "cover": f"http://10.0.2.2:8000/cover{seen['song']}.png", "endsAt": ends}
            return self.answer(200, "application/json", json.dumps({"v": 1, "state": "playing", "song": song}).encode())
        self.answer(200, "application/json", json.dumps(seen).encode())


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Site).serve_forever()
