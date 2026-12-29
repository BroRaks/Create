#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_pack.py — 모드팩 인스턴스 폴더를 GitHub Releases 에 올릴 파일들로 만듭니다.

    dist/pack.zip            클라이언트 모드팩 파일 전부 (정렬·고정 타임스탬프 → 같은 내용이면 같은 zip)
                             — 구버전 런처와 Create-Server sync_pack 호환용으로 계속 만든다
    dist/mods-pack.zip       [레이어 mods] 외부 모드 (pack/mods 중 자체 제작 모드 제외)
    dist/custom-mods-pack.zip [레이어 custom-mods] 자체 제작 모드 (mods/raks_*.jar, mods/raks-*.jar)
    dist/patch-pack.zip      [레이어 patch] 나머지 전부 (kubejs·config·resourcepacks·shaderpacks 등)
    dist/manifest.json       버전, 게임·로더 정보, 파일별 sha256/크기, 레이어(layers), 보존(preserve) 패턴, 삭제 루트
    dist/server-pack.zip     서버 전용 파일(kubejs/server_scripts)만 — 런처는 받지 않는다
    dist/server-manifest.json  서버 전용 파일 목록/해시 (Create-Server 동기화 확인용)

3단 레이어 분리 (2026-12-29): 새 런처는 manifest.json 의 layers 중 로컬과 다른 파일이
있는 레이어만 내려받는다 (예: KubeJS 스크립트만 바뀌면 patch-pack.zip 만).
manifest.json 의 files·archive(pack.zip)는 그대로 유지하므로 구버전 런처와 서버 콘솔은
아무것도 바뀌지 않는다.

서버 전용 분리 (2026-12-22 사용자 지시 "kubejs 서버용 폴더는 서버말고
런처는 다운안받게해줘"): kubejs/server_scripts/** 는 pack.zip/manifest 에서
빼고 server-pack.zip 에만 넣는다. startup_scripts/client_scripts 는
클라이언트·서버 양쪽에서 쓰므로 클라이언트 팩에 그대로 둔다.
기존 플레이어 폴더에 남은 server_scripts 는 런처가 manifest 삭제
루트(kubejs) 규칙으로 정리한다 (이전 manifest 에 있던 파일이라 삭제 대상).

게임·로더 정보는 ① CLI 인자(--minecraft/--loader/--loader-version) ② 원본 폴더의
minecraftinstance.json(CurseForge 인스턴스) 순서로 정해집니다. 둘 다 없으면 오류로 알립니다.

사용 예:
    python pack-builder/build_pack.py pack --version 1.1
    python pack-builder/build_pack.py "C:\\Users\\me\\curseforge\\minecraft\\Instances\\내서버" --version 1.2 --dry-run
    python pack-builder/build_pack.py pack --version 1.3 --minecraft 1.21.1 --loader neoforge --loader-version 21.1.80

파이썬 3.9+ 만 있으면 되고, 추가 패키지는 필요 없습니다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

# Windows 콘솔/CI 로그에서도 한글이 깨지지 않게 (cp949·cp1252 에러 방지)
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

BUILDER_VERSION = "1.1.0"
ZIP_NAME = "pack.zip"
MANIFEST_NAME = "manifest.json"
SERVER_ZIP_NAME = "server-pack.zip"
SERVER_MANIFEST_NAME = "server-manifest.json"
# 서버 전용 경로 접두사 — 클라이언트 pack.zip/manifest 에서 제외한다
SERVER_ONLY_PREFIX = "kubejs/server_scripts/"

# ── 클라이언트 3단 레이어 ──────────────────────────────────────────────
# new 런처(PackPatcher 2.1.0+)는 이 레이어 단위로만 내려받는다.
#   mods        : mods/ 아래 외부 모드 전부 (조각 jar 로 합쳐진 Cataclysm 포함)
#   custom-mods : mods/ 안의 자체 제작 모드 — 파일 이름이 raks_ / raks- 로 시작
#                 (현재 mods/raks_mobs-1.0.0.jar ← mods-src/raks_mobs,
#                        mods/raks-xaero-hide-1.2.1.jar ← pack-builder/raks-xaero-hide)
#   patch       : 나머지 전부 (kubejs/, config/, defaultconfigs/, resourcepacks/, shaderpacks/, options.txt …)
MODS_ZIP_NAME = "mods-pack.zip"
CUSTOM_MODS_ZIP_NAME = "custom-mods-pack.zip"
PATCH_ZIP_NAME = "patch-pack.zip"
LAYER_ZIP_NAMES = {
    "mods": MODS_ZIP_NAME,
    "custom-mods": CUSTOM_MODS_ZIP_NAME,
    "patch": PATCH_ZIP_NAME,
}
LAYER_ORDER = ("mods", "custom-mods", "patch")
# 자체 제작 모드 jar(파일 이름) 접두사. 새 자체 모드는 이름을 raks_ 또는 raks- 로 시작하면 된다.
CUSTOM_MOD_PREFIX_RE = re.compile(r"^raks[_-]", re.IGNORECASE)

# 런처 자가 업데이트용: 런처 소스의 AppVersion 을 manifest.json 의 launcherVersion 에 그대로 적는다.
# (release.yml 은 태그마다 PackPatcher.exe 도 다시 빌드하지만, 모드팩만 새로 올린 경우에는
#  런처 버전이 그대로다 → 런처는 launcherVersion 이 자기 버전보다 높을 때만 자기를 갱신한다)
LAUNCHER_CONFIG = Path(__file__).resolve().parent.parent / "launcher" / "PatcherConfig.cs"
APP_VERSION_RE = re.compile(r'AppVersion\s*=\s*"([^"]+)"')
FIXED_ZIP_TIME = (1980, 1, 1, 0, 0, 0)
CHUNK = 1024 * 1024

# ── 조각 jar (레포에 한 번에 올리기 큰 모드) ───────────────────────────
# L'Ender's Cataclysm 3.33 jar(73MB)는 GitHub 푸시 요청 크기 제한 때문에 Git 에
# 통째로 올릴 수 없어 세 조각으로 나눠 pack-builder/split-mods/ 에 둔다.
# pack 폴더(저장소의 pack)를 빌드할 때 jar 가 없으면 조각을 순서대로 이어 붙여
# pack.zip 과 manifest 에는 원래 jar 파일 하나(mods/L_Ender's Cataclysm 1.21.1-3.33.jar)로
# 넣는다. sha256 은 조각을 이어 붙인 원본 jar 와 같아야 한다(Modrinth 공식 파일,
# sha1 f0310277167c82fd16a5c2bab220b5c5c262f133).
SPLIT_MODS_DIR = Path(__file__).resolve().parent / "split-mods"
SPLIT_MODS = {
    "mods/L_Ender's Cataclysm 1.21.1-3.33.jar": {
        "chunks": [
            "cataclysm-3.33.jar.part1",
            "cataclysm-3.33.jar.part2",
            "cataclysm-3.33.jar.part3",
        ],
        "size": 73375667,
        "sha256": "371956d0c2e3b56729ee93b955e936875d210e372fe734cdb74326d89ef79875",
    },
}

# ── 기본값 ────────────────────────────────────────────────────────────
# 유저 컴퓨터에만 있어야 하는 것들 (배포하지 않음)
DEFAULT_EXCLUDE_DIRS = [
    "saves",
    "screenshots",
    "logs",
    "crash-reports",
    "_patcher_backup",
    "journeymap",
    "xaeroworldmap",
    "xaerowaypoints",
    "replay_recordings",
    "backups",
    ".git",
    ".idea",
    ".vscode",
    ".mixin.out",
    "__pycache__",
]

DEFAULT_EXCLUDE_FILES = [
    # options.txt 는 여기서 빼지 않는다: pack/options.txt 가 있으면
    # 처음 설치할 때만 넣어주는 기본값으로 배포한다 (아래 FIRST_RUN_DEFAULTS 참고).
    # 이미 options.txt 가 있는 유저는 패처가 건드리지 않는다.
    "optionsof.txt",
    "servers.dat",
    "servers.dat_old",
    "minecraftinstance.json",
    "usercache.json",
    "usernamecache.json",
    "launcher_profiles.json",
    "launcher_accounts.json",
    "realms_persistence.json",
    ".packmeta.json",
    ".gitkeep",
    ".DS_Store",
    "Thumbs.db",
]

DEFAULT_EXCLUDE_GLOBS = [
    "*.log",
    "hs_err_pid*",
    "crash-*.txt",
]

# 처음 설치할 때만 넣어주고, 그 뒤로는 유저 설정을 그대로 두는 파일.
# 패처(PatchPlanner)는 이 파일이 없을 때만 추가하고, 있으면 건너뛴다.
FIRST_RUN_DEFAULTS = [
    "options.txt",
    # WorldEdit CUI 거리 표시 기본 off. 신규 유저에게만 넣어주고,
    # 이미 config 가 있는 기존 유저 설정은 건드리지 않는다.
    "config/worldeditcuimulti.json",
]

# 패처가 절대 건드리지 않을 파일/폴더 (manifest 의 preserve)
# options.txt 도 여기에 남아 있다: 이미 있는 파일은 덮어쓰지 않는다.
DEFAULT_PRESERVE = [
    "options.txt",
    "optionsof.txt",
    "servers.dat",
    "servers.dat_old",
    "minecraftinstance.json",
    ".packmeta.json",
    "usercache.json",
    "usernamecache.json",
    "launcher_profiles.json",
    "launcher_accounts.json",
    "saves/**",
    "screenshots/**",
    "logs/**",
    "crash-reports/**",
    "journeymap/**",
    "XaeroWorldMap/**",
    "XaeroWaypoints/**",
    "replay_recordings/**",
    "_patcher_backup/**",
    "config/*-client.toml",
    # PlasmoVoice 개인 설정(마이크 장치·볼륨·음성 감지/눌러서 말하기·단축키).
    # 유저마다 다른 파일이라 팩에 넣어도 덮어쓰면 안 된다(없을 때만 기본값으로 넣는다).
    # (근거리 음성채팅을 음성 감지로 바꾸는 일은 kubejs/client_scripts/VoiceActivation_Client_v2.js 가 한다)
    "config/plasmovoice/**",
    # WorldEdit CUI 개인 설정(거리 표시·색상·청크 모드 등).
    # 신규 유저는 pack 기본값(거리 표시 off)으로 시작하고, 이후 변경은 보존한다.
    "config/worldeditcuimulti.json",
]

# 보존 예외 — 위 보존 패턴에 걸려도 새 버전 파일로 덮어쓴다(기존 유저에게도 바뀐 설정이 적용돼야 할 때).
#   · config/healthbars-client.toml — 머리 위 체력바 C안(하트 숨김 · 12칸 눈금 제거 · 얇은 캡슐 바).
PRESERVE_EXCEPTIONS = [
    "config/healthbars-client.toml",
]

# 이전 버전에서 사라진 파일을 지울 때 허용하는 최상위 폴더
DEFAULT_DELETE_ROOTS = ["mods", "config", "kubejs", "resourcepacks", "shaderpacks"]


# ── 패턴 매칭 (*, **, ? 지원) ─────────────────────────────────────────
def glob_to_regex(pattern: str) -> re.Pattern:
    pattern = pattern.replace("\\", "/").strip()
    while pattern.startswith("./"):
        pattern = pattern[2:]
    if pattern.endswith("/"):
        pattern += "**"

    out = ["^"]
    i = 0
    while i < len(pattern):
        c = pattern[i]
        if c == "*":
            if i + 1 < len(pattern) and pattern[i + 1] == "*":
                i += 2
                if i < len(pattern) and pattern[i] == "/":
                    i += 1
                    out.append("(?:.*/)?")
                else:
                    out.append(".*")
                continue
            out.append("[^/]*")
        elif c == "?":
            out.append("[^/]")
        else:
            out.append(re.escape(c))
        i += 1
    out.append("$")
    return re.compile("".join(out), re.IGNORECASE)


class PatternSet:
    def __init__(self, patterns: Iterable[str]):
        self.raw = [p.strip() for p in patterns if p and p.strip() and not p.strip().startswith("#")]
        self.compiled = [(p, glob_to_regex(p)) for p in self.raw]

    def match(self, rel_path: str) -> str | None:
        for raw, regex in self.compiled:
            if regex.match(rel_path):
                return raw
        return None


def apply_preserve_exceptions(preserve: list[str], files: list[str]) -> list[str]:
    """PRESERVE_EXCEPTIONS 파일은 보존에서 빼되, 같은 글롭에 걸린 다른 파일은 그대로 보존한다.

    런처 GlobMatcher 에는 부정 패턴(!)이 없으므로, 예외가 걸린 글롭은 팩의 실제 파일 목록으로
    펼쳐 예외만 빼고 나머지를 이름 그대로 보존 패턴으로 남긴다.
    """
    out: list[str] = []
    for pattern in preserve:
        regex = glob_to_regex(pattern)
        hits = [rel for rel in files if regex.match(rel)]
        if not any(rel in PRESERVE_EXCEPTIONS for rel in hits):
            if pattern not in out:
                out.append(pattern)
            continue
        for rel in hits:
            if rel not in PRESERVE_EXCEPTIONS and rel not in out:
                out.append(rel)
    return out


# ── 파일 수집 ────────────────────────────────────────────────────────
def load_packignore(path: Path) -> list[str]:
    if not path.is_file():
        return []
    lines = []
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        lines.append(line)
    return lines


def collect_files(
    source: Path,
    exclude_dirs: set[str],
    exclude_patterns: PatternSet,
) -> tuple[list[str], list[tuple[str, str]]]:
    """(포함할 상대경로 목록, 제외된 항목 [(경로, 이유)])"""
    included: list[str] = []
    skipped: list[tuple[str, str]] = []

    for root, dirs, files in os.walk(source):
        rel_root = os.path.relpath(root, source)
        rel_root = "" if rel_root == "." else rel_root.replace(os.sep, "/")

        keep_dirs = []
        for d in sorted(dirs):
            rel = f"{rel_root}/{d}" if rel_root else d
            if d.lower() in exclude_dirs:
                skipped.append((rel + "/", "유저 데이터 폴더"))
                continue
            if exclude_patterns.match(rel):
                skipped.append((rel + "/", "제외 패턴"))
                continue
            keep_dirs.append(d)
        dirs[:] = keep_dirs

        for f in sorted(files):
            rel = f"{rel_root}/{f}" if rel_root else f
            reason = exclude_patterns.match(rel)
            if reason:
                skipped.append((rel, reason))
                continue
            included.append(rel)

    included.sort()
    return included, skipped


def classify_layer(rel: str) -> str:
    """클라이언트 파일 하나를 3단 레이어 id 로 분류한다."""
    if rel.startswith("mods/"):
        base = rel[len("mods/"):]
        if "/" not in base and CUSTOM_MOD_PREFIX_RE.match(base):
            return "custom-mods"
        return "mods"
    return "patch"


def group_layers(files: list[str]) -> dict[str, list[str]]:
    """파일 목록을 레이어 id → 경로 목록으로 나눈다 (모든 파일은 정확히 한 레이어에 속한다)."""
    layers: dict[str, list[str]] = {layer_id: [] for layer_id in LAYER_ORDER}
    for rel in files:
        layers[classify_layer(rel)].append(rel)
    return layers


def sha256_file(path: Path) -> str:
    """파일의 sha256 (16진수 문자열)."""
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(CHUNK), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sha256_chunks(paths: list[Path]) -> str:
    """조각 파일들을 이어 붙인 내용의 sha256."""
    digest = hashlib.sha256()
    for path in paths:
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(CHUNK), b""):
                digest.update(chunk)
    return digest.hexdigest()


def split_virtual_files(source: Path, present: list[str]) -> dict[str, dict]:
    """저장소의 pack 폴더를 빌드할 때 빠진 조각 jar 를 채울 목록을 돌려준다.

    다른 인스턴스 폴더를 빌드할 때는 건드리지 않는다(그 폴더에는 jar 가 있어야 한다).
    jar 파일이 이미 있으면 그 파일을 그대로 쓰고, 없을 때만 조각을 이어 붙인다.
    """
    repo_pack = (Path(__file__).resolve().parent.parent / "pack").resolve()
    if source.resolve() != repo_pack:
        return {}
    present_set = set(present)
    virtual: dict[str, dict] = {}
    for rel, meta in SPLIT_MODS.items():
        if rel in present_set:
            continue
        chunks = [SPLIT_MODS_DIR / name for name in meta["chunks"]]
        if not all(p.is_file() for p in chunks):
            print(f"[경고] 조각 jar 가 없어 {rel} 을(를) 넣지 못합니다 ({SPLIT_MODS_DIR})", file=sys.stderr)
            continue
        size = sum(p.stat().st_size for p in chunks)
        digest = sha256_chunks(chunks)
        if size != meta["size"] or digest != meta["sha256"]:
            print(f"[오류] 조각 jar 가 원본과 다릅니다: {rel} "
                  f"(size {size} != {meta['size']} 또는 sha256 불일치)", file=sys.stderr)
            raise SystemExit(5)
        virtual[rel] = {"chunks": chunks, "size": size, "sha256": digest}
    return virtual


def read_launcher_version() -> str:
    """launcher/PatcherConfig.cs 의 AppVersion 을 읽는다 (없으면 빈 문자열).

    manifest.json 의 launcherVersion 으로 들어가고, 런처는 이 값이 자기
    PatcherConfig.AppVersion 보다 높을 때만 스스로를 새 exe 로 갈아 끼운다.
    """
    try:
        text = LAUNCHER_CONFIG.read_text(encoding="utf-8")
    except OSError:
        return ""
    match = APP_VERSION_RE.search(text)
    return match.group(1).strip() if match else ""


# ── zip 만들기 (재현 가능) ────────────────────────────────────────────
def write_reproducible_zip(
    source: Path,
    rel_paths: list[str],
    zip_path: Path,
    virtual: dict[str, dict] | None = None,
) -> None:
    tmp_path = zip_path.with_suffix(zip_path.suffix + ".tmp")
    if tmp_path.exists():
        tmp_path.unlink()

    with zipfile.ZipFile(tmp_path, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for rel in rel_paths:
            info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            info.create_system = 0
            if virtual and rel in virtual:
                # 조각 jar: 조각을 순서대로 이어 붙여 파일 하나로 넣는다
                with zf.open(info, "w") as fout:
                    for part in virtual[rel]["chunks"]:
                        with part.open("rb") as fin:
                            for chunk in iter(lambda: fin.read(CHUNK), b""):
                                fout.write(chunk)
            else:
                src = source / rel
                with src.open("rb") as fin, zf.open(info, "w") as fout:
                    for chunk in iter(lambda: fin.read(CHUNK), b""):
                        fout.write(chunk)

    if zip_path.exists():
        zip_path.unlink()
    tmp_path.replace(zip_path)


def verify_zip(zip_path: Path, expected: dict[str, tuple[str, int]]) -> list[str]:
    """zip 을 다시 읽어 파일별 sha256/크기를 확인. 문제 목록을 돌려준다."""
    problems: list[str] = []
    seen: set[str] = set()

    with zipfile.ZipFile(zip_path) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            name = info.filename.replace("\\", "/").lstrip("/")
            seen.add(name)
            if name not in expected:
                problems.append(f"manifest 에 없는 파일이 zip 에 있음: {name}")
                continue

            digest = hashlib.sha256()
            size = 0
            with zf.open(info, "r") as f:
                for chunk in iter(lambda: f.read(CHUNK), b""):
                    digest.update(chunk)
                    size += len(chunk)

            want_hash, want_size = expected[name]
            if size != want_size:
                problems.append(f"크기 불일치: {name} ({size} != {want_size})")
            if digest.hexdigest() != want_hash:
                problems.append(f"sha256 불일치: {name}")

    for name in expected:
        if name not in seen:
            problems.append(f"zip 에 빠진 파일: {name}")

    return problems


# ── 인자 ────────────────────────────────────────────────────────────
def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="모드팩 폴더를 dist/pack.zip + dist/manifest.json 으로 만듭니다.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("source", help="모드팩 인스턴스 폴더 (예: pack 또는 ...\\Instances\\내서버)")
    parser.add_argument("--version", required=True, help="버전 태그 (예: 1.1)")
    parser.add_argument("--out", default="dist", help="결과를 넣을 폴더 (기본: dist)")
    parser.add_argument("--name", default=None, help="manifest 에 적을 모드팩 표시 이름 (선택)")
    parser.add_argument("--preserve", default="", help="추가로 보존할 패턴, 쉼표 구분 (예: \"config/jei/**,shaderpacks/**\")")
    parser.add_argument("--preserve-only", default="", help="기본 보존 목록을 쓰지 않고 이 패턴들만 보존 (쉼표 구분)")
    parser.add_argument("--delete-roots", default="", help="추가로 정리 허용할 최상위 폴더, 쉼표 구분")
    parser.add_argument("--minecraft", default=None, help="마인크래프트 버전 (예: 1.21.1). 없으면 minecraftinstance.json 에서 읽음")
    parser.add_argument("--loader", default=None, help="모드 로더 종류: neoforge / forge / fabric / vanilla")
    parser.add_argument("--loader-version", default=None, help="모드 로더 버전 (예: 21.1.80)")
    parser.add_argument("--ignore-file", default=None, help=".packignore 경로 (기본: <source>/.packignore)")
    parser.add_argument("--include-user-data", action="store_true", help="saves/logs 같은 유저 데이터까지 전부 포함 (테스트용, 위험)")
    parser.add_argument("--dry-run", action="store_true", help="zip/manifest 를 만들지 않고 목록만 확인")
    parser.add_argument("--no-verify", action="store_true", help="만든 zip 을 다시 읽어 검증하지 않음")
    parser.add_argument("--allow-empty", action="store_true", help="넣을 파일이 없어도 빈 배포물을 만듦 (파이프라인 점검용)")
    return parser.parse_args(argv)


def split_csv(text: str) -> list[str]:
    return [part.strip() for part in text.split(",") if part.strip()]


# ── 게임·로더 정보 (minecraftinstance.json / CLI 인자) ─────────────────
LOADER_ALIASES = {
    "": "vanilla",
    "none": "vanilla",
    "vanilla": "vanilla",
    "neo": "neoforge",
    "neoforge": "neoforge",
    "forge": "forge",
    "fabric": "fabric",
    "fabric-loader": "fabric",
    "quilt": "quilt",
}


def normalize_loader(value: str | None) -> str:
    text = (value or "").strip().lower()
    if text in LOADER_ALIASES:
        return LOADER_ALIASES[text]
    if "neoforge" in text or "neo-forge" in text:
        return "neoforge"
    if "fabric" in text:
        return "fabric"
    if "quilt" in text:
        return "quilt"
    if "forge" in text:
        return "forge"
    return text


def _text(value) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, (int, float)):
        return str(value)
    return ""


def _get(obj, *names) -> str:
    if not isinstance(obj, dict):
        return ""
    for name in names:
        if name in obj:
            text = _text(obj[name])
            if text:
                return text
    return ""


def read_instance_info(source: Path) -> dict:
    """원본 폴더의 minecraftinstance.json(CurseForge 인스턴스)에서 게임·로더 정보를 읽는다."""
    path = source / "minecraftinstance.json"
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8", errors="replace"))
    except Exception as exc:  # noqa: BLE001 - 어떤 오류든 "못 읽었다"로 처리
        print(f"· 경고: minecraftinstance.json 을 읽지 못했습니다 ({exc})")
        return {}
    if not isinstance(data, dict):
        return {}

    minecraft = _get(data, "gameVersion", "mcVersion") or _get(data.get("installedModpack"), "gameVersion")
    base = data.get("baseModLoader")
    name = _get(base, "name")
    forge_version = _get(base, "forgeVersion")
    version = _get(base, "version")
    maven = _get(base, "mavenVersion")

    loader_type = ""
    if name:
        loader_type = normalize_loader(name.split("-")[0])
    if not loader_type and maven:
        loader_type = normalize_loader(maven.split(":")[1] if maven.count(":") >= 2 else maven)
    if not loader_type:
        loader_type = "vanilla"

    loader_version = ""
    if loader_type != "vanilla":
        if version:
            loader_version = version
        elif forge_version:
            loader_version = forge_version
        elif maven:
            loader_version = maven.split(":")[-1]
        elif name:
            removed = name
            for prefix in ("neoforge-", "neo-forge-", "fabric-loader-", "fabric-", "quilt-", "forge-"):
                if removed.lower().startswith(prefix):
                    removed = removed[len(prefix):]
                    break
            loader_version = removed

    return {
        "minecraft": minecraft,
        "loaderType": loader_type,
        "loaderVersion": loader_version,
        "source": "minecraftinstance.json",
    }


def resolve_game_info(source: Path, args: argparse.Namespace) -> dict:
    """CLI 인자 → minecraftinstance.json 순서로 게임·로더 정보를 정한다."""
    detected = read_instance_info(source)

    minecraft = (args.minecraft or "").strip() or detected.get("minecraft", "")

    cli_loader = (args.loader or "").strip()
    if cli_loader:
        loader_type = normalize_loader(cli_loader)
    else:
        loader_type = detected.get("loaderType", "") or "vanilla"

    loader_version = (args.loader_version or "").strip()
    if not loader_version and loader_type == detected.get("loaderType"):
        loader_version = detected.get("loaderVersion", "")

    problems: list[str] = []
    if not minecraft:
        problems.append("· 마인크래프트 버전을 찾지 못했습니다.")
    if loader_type != "vanilla" and not loader_version:
        problems.append(f"· {loader_type} 버전을 찾지 못했습니다.")

    if problems:
        print("", file=sys.stderr)
        print("[오류] 게임 버전 정보가 없습니다.", file=sys.stderr)
        for line in problems:
            print("   " + line, file=sys.stderr)
        print("", file=sys.stderr)
        print("   원본 폴더에 minecraftinstance.json(CurseForge 인스턴스)이 있으면 자동으로 읽습니다.", file=sys.stderr)
        print("   아니면 아래처럼 직접 지정해 주세요:", file=sys.stderr)
        print("     --minecraft 1.21.1 --loader neoforge --loader-version 21.1.80", file=sys.stderr)
        print("   (모드 로더가 없는 바닐라 팩이면 --loader vanilla)", file=sys.stderr)
        raise SystemExit(2)

    return {
        "minecraft": minecraft,
        "loader_type": loader_type,
        "loader_version": "" if loader_type == "vanilla" else loader_version,
    }


def human_size(size: int) -> str:
    value = float(size)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{value:.1f} {unit}" if unit != "B" else f"{int(value)} B"
        value /= 1024
    return f"{value:.1f} GB"


def main(argv: list[str]) -> int:
    args = parse_args(argv)

    source = Path(args.source).expanduser().resolve()
    if not source.is_dir():
        print(f"[오류] 폴더가 없습니다: {source}", file=sys.stderr)
        return 2

    version = args.version.strip()
    if not re.match(r"^[0-9A-Za-z][0-9A-Za-z._\-+]{0,63}$", version):
        print(f"[오류] 버전(태그) 이름을 쓸 수 없습니다: {version}", file=sys.stderr)
        return 2

    out_dir = Path(args.out).resolve()

    exclude_dirs = set() if args.include_user_data else {d.lower() for d in DEFAULT_EXCLUDE_DIRS}
    ignore_patterns = load_packignore(Path(args.ignore_file) if args.ignore_file else source / ".packignore")

    exclude_list = []
    if not args.include_user_data:
        exclude_list += DEFAULT_EXCLUDE_FILES
        exclude_list += DEFAULT_EXCLUDE_GLOBS
    exclude_list += ignore_patterns
    exclude_patterns = PatternSet(exclude_list)

    print(f"· 원본: {source}")
    print(f"· 버전: {version}")

    game_info = resolve_game_info(source, args)
    if game_info["loader_type"] == "vanilla":
        print(f"· 게임: 마인크래프트 {game_info['minecraft']} (모드 로더 없음)")
    else:
        print(f"· 게임: 마인크래프트 {game_info['minecraft']} / "
              f"{game_info['loader_type']} {game_info['loader_version']}")

    files, skipped = collect_files(source, exclude_dirs, exclude_patterns)
    virtual = split_virtual_files(source, files)
    if virtual:
        files.extend(virtual.keys())
        files.sort()
        print("· 조각 jar 에서 합쳐 넣을 파일: " + ", ".join(sorted(virtual)))
    # 서버 전용 파일 분리 — 클라이언트 팩에는 넣지 않는다
    server_files = [rel for rel in files if rel.startswith(SERVER_ONLY_PREFIX)]
    files = [rel for rel in files if not rel.startswith(SERVER_ONLY_PREFIX)]
    if server_files:
        print(f"· 서버 전용 분리: {SERVER_ONLY_PREFIX} {len(server_files)}개 → {SERVER_ZIP_NAME} (런처 다운로드 제외)")

    if not files:
        if args.allow_empty:
            print("· 경고: 넣을 파일이 없어 빈 배포물을 만듭니다 (--allow-empty).", file=sys.stderr)
        else:
            print("[오류] 넣을 파일이 하나도 없습니다. pack/ 폴더(또는 인스턴스 폴더) 경로를 확인해 주세요.", file=sys.stderr)
            return 3

    if skipped:
        print(f"· 제외된 항목 {len(skipped)}개 (예: " + ", ".join(p for p, _ in skipped[:5]) + (")" if len(skipped) <= 5 else ", …)"))

    preserve = split_csv(args.preserve_only) if args.preserve_only else list(DEFAULT_PRESERVE) + split_csv(args.preserve)
    preserve = apply_preserve_exceptions(preserve, files)
    preserve_set = PatternSet(preserve)
    # 처음 설치 기본값(options.txt)은 보존 패턴에 걸려도 경고에서 뺀다:
    # 없을 때만 넣어주고, 있으면 건드리지 않는 게 의도된 동작이다.
    first_run_set = PatternSet(FIRST_RUN_DEFAULTS)
    kept_out = [rel for rel in files if preserve_set.match(rel) and not first_run_set.match(rel)]
    if kept_out:
        print(f"· 경고: 아래 {len(kept_out)}개 파일은 패처가 건드리지 않는 '보존' 패턴에 걸립니다.")
        for rel in kept_out[:5]:
            print(f"    {rel}")
        if len(kept_out) > 5:
            print(f"    … 외 {len(kept_out) - 5}개")
        print("    → 이 파일들도 배포하려면 --preserve-only 로 보존 목록을 직접 정하거나, pack 에서 빼세요.")

    # 3단 레이어 분류 — 모든 클라이언트 파일은 정확히 한 레이어에 속한다
    layers = group_layers(files)

    def file_size(rel: str) -> int:
        return virtual[rel]["size"] if rel in virtual else (source / rel).stat().st_size

    if args.dry_run:
        total = 0
        print("\n[미리보기] 포함될 파일:")
        for rel in files:
            size = file_size(rel)
            total += size
            print(f"   {rel}  ({human_size(size)})")
        print(f"\n   총 {len(files)}개 · {human_size(total)}")
        print("\n[미리보기] 3단 레이어:")
        for layer_id in LAYER_ORDER:
            rels = layers[layer_id]
            ltotal = sum(file_size(r) for r in rels)
            print(f"   {layer_id:<12} {LAYER_ZIP_NAMES[layer_id]:<22} {len(rels)}개 · {human_size(ltotal)}")
            for rel in rels[:5]:
                print(f"      {rel}")
            if len(rels) > 5:
                print(f"      … 외 {len(rels) - 5}개")
        if server_files:
            print(f"\n[미리보기] 서버 전용 ({SERVER_ZIP_NAME}): {len(server_files)}개")
            for rel in server_files:
                print(f"   {rel}")
        print("\n(dry-run 이라 zip/manifest 를 만들지 않았습니다.)")
        return 0

    # ── 해시 계산 + zip 만들기 ──────────────────────────────────────
    started = time.time()
    entries: list[dict] = []
    expected: dict[str, tuple[str, int]] = {}

    for rel in files:
        if rel in virtual:
            size = virtual[rel]["size"]
            digest = virtual[rel]["sha256"]
        else:
            path = source / rel
            size = path.stat().st_size
            digest = sha256_file(path)
        entries.append({"path": rel, "sha256": digest, "size": size})
        expected[rel] = (digest, size)

    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / ZIP_NAME
    manifest_path = out_dir / MANIFEST_NAME

    write_reproducible_zip(source, files, zip_path, virtual)

    zip_size = zip_path.stat().st_size
    zip_hash = sha256_file(zip_path)

    if not args.no_verify:
        problems = verify_zip(zip_path, expected)
        if problems:
            print("[오류] 만든 zip 이 manifest 와 맞지 않습니다:", file=sys.stderr)
            for problem in problems[:20]:
                print("   - " + problem, file=sys.stderr)
            return 4
        print("· zip 검증 통과 (파일별 sha256/크기 일치)")

    # ── 3단 레이어 zip (mods / custom-mods / patch) ────────────────
    # 새 런처는 이 레이어들 중 바뀐 파일이 있는 것만 내려받는다.
    # pack.zip(전체)은 구버전 런처·서버 콘솔 호환용으로 위에서 그대로 만든다.
    layer_meta: list[dict] = []
    for layer_id in LAYER_ORDER:
        rels = layers[layer_id]
        layer_zip_name = LAYER_ZIP_NAMES[layer_id]
        layer_zip_path = out_dir / layer_zip_name
        write_reproducible_zip(source, rels, layer_zip_path, virtual)
        layer_zip_size = layer_zip_path.stat().st_size
        layer_zip_hash = sha256_file(layer_zip_path)
        if not args.no_verify:
            problems = verify_zip(layer_zip_path, {r: expected[r] for r in rels})
            if problems:
                print(f"[오류] 만든 {layer_zip_name} 이 manifest 와 맞지 않습니다:", file=sys.stderr)
                for problem in problems[:20]:
                    print("   - " + problem, file=sys.stderr)
                return 4
            print(f"· {layer_zip_name} 검증 통과 ({len(rels)}개 파일)")
        layer_meta.append({
            "id": layer_id,
            "name": layer_zip_name,
            "size": layer_zip_size,
            "sha256": layer_zip_hash,
            "fileCount": len(rels),
            "files": rels,
        })

    # ── preserve / deleteRoots ─────────────────────────────────────
    delete_roots = list(DEFAULT_DELETE_ROOTS) + split_csv(args.delete_roots)
    top_dirs = sorted({rel.split("/")[0] for rel in files if "/" in rel})
    for top in top_dirs:
        if top.lower() in {d.lower() for d in DEFAULT_EXCLUDE_DIRS}:
            continue
        if top not in delete_roots:
            delete_roots.append(top)

    manifest = {
        "version": version,
        "launcherVersion": read_launcher_version(),
        "displayName": args.name or "",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "minecraft": game_info["minecraft"],
        "loader": {"type": game_info["loader_type"], "version": game_info["loader_version"]},
        "builder": {"name": "pack-builder", "version": BUILDER_VERSION},
        "archive": {"name": ZIP_NAME, "size": zip_size, "sha256": zip_hash},
        "layers": layer_meta,
        "files": entries,
        "preserve": preserve,
        "deleteRoots": delete_roots,
    }

    manifest_text = json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=False)
    manifest_path.write_text(manifest_text + "\n", encoding="utf-8")

    # ── 서버 전용 팩 (server-pack.zip + server-manifest.json) ──────
    server_entries: list[dict] = []
    server_expected: dict[str, tuple[str, int]] = {}
    for rel in server_files:
        path = source / rel
        size = path.stat().st_size
        digest = sha256_file(path)
        server_entries.append({"path": rel, "sha256": digest, "size": size})
        server_expected[rel] = (digest, size)
    server_zip_path = out_dir / SERVER_ZIP_NAME
    write_reproducible_zip(source, server_files, server_zip_path)
    server_zip_size = server_zip_path.stat().st_size
    server_zip_hash = sha256_file(server_zip_path)
    if not args.no_verify:
        problems = verify_zip(server_zip_path, server_expected)
        if problems:
            print("[오류] 만든 server-pack.zip 이 server-manifest 와 맞지 않습니다:", file=sys.stderr)
            for problem in problems[:20]:
                print("   - " + problem, file=sys.stderr)
            return 4
        print("· server-pack.zip 검증 통과 (파일별 sha256/크기 일치)")
    server_manifest = {
        "version": version,
        "generatedAt": manifest["generatedAt"],
        "archive": {"name": SERVER_ZIP_NAME, "size": server_zip_size, "sha256": server_zip_hash},
        "files": server_entries,
    }
    (out_dir / SERVER_MANIFEST_NAME).write_text(
        json.dumps(server_manifest, ensure_ascii=False, indent=2, sort_keys=False) + "\n",
        encoding="utf-8")

    # ── 결과 요약 ──────────────────────────────────────────────────
    total_size = sum(e["size"] for e in entries)
    print("")
    print("─" * 58)
    print(f"완료: {version}")
    print(f"  게임        : 마인크래프트 {game_info['minecraft']}"
          + ("" if game_info["loader_type"] == "vanilla"
             else f" / {game_info['loader_type']} {game_info['loader_version']}"))
    print(f"  file        : {len(entries)}개 · 원본 {human_size(total_size)}")
    print(f"  pack.zip    : {human_size(zip_size)}  ({zip_path})")
    for layer in layer_meta:
        print(f"  {layer['name']:<22}: {layer['fileCount']}개 · {human_size(layer['size'])}  ({out_dir / layer['name']})")
    print(f"  manifest    : {manifest_path}")
    print(f"  server-pack : {len(server_entries)}개 · {human_size(server_zip_size)}  ({server_zip_path})")
    print(f"  zip sha256  : {zip_hash}")
    print(f"  preserve    : {len(preserve)}개 패턴")
    print(f"  deleteRoots : {', '.join(delete_roots)}")
    print(f"  걸린 시간   : {time.time() - started:.1f}초")
    print("─" * 58)

    if zip_size > 2 * 1024**3:
        print("[경고] pack.zip 이 2GB 를 넘습니다. GitHub Releases 는 파일 하나당 2GB 까지만 올라갑니다.", file=sys.stderr)

    big = sorted(entries, key=lambda e: e["size"], reverse=True)[:3]
    if big and big[0]["size"] > 100 * 1024**2:
        print("[참고] 큰 파일: " + ", ".join(f"{e['path']} ({human_size(e['size'])})" for e in big))

    print("\n다음 단계:")
    print("   git add -A && git commit -m \"pack update\"")
    print(f"   git tag {version} && git push origin {version}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
