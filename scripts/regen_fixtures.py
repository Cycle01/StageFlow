"""Regenerate shared/fixtures/*.json from MAP.md (they must stay byte copies of its examples).

    npm run fixtures:regen        # then: npm test  (route test checks the matrix against the edges)

Finds each JSON example by its MAP.md section, not by line number, so it survives edits.
live_state.json = the `live` object of bootstrap.json; walking_matrix.json = the §4.3 table + reference paths.
"""
import json
import re
import sys
from pathlib import Path

repo = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
lines = open(repo / "MAP.md", encoding="utf-8").read().split("\n")
blocks = []  # (heading, keys, text)
i = 0
while i < len(lines):
    if lines[i].strip() == "```json":
        j = i + 1
        while lines[j].strip() != "```":
            j += 1
        text = "\n".join(lines[i + 1:j])
        head = next((lines[k] for k in range(i, 0, -1) if lines[k].startswith("###") or lines[k].startswith("**`")), "")
        try:
            obj = json.loads(text)
        except ValueError:
            obj = None
        blocks.append((head, obj, text))
        i = j + 1
    else:
        i += 1
def pick(head_part, key):
    found = [t for h, o, t in blocks if head_part in h and isinstance(o, dict) and key in o]
    assert len(found) == 1, (head_part, key, len(found))
    return found[0]
def w(rel, t):
    open(repo / rel, "w", encoding="utf-8", newline="\n").write(t.rstrip("\n") + "\n")
boot = pick("### 5.2", "pack_version"); w("shared/fixtures/bootstrap.json", boot)
w("shared/fixtures/live_state_surge.json", pick("### 5.3", "state_version"))
w("shared/fixtures/food_search_demo.json", pick("### 5.4", "results"))
w("shared/fixtures/ai_chat_demo.json", pick("### 5.5", "request_id"))
w("shared/fixtures/ai_voice_demo.json", pick("### 5.6", "request_id"))
w("shared/fixtures/error_envelope.json", pick("### 5.8", "error"))
w("shared/fixtures/wallet_demo.json", pick("GET /wallet", "by_category"))
w("shared/fixtures/live_state.json", json.dumps(json.loads(boot)["live"], indent=2, ensure_ascii=False))
idx = next(i for i, l in enumerate(lines) if l.startswith("### 4.3"))
hdr = next(i for i in range(idx, idx + 200) if lines[i].startswith("|") and "main_stage" in lines[i] and lines[i].count("|") > 10)
cells = lambda l: [c.strip().strip("`") for c in l.strip().strip("|").split("|")]
zids = cells(lines[hdr])[1:]
mins = {}
for l in lines[hdr + 2:hdr + 2 + len(zids)]:
    c = cells(l); mins[c[0]] = {z: int(v) for z, v in zip(zids, c[1:])}
assert all(mins[a][b] == mins[b][a] for a in zids for b in zids)
refs = []
for l in lines[hdr:hdr + 40]:
    for m in re.finditer(r"`([a-z_]+(?: > [a-z_]+)+)`\s*\((\d+)", l):
        p = m.group(1).split(" > "); refs.append({"from": p[0], "to": p[-1], "path_zone_ids": p, "walking_minutes": int(m.group(2))})
assert len(refs) == 4, refs
w("shared/fixtures/walking_matrix.json", json.dumps({"zone_ids": zids, "minutes": mins, "reference_paths": refs}, indent=2, ensure_ascii=False))
print("fixtures regenerated")
