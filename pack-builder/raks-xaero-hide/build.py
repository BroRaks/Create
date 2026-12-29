#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_xaero_hide 빌드 스크립트 (Gradle 없이 javac + jar).

  python3 pack-builder/raks-xaero-hide/build.py

동작
  1) 저장소의 pack/mods/ 에서 실제 Xaero's World Map jar 를 찾는다
     (컴파일 classpath 이자, jar 안에 jar 로 들어 있는 xaerolib 도 꺼내 쓴다).
     v1.2.0: Xaero's Minimap 복원에 맞춰 미니맵 믹신 7종을 되살렸다 (월드맵 믹신 4종 유지).
     v1.2.1 (2026-12-29): 스텁 @Mixin 수명을 실제 런타임과 같은 CLASS 로 고쳐 전 믹신이 적용되게 했다
       + 서버 트래커 onTick HEAD 에서 관전·투명 본인 틱 취소(자기 위치 송신 차단) 추가.
  2) stubs/ 의 컴파일 전용 스텁(SpongePowered Mixin 애노테이션, Minecraft/NeoForge 공식 이름 일부)을
     build/stub-classes 로 컴파일한다 — 결과 jar 에는 절대 넣지 않는다.
  3) src/ 의 모드 소스(월드맵 믹신 + 유틸 + 플러그인)를 컴파일한다.
     NeoForge 1.21.1 은 Mojang official 이름으로 동작하므로 컴파일 대상도 official 이름 그대로다.
  4) resources/ + 컴파일된 raks/** 클래스만 골라 pack/mods/raks-xaero-hide-1.2.1.jar 로 묶는다.

JDK 위치: 환경변수 JAVA_HOME · PATH 의 javac · /workspace/tmp/jdk-*/bin 순으로 찾는다.
"""
from __future__ import annotations

import glob
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]                      # <repo>/pack-builder/raks-xaero-hide -> <repo>
MODS_DIR = REPO / "pack" / "mods"
BUILD = HERE / "build"
STUB_CLASSES = BUILD / "stub-classes"
CLASSES = BUILD / "classes"
LIB_DIR = BUILD / "lib"

MOD_ID = "raks_xaero_hide"
MOD_VERSION = "1.2.1"
JAR_NAME = f"raks-xaero-hide-{MOD_VERSION}.jar"
OUT_JAR = MODS_DIR / JAR_NAME

FIXED_ZIP_TIME = (1980, 1, 1, 0, 0, 0)


def find_jdk_tool(name: str) -> str:
    candidates = []
    java_home = os.environ.get("JAVA_HOME")
    if java_home:
        candidates.append(Path(java_home) / "bin" / name)
    found = shutil.which(name)
    if found:
        candidates.append(Path(found))
    candidates += [Path(p) for p in sorted(glob.glob("/workspace/tmp/jdk-*/bin/" + name), reverse=True)]
    for c in candidates:
        if c and Path(c).is_file():
            return str(c)
    raise SystemExit(f"JDK 도구를 찾지 못했습니다: {name}")


def find_xaero_jar(pattern: str, label: str) -> Path:
    hits = sorted(glob.glob(str(MODS_DIR / pattern)))
    if not hits:
        raise SystemExit(f"pack/mods 에서 {label} jar 를 찾지 못했습니다: {pattern}")
    return Path(hits[-1])


def extract_bundled_xaerolib(xaero_jar: Path) -> Path:
    """Xaero jar 안 META-INF/jarjar/xaerolib-*.jar 를 꺼내 컴파일 classpath 로 쓴다."""
    LIB_DIR.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(xaero_jar) as z:
        nested = [n for n in z.namelist() if n.startswith("META-INF/jarjar/") and n.endswith(".jar")]
        if not nested:
            raise SystemExit(f"{xaero_jar.name} 안에 jarjar 라이브러리가 없습니다")
        out = LIB_DIR / Path(nested[0]).name
        out.write_bytes(z.read(nested[0]))
        return out


def compile_java(javac: str, sources: list[str], out_dir: Path, classpath: list[str]) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    cmd = [javac, "-encoding", "UTF-8", "-proc:none", "-nowarn",
           "--release", "21", "-d", str(out_dir), "-cp", os.pathsep.join(classpath), *sources]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stdout)
        sys.stderr.write(r.stderr)
        raise SystemExit("javac 실패")


def main() -> int:
    javac = find_jdk_tool("javac")
    worldmap_jar = find_xaero_jar("xaeroworldmap-neoforge-*.jar", "Xaero's World Map")
    minimap_jar = find_xaero_jar("xaerominimap-neoforge-*.jar", "Xaero's Minimap")
    xaerolib_jar = extract_bundled_xaerolib(worldmap_jar)

    for d in (STUB_CLASSES, CLASSES):
        if d.exists():
            shutil.rmtree(d)

    stub_sources = sorted(str(p) for p in (HERE / "stubs").rglob("*.java"))
    compile_java(javac, stub_sources, STUB_CLASSES, [])

    mod_sources = sorted(str(p) for p in (HERE / "src").rglob("*.java"))
    cp = [str(STUB_CLASSES), str(worldmap_jar), str(minimap_jar), str(xaerolib_jar)]
    compile_java(javac, mod_sources, CLASSES, cp)

    # resources 복사
    res = HERE / "resources"
    for p in res.rglob("*"):
        if p.is_file():
            dst = CLASSES / p.relative_to(res)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(p, dst)

    # jar 만들기 — raks/** 클래스 + 리소스만. 스텁(org/spongepowered, net/minecraft, com/mojang, net/neoforged) 제외.
    entries: dict[str, bytes] = {}
    manifest = "Manifest-Version: 1.0\r\nImplementation-Title: raks_xaero_hide\r\nImplementation-Version: 1.2.1\r\n\r\n"
    entries["META-INF/MANIFEST.MF"] = manifest.encode("utf-8")
    for p in sorted(CLASSES.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(CLASSES).as_posix()
        if rel.endswith(".class") and not rel.startswith("raks/"):
            continue
        entries[rel] = p.read_bytes()

    if not any(k.endswith("RaksXaeroHideMod.class") for k in entries):
        raise SystemExit("컴파일 결과에 RaksXaeroHideMod.class 가 없습니다")

    OUT_JAR.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT_JAR, "w", zipfile.ZIP_DEFLATED) as z:
        for name in sorted(entries):
            info = zipfile.ZipInfo(name, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, entries[name])

    data = OUT_JAR.read_bytes()
    print(f"built: {OUT_JAR}  ({len(data):,} bytes, {len(entries)} entries)")
    print("sha256:", hashlib.sha256(data).hexdigest())
    return 0


if __name__ == "__main__":
    sys.exit(main())
