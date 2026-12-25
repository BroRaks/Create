#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 전용 사운드 25종 합성 → OGG (ffmpeg libvorbis).

  python3 mods-src/raks_mobs/tools/generate_sounds.py

좀비·피글린·철골렘 등 바닐라 소리를 일절 쓰지 않고 전부 자체 합성한다.
출력: src/main/resources/assets/raks_mobs/sounds/<mob>_<kind>.ogg  +  sounds.json
"""
from __future__ import annotations

import json
import math
import os
import random
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
RES = MOD / "src/main/resources/assets/raks_mobs"
SOUND_DIR = RES / "sounds"
SR = 44100
FFMPEG = "/usr/local/bin/ffmpeg"


# ────────────────────────────────────────────────
#  합성 도우미
# ────────────────────────────────────────────────
def noise(n, rng):
    return [rng.uniform(-1.0, 1.0) for _ in range(n)]


def one_pole_lp(x, cutoff, sr=SR):
    a = math.exp(-2.0 * math.pi * cutoff / sr)
    y = 0.0
    out = []
    for v in x:
        y = (1 - a) * v + a * y
        out.append(y)
    return out


def one_pole_hp(x, cutoff, sr=SR):
    lp = one_pole_lp(x, cutoff, sr)
    return [a - b for a, b in zip(x, lp)]


def svf_band(x, f, q=3.0, sr=SR):
    """time-varying 대역 필터 (f 는 리스트 또는 상수)."""
    low = band = high = 0.0
    out = []
    n = len(x)
    for i, v in enumerate(x):
        fc = f[i] if isinstance(f, (list, tuple)) else f
        w = 2.0 * math.sin(math.pi * min(fc, sr / 6.0) / sr)
        high = v - low - band / q
        band += w * high
        low += w * band
        out.append(band)
    return out


def env_ad(n, attack=0.01, decay=1.0, sr=SR, power=1.0):
    out = []
    a_n = max(1, int(attack * sr))
    for i in range(n):
        if i < a_n:
            e = i / a_n
        else:
            t = (i - a_n) / max(1, n - a_n)
            e = max(0.0, 1.0 - t) ** (decay * power)
        out.append(e)
    return out


def env_swell(n, peak=0.5, sr=SR):
    out = []
    for i in range(n):
        t = i / max(1, n - 1)
        if t < peak:
            e = math.sin((t / peak) * math.pi * 0.5) ** 2
        else:
            e = math.cos(((t - peak) / (1 - peak)) * math.pi * 0.5) ** 2
        out.append(e)
    return out


def sine_sweep(n, f0, f1, sr=SR, curve=1.0):
    out = []
    ph = 0.0
    for i in range(n):
        t = (i / max(1, n - 1)) ** curve
        f = f0 + (f1 - f0) * t
        ph += 2.0 * math.pi * f / sr
        out.append(math.sin(ph))
    return out


def saw_sweep(n, f0, f1, sr=SR, harmonics=8, curve=1.0):
    out = []
    for i in range(n):
        t = (i / max(1, n - 1)) ** curve
        f = f0 + (f1 - f0) * t
        ph = 2.0 * math.pi * f * i / sr
        v = 0.0
        for k in range(1, harmonics + 1):
            v += math.sin(ph * k) / k
        out.append(v * 0.6)
    return out


def tremolo(n, rate, depth=0.5, sr=SR):
    return [1.0 - depth * 0.5 + depth * 0.5 * math.sin(2.0 * math.pi * rate * i / sr) for i in range(n)]


def mix_layers(layers, n):
    out = [0.0] * n
    for (sig, gain) in layers:
        for i in range(min(n, len(sig))):
            out[i] += sig[i] * gain
    return out


def shape(x, drive=1.0):
    return [math.tanh(v * drive) for v in x]


def normalize(x, peak=0.86):
    m = max(1e-9, max(abs(v) for v in x)) if x else 1.0
    return [v * peak / m for v in x]


def fade_edges(x, fin=0.005, fout=0.02, sr=SR):
    n = len(x)
    a = max(1, int(fin * sr)); b = max(1, int(fout * sr))
    for i in range(min(a, n)):
        x[i] *= i / a
    for i in range(min(b, n)):
        x[n - 1 - i] *= i / b
    return x


def write_wav(path, samples, sr=SR):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        frames = bytearray()
        for v in samples:
            iv = int(max(-1.0, min(1.0, v)) * 32767)
            frames += struct.pack("<h", iv)
        w.writeframes(bytes(frames))


def to_ogg(wav_path, ogg_path):
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(wav_path),
                    "-c:a", "libvorbis", "-q:a", "4", "-ar", str(SR), "-ac", "1", str(ogg_path)], check=True)


# ────────────────────────────────────────────────
#  개별 사운드 디자인 (mob, kind) → 샘플 리스트
# ────────────────────────────────────────────────
def synth(mob, kind):
    rng = random.Random(hash((mob, kind)) & 0xFFFFFF)

    if mob == "brown_sporeling":
        if kind == "ambient":
            n = int(0.55 * SR)
            x = mix_layers([
                (svf_band(noise(n, rng), [500 + 500 * math.sin(i / n * math.pi) for i in range(n)], 2.5), 1.2),
                (sine_sweep(n, 760, 520), 0.18),
            ], n)
            x = [v * e for v, e in zip(x, env_swell(n, 0.4))]
            return normalize(x, 0.55)
        if kind == "hurt":
            n = int(0.24 * SR)
            x = mix_layers([
                (svf_band(noise(n, rng), [900 + 700 * (1 - i / n) for i in range(n)], 3.0), 1.0),
                (sine_sweep(n, 1050, 520, curve=0.7), 0.5),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.004, 1.4))]
            return normalize(shape(x, 1.4), 0.8)
        if kind == "death":
            n = int(0.62 * SR)
            x = mix_layers([
                (sine_sweep(n, 620, 180, curve=1.3), 0.7),
                (svf_band(noise(n, rng), [1200 * (1 - i / n) + 250 for i in range(n)], 2.2), 0.9),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.01, 1.1))]
            return normalize(shape(x, 1.3), 0.8)
        if kind == "step":
            n = int(0.12 * SR)
            x = mix_layers([
                (sine_sweep(n, 170, 90), 0.9),
                (one_pole_lp(noise(n, rng), 900), 0.7),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.002, 3.0))]
            return normalize(x, 0.5)
        if kind == "attack":
            n = int(0.26 * SR)
            x = mix_layers([
                (sine_sweep(n, 210, 80, curve=0.5), 1.0),
                (svf_band(noise(n, rng), 1100, 2.0), 0.8),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.003, 2.2))]
            return normalize(shape(x, 1.6), 0.85)

    if mob == "red_sporeling":
        if kind == "ambient":
            n = int(0.85 * SR)
            a = [math.sin(2 * math.pi * (200 + 30 * math.sin(2 * math.pi * 5.5 * i / SR)) * i / SR) for i in range(n)]
            b = [math.sin(2 * math.pi * (305 + 40 * math.sin(2 * math.pi * 4.2 * i / SR)) * i / SR) for i in range(n)]
            gurgle = svf_band(noise(n, rng), 420, 4.0)
            x = mix_layers([(a, 0.5), (b, 0.35), (gurgle, 0.8)], n)
            x = [v * e * t for v, e, t in zip(x, env_swell(n, 0.45), tremolo(n, 6.5, 0.5))]
            return normalize(x, 0.55)
        if kind == "hurt":
            n = int(0.34 * SR)
            x = mix_layers([
                (saw_sweep(n, 520, 260, harmonics=6), 0.6),
                (svf_band(noise(n, rng), 1500, 2.2), 0.9),
            ], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.004, 1.6), tremolo(n, 28, 0.4))]
            return normalize(shape(x, 1.8), 0.82)
        if kind == "death":
            n = int(0.95 * SR)
            x = mix_layers([
                (sine_sweep(n, 330, 70, curve=1.2), 0.8),
                (one_pole_lp(noise(n, rng), 1300), 0.9),
                (svf_band(noise(n, rng), [1600 - 1200 * i / n for i in range(n)], 2.0), 0.7),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.01, 1.0))]
            return normalize(shape(x, 1.4), 0.82)
        if kind == "step":
            n = int(0.16 * SR)
            x = mix_layers([
                (sine_sweep(n, 140, 70), 0.9),
                (one_pole_lp(noise(n, rng), 700), 0.8),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.003, 2.6))]
            return normalize(x, 0.6)
        if kind == "attack":
            n = int(0.38 * SR)
            x = mix_layers([
                (sine_sweep(n, 260, 90, curve=0.6), 0.9),
                (svf_band(noise(n, rng), [900 + 900 * i / n for i in range(n)], 2.0), 0.9),
                (one_pole_hp(noise(n, rng), 2500), 0.35),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.004, 1.8))]
            return normalize(shape(x, 1.6), 0.85)

    if mob == "forest_bear":
        if kind == "ambient":
            n = int(1.45 * SR)
            growl = one_pole_lp(noise(n, rng), 190)
            sub = [math.sin(2 * math.pi * (68 + 8 * math.sin(2 * math.pi * 3.1 * i / SR)) * i / SR) for i in range(n)]
            x = mix_layers([(growl, 2.4), (sub, 0.8)], n)
            x = [v * e * t for v, e, t in zip(x, env_swell(n, 0.45), tremolo(n, 27, 0.55))]
            return normalize(shape(x, 1.6), 0.72)
        if kind == "hurt":
            n = int(0.52 * SR)
            x = mix_layers([
                (saw_sweep(n, 280, 140, harmonics=9), 0.9),
                (svf_band(noise(n, rng), 650, 2.5), 1.0),
            ], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.006, 1.3), tremolo(n, 33, 0.45))]
            return normalize(shape(x, 1.9), 0.86)
        if kind == "death":
            n = int(1.65 * SR)
            x = mix_layers([
                (saw_sweep(n, 190, 62, harmonics=10, curve=1.2), 0.9),
                (one_pole_lp(noise(n, rng), 420), 1.2),
            ], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.02, 1.2), tremolo(n, 22, 0.5))]
            return normalize(shape(x, 1.7), 0.8)
        if kind == "step":
            n = int(0.22 * SR)
            x = mix_layers([
                (sine_sweep(n, 78, 44), 1.0),
                (one_pole_lp(noise(n, rng), 450), 0.9),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.003, 2.8))]
            return normalize(x, 0.68)
        if kind == "attack":
            n = int(0.75 * SR)
            growl = svf_band(noise(n, rng), [420 + 220 * math.sin(i / n * math.pi) for i in range(n)], 2.2)
            sub = saw_sweep(n, 150, 90, harmonics=8)
            x = mix_layers([(growl, 1.8), (sub, 0.8)], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.03, 0.9), tremolo(n, 31, 0.5))]
            return normalize(shape(x, 2.0), 0.9)

    if mob == "forest_boar":
        if kind == "ambient":
            n = int(0.8 * SR)
            x = [0.0] * n
            for (start, ln, f) in [(0.0, 0.22, 520), (0.32, 0.2, 430), (0.58, 0.16, 600)]:
                m = int(ln * SR); s = int(start * SR)
                b = svf_band(noise(m, rng), f, 3.0)
                e = env_ad(m, 0.02, 1.8)
                for i in range(m):
                    if s + i < n:
                        x[s + i] += b[i] * e[i]
            return normalize(shape(x, 1.3), 0.62)
        if kind == "hurt":
            n = int(0.42 * SR)
            x = mix_layers([
                (saw_sweep(n, 760, 420, harmonics=7), 0.8),
                (svf_band(noise(n, rng), 1200, 2.5), 0.7),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.004, 1.5))]
            return normalize(shape(x, 1.7), 0.85)
        if kind == "death":
            n = int(1.1 * SR)
            x = mix_layers([
                (saw_sweep(n, 420, 120, harmonics=8, curve=1.2), 0.7),
                (one_pole_lp(noise(n, rng), 900), 0.8),
            ], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.015, 1.1), tremolo(n, 16, 0.5))]
            return normalize(shape(x, 1.5), 0.8)
        if kind == "step":
            n = int(0.14 * SR)
            x = mix_layers([
                (sine_sweep(n, 125, 70), 1.0),
                (one_pole_lp(noise(n, rng), 700), 0.8),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.002, 3.0))]
            return normalize(x, 0.6)
        if kind == "attack":
            n = int(0.85 * SR)
            x = mix_layers([
                (saw_sweep(n, 340, 860, harmonics=6, curve=0.8), 0.6),
                (svf_band(noise(n, rng), [380 + 500 * i / n for i in range(n)], 2.6), 1.2),
                (envelope_burst(noise(n, rng), SR, 0.18, 2.0), 0.9),
            ], n)
            x = [v * e for v, e in zip(x, env_swell(n, 0.3))]
            return normalize(shape(x, 1.9), 0.9)

    if mob == "spore_lord":
        if kind == "ambient":
            n = int(2.4 * SR)
            drone1 = [math.sin(2 * math.pi * 46 * i / SR) for i in range(n)]
            drone2 = [math.sin(2 * math.pi * 69 * i / SR + 0.6) for i in range(n)]
            rumble = one_pole_lp(noise(n, rng), 110)
            x = mix_layers([(drone1, 0.9), (drone2, 0.55), (rumble, 2.2)], n)
            x = [v * e * t for v, e, t in zip(x, env_swell(n, 0.45), tremolo(n, 2.2, 0.35))]
            return normalize(shape(x, 1.4), 0.78)
        if kind == "hurt":
            n = int(0.72 * SR)
            x = mix_layers([
                (saw_sweep(n, 130, 70, harmonics=12, curve=0.9), 0.9),
                (svf_band(noise(n, rng), 360, 2.8), 1.1),
                (sine_sweep(n, 52, 40), 0.7),
            ], n)
            x = [v * e * t for v, e, t in zip(x, env_ad(n, 0.008, 1.3), tremolo(n, 19, 0.4))]
            return normalize(shape(x, 2.0), 0.86)
        if kind == "death":
            n = int(2.4 * SR)
            x = mix_layers([
                (sine_sweep(n, 110, 26, curve=1.3), 1.0),
                (saw_sweep(n, 90, 30, harmonics=10, curve=1.2), 0.6),
                (one_pole_lp(noise(n, rng), 800), 1.6),
                (envelope_burst(noise(n, rng), SR, 0.12, 3.0), 1.2),
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.02, 1.0))]
            return normalize(shape(x, 1.8), 0.86)
        if kind == "step":
            n = int(0.5 * SR)
            x = mix_layers([
                (sine_sweep(n, 52, 34), 1.2),
                (one_pole_lp(noise(n, rng), 300), 1.0),
                (svf_band(noise(n, rng), 1900, 4.5), 0.35),   # 중갑 금속 울림
            ], n)
            x = [v * e for v, e in zip(x, env_ad(n, 0.003, 2.6))]
            return normalize(x, 0.8)
        if kind == "attack":
            n = int(1.05 * SR)
            whoosh = svf_band(noise(n, rng), [1900 - 1500 * i / n for i in range(n)], 1.8)
            boom = sine_sweep(n, 70, 32, curve=0.5)
            metal = svf_band(noise(n, rng), 2400, 6.0)
            x = mix_layers([
                (whoosh, 1.0),
                ([b * e for b, e in zip(boom, env_ad(n, 0.02, 1.2))], 1.1),
                ([m * e for m, e in zip(metal, env_ad(n, 0.002, 4.0))], 0.5),
            ], n)
            x = [v * e for v, e in zip(x, env_swell(n, 0.35))]
            return normalize(shape(x, 1.7), 0.9)


def envelope_burst(x, sr, tau=0.15, power=1.0):
    n = len(x)
    return [v * max(0.0, 1.0 - i / n) ** (power * 6.0) for i, v in enumerate(x)]


MOBS = {
    "brown_sporeling": ("갈색 포자쟁이", "creature"),
    "red_sporeling": ("붉은 포자쟁이", "creature"),
    "forest_bear": ("숲 곰", "creature"),
    "forest_boar": ("숲 멧돼지", "creature"),
    "spore_lord": ("균사체 포자 군주", "hostile"),
}
KINDS = ["ambient", "hurt", "death", "step", "attack"]


def main():
    SOUND_DIR.mkdir(parents=True, exist_ok=True)
    sounds_json = {}
    tmp = Path(tempfile.mkdtemp(prefix="raks_snd_", dir="/workspace/mobs_build"))
    for mob in MOBS:
        for kind in KINDS:
            samples = synth(mob, kind)
            samples = fade_edges(samples)
            wav = tmp / f"{mob}_{kind}.wav"
            ogg = SOUND_DIR / f"{mob}_{kind}.ogg"
            write_wav(wav, samples)
            to_ogg(wav, ogg)
            key = f"{mob}.{kind}"
            sounds_json[key] = {
                "category": "hostile" if mob == "spore_lord" else "hostile",
                "sounds": [{"name": f"raks_mobs:{mob}_{kind}", "stream": False, "attenuation_distance": 24 if mob == "spore_lord" else 16}],
            }
            print(f"{key:28s} {len(samples)/SR:5.2f}s  {ogg.stat().st_size:6d}B")
    # 2026-12-26 — 멧돼지·곰은 합성음이 부자연스러워 바닐라 호글린/북극곰 이벤트로 연결한다.
    # (재생성해도 되돌아가지 않도록 여기서 덮어쓴다. 볼륨·피치는 sounds.json 값)
    vanilla_redirect = {
        "forest_boar.ambient": ("minecraft:entity.hoglin.ambient", 0.75, 0.82),
        "forest_boar.hurt": ("minecraft:entity.hoglin.hurt", 0.85, 0.85),
        "forest_boar.death": ("minecraft:entity.hoglin.death", 0.85, 0.82),
        "forest_boar.step": ("minecraft:entity.hoglin.step", 0.45, 0.9),
        "forest_boar.attack": ("minecraft:entity.hoglin.attack", 0.9, 0.85),
        "forest_bear.ambient": ("minecraft:entity.polar_bear.ambient", 0.7, 0.85),
        "forest_bear.hurt": ("minecraft:entity.polar_bear.hurt", 0.85, 0.88),
        "forest_bear.death": ("minecraft:entity.polar_bear.death", 0.85, 0.85),
        "forest_bear.step": ("minecraft:entity.polar_bear.step", 0.5, 0.9),
        "forest_bear.attack": ("minecraft:entity.polar_bear.warning", 0.85, 0.88),
    }
    for key, (event, volume, pitch) in vanilla_redirect.items():
        sounds_json[key] = {
            "category": "hostile",
            "sounds": [{"name": event, "type": "event", "volume": volume,
                        "pitch": pitch, "attenuation_distance": 16}],
        }
    (RES / "sounds.json").write_text(json.dumps(sounds_json, ensure_ascii=False, indent=2), encoding="utf-8")
    print("sounds.json ->", RES / "sounds.json")


if __name__ == "__main__":
    main()
