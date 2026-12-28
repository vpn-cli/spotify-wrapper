"""
punkrose for Android on a real Android, with Chrome in it: python3 android/test/widget_test.py app.apk pictures/
It opens the app, connects and adds the widgets, and presses their buttons on the Home Screen.
"""
import json, os, re, subprocess, sys, time
import urllib.request
import xml.etree.ElementTree as ET

apk, pictures = sys.argv[1], sys.argv[2]
APP = "fm.punkrose.app"
ANDROID = int(subprocess.run(["adb", "shell", "getprop", "ro.build.version.sdk"], capture_output=True, text=True).stdout)
SONG, NEXT_SONG = "^Street Lamp Radio, The Quiet Corner", "^Paper Boats, Lake Day"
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


def wait(what, look, seconds=30, must=False):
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
    print("      Chrome:", shell("pidof com.android.chrome").strip() or "is not there", shell("logcat -d -b events | grep -E 'am_kill|am_proc_died' | grep chrome | tail -3").strip())
    print("      sessions:", shell("dumpsys media_session | grep -E 'package=|state=PlaybackState|Media button session' | head -8").strip())
    print("      the page says:", site())
    print("      on the screen:", [n["text"] or n["content-desc"] for n in screen() if n["text"] or n["content-desc"]])
    bad.append(what)
    if must:
        print(shell("logcat -d | grep -iE 'widget|AddItem|launcher' | grep -v 'I/chatty' | tail -30"))
        raise SystemExit("All later steps need this one.")


def tap(node):
    if node:
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", node["bounds"]))
        shell(f"input tap {(x1 + x2) // 2} {(y1 + y2) // 2}")
        time.sleep(1)


def sounds():
    """Is there music on the phone, by Android's own list? Chrome keeps its player for 10 seconds after a pause."""
    return any("state:started" in line and "USAGE_MEDIA" in line for line in shell("dumpsys audio | grep 'AudioPlaybackConfiguration piid'").splitlines())


def picture(name):
    with open(f"{pictures}/{name}.png", "wb") as out:
        out.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)


def home():
    shell("input keyevent KEYCODE_HOME")
    time.sleep(2)
    # Android may put the widget on the second page, and that can take it a moment.
    for _ in range(3):
        if find(f"{SONG}|{NEXT_SONG}"):
            return
        shell("input swipe 950 1200 130 1200 200")
        time.sleep(1.5)


def start():
    """As a tap on the icon does it."""
    shell(f"am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n {APP}/fm.punkrose.widget.MainActivity")


def after(what, look, seconds):
    begin = time.time()
    if wait(what, look, seconds):
        print(f"      after {time.time() - begin:.0f} s")


def add(look):
    """A tap on one of the looks in the app, and yes to Android."""
    tap(wait(f"the app offers '{look}'", lambda: find(f"^{look}$")))
    # On an older Android "Add to Home screen" is only the title, and the button says "Add automatically".
    yes = wait("Android asks to add it", lambda: find("(?i)^add automatically$") or find("(?i)^add to home screen$|^add$"))
    picture(f"asks-{look.split()[0].lower()}")
    print("      the answer is at", yes and yes["bounds"])
    tap(yes)
    time.sleep(3)


# Chrome without its welcome pages. Without the last flag it asks the site for /.well-known/assetlinks.json, which needs https.
flags = "chrome --disable-fre --no-default-browser-check --no-first-run --disable-digital-asset-link-verification-for-url=http://10.0.2.2:8000"
shell(f"echo '{flags}' > /data/local/tmp/chrome-command-line")
shell("am set-debug-app --persistent com.android.chrome")
shell("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS")
print("Android", ANDROID, shell("dumpsys package com.android.chrome | grep versionName | head -1").strip())
adb("install", "-r", apk)
shell("svc power stayon true")

# ── The app is punkrose itself ──
start()
wait("the app opens punkrose", lambda: find("^Start music$"), 90, must=True)
time.sleep(3)
picture("1-app")
print("      the page was opened from:", site()["from"])
bar = [n["resource-id"] for n in screen() if re.search(r"url_bar|title_url|/toolbar$|security_button", n["resource-id"])]
print("good  punkrose has the whole screen" if not bar else f"note  Chrome shows its bar here: {bar}")

# ── One tap connects, one tap adds ──
tap(find("^Add the widget$"))
answer = find("^(Continue|Open|OPEN)$")
if answer:
    tap(answer)
wait("Add the widget in punkrose shows the looks", lambda: find("^Pick your widget$"), must=True)
picture("2-looks")
add("Player and memory")
home()
wait("the widget shows the song and the memory", lambda: find(SONG + ".*Today's memory: Golden hour walk"), 60, must=True)
picture("3-widget")

# ── The widget brings punkrose back as it was ──
opened = site()["opened"]
tap(find("^Song before$"))
tap(find("^Play$"))
wait("without music yet, Play becomes an arrow or starts it", lambda: find("^(Open punkrose|Pause)$"))
start()
time.sleep(2)
tap(wait("punkrose is still open", lambda: find("^Start music$")))
print("good  it did not load again" if site()["opened"] == opened else f"BAD   punkrose loaded again: {site()['opened']}")
if site()["opened"] != opened:
    bad.append("punkrose loaded again")
wait("the music plays", lambda: site()["paused"] is False)
wait("the phone makes sound", sounds)
home()
after("a moment after leaving punkrose, the button says Pause", lambda: find("^Pause$"), 40)
picture("4-playing")

tap(find("^Pause$"))
wait("Pause on the widget stops the music", lambda: site()["paused"] is True)
wait("the button says Play", lambda: find("^Play$"))
for _ in range(4):
    time.sleep(1)
    if find("^Open punkrose$"):
        print("BAD   the button became an arrow after a pause")
        bad.append("an arrow after a pause")
        break
picture("5-paused")
tap(find("^Play$"))
wait("Play on the widget starts it again", lambda: site()["paused"] is False)
time.sleep(6)
wait("the button still says Pause", lambda: find("^Pause$"))
tap(find("^Next song$"))
after("Next on the widget brings the next song", lambda: find(NEXT_SONG), 40)
picture("6-next-song")

# ── The other looks ──
# By the button in punkrose, as a person does it for a second widget.
start()
tap(wait("punkrose has the button for one more widget", lambda: find("^Add the widget$")))
answer = find("^(Continue|Open|OPEN)$")
if answer:
    tap(answer)
wait("with a widget already there, the looks open again", lambda: find("^All set$") and find("^Little record$"))
picture("7-all-set")
add("Little record")
shell(f"am start -n {APP}/fm.punkrose.widget.WidgetActivity")
add("Player")
home()
time.sleep(3)
picture("8-three-widgets")
shell("cmd uimode night yes")
time.sleep(4)
picture("9-dark")
shell("cmd uimode night no")
time.sleep(4)

# ── The sound of another app is not ours ──
home()
if ANDROID == 30 and not sounds():
    # The Chrome of this emulator is of 2020. A phone gets newer ones from the Play Store.
    print("note  this old Chrome closes the page when the phone changes to dark mode: the music starts again by hand")
    start()
    tap(wait("punkrose opens again", lambda: find("^Start music$"), 60))
    wait("the music plays again", lambda: site()["paused"] is False and sounds())
    home()
    wait("the button says Pause again", lambda: find("^Pause$"), 40)
wait("the music goes on after dark mode", sounds)
tap(find("^Pause$"))
wait("the music stops", lambda: site()["paused"] is True)
wait("the phone makes no sound any more", lambda: not sounds())
shell("am start -a android.intent.action.VIEW -d http://10.0.2.2:8000/other com.android.chrome")
tap(wait("another page opens", lambda: find("^Play a video$"), 40))
time.sleep(3)
home()
tap(find("^Play$"))
wait("while another app plays, the widget never says Pause", lambda: find("^Open punkrose$") and not find("^Pause$"), 40)
picture("10-another-app-plays")

# ── punkrose is closed ──
shell("am force-stop com.android.chrome")
time.sleep(3)
home()
if find("^Play$"):
    tap(find("^Play$"))
wait("with punkrose closed, the button is an arrow", lambda: find("^Open punkrose$"))
opened = site()["opened"]
tap(find("^Open punkrose$"))
wait("the arrow opens punkrose", lambda: site()["opened"] > opened, 60)
picture("11-opened-again")

# The same with the icon, and then Back leaves punkrose.
home()
shell("am force-stop com.android.chrome")
time.sleep(3)
opened = site()["opened"]
start()
wait("after Chrome was closed, the icon opens punkrose again", lambda: site()["opened"] > opened, 60)
wait("punkrose is on the screen", lambda: find("^Start music$"))
shell("input keyevent KEYCODE_BACK")
wait("one Back leaves punkrose", lambda: not find("^Start music$") and find("^Chrome$"))

print(site())
print(shell(f"dumpsys package {APP} | grep -A8 'requested permissions'"))
crashes = [line for line in adb("logcat", "-d", "-b", "crash").splitlines() if "punkrose" in line]
if crashes:
    bad.append("a crash")
    print("\n".join(crashes))
print(adb("logcat", "-d", "-s", "punkrose:*"))
sys.exit(f"{len(bad)} bad: {bad}" if bad else 0)
