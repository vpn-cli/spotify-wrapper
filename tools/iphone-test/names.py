"""The names on the screen of the phone, from `maestro hierarchy`: what a finger could have tapped."""
import json, sys

text = open(sys.argv[1], encoding="utf-8", errors="replace").read()
names = []


def walk(node):
    a = node.get("attributes", {})
    name = a.get("accessibilityText") or a.get("text") or a.get("title") or a.get("hintText")
    if name:
        names.append(f"{name!r} {a.get('bounds', '')}")
    for child in node.get("children", []):
        walk(child)


try:
    walk(json.loads(text[text.index("{"):]))
    print("      on the screen:", " | ".join(names[:90]))
except ValueError:
    print("      no names:", text[-400:])
