#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 전투 · 보스 타격 사운드 9종 자체 합성 → OGG (ffmpeg libvorbis).

  python3 mods-src/raks_mobs/tools/generate_combat_sounds.py

  ※ 2026-12-24 타격감 개편 — "얇은 합성음" → 다층 레이어(LOW 서브베이스 펀치 40~90Hz +
     MID 타격 임팩트 + 금속 셋팅 울림/쇳소리 + 노이즈 크런치 + 저역 잔향 테일) + 소프트 클립 컴프레서.

출력 (assets/raks_mobs/sounds/):
  · combat_parry.ogg      강렬한 금속 패링음 — 서브 펀치 + 비화성 금속 클랭 + 칼날 쨍 + 잔향
  · combat_guard.ogg      둔탁한 강철 가드 타격음 — 저역 쿵 + 중역 노이즈 + 강철 울림
  · combat_unsheathe.ogg  짧은 발도음 — 금속 스크레이프 스윕(1.8k→5.2k) + 몸체 저역
  · combat_step.ogg       가벼운 스텝 바람 (0.24s) — 회피 · 스텝
  · combat_dodge.ogg      천 스침 + 바람 슝 + 착지 쿵 (0.50s) — 회피 · 구르기
  · combat_hit.ogg        묵직한 적중 (0.42s) — 88→44Hz 서브 펀치 + 중역 임팩트 + 크런치 + 금속 짧은 울림
  · combat_hit_crit.ogg   크리티컬 적중 (0.62s) — 더 깊은 서브 + 쇳소리 배음 클랭 + 밝은 심머 테일
  · boss_slam.ogg         보스 대검 내려찍기 충격파 (1.35s) — 55→26Hz 대형 서브 + 파편 연쇄 + 저역 럼블 잔향
  · boss_swing.ogg        보스 대검 휘두르기 전조 바람 (0.58s) — 낮은 무게감 후륙 휙 + 날카로운 절기
※ sounds.json 의 combat.step · combat.dodge · combat.hit · combat.hit_crit · boss.slam · boss.swing 과 짝.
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


def svf_low(x, f, q=1.0, sr=SR):
    low = band = high = 0.0
    out = []
    for i, v in enumerate(x):
        fc = f[i] if isinstance(f, (list, tuple)) else f
        w = 2.0 * math.sin(math.pi * min(fc, sr / 6.0) / sr)
        high = v - low - band / q
        band += w * high
        low += w * band
        out.append(low)
    return out


def normalize(x, peak=0.94):
    m = max(1e-9, max(abs(v) for v in x))
    k = peak / m
    return [v * k for v in x]


def compress(x, drive=1.6):
    """소프트 클립 컴프레서 — 작은 소리는 그대로, 큰 피크만 둥글게 눌러 밀도를 올린다."""
    out = []
    for v in x:
        out.append(math.tanh(v * drive) / math.tanh(drive))
    return out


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


def partial(n, f0, f1, tau, h2=0.0, sr=SR, glide=None):
    """지수 감쇠 사인(주파수 f0→f1 로 살짝 글라이드) + 선택 2배음."""
    out = []
    ph = 0.0
    gl = tau * 2.5 if glide is None else glide
    for i in range(n):
        t = i / sr
        f = f0 + (f1 - f0) * min(1.0, t / max(1e-4, gl))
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


def noise_burst(n, seed, fc, q, tau, gain=1.0, fcurve=None, attack=0.0):
    """대역 노이즈 버스트 — attack(초) 램프 후 지수 감쇠."""
    rng = random.Random(seed)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    if fcurve is not None:
        b = svf_band(noise, fcurve(n), q)
    else:
        b = svf_band(noise, fc, q)
    out = []
    for i in range(n):
        t = i / SR
        env = 1.0 if attack <= 0 else min(1.0, t / attack)
        out.append(b[i] * gain * env * math.exp(-t / max(1e-4, tau)))
    return out


def rumble(n, seed, fc=70.0, tau=0.5, attack=0.05, gain=1.0, q=0.8):
    """저역 럼블 테일 — 저역통과 노이즈."""
    rng = random.Random(seed)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    lo = svf_low(noise, fc, q)
    out = []
    for i in range(n):
        t = i / SR
        env = min(1.0, t / max(1e-4, attack)) * math.exp(-max(0.0, t - attack) / max(1e-4, tau))
        out.append(lo[i] * gain * env)
    return out


# ════════════════════════════════════════════════════════════════════
# 전투 — 패링 · 가드 · 발도 · 스텝 · 구르기 (다층 레이어 업그레이드)
# ════════════════════════════════════════════════════════════════════
def synth_parry():
    n = int(0.66 * SR)
    out = [0.0] * n
    # ① 서브베이스 펀치 — 패링 충격의 무게 (78→42Hz)
    add_into(out, partial(n, 78.0, 42.0, 0.085, 0.35, glide=0.09), 0.95)
    add_into(out, partial(n, 150.0, 90.0, 0.05, 0.0), 0.50)
    # ② 비화성 금속 클랭 (쇠·강철 공명) — 2배 더 촘촘한 배음
    for f, tau, g, h2 in [
        (1177.0, 0.24, 1.00, 0.40), (1873.0, 0.19, 0.86, 0.35), (2657.0, 0.15, 0.72, 0.25),
        (3421.0, 0.115, 0.58, 0.18), (4487.0, 0.085, 0.46, 0.12), (5321.0, 0.06, 0.36, 0.0),
        (6970.0, 0.045, 0.28, 0.0), (8410.0, 0.03, 0.20, 0.0),
    ]:
        add_into(out, partial(n, f, f * 1.012, tau, h2), g * 0.40)
    # ③ 초기 타격 크런치 노이즈 (2.4k~6.5k)
    add_into(out, noise_burst(n, 12024, 4200.0, 2.0, 0.026, 0.95), 1.0)
    add_into(out, noise_burst(n, 12025, 1300.0, 1.3, 0.045, 0.55), 1.0)
    # ④ 칼날 '쨍' 고역 글라이드 + 금속 잔향 테일
    add_into(out, partial(n, 5200.0, 7800.0, 0.085, 0.0), 0.34)
    add_into(out, partial(n, 2950.0, 2820.0, 0.26, 0.2), 0.16)
    # ⑤ 잔향 공기 테일
    add_into(out, rumble(n, 12026, 190.0, 0.16, 0.01, 0.30), 1.0)
    return normalize(fade_edges(compress(out, 1.5), 0.001, 0.07), 0.94)


def synth_guard():
    n = int(0.34 * SR)
    out = [0.0] * n
    # 저역 쿵 + 중저역 바디 + 강철 울림 + 노이즈
    add_into(out, partial(n, 104.0, 58.0, 0.075, 0.3, glide=0.08), 1.00)
    add_into(out, partial(n, 168.0, 120.0, 0.05, 0.0), 0.55)
    add_into(out, partial(n, 890.0, 920.0, 0.075, 0.25), 0.30)
    add_into(out, partial(n, 1460.0, 1520.0, 0.05, 0.0), 0.20)
    add_into(out, partial(n, 2340.0, 2400.0, 0.032, 0.0), 0.12)
    add_into(out, noise_burst(n, 22024, 560.0, 1.4, 0.05, 0.80), 1.0)
    add_into(out, noise_burst(n, 22025, 2800.0, 2.0, 0.02, 0.45), 1.0)
    add_into(out, rumble(n, 22026, 150.0, 0.09, 0.008, 0.30), 1.0)
    return normalize(fade_edges(compress(out, 1.45), 0.002, 0.05), 0.92)


def synth_step():
    """회피 · 스텝 — 가볍게 바람을 가르는 짧은 대시 소리 (0.26s)."""
    n = int(0.26 * SR)
    out = [0.0] * n
    noise = [random.Random(42024).uniform(-1.0, 1.0) for _ in range(n)]
    fcurve = [820.0 + 2600.0 * min(1.0, (i / SR) / 0.10) for i in range(n)]
    sw = svf_band(noise, fcurve, q=2.4)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.014) * math.exp(-max(0.0, t - 0.035) / 0.07)
        out[i] += sw[i] * 0.90 * env
    # 발박차기 — 저역 펀치 강화
    add_into(out, partial(n, 128.0, 74.0, 0.04, 0.25), 0.55)
    add_into(out, noise_burst(n, 42025, 640.0, 1.4, 0.03, 0.40), 1.0)
    add_into(out, partial(n, 2500.0, 4300.0, 0.06, 0.0), 0.16)
    return normalize(fade_edges(compress(out, 1.35), 0.003, 0.05), 0.80)


def synth_dodge():
    """회피 · 구르기 — 옷 스치는 소리 + 묵직한 바람 슝 + 착지 쿵 (0.52s)."""
    n = int(0.52 * SR)
    out = [0.0] * n
    # ① 천/갑옷 스치기
    add_into(out, noise_burst(n, 52024, 720.0, 1.3, 0.14, 0.60, attack=0.03), 1.0)
    # ② 바람 슝 — 500→2700→850Hz
    fc = []
    for i in range(n):
        u = (i / SR) / 0.46
        if u < 0.35:
            fc.append(480.0 + (2700.0 - 480.0) * (u / 0.35))
        else:
            fc.append(2700.0 - (2700.0 - 850.0) * ((u - 0.35) / 0.65))
    wh = svf_band([random.Random(52025).uniform(-1.0, 1.0) for _ in range(n)], fc, q=2.0)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.055) * math.exp(-max(0.0, t - 0.125) / 0.13)
        out[i] += wh[i] * 0.85 * env
    # ③ 착지 쿵 (t = 0.36s) — 묵직하게
    off = int(0.36 * SR)
    add_into(out, partial(n - off, 108.0, 54.0, 0.075, 0.3, glide=0.08), 0.90, off)
    add_into(out, partial(n - off, 186.0, 132.0, 0.04, 0.0), 0.34, off)
    add_into(out, noise_burst(n - off, 52026, 340.0, 1.4, 0.045, 0.55), 1.0, off)
    add_into(out, rumble(n - off, 52027, 130.0, 0.10, 0.006, 0.35), 1.0, off)
    # ④ 초기 발 구름 펀치
    add_into(out, partial(n, 152.0, 100.0, 0.035, 0.0), 0.32)
    return normalize(fade_edges(compress(out, 1.4), 0.004, 0.06), 0.90)


def synth_unsheathe():
    n = int(0.34 * SR)
    out = [0.0] * n
    rng = random.Random(32024)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    fcurve = [1450.0 + 4300.0 * (i / n) for i in range(n)]
    scr = svf_band(noise, fcurve, q=4.0)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.022) * math.exp(-max(0.0, t - 0.06) / 0.07)
        out[i] += scr[i] * 0.92 * env
    add_into(out, partial(n, 2050.0, 2950.0, 0.10, 0.0), 0.32)
    add_into(out, partial(n, 3300.0, 4400.0, 0.08, 0.0), 0.20)
    add_into(out, partial(n, 160.0, 110.0, 0.05, 0.0), 0.24)   # 칼집 몸체 저역
    add_into(out, noise_burst(n, 32025, 900.0, 1.5, 0.05, 0.30), 1.0)
    return normalize(fade_edges(compress(out, 1.3), 0.008, 0.05), 0.80)


# ════════════════════════════════════════════════════════════════════
# 2026-12-24 신규 — 묵직한 적중 · 크리티컬 · 보스 대검 충격파 · 전조 휘두르기
# ════════════════════════════════════════════════════════════════════
def synth_hit():
    """묵직한 적중 — 서브 펀치(88→44Hz) + 중역 임팩트 + 크런치 + 금속 짧은 울림 (0.42s)."""
    n = int(0.42 * SR)
    out = [0.0] * n
    # ① 서브베이스 펀치 — 배를 때리는 무게
    add_into(out, partial(n, 96.0, 44.0, 0.085, 0.35, glide=0.10), 1.00)
    add_into(out, partial(n, 188.0, 120.0, 0.045, 0.0), 0.60)
    # ② 중역대 타격 임팩트 (몸통 타격)
    add_into(out, noise_burst(n, 62024, 520.0, 1.2, 0.045, 0.90), 1.0)
    add_into(out, noise_burst(n, 62025, 1900.0, 1.8, 0.028, 0.62), 1.0)
    add_into(out, noise_burst(n, 62026, 4600.0, 2.4, 0.016, 0.36), 1.0)
    # ③ 금속 짧은 울림 (대검 쇳소리 잔향)
    for f, tau, g in [(1420.0, 0.075, 0.30), (2190.0, 0.06, 0.24), (3120.0, 0.045, 0.18), (4260.0, 0.03, 0.12)]:
        add_into(out, partial(n, f, f * 1.008, tau, 0.15), g)
    # ④ 저역 바디 테일
    add_into(out, rumble(n, 62027, 120.0, 0.10, 0.006, 0.45), 1.0)
    return normalize(fade_edges(compress(out, 1.7), 0.001, 0.05), 0.95)


def synth_hit_crit():
    """크리티컬 적중 — 더 깊은 서브 + 쇳소리 배음 클랭 + 밝은 심머 테일 (0.64s)."""
    n = int(0.64 * SR)
    out = [0.0] * n
    # ① 깊은 서브 펀치 (76→34Hz)
    add_into(out, partial(n, 76.0, 34.0, 0.115, 0.4, glide=0.12), 1.0)
    add_into(out, partial(n, 150.0, 82.0, 0.06, 0.0), 0.62)
    # ② 강한 크런치 + 중역 임팩트
    add_into(out, noise_burst(n, 72024, 420.0, 1.2, 0.055, 1.0), 1.0)
    add_into(out, noise_burst(n, 72025, 1700.0, 1.7, 0.035, 0.72), 1.0)
    add_into(out, noise_burst(n, 72026, 5200.0, 2.4, 0.02, 0.5), 1.0)
    # ③ 금속 쇳소리 비화성 배음 클랭
    for f, tau, g, h2 in [
        (1180.0, 0.20, 0.46, 0.35), (1930.0, 0.16, 0.40, 0.3), (2740.0, 0.13, 0.34, 0.22),
        (3610.0, 0.10, 0.28, 0.15), (4880.0, 0.07, 0.22, 0.0), (6250.0, 0.05, 0.16, 0.0),
    ]:
        add_into(out, partial(n, f, f * 1.014, tau, h2), g)
    # ④ 밝은 심머 글라이드 (쨍)
    add_into(out, partial(n, 4300.0, 6800.0, 0.10, 0.0), 0.30)
    add_into(out, partial(n, 7200.0, 8200.0, 0.05, 0.0), 0.16)
    # ⑤ 잔향 테일
    add_into(out, rumble(n, 72027, 170.0, 0.17, 0.008, 0.42), 1.0)
    return normalize(fade_edges(compress(out, 1.8), 0.001, 0.08), 0.96)


def synth_boss_slam():
    """보스 대검 내려찍기 충격파 — 55→26Hz 대형 서브 + 파편 연쇄 + 저역 럼블 잔향 (1.35s)."""
    n = int(1.35 * SR)
    out = [0.0] * n
    # ① 대형 서브베이스 (55→26Hz) — 바닥이 울린다
    add_into(out, partial(n, 62.0, 26.0, 0.22, 0.45, glide=0.20), 1.0)
    add_into(out, partial(n, 110.0, 50.0, 0.11, 0.25, glide=0.12), 0.70)
    add_into(out, partial(n, 170.0, 85.0, 0.07, 0.0), 0.42)
    # ② 지면 균열 크런치 + 고역 스파크
    add_into(out, noise_burst(n, 82024, 320.0, 1.2, 0.10, 1.0), 1.0)
    add_into(out, noise_burst(n, 82025, 1200.0, 1.6, 0.06, 0.75), 1.0)
    add_into(out, noise_burst(n, 82026, 3800.0, 2.2, 0.035, 0.42), 1.0)
    # ③ 파편 연쇄 — 0.09s·0.17s·0.27s 에 작은 2차 충격
    for off_s, g, seed in [(0.09, 0.28, 82030), (0.17, 0.22, 82031), (0.27, 0.16, 82032)]:
        off = int(off_s * SR)
        add_into(out, partial(n - off, 90.0, 55.0, 0.06, 0.2), g, off)
        add_into(out, noise_burst(n - off, seed, 900.0, 1.6, 0.04, g * 1.6), 1.0, off)
    # ④ 금속 대검 공명 (긴 저음 쇳소리)
    for f, tau, g in [(88.0, 0.35, 0.20), (176.0, 0.30, 0.14), (523.0, 0.22, 0.10), (1046.0, 0.16, 0.06)]:
        add_into(out, partial(n, f, f * 0.995, tau, 0.25), g)
    # ⑤ 저역 럼블 잔향 테일
    add_into(out, rumble(n, 82027, 85.0, 0.42, 0.02, 0.55, q=0.7), 1.0)
    add_into(out, rumble(n, 82028, 220.0, 0.30, 0.03, 0.20, q=1.0), 1.0)
    return normalize(fade_edges(compress(out, 1.9), 0.002, 0.16), 0.97)


def synth_boss_swing():
    """보스 대검 휘두르기 전조 — 낮은 무게감 후륙 휙 + 날카로운 절기 (0.58s)."""
    n = int(0.58 * SR)
    out = [0.0] * n
    rng = random.Random(92024)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    # 바람 곡선: 160 → 980 → 240 Hz (무거운 대검을 위로 끌어올리는 전조)
    fc = []
    for i in range(n):
        u = (i / SR) / 0.56
        if u < 0.45:
            fc.append(160.0 + (980.0 - 160.0) * (u / 0.45) ** 1.4)
        else:
            fc.append(980.0 - (980.0 - 240.0) * ((u - 0.45) / 0.55))
    body = svf_band(noise, fc, q=1.8)
    for i in range(n):
        t = i / SR
        env = min(1.0, t / 0.08) * math.exp(-max(0.0, t - 0.26) / 0.11)
        out[i] += body[i] * 0.95 * env
    # 낮은 무게감 저역 톤
    add_into(out, partial(n, 72.0, 48.0, 0.22, 0.3, glide=0.25), 0.40)
    # 날카로운 절기 (고역 쉭)
    add_into(out, noise_burst(n, 92025, 3600.0, 3.0, 0.14, 0.38, attack=0.18), 1.0)
    add_into(out, partial(n, 820.0, 1450.0, 0.20, 0.0, glide=0.2), 0.14)
    add_into(out, rumble(n, 92026, 140.0, 0.20, 0.05, 0.30), 1.0)
    return normalize(fade_edges(compress(out, 1.5), 0.01, 0.09), 0.90)


def main():
    SOUND_DIR.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="raks_combat_snd_", dir="/workspace/mobs_build"))
    items = [
        ("combat_parry", synth_parry()), ("combat_guard", synth_guard()), ("combat_unsheathe", synth_unsheathe()),
        ("combat_step", synth_step()), ("combat_dodge", synth_dodge()),
        ("combat_hit", synth_hit()), ("combat_hit_crit", synth_hit_crit()),
        ("boss_slam", synth_boss_slam()), ("boss_swing", synth_boss_swing()),
    ]
    for name, samples in items:
        wav = tmp / f"{name}.wav"
        ogg = SOUND_DIR / f"{name}.ogg"
        write_wav(wav, samples)
        to_ogg(wav, ogg)
        print(f"{name:18s} {len(samples)/SR:5.2f}s  {ogg.stat().st_size:6d}B")


if __name__ == "__main__":
    main()
