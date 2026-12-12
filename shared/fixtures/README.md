# shared/fixtures

Frozen JSON fixtures copied verbatim from `MAP.md` (rebuild with `npm run fixtures:regen`, never by hand). **These files are the source of truth**
for demo data: backend tests and the mobile offline engine read them. The mobile app keeps its
own copy, refreshed with:

```
node mobile/scripts/sync-fixtures.mjs
```

| File | Content | MAP.md source |
|---|---|---|
| `bootstrap.json` | Full `GET /api/v1/bootstrap` response | §5.2 |
| `live_state.json` | The `live` object inside `bootstrap.json` (reset baseline) | §5.2 (`live`) |
| `live_state_surge.json` | `GET /api/v1/live-state` during the demo surge | §5.3 |
| `food_search_demo.json` | `GET /api/v1/food/search` response | §5.4 |
| `ai_chat_demo.json` | `POST /api/v1/ai/chat` response (not the request) | §5.5 |
| `ai_voice_demo.json` | `POST /api/v1/ai/voice` response | §5.6 |
| `error_envelope.json` | Normalized error envelope (every non-2xx) | §5.8 |
| `wallet_demo.json` | `GET /wallet` response | §5.9 |
| `walking_matrix.json` | All-pairs shortest walking minutes + reference paths | §4.3 |

Related (not in this folder): `backend/app/ai/prompts/safety_guidance.json` (= `bootstrap.safety_guidance`)
and `backend/app/ai/prompts/demo_prompts.json` (= `bootstrap.demo_prompts` + pre-parsed §6.5 intent per chip).

## `walking_matrix.json` structure

```json
{
  "zone_ids": ["main_stage", "trap_stage", "..."],
  "minutes": {"<from_zone_id>": {"<to_zone_id>": 7}},
  "reference_paths": [
    {"from": "trap_stage", "to": "main_stage", "path_zone_ids": ["trap_stage", "food_east", "main_stage"], "walking_minutes": 7}
  ]
}
```

`minutes` is symmetric with a zero diagonal. It is the parity target for both Dijkstra
implementations (Python and TypeScript); `reference_paths` pin the tie-break rule.
