"""A tiny punkrose for the emulator: a page that makes sound, and the feed that the widget reads."""
import json, math, struct, sys, zlib
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = "k" * 43
SONGS = [("Street Lamp Radio", "The Quiet Corner", (109, 95, 179), "#f585b1"), ("Paper Boats", "Lake Day", (90, 160, 220), "#1f7f88")]
MEMORY = {"note": "Golden hour walk around the lake.", "dateLabel": "Nov 2025", "cover": "http://10.0.2.2:8000/cover1.png"}
SONG_MS = 180_000
seen = {"song": 0, "paused": None, "at": 40_000, "since": None, "stopped": None, "feeds": 0, "refused": 0, "opened": 0, "from": None}


def now():
    return datetime.now(timezone.utc)


def wav(seconds=20, rate=8000):
    data = b"".join(struct.pack("<h", int(9000 * math.sin(2 * math.pi * 330 * i / rate))) for i in range(seconds * rate))
    return b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", len(data)) + data


def png(colour, size=300):
    rows = b"".join(b"\0" + b"".join(bytes(int(c * (1 - (x + y) / size / 4)) for c in colour) for x in range(size)) for y in range(size))
    part = lambda name, body: struct.pack(">I", len(body)) + name + body + struct.pack(">I", zlib.crc32(name + body))
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + part(b"IDAT", zlib.compress(rows)) + part(b"IEND", b"")


SOUND = wav()
# As in punkrose, the song goes to the server a moment after a change, and the page answers the media keys.
PAGE = """<!doctype html><title>Test punkrose</title><meta name=viewport content="width=device-width"><meta name=theme-color content="#FAEDF2">
<body style="background:#FAEDF2"><h1>Test punkrose</h1><button id=p style="font-size:40px;display:block">Start music</button>
<a id=c style="font-size:40px;display:block;margin-top:40px" href="intent://connect#Intent;scheme=punkrose;package=fm.punkrose.app;S.key=%s;end">Add the widget</a>
<audio id=a loop src=/sound.wav></audio><script>
const s = navigator.mediaSession, tell = (more = '') => fetch('/told?paused=' + a.paused + more), late = () => setTimeout(tell, 1500);
fetch('/told?paused=true&from=' + encodeURIComponent(document.referrer));
p.onclick = () => a.play(); a.onplay = a.onpause = late;
const name = (title, artist) => { s.metadata = new MediaMetadata({ title, artist }); };
name('Street Lamp Radio', 'The Quiet Corner');
s.setActionHandler('play', () => a.play()); s.setActionHandler('pause', () => a.pause());
s.setActionHandler('nexttrack', () => { name('Paper Boats', 'Lake Day'); setTimeout(() => tell('&song=1'), 1500); });
s.setActionHandler('previoustrack', () => { name('Street Lamp Radio', 'The Quiet Corner'); setTimeout(() => tell('&song=0'), 1500); });
</script>""" % KEY
# Another app with sound. It never tells punkrose.
OTHER = "<!doctype html><title>Another app</title><h1>Another app</h1><button style='font-size:40px' onclick='a.play()'>Play a video</button><audio id=a loop src=/sound.wav></audio>"


class Site(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def answer(self, status, kind, body):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def told(self):
        parts = dict(part.split("=", 1) for part in self.path.split("?")[1].split("&"))
        if "from" in parts:
            seen["from"] = parts["from"]
        if "song" in parts and int(parts["song"]) != seen["song"]:
            seen.update(song=int(parts["song"]), at=0, since=now())
        paused = parts["paused"] == "true"
        if paused and seen["since"]:
            seen.update(at=seen["at"] + (now() - seen["since"]).total_seconds() * 1000, since=None)
        elif not paused and not seen["since"]:
            seen["since"] = now()
        if paused and not seen["paused"]:
            seen["stopped"] = now()
        seen["paused"] = paused

    def feed(self):
        seen["feeds"] += 1
        title, artist, _, colour = SONGS[seen["song"]]
        clock = lambda time: time.isoformat(timespec="milliseconds").replace("+00:00", "Z")
        if seen["since"] and (now() - seen["since"]).total_seconds() * 1000 + seen["at"] > SONG_MS - 20_000:
            seen.update(at=0, since=now())  # it starts again
        heard = seen["since"] or seen["stopped"] or now()
        started = heard - timedelta(milliseconds=seen["at"])
        song = {"title": title, "artist": artist, "cover": f"http://10.0.2.2:8000/cover{seen['song']}.png", "url": "https://open.spotify.com/track/1",
                "startedAt": clock(started), "endsAt": clock(started + timedelta(milliseconds=SONG_MS)), "heardAt": clock(heard)}
        return {"v": 1, "state": "last" if seen["paused"] in (True, None) else "playing", "colour": colour, "song": song, "memory": MEMORY}

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/":
            seen["opened"] += 1
            return self.answer(200, "text/html", PAGE.encode())
        if path == "/other":
            return self.answer(200, "text/html", OTHER.encode())
        if path == "/sound.wav":
            return self.answer(200, "audio/wav", SOUND)
        if path == "/told":
            self.told()
        elif path.startswith("/cover"):
            return self.answer(200, "image/png", png(SONGS[int(path[6])][2]))
        elif path == "/api/widget/feed":
            if self.headers.get("Authorization") != "Bearer " + KEY:
                seen["refused"] += 1
                return self.answer(401, "application/json", b"{}")
            return self.answer(200, "application/json", json.dumps(self.feed()).encode())
        self.answer(200, "application/json", json.dumps(seen, default=str).encode())


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Site).serve_forever()
