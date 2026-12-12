"""Bounded duration checks for Expo AAC in M4A or ADTS, without external decoders."""
from fractions import Fraction

from app.core import config
from app.core.errors import ApiError

TYPES = {"audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac"}
RATES = (96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350)


def _boxes(data):
    while data:
        if len(data) < 8:
            raise ValueError
        size = int.from_bytes(data[:4], "big") or len(data)
        header = 8
        if size == 1:
            size, header = int.from_bytes(data[8:16], "big"), 16
        if not header <= size <= len(data):
            raise ValueError
        yield bytes(data[4:8]), data[header:size]
        data = data[size:]


def _duration(header):
    offset, length = {0: (12, 4), 1: (20, 8)}[header[0]]
    if len(header) < offset + 4 + length:
        raise ValueError
    scale = int.from_bytes(header[offset:offset+4], "big")
    ticks = int.from_bytes(header[offset+4:offset+4+length], "big")
    return Fraction(ticks, scale)


def _m4a(data):
    boxes = dict(_boxes(memoryview(data)))
    if not boxes.get(b"mdat") or not boxes.get(b"ftyp"):
        raise ValueError
    playback = None
    durations = []
    for name, track in _boxes(boxes[b"moov"]):
        if name == b"mvhd":
            playback = _duration(track)
        if name != b"trak":
            continue
        parts = dict(_boxes(track))
        media = dict(_boxes(parts[b"mdia"]))
        if media[b"hdlr"][8:12] != b"soun":
            raise ValueError
        table = dict(_boxes(dict(_boxes(media[b"minf"]))[b"stbl"]))
        if table[b"stsd"][12:16] != b"mp4a":
            raise ValueError
        durations.append(_duration(media[b"mdhd"]))
    # AAC encoders include priming samples in the media track. The movie
    # duration accounts for the edit that trims them from playback.
    raw = max(durations)
    if playback is None or raw <= 0 or raw > playback + Fraction(1, 4):
        raise ValueError
    return playback


def _adts(data):
    pos = 0
    seconds = Fraction()
    while pos < len(data):
        if data[pos] != 255 or data[pos+1] & 0xF6 != 0xF0:
            raise ValueError
        rate = RATES[(data[pos+2] >> 2) & 15]
        size = (int.from_bytes(data[pos+3:pos+6], "big") >> 5) & 8191
        if size <= 7 or pos + size > len(data):
            raise ValueError
        seconds += Fraction(1024 * (1 + (data[pos+6] & 3)), rate)
        pos += size
    return seconds


def validate(data: bytes, mime: str):
    try:
        if not 0 < len(data) <= config.VOICE_MAX_BYTES or mime not in TYPES:
            raise ValueError
        duration = _adts(data) if data[0] == 255 else _m4a(data)
        if not 0 < duration <= config.VOICE_MAX_SECONDS:
            raise ValueError
    except (ValueError, KeyError, IndexError, ZeroDivisionError) as exc:
        raise ApiError("audio_invalid", "Expected a short AAC or M4A clip.", 400, field="audio") from exc
