#!/usr/bin/env python3
"""Builds ios-app/data/snapshot.json from /workspace/stock-ai/data (read-only on inputs). Paper trading only."""
import json, os, sys, subprocess, tempfile, datetime
import pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
D = os.path.join(ROOT, "data")
def r(x, n=2): return None if x is None or x != x else round(float(x), n)
tmp = tempfile.mktemp(suffix=".json")
subprocess.run([sys.executable, os.path.join(ROOT, "app", "export_app_json.py"), tmp], check=True)
app = json.load(open(tmp)); os.remove(tmp)
hist = pd.read_pickle(os.path.join(D, "cache", "hist_5y.pkl"))
close, op, hi, lo, vol = (hist[k] for k in ("Close", "Open", "High", "Low", "Volume"))
# market regime: equal-weight universe index vs its 50-day mean (same rule the formula uses)
eq = (close / close.iloc[0]).mean(axis=1)
ma50 = eq.rolling(50).mean()
idx = [[d.strftime("%Y-%m-%d"), r(v, 4)] for d, v in eq.items()]
market = {"index": idx[-260:], "ma50": [[d.strftime("%Y-%m-%d"), r(v, 4)] for d, v in ma50.dropna().items()][-260:],
          "above_50d": bool(eq.iloc[-1] > ma50.iloc[-1]), "gap_pct": r((eq.iloc[-1] / ma50.iloc[-1] - 1) * 100),
          "ret_20d_pct": r((eq.iloc[-1] / eq.iloc[-21] - 1) * 100), "as_of": close.index[-1].strftime("%Y-%m-%d"),
          "label": "S&P 500 equal-weight index"}
tick = []
for k in ("picks", "open_trades", "closed_trades"):
    for p in app.get(k, []):
        if p["ticker"] in close.columns and p["ticker"] not in tick: tick.append(p["ticker"])
for t in ("AAPL", "MSFT", "NVDA", "AMZN", "GOOGL"):
    if t not in tick and t in close.columns: tick.append(t)
series = {}
for t in tick:
    df = pd.DataFrame({"o": op[t], "h": hi[t], "l": lo[t], "c": close[t], "v": vol[t]}).dropna()
    series[t] = [[d.strftime("%Y-%m-%d"), r(x.o), r(x.h), r(x.l), r(x.c), int(x.v)] for d, x in df.iterrows()]
# paper equity curve (compounded closed trades, start 100) + backtest holdout curve
closed = sorted(app.get("closed_trades", []), key=lambda t: t["closed_at"])
eqc, v = [], 100.0
if closed: eqc.append([closed[0]["opened_at"][:10], 100.0])
for t in closed:
    v *= 1 + (t["ret_pct"] or 0) / 100; eqc.append([t["closed_at"][:10], r(v)])
bt = []
try:
    df = pd.read_csv(os.path.join(ROOT, "research", "cand_base_10_10_h15_trades.csv"))
    col = "ret"
    df = df.sort_values("exit"); v = 100.0
    for e, x in zip(df["exit"], df[col]): v *= 1 + x * 0.03; bt.append([str(e)[:10], r(v)])  # 10% sizing/trade
    bt_note = "Backtest (illustrative): 10/10 exits, 15-day hold, 3% of capital per trade"
except Exception as e: bt_note = "n/a"
def ts(x): return int(pd.Timestamp(x, tz="America/New_York").timestamp()) if len(str(x)) > 10 else int(pd.Timestamp(x, tz="UTC").timestamp())
def uniq(rows):
    o = {}
    for t, v in rows: o[ts(t)] = v
    return [[k, o[k]] for k in sorted(o)]
for t in closed: pass
eqc = uniq([[c["closed_at"], v_] for c, v_ in zip(closed, [e[1] for e in eqc[1:]])] if closed else [])
if closed: eqc = [[ts(closed[0]["opened_at"]) - 1, 100.0]] + eqc
bt = uniq(bt)
app.update(market=market, series=series, paper_equity=eqc, backtest_equity=bt, backtest_equity_note=bt_note,
           built_at=datetime.datetime.now().astimezone().isoformat(timespec="seconds"))
out = os.path.join(HERE, "data", "snapshot.json")
json.dump(app, open(out + ".tmp", "w"), separators=(",", ":")); os.replace(out + ".tmp", out)
print("wrote", out, os.path.getsize(out) // 1024, "KB;", len(series), "tickers; above50d =", market["above_50d"])
