"""Schedule lookups use festival time, including when the demo clock is pinned."""
from datetime import timedelta
from math import ceil

from app.core import config
from app.core.pack import pack
from app.core.utils import parse_ts
from app.modules.locations.service import walking_minutes


def _start(show):
    return parse_ts(show["starts_at"])


def _end(show):
    return parse_ts(show["ends_at"])


def _summary(show):
    return dict(performance_id=show["id"], artist_id=show["artist_id"],
                artist_name=pack.artist(show["artist_id"])["name"], starts_at=show["starts_at"])


def get_now_playing(festival_now):
    stages = []
    for zone in pack.zones:
        shows = sorted((p for p in pack.performances if p["stage_zone_id"] == zone["id"]), key=_start)
        if not shows:
            continue
        current = upcoming = None
        for show in shows:
            start, end = _start(show), _end(show)
            if start <= festival_now < end:
                progress = round(100 * (festival_now - start) / (end - start))
                current = dict(_summary(show), ends_at=show["ends_at"], progress_percent=progress)
            elif start > festival_now:
                upcoming = dict(_summary(show), starts_in_minutes=ceil((start - festival_now).total_seconds() / 60))
                break
        stages.append(dict(stage_zone_id=zone["id"], stage_name=zone["name"], current=current, next=upcoming))
    return stages


def next_favorite(favorites, festival_now):
    return min((p for p in pack.performances if p["artist_id"] in favorites and _start(p) >= festival_now),
               key=lambda p: (_start(p), favorites.index(p["artist_id"])), default=None)


def get_artist_status(artist_id, from_zone_id, festival_now, favorites=()):
    shows = sorted((p for p in pack.performances if p["artist_id"] == artist_id), key=_start)
    if not shows:
        return None
    show = next((p for p in shows if _end(p) > festival_now), shows[-1])
    zone = show["stage_zone_id"]
    status = "upcoming" if _start(show) > festival_now else "live" if _end(show) > festival_now else "finished"
    return dict(_summary(show), type="performance", stage_zone_id=zone, stage_name=pack.zone(zone)["name"],
                ends_at=show["ends_at"], status=status, is_favorite=artist_id in favorites,
                starts_in_minutes=max(0, ceil((_start(show) - festival_now).total_seconds() / 60)),
                walking_minutes=walking_minutes(from_zone_id, zone),
                actions=[dict(type="view_on_map", label="View on Map", zone_id=zone)])


def resolve_deadline(deadline_minutes, artist_id, favorite_artist_ids, from_zone_id, festival_now,
                     explicit_zone=None):
    if explicit_zone:
        return deadline_minutes, explicit_zone, "explicit_zone"
    if artist_id:
        show = next_favorite([artist_id], festival_now)
        if not show:
            return None
        if deadline_minutes is None:
            deadline_minutes = int((_start(show) - festival_now).total_seconds() // 60)
    elif deadline_minutes is None:
        return None, None, None
    else:
        target = festival_now + timedelta(minutes=deadline_minutes)
        window = timedelta(minutes=config.DEADLINE_MATCH_WINDOW_MINUTES)
        show = min((p for p in pack.performances if _start(p) >= festival_now and abs(_start(p) - target) <= window),
                   key=lambda p: (p["artist_id"] not in favorite_artist_ids, abs(_start(p) - target),
                                  favorite_artist_ids.index(p["artist_id"]) if p["artist_id"] in favorite_artist_ids else 0),
                   default=None)
        if not show:
            return deadline_minutes, from_zone_id, "current_zone"
    return deadline_minutes, show["stage_zone_id"], "performance:" + show["id"]
