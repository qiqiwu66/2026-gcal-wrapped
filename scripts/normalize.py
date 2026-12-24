"""Combine raw Google Calendar list_events pages into one compact events.json."""
import json, glob, os
from datetime import datetime, date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = {"primary": "Primary", "alana_t_wu": "alana.t.wu", "activities": "activities", "blocking": "Blocking Out Time"}
# Your own addresses (one per line) live in a gitignored file so they aren't published.
_self_file = os.path.join(ROOT, "self_emails.txt")
SELF = set(open(_self_file).read().split()) if os.path.exists(_self_file) else set()

out, seen = [], set()
for f in sorted(glob.glob(os.path.join(ROOT, "raw", "*.json"))):
    base = os.path.basename(f).rsplit(".", 1)[0]
    cal = SOURCES[base.rsplit("_", 1)[0] if base[-1].isdigit() else base]
    for e in json.load(open(f))["events"]:
        if e.get("status") == "cancelled":
            continue
        me = next((a for a in e.get("attendees", []) if a.get("self")), None)
        if me and me.get("responseStatus") == "declined":
            continue
        s, en = e["start"], e["end"]
        all_day = "date" in s
        start = s.get("dateTime") or s["date"]
        end = en.get("dateTime") or en["date"]
        key = (e.get("summary", "").strip().lower(), start)
        if key in seen:
            continue
        seen.add(key)
        if all_day:
            mins = (date.fromisoformat(end) - date.fromisoformat(start)).days * 1440
        else:
            mins = int((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds() // 60)
        people = [a.get("displayName") or a["email"] for a in e.get("attendees", [])
                  if not a.get("self") and a["email"] not in SELF and not a.get("resource")]
        out.append({
            "title": (e.get("summary") or "(no title)").strip(),
            "start": start, "end": end, "allDay": all_day, "minutes": mins,
            "calendar": cal, "type": e.get("eventType", "DEFAULT"),
            "location": e.get("location", ""), "description": (e.get("description") or "")[:500], "people": people,
            "recurring": bool(e.get("recurringEventId")),
            "meet": bool(e.get("conferenceUrl")),
        })
out.sort(key=lambda x: x["start"])
json.dump(out, open(os.path.join(ROOT, "data", "events.json"), "w"), indent=1)
print(len(out), "events")
