"""The eye of the tester: GET /where?text=Add takes a picture of the iPhone and answers where a person sees that text."""
import json, os, subprocess, tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse


def where(text):
    with tempfile.TemporaryDirectory() as folder:
        shot = os.path.join(folder, "shot.png")
        subprocess.run(["xcrun", "simctl", "io", os.environ["PHONE"], "screenshot", shot], check=True, capture_output=True, timeout=60)
        seen = subprocess.run([os.environ["EYE"], shot, text], capture_output=True, text=True, timeout=60)
    return {"point": seen.stdout.strip(), "read": seen.stderr.strip()}


class Eye(BaseHTTPRequestHandler):
    def do_GET(self):
        text = parse_qs(urlparse(self.path).query).get("text", [""])[0]
        try:
            answer = where(text) if text else {}
        except Exception as fault:  # a busy Mac: the tester asks again
            answer = {"point": "", "read": str(fault)}
        print(text, answer, flush=True)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(answer).encode())

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 3220), Eye).serve_forever()
