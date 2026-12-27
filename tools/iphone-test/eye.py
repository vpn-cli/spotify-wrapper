"""
The eye of the tester. It takes a picture of the iPhone.
GET /where?text=Add answers where a person sees that text. GET /size answers which size the widget gallery shows.
"""
import json, os, struct, subprocess, tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse


def where(text):
    with tempfile.TemporaryDirectory() as folder:
        shot = os.path.join(folder, "shot.png")
        subprocess.run(["xcrun", "simctl", "io", os.environ["PHONE"], "screenshot", shot], check=True, capture_output=True, timeout=60)
        seen = subprocess.run([os.environ["EYE"], shot, text], capture_output=True, text=True, timeout=60)
    return {"point": seen.stdout.strip(), "read": seen.stderr.strip()}


SIZES = {"small": 0.457, "medium": 0.501, "large": 0.545}  # its dot in the row under the widget, from the left
DOTS_AT = 0.856  # from the top


def size_on(picture):
    """The gallery has one dot for each size, and only the dot of the size in front is black. No clear answer: ""."""
    start, wide, high, depth = *struct.unpack_from("<I", picture, 10), *struct.unpack_from("<ii", picture, 18), *struct.unpack_from("<H", picture, 28)
    bytes_each, line = depth // 8, (wide * depth + 31) // 32 * 4
    row = int(abs(high) * DOTS_AT)
    row = row if high < 0 else high - 1 - row  # a BMP counts its lines from the bottom, except with a height below zero
    light = {}
    for size, part in SIZES.items():
        at = start + row * line + int(wide * part) * bytes_each
        light[size] = sum(picture[at : at + 3]) / 3
    black = [size for size in light if light[size] < 50]
    grey = [size for size in light if 100 < light[size] < 170]
    return black[0] if len(black) == 1 and len(grey) == 2 else ""


def size():
    with tempfile.TemporaryDirectory() as folder:
        shot = os.path.join(folder, "shot.bmp")
        subprocess.run(["xcrun", "simctl", "io", os.environ["PHONE"], "screenshot", "--type=bmp", shot], check=True, capture_output=True, timeout=60)
        with open(shot, "rb") as file:
            return {"size": size_on(file.read())}


class Eye(BaseHTTPRequestHandler):
    def do_GET(self):
        address = urlparse(self.path)
        text = parse_qs(address.query).get("text", [""])[0]
        try:
            answer = size() if address.path == "/size" else where(text) if text else {}
        except Exception as fault:  # a busy Mac: the tester asks again
            answer = {"point": "", "size": "", "read": str(fault)}
        print(text or address.path, answer, flush=True)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(answer).encode())

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 3220), Eye).serve_forever()
