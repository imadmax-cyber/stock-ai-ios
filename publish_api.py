#!/usr/bin/env python3
"""Build versioned read-only API files from quotes.json and data/snapshot.json."""
import json, os, time
from datetime import datetime, timezone, timedelta

def rr(p):
    risk = p["price"] - p["stop"]
    if risk <= 0:
        return None
    return (p["target"] - p["price"]) / risk

def enrich(p):
    r = rr(p)
    out = dict(p)
    out["reward_to_risk"] = None if r is None else round(r, 4)
    out["tradable"] = bool(r is not None and r >= 2)
    return out

quotes = json.load(open("quotes.json"))
snap = json.load(open("data/snapshot.json")) if os.path.exists("data/snapshot.json") else {}
picks = [enrich(p) for p in snap.get("picks") or []]
tradable = [p for p in picks if p["tradable"]]
flagged = [p for p in picks if not p["tradable"]]
generated = snap.get("picks_generated") or snap.get("exported_at")
age_days, stale = None, True
if generated:
    try:
        g = datetime.fromisoformat(generated)
        if g.tzinfo is None:
            g = g.replace(tzinfo=timezone(timedelta(hours=-5)))
        age_days = (datetime.now(timezone.utc) - g.astimezone(timezone.utc)).total_seconds() / 86400
        stale = age_days > 1
    except Exception:
        stale = True
now = int(time.time())
q_updated = int(quotes.get("updated") or now)
try:
    import zoneinfo
    et = datetime.now(zoneinfo.ZoneInfo("America/New_York"))
    q_et = datetime.fromtimestamp(q_updated, tz=zoneinfo.ZoneInfo("America/New_York"))
except Exception:
    et = datetime.now(timezone(timedelta(hours=-5)))
    q_et = datetime.fromtimestamp(q_updated, tz=timezone(timedelta(hours=-5)))
weekday, mins = et.weekday(), et.hour * 60 + et.minute
if weekday >= 5:
    session, session_note = "closed", et.strftime("%a, %b %-d · weekend")
elif mins < 9 * 60 + 30:
    session, session_note = "premarket", et.strftime("%a, %b %-d · pre-market ET")
elif mins < 16 * 60:
    session, session_note = "open", "US regular session"
else:
    session, session_note = "closed", q_et.strftime("Stocks · closed · %a, %b %-d close")

os.makedirs("api/v1", exist_ok=True)
quotes_out = {
    "api": "v1", "updated": q_updated,
    "source": quotes.get("source") or "Yahoo Finance (server-side, delayed)",
    "delayed": True, "count": len(quotes.get("quotes") or {}),
    "quotes": quotes.get("quotes") or {},
}
picks_out = {
    "api": "v1", "updated": now, "picks_generated": generated,
    "stale": stale, "stale_age_days": None if age_days is None else round(age_days, 1),
    "stale_note": (
        f"Stock AI scanner last produced these picks on {generated}. "
        "Prices in /api/v1/quotes.json may be newer; picks and scores are not current until the scanner runs again."
        if stale else "Picks were generated within the last day."
    ),
    "rule": "reward-to-risk must be 2:1 or better to be tradable",
    "tradable": tradable, "flagged": flagged,
    "top_pick": tradable[0] if tradable else None,
}
status_out = {
    "api": "v1", "ok": True, "generated_at": now,
    "quotes_updated": q_updated, "quotes_source": quotes_out["source"],
    "quotes_count": quotes_out["count"], "quotes_delayed": True,
    "session": session, "session_note": session_note,
    "picks_generated": generated, "picks_stale": stale,
    "picks_stale_age_days": picks_out["stale_age_days"],
    "tradable_picks": len(tradable), "flagged_picks": len(flagged),
    "top_pick": tradable[0]["ticker"] if tradable else None,
}
for name, obj in (("quotes.json", quotes_out), ("picks.json", picks_out), ("status.json", status_out)):
    json.dump(obj, open(f"api/v1/{name}", "w"), separators=(",", ":"))
print("api ok", quotes_out["count"], "quotes,", len(tradable), "tradable,", len(flagged), "flagged")
