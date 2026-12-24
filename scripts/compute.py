"""Compute summary-site stats from data/events.json -> data/wrapped.js (window.WRAPPED)."""
import json, os, re
from collections import Counter, defaultdict
from datetime import datetime, date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
events = json.load(open(os.path.join(ROOT, "data", "events.json")))
YEAR_START, TODAY = date(2026, 1, 1), date(2026, 12, 23)
DAYS = [YEAR_START + timedelta(i) for i in range((TODAY - YEAR_START).days + 1)]

for e in events:
    e["t"] = e["title"].lower()
    e["day"] = e["start"][:10]
    if not e["allDay"]:
        e["dt"] = datetime.fromisoformat(e["start"])
        e["dte"] = datetime.fromisoformat(e["end"])
timed = [e for e in events if not e["allDay"] and e["minutes"] < 24 * 60]

def has(e, rx):
    return re.search(rx, e["t"] + " " + e.get("description", "").lower()) is not None

# ---------- kinds (first match wins) ----------
KINDS = [
    ("travel",   r"^flight|flight to|^train to|^bus to|^stay at|airport|transit \+"),
    ("health",   r"\bpt\b(?!\.)|physical therapy|appt|mri|xray|bloodwork|crutch|shin|massage|physical\b|pap smear|\brest\b|^nap$|sleep"),
    ("movement", r"gym|workout|\brun\b|long run|swim|lift|bike|barre|ballet|pilates|yoga|pickleball|sauna|push day|pull day|stretch|abs\b|exercise|upper body|bjj|archery|bouldering|dance|core|volleyball|30 mile|trek"),
    ("food",     r"dinner|lunch|brunch|breakfast|cook|bake|baking|food|picnic|crepe|reservation|soba|pastries|ice cream|supper|potluck|cake|oyster|claypot|sourdough|din din|chili|crab|banh mi|starter|mochi"),
    ("calls",    r"^call |call\b|triple a-ness|baaa|yap|msg |voice memo|text "),
    ("work",     r"interview|yuzu|work\b|wfh|portfolio|case study|apply|job|kickoff|design review|sync w|<>|alana wu|recruit|figma|cohere|resume"),
    ("social",   r"\bw\b|hang|walk|party|bday|birthday|cozy sundays|side project|wespeak|read w|verci|club|game night|movie|visit|roommate|friendsgiving"),
    ("solo",     r"read|journal|write|paint|draw|chinese|no computer|no phone|reflect|plan|ceramics|learn|library"),
    ("errands",  r"pick up|buy|clean|pack|groceries|return|moving|move|tour|\d+ .*(st|ave|place)|haircut|laundry|bank|ira|vote|mail"),
]
KIND_LABEL = {"travel": "Travel", "health": "Health & rest", "movement": "Movement", "food": "Food",
              "calls": "Calls & messages", "work": "Work & job hunt", "social": "Hanging out",
              "solo": "Solo time", "errands": "Errands & apartment", "other": "Other"}
for e in events:
    e["kind"] = next((k for k, rx in KINDS if re.search(rx, e["t"])), "other")

# ---------- per-day ----------
def merged_minutes(day_events):
    iv = sorted((e["dt"], e["dte"]) for e in day_events)
    total, cur_s, cur_e = 0, None, None
    for s, en in iv:
        if cur_e is None or s > cur_e:
            if cur_e: total += (cur_e - cur_s).total_seconds() / 60
            cur_s, cur_e = s, en
        else:
            cur_e = max(cur_e, en)
    if cur_e: total += (cur_e - cur_s).total_seconds() / 60
    return total

by_day = defaultdict(list)
for e in events:
    if e["allDay"]:
        d0, d1 = date.fromisoformat(e["start"]), date.fromisoformat(e["end"])
        if (d1 - d0).days == 1:  # single all-day notes count for that day; multi-day trips don't
            by_day[e["day"]].append(e)
    else:
        by_day[e["day"]].append(e)

daily = []
for d in DAYS:
    k = d.isoformat()
    evs = by_day.get(k, [])
    tm = [e for e in evs if not e["allDay"] and e["minutes"] < 1440]
    daily.append({"d": k, "n": len(evs), "h": round(merged_minutes(tm) / 60, 2),
                  "t": [e["title"] for e in sorted(evs, key=lambda e: e["start"])][:8]})

empty = [x["d"] for x in daily if x["n"] == 0]
# longest run of empty days
runs, cur = [], []
for x in daily:
    if x["n"] == 0: cur.append(x["d"])
    elif cur: runs.append(cur); cur = []
if cur: runs.append(cur)
longest_empty = max(runs, key=len) if runs else []
busiest = max(daily, key=lambda x: (x["n"], x["h"]))
busiest_titles = [e["title"] for e in sorted(by_day[busiest["d"]], key=lambda e: e["start"])]

weekly = []
for i in range(0, len(DAYS), 7):
    chunk = daily[i:i + 7]
    weekly.append({"w": chunk[0]["d"], "n": sum(c["n"] for c in chunk), "h": round(sum(c["h"] for c in chunk), 1)})

monthly = []
for m in range(1, 13):
    ds = [x for x in daily if int(x["d"][5:7]) == m]
    monthly.append({"m": m, "n": sum(x["n"] for x in ds), "h": round(sum(x["h"] for x in ds)),
                    "days": len(ds)})

total_hours_raw = sum(e["minutes"] for e in timed) / 60
blocked_hours = sum(x["h"] for x in daily)
wd_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
weekday = [{"wd": wd_names[i],
            "n": round(sum(x["n"] for x in daily if date.fromisoformat(x["d"]).weekday() == i) /
                       sum(1 for x in daily if date.fromisoformat(x["d"]).weekday() == i), 2),
            "h": round(sum(x["h"] for x in daily if date.fromisoformat(x["d"]).weekday() == i) /
                       sum(1 for x in daily if date.fromisoformat(x["d"]).weekday() == i), 2)} for i in range(7)]

# ---------- timing ----------
# Real starts only: skip travel legs and pre-4am entries (those are reminder notes, not plans).
starts = [e for e in timed if e["kind"] != "travel" and e["dt"].hour >= 4]
first_by_day = {}
for e in starts:
    k = e["day"]
    if k not in first_by_day or e["dt"] < first_by_day[k]["dt"]:
        first_by_day[k] = e
def mins(e): return e["dt"].hour * 60 + e["dt"].minute
firsts = list(first_by_day.values())
avg_first = sum(mins(e) for e in firsts) / len(firsts)
wk = [mins(e) for e in firsts if e["dt"].weekday() < 5]
we = [mins(e) for e in firsts if e["dt"].weekday() >= 5]
first_hist = Counter((mins(e) // 30) * 30 for e in firsts)
start_hist = Counter(e["dt"].hour for e in starts)
earliest = min(starts, key=mins)
latest = max(starts, key=mins)
early_birds = sorted([e for e in starts if mins(e) < 7 * 60 + 30], key=mins)[:6]

# ---------- places / time spent ----------
def hours(rx, pool=timed):
    sel = [e for e in pool if re.search(rx, e["t"])]
    return round(sum(e["minutes"] for e in sel) / 60, 1), len(sel)
flight_evs = {}
for e in timed:
    if re.match(r"flight to|flight$", e["t"]):
        code = re.search(r"\(([a-z]{2} ?\d+)\)", e["t"])
        flight_evs.setdefault(code.group(1) if code else e["start"][:13], e)
# a bare "flight" block on the same day as a named flight is the same trip, counted once
named_days = {e["day"] for e in flight_evs.values() if e["t"] != "flight"}
flight_evs = {k: e for k, e in flight_evs.items() if not (e["t"] == "flight" and e["day"] in named_days)}
flight_h = round(sum(e["minutes"] for e in flight_evs.values()) / 60, 1)
trip_days = set()
for e in events:
    if e["allDay"] and re.search(r"egypt|scotland|dalian|pgh trip|catskill|visit home|home for thanksgiving|stay at", e["t"]):
        d0, d1 = date.fromisoformat(e["start"]), date.fromisoformat(e["end"])
        for i in range((d1 - d0).days):
            trip_days.add((d0 + timedelta(i)).isoformat())
places = [
    {"place": "Gym, running, biking, dancing", "rx": r"gym|workout|lift|push day|pull day|floor|barre|ballet|pilates|yoga|exercise|upper body|abs\b|bouldering|sauna|dance|\brun\b|long run|bike|swim|30 mile|pickleball|volleyball"},
    {"place": "Cooking & eating with friends", "rx": r"dinner|lunch|brunch|breakfast|din din|supper|potluck|reservation|picnic|cook|bake|baking|sourdough|crepe|prep \+|starter|mochi"},
    {"place": "Calling someone", "rx": r"^(?!triple a-ness).*(call\b|baaa|voice memo)"},
    {"place": "PT & doctors", "rx": r"^pt$|pt appt|physical therapy|appt|mri|xray|bloodwork|massage|annual physical|pap smear"},
    {"place": "Events & gatherings", "rx": r"cozy sundays|side project|wespeak|read w|verci|club|workshop|volunteer|\bclass\b"},
]
# titles that aren't really time spent in any of these settings
PLACE_EXCLUDE = (r"nyc politics|prep for verci|chenling|yuzu prep|wfh \+ bake sourdough|do not eat out"
                 r"|rest shins, write, paint, floor exercises|a proper workout schedule|keep exercise varied"
                 r"|do a wide range of leg strengthening|try to spend time outside|ship ballet flats"
                 r"|massage \+ dance|workout \+ reflection \+ planning")
place_pool = [e for e in timed if not re.search(PLACE_EXCLUDE, e["t"])]
for p in places:
    p["h"], p["n"] = hours(p["rx"], place_pool)
    del p["rx"]
places.append({"place": "Flying", "h": flight_h, "n": len(flight_evs)})
places.sort(key=lambda p: -p["h"])

# ---------- food ----------
food_evs = [e for e in events if e["kind"] == "food" or re.search(r"cook|bake|dinner", e["t"])]
dinners = [e for e in events if re.search(r"dinner|din din|supper", e["t"])]
cooks = [e for e in events if re.search(r"cook|bake|baking|sourdough|crepe|starter|prep \+ host|chili|crab night|mochi|cake", e["t"])
         and not re.search(r"reservation|pop up|plan choco|pick up mooncake|do not eat out", e["t"])]
restaurants = [e for e in events if re.search(r"reservation at", e["t"])]
dishes = Counter()
DISH_RX = {
    "sourdough": r"sourdough|starter", "crepes & crepe cake": r"crepe", "cakes": r"\bcakes?\b(?!.*crepe)",
    "mochi & sticky rice": r"mochi|sticky rice", "claypot rice": r"claypot", "chili & cornbread": r"chili",
    "crab": r"crab", "fortune cookies": r"fortune cookie", "cookies": r"cookies(?!.*fortune)",
    "cold soba": r"soba", "fish": r"fish dinner", "lotus seeds": r"lotus", "bento": r"bento",
    "chinese dinner party": r"chinese dinner",
}
for e in events:
    for dish, rx in DISH_RX.items():
        if re.search(rx, e["t"]): dishes[dish] += 1
cook_with = Counter()
monthly_food = [0] * 12
for e in dinners + cooks:
    monthly_food[int(e["day"][5:7]) - 1] += 1

# ---------- people ----------
STOP = {"ppl", "fam", "team", "newbies", "roomies", "da", "the", "a", "and", "etc", "headband", "podcast", "at",
        "home", "people", "in", "me", "w", "to", "of", "on", "is", "be", "for", "have", "come", "over", "stay",
        "seated", "x3", "parents", "reflection", "planning", "chill", "intro", "it", "that", "my", "your"}
ALIAS = {"brothers": None}
people = Counter()
person_kinds = defaultdict(Counter)
person_titles = defaultdict(list)
for e in events:
    names = []
    m = re.search(r"\bw\s+([a-z ,+&]+)", e["t"])
    if m:
        seg = re.split(r"[:\-(!]", m.group(1))[0]
        names += [n for n in re.split(r"[,+&\s]+|\band\b", seg) if n]
    for m in re.finditer(r"call ([a-z]+)", e["t"]):
        names.append(m.group(1))
    for n in set(names):
        if n in STOP or len(n) < 3 or n in ALIAS: continue
        people[n] += 1
        person_kinds[n][e["kind"]] += 1
        person_titles[n].append(e["title"])
for n in [n for n in people if n in cook_with]: pass
for e in cooks:
    for n in [p for p, _ in people.most_common(30) if p not in ("dinner", "cook", "bake")]:
        if re.search(r"\b" + n + r"\b", e["t"]): cook_with[n] += 1

top_people = []
for n, c in people.most_common(12):
    kinds = person_kinds[n]
    top_people.append({"name": n.title(), "n": c,
                       "kinds": {k: kinds.get(k, 0) for k in ["food", "movement", "social", "calls", "solo", "other"]
                                 } | {"other": sum(v for k, v in kinds.items() if k not in ("food", "movement", "social", "calls", "solo"))},
                       "examples": [t for t, _ in Counter(t.lower() for t in person_titles[n]).most_common(4)]})
family = {
    "triple a-ness call (Austin + Adrian)": sum(has(e, r"triple a-ness call") for e in events),
    "call parents": sum(has(e, r"call parents|call mom|call dad|walk w parents") for e in events),
    "msg 姥爷 + fam": sum(has(e, r"姥爷") for e in events),
}

# ---------- health ----------
HEALTH = [
    ("Shins & crutches", r"shin|crutch"),
    ("Finger PT", r"finger pt"),
    ("Physical therapy", r"\bpt\b(?!\.)|physical therapy|pt exerc"),
    ("Doctor & scans", r"appt|mri|xray|bloodwork|annual physical|pap smear|levo"),
    ("Massage", r"massage"),
]
health_events = []
for e in events:
    for label, rx in HEALTH:
        if re.search(rx, e["t"]):
            note = e["title"]
            if re.search(r"derm", e["t"]): note += " (skin infection)"
            health_events.append({"d": e["day"], "type": label, "title": note})
            break
health_counts = Counter(h["type"] for h in health_events)
crutch_days = sorted({h["d"] for h in health_events if re.search(r"crutch", h["title"].lower())})
doctors = [h for h in health_events if h["type"] == "Doctor & scans"]

# ---------- sleep ----------
sleep_evs = [e for e in events if has(e, r"sleep|\bnap\b")]
sleep_titles = Counter(re.sub(r"\s+", " ", e["t"]).strip(" .") for e in sleep_evs)
sleep_monthly = [0] * 12
for e in sleep_evs:
    sleep_monthly[int(e["day"][5:7]) - 1] += 1

def fmt_m(m):
    h, mm = divmod(int(round(m)), 60)
    return f"{(h - 1) % 12 + 1}:{mm:02d} {'am' if h < 12 else 'pm'}"

W = {
    "year": 2026, "through": TODAY.isoformat(),
    "total": len(events),
    "calendars": dict(Counter(e["calendar"] for e in events)),
    "kinds": [{"k": k, "label": KIND_LABEL[k], "n": n} for k, n in Counter(e["kind"] for e in events).most_common()],
    "hoursRaw": round(total_hours_raw),
    "hoursBlocked": round(blocked_hours),
    "avgBlockedPerDay": round(blocked_hours / len(DAYS), 1),
    "avgBlockedActiveDay": round(blocked_hours / sum(1 for x in daily if x["h"] > 0), 1),
    "avgEventsPerDay": round(sum(x["n"] for x in daily) / len(DAYS), 1),
    "daily": daily, "weekly": weekly, "monthly": monthly, "weekday": weekday,
    "busiest": {"d": busiest["d"], "n": busiest["n"], "titles": busiest_titles},
    "emptyDays": empty, "longestEmpty": longest_empty,
    "timing": {
        "avgFirst": fmt_m(avg_first), "avgFirstWeekday": fmt_m(sum(wk) / len(wk)), "avgFirstWeekend": fmt_m(sum(we) / len(we)),
        "firstHist": sorted([[k, v] for k, v in first_hist.items()]),
        "startHist": [start_hist.get(h, 0) for h in range(24)],
        "earliest": {"t": earliest["title"], "time": fmt_m(mins(earliest)), "d": earliest["day"]},
        "latest": {"t": latest["title"], "time": fmt_m(mins(latest)), "d": latest["day"]},
        "earlyBirds": [{"t": e["title"], "time": fmt_m(mins(e)), "d": e["day"]} for e in early_birds],
        "daysWithStarts": len(firsts),
    },
    "places": places, "tripDays": len(trip_days),
    "food": {"dinners": len(dinners), "cooks": len(cooks), "restaurants": [e["title"].replace("Reservation at ", "") for e in restaurants],
             "dishes": dishes.most_common(), "cookWith": [[n.title(), c] for n, c in cook_with.most_common(6)],
             "monthly": monthly_food,
             "cookTitles": sorted({e["title"].lower() for e in cooks})},
    "people": top_people, "uniquePeople": len(people), "family": family,
    "health": {"counts": dict(health_counts), "events": health_events, "crutchDays": crutch_days,
               "doctors": doctors},
    "sleep": {"n": len(sleep_evs), "titles": sleep_titles.most_common(12), "monthly": sleep_monthly,
              "tenHours": sum(1 for e in sleep_evs if has(e, r"10 h"))},
}
# ---------- redact before publishing: phone numbers and street addresses ----------
PHONE_RX = re.compile(r"\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}")
ADDR_RX = re.compile(r"\d+\s.*\b(st|street|ave|avenue|place|pl|dean|lefferts|pacific|flatbush|montague|john'?s|johns)\b", re.I)
# other people's last names (first names stay)
SURNAME_RX = re.compile(r"\s+(?:choragudi|vasudevan|rowles|llanes|nguyen|chung|sweeney|delmanto|rocha do prado|kutler"
                        r"|grice|piestrak|kho|ellis|curvan|thomas|headrick)\b|(?<=jenny)\s+fan\b", re.I)
def redact(x):
    if isinstance(x, str):
        return "apartment tour" if ADDR_RX.search(x) else SURNAME_RX.sub("", PHONE_RX.sub("[phone]", x))
    if isinstance(x, list):
        return [redact(v) for v in x]
    if isinstance(x, dict):
        return {k: redact(v) for k, v in x.items()}
    return x
W = redact(W)

open(os.path.join(ROOT, "data", "wrapped.js"), "w").write(
    "// generated by scripts/compute.py\nwindow.WRAPPED = " + json.dumps(W, ensure_ascii=False) + ";\n")

if __name__ == "__main__":
    brief = {k: W[k] for k in ["total", "calendars", "kinds", "hoursRaw", "hoursBlocked", "avgBlockedPerDay",
                               "avgBlockedActiveDay", "avgEventsPerDay", "busiest", "longestEmpty", "timing", "places",
                               "tripDays", "food", "family", "sleep"]}
    brief["emptyCount"] = len(empty)
    brief["people"] = [(p["name"], p["n"], p["kinds"]) for p in top_people]
    brief["healthCounts"] = W["health"]["counts"]
    brief["doctors"] = doctors
    print(json.dumps(brief, ensure_ascii=False, indent=0)[:9000])
