"""
The widget on a real Android Home Screen, with Chrome as the player: python3 android/test/widget_test.py app.apk pictures/
It connects, adds the widget, opens the page from it, and presses Play and Pause on it.
"""
import json, os, re, subprocess, sys, time
import urllib.request
import xml.etree.ElementTree as ET

apk, pictures = sys.argv[1], sys.argv[2]
os.makedirs(pictures, exist_ok=True)
bad = []


def adb(*words, check=True):
    done = subprocess.run(["adb", *words], capture_output=True, text=True, timeout=90)
    if check and done.returncode:
        raise SystemExit(f"adb {' '.join(words)}: {done.stdout}{done.stderr}")
    return done.stdout


def shell(words, check=False):
    return adb("shell", words, check=check)


def site(path="/seen"):
    return json.load(urllib.request.urlopen("http://127.0.0.1:8000" + path))


def screen():
    shell("uiautomator dump /sdcard/ui.xml")
    try:
        return [node.attrib for node in ET.fromstring(adb("exec-out", "cat", "/sdcard/ui.xml", check=False)).iter("node")]
    except ET.ParseError:
        return []


def find(pattern):
    return next((n for n in screen() if re.search(pattern, n["text"]) or re.search(pattern, n["content-desc"])), None)


def wait(what, look, seconds=30):
    end = time.time() + seconds
    while time.time() < end:
        found = look()
        if found:
            print(f"good  {what}")
            return found
        time.sleep(1)
    print(f"BAD   {what}")
    picture(f"bad-{len(bad)}")
    print("      players:", shell("dumpsys audio | grep -E 'AudioPlaybackConfiguration|usage=USAGE_MEDIA' | tail -4").strip())
    print("      sessions:", shell("dumpsys media_session | grep -E 'package=|state=PlaybackState|Media button session' | head -8").strip())
    print("      the page says:", site())
    print("      on the screen:", [n["text"] or n["content-desc"] for n in screen() if n["text"] or n["content-desc"]])
    bad.append(what)


def tap(node):
    if node:
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", node["bounds"]))
        shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
        time.sleep(1)


def picture(name):
    with open(f"{pictures}/{name}.png", "wb") as out:
        out.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)


def home():
    shell("input keyevent KEYCODE_HOME")
    time.sleep(2)
    # Android may put the widget on the second page.
    if not find("^(Play|Pause|Open punkrose)$"):
        shell("input swipe 950 1200 130 1200 200")
        time.sleep(1.5)


# Chrome without its welcome pages.
shell("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line")
shell("am set-debug-app --persistent com.android.chrome")
shell("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS")
adb("install", "-r", apk)

shell("am start -n fm.punkrose.widget.test/fm.punkrose.widget.MainActivity")
wait("the app says that it is not connected", lambda: find("^Connect it to punkrose$"))
picture("1-app-not-connected")

shell("am start -a android.intent.action.VIEW -d http://10.0.2.2:8000/ com.android.chrome")
tap(wait("the page opens in Chrome", lambda: find("^Connect$"), 60))
answer = find("^(Continue|Open|OPEN)$")
if answer:
    tap(answer)
wait("Connect in the page opens the app with the key", lambda: find("^Put it on your Home Screen$"))
picture("2-app-connected")

tap(find("^Add the widget$"))
tap(wait("Android asks to add the widget", lambda: find("(?i)^add to home screen$|^add automatically$|^add$")))
time.sleep(2)
home()
wait("the widget shows the song of the feed", lambda: find("^Street Lamp Radio$") and find("^The Quiet Corner$"), 60)
picture("3-widget")

opened = site()["opened"]
tap(find("^Street Lamp Radio$"))
wait("a tap on the widget opens the page", lambda: site()["opened"] > opened or find("^Start music$"))
tap(wait("the page is there", lambda: find("^Start music$")))
wait("the music plays", lambda: site()["paused"] is False)
time.sleep(6)
home()
wait("the button says Pause while music plays", lambda: find("^Pause$"), 90)
picture("4-playing")

tap(find("^Pause$"))
wait("Pause on the widget stops the music in Chrome", lambda: site()["paused"] is True)
wait("the button says Play", lambda: find("^Play$"))
picture("5-paused")
tap(find("^Play$"))
wait("Play on the widget starts it again", lambda: site()["paused"] is False)
wait("the button says Pause again", lambda: find("^Pause$"))

site("/next")
start = time.time()
if wait("the next song comes by itself", lambda: find("^Paper Boats$"), 100):
    print(f"      after {time.time() - start:.0f} s")
picture("6-next-song")

shell("am force-stop com.android.chrome")
time.sleep(2)
tap(find("^Pause$"))
tap(wait("the button says Play once more", lambda: find("^Play$")))
wait("with punkrose closed, the button becomes Open punkrose", lambda: find("^Open punkrose$"))
picture("7-closed")

shell("cmd uimode night yes")
time.sleep(3)
home()
picture("8-dark")
print(site())
print(shell("dumpsys package fm.punkrose.widget.test | grep -A8 'requested permissions'"))
crashes = [line for line in adb("logcat", "-d", "-b", "crash").splitlines() if "punkrose" in line]
if crashes:
    bad.append("a crash")
    print("\n".join(crashes))
print(adb("logcat", "-d", "-s", "punkrose:*"))
sys.exit(f"{len(bad)} bad: {bad}" if bad else 0)
