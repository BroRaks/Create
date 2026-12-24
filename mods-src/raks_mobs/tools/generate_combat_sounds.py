#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 전투 사운드 3종 자체 합성 → OGG (ffmpeg libvorbis).

  python3 mods-src/raks_mobs/tools/generate_combat_sounds.py

출력 (assets/raks_mobs/sounds/):
  · combat_parry.ogg      강렬한 금속 패링음 — 비화성 배음 클랭 + 고역 노이즈 타격 + 칼날 울림
  · combat_guard.ogg      둔탁한 강철 가드 타격음 — 저역 쿵 + 중역 노이즈 + 약한 금속 클랭
  · combat_unsheathe.ogg  짧은 발도음 — 금속 스크레이프 스윕(1.8k→5.2k)
  · combat_step.ogg       가벼운 스텝 바람 (0.24s) — 회피 · 스텝
  · combat_dodge.ogg      천 스침 + 바람 슝 + 착지 쿵 (0.48s) — 회피 · 구르기
※ sounds.json 의 combat.step · combat.dodge 항목과 짝을 이룬다 (기존 25종 + 전투 5종 = 30종).
"""
from __future__ import annotations

import math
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


def svf_band(x, f, q=3.0, sr=SR):
    low = band = high = 0.0
    out = []
    for i, v in enumerate(x):
        fc = f[i] if isinstance(f, (list, tuple)) else f
        w = 2.0 * math.sin(math.pi * min(fc, sr / 6.0) / sr)
        high = v - low - band / q
        band += w * high
        low += w * band
        out.append(band)
    return out


def normalize(x, peak=0.9):
    m = max(1e-9, max(abs(v) for v in x))
    k = peak / m
    return [v * k for v in x]


def fade_edges(x, fin=0.004, fout=0.03, sr=SR):
    n = len(x)
    a = max(1, int(fin * sr))
    b = max(1, int(fout * sr))
    out = list(x)
    for i in range(min(a, n)):
        out[i] *= i / a
    for i in range(min(b, n)):
        out[n - 1 - i] *= i / b
    return out


def partial(n, f0, f1, tau, h2=0.0, sr=SR):
    """지수 감쇠 사인(주파수 f0→f1 로 살짝 글라이드) + 선택 2배음."""
    out = []
    ph = 0.0
    for i in range(n):
        t = i / sr
        f = f0 + (f1 - f0) * min(1.0, t / max(1e-4, tau * 2.5))
        ph += 2.0 * math.pi * f / sr
        e = math.exp(-t / max(1e-4, tau))
        v = math.sin(ph)
        if h2 > 0.0:
            v += h2 * math.sin(ph * 2.0)
        out.append(v * e)
    return out


def add_into(dst, src, gain=1.0, offset=0, sr=SR):
    for i, v in enumerate(src):
        j = offset + i
        if 0 <= j < len(dst):
            dst[j] += v * gain


def synth_parry():
    n = int(0.58 * SR)
    rng = random.Random(12024)
    out = [0.0] * n
    # 비화성 금속 클랭 (쇠·강철 공명)
    for f, tau, g, h2 in [
        (1244.0, 0.20, 1.00, 0.35), (1873.0, 0.16, 0.80, 0.30), (2657.0, 0.13, 0.64, 0.20),
        (3421.0, 0.10, 0.50, 0.15), (4487.0, 0.075, 0.40, 0.10), (5321.0, 0.055, 0.30, 0.0),
        (6970.0, 0.04, 0.22, 0.0),
    ]:
        add_into(out, partial(n, f, f * 1.012, tau, h2), g * 0.42)
    # 초기 타격 노이즈 (고역 대역 2.4k~7k)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    nz = svf_band(noise, 4200.0, q=2.2)
    for i in range(n):
        t = i / SR
        out[i] += nz[i] * 0.75 * math.exp(-t / 0.022)
    # 칼날 '쨍' 고역 글라이드
    add_into(out, partial(n, 5200.0, 7600.0, 0.075, 0.0), 0.30)
    # 아주 짧은 저역 펀치
    add_into(out, partial(n, 130.0, 95.0, 0.035, 0.0), 0.42)
    return normalize(fade_edges(out, 0.001, 0.06), 0.92)


def synth_guard():
    n = int(0.24 * SR)
    rng = random.Random(22024)
    out = [0.0] * n
    add_into(out, partial(n, 112.0, 86.0, 0.055, 0.25), 0.85)
    add_into(out, partial(n, 168.0, 140.0, 0.04, 0.0), 0.45)
    add_into(out, partial(n, 890.0, 920.0, 0.05, 0.2), 0.22)
    add_into(out, partial(n, 1460.0, 1520.0, 0.035, 0.0), 0.14)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    nz = svf_band(noise, 520.0, q=1.6)
    for i in range(n):
        t = i / SR
        out[i] += nz[i] * 0.60 * math.exp(-t / 0.038)
    return normalize(fade_edges(out, 0.002, 0.05), 0.86)


def synth_step():
    """회피 · 스텝 — 가볍게 바람을 가르는 짧은 대시 소리 (0.24s)."""
    n = int(0.24 * SR)
    rng = random.Random(42024)
    out = [0.0] * n
    # 가벼운 바람 휙 — 대역 노이즈가 900→3200Hz 로 솟았다가 사그라든다
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    fcurve = [900.0 + 2300.0 * min(1.0, (i / SR) / 0.10) for i in range(n)]
    sw = svf_band(noise, fcurve, q=2.5)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.015) * math.exp(-max(0.0, t - 0.035) / 0.065)
        out[i] += sw[i] * 0.85 * env
    # 발로 박차고 나가는 아주 짧은 저역 + 중역 펀치
    add_into(out, partial(n, 118.0, 96.0, 0.028, 0.0), 0.24)
    noise2 = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    nb = svf_band(noise2, 620.0, q=1.5)
    for i in range(n):
        t = i / SR
        out[i] += nb[i] * 0.22 * math.exp(-t / 0.022)
    # 공기 가르는 고역 슬립
    add_into(out, partial(n, 2500.0, 4100.0, 0.055, 0.0), 0.12)
    return normalize(fade_edges(out, 0.003, 0.05), 0.74)


def synth_dodge():
    """회피 · 구르기 — 옷 스치는 소리 + 묵직한 바람 슝 + 착지 쿵 (0.48s)."""
    n = int(0.48 * SR)
    rng = random.Random(52024)
    out = [0.0] * n
    # ① 천/갑옷 스치기 (중저역 700Hz 대역)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    cloth = svf_band(noise, 700.0, q=1.3)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.03) * (1.0 if t < 0.10 else math.exp(-(t - 0.10) / 0.085))
        out[i] += cloth[i] * 0.50 * env
    # ② 바람 슝 — 대역 노이즈 500→2500→900Hz, 0.12s 부근 피크
    noise2 = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    fc = []
    for i in range(n):
        u = (i / SR) / 0.44
        if u < 0.35:
            fc.append(500.0 + (2500.0 - 500.0) * (u / 0.35))
        else:
            fc.append(2500.0 - (2500.0 - 900.0) * ((u - 0.35) / 0.65))
    who = svf_band(noise2, fc, q=2.2)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.06) * math.exp(-max(0.0, t - 0.13) / 0.12)
        out[i] += who[i] * 0.80 * env
    # ③ 착지 쿵 (t = 0.36s 부근) — 저역 쿵 + 낮은 먼지 플랩
    off = int(0.36 * SR)
    add_into(out, partial(n - off, 98.0, 72.0, 0.055, 0.2), 0.62, off)
    add_into(out, partial(n - off, 176.0, 140.0, 0.035, 0.0), 0.24, off)
    noise3 = [rng.uniform(-1.0, 1.0) for _ in range(n - off)]
    land = svf_band(noise3, 330.0, q=1.5)
    for i in range(n - off):
        t = i / SR
        out[off + i] += land[i] * 0.40 * math.exp(-t / 0.035)
    # ④ 아주 짧은 초기 발 구름 펀치
    add_into(out, partial(n, 150.0, 120.0, 0.03, 0.0), 0.20)
    return normalize(fade_edges(out, 0.004, 0.06), 0.86)


def synth_unsheathe():
    n = int(0.30 * SR)
    rng = random.Random(32024)
    out = [0.0] * n
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    fcurve = [1500.0 + 4200.0 * (i / n) for i in range(n)]
    scr = svf_band(noise, fcurve, q=4.0)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.025) * math.exp(-max(0.0, t - 0.06) / 0.06)
        out[i] += scr[i] * 0.85 * env
    add_into(out, partial(n, 2100.0, 2900.0, 0.09, 0.0), 0.28)
    add_into(out, partial(n, 3300.0, 4300.0, 0.07, 0.0), 0.18)
    return normalize(fade_edges(out, 0.008, 0.05), 0.72)


def main():
    SOUND_DIR.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="raks_combat_snd_", dir="/workspace/mobs_build"))
    items = [("combat_parry", synth_parry()), ("combat_guard", synth_guard()), ("combat_unsheathe", synth_unsheathe()),
             ("combat_step", synth_step()), ("combat_dodge", synth_dodge())]
    for name, samples in items:
        wav = tmp / f"{name}.wav"
        ogg = SOUND_DIR / f"{name}.ogg"
        write_wav(wav, samples)
        to_ogg(wav, ogg)
        print(f"{name:18s} {len(samples)/SR:5.2f}s  {ogg.stat().st_size:6d}B")


if __name__ == "__main__":
    main()
