#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 1.0.0 빌드 스크립트 (JDK 21 javac + jar).

  python3 mods-src/raks_mobs/build.py            # 컴파일 + pack/mods/raks_mobs-1.0.0.jar 생성
  python3 mods-src/raks_mobs/build.py --no-copy  # jar 만 mods-src/raks_mobs/build/ 에 생성

전제 (NeoForge 1.21.1 ModDevGradle 이 만든 공식 이름(모장 이름) 아티팩트를 그대로 사용):
  · MC 공식 이름 jar — MC_OFFICIAL_JAR 환경변수 또는
    ~/.gradle/caches/neoformruntime/intermediate_results/rename_*_output.jar (아래 GRADLE_USER_HOME 탐색)
  · NeoForge 21.1.268 universal jar — NEOFORGE_JAR 환경변수 또는 /workspace/tmp/nf/neoforge-universal.jar
  · GeckoLib 4.9.6 — ../../pack/mods/geckolib-neoforge-1.21.1-4.9.6.jar (모드팩에 이미 포함)
  · BOMD 1.3.3 · CerbonsAPI 1.3.0 — ../../pack/mods/ 의 BOMD-NeoForge-1.21-1.3.3.jar · CerbonsAPI-NeoForge-1.21-1.3.0.jar
    (공허의 꽃 믹신 VoidBlossomBladeActionMixin · VoidBlossomPetalBladeRendererMixin 이 BOMD 타입을 직접 참조 — 2026-12-30)
  · FML / bus / 라이브러리 jar — Gradle 캐시(modules-2) 전체를 classpath 로 사용
  · JDK 21 javac — JAVA_HOME · PATH · /workspace/mobs_build/jdk21 · /workspace/tmp/jdk-* 순으로 탐색

※ 사전 준비(컴퓨터에서 한 번): ModDevGradle 프로젝트에서 createMinecraftArtifacts 를 실행해 공식 이름 MC jar 를 만든다.
  (이 저장소의 jar 는 Gradle 없이도 재현 가능하며, 어떤 가짜/스텁 클래스도 넣지 않는다 — 진짜 컴파일 결과만 담는다.)
"""
from __future__ import annotations

import glob
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
MODS_DIR = REPO / "pack" / "mods"
BUILD = HERE / "build"
CLASSES = BUILD / "classes"
MOD_ID = "raks_mobs"
MOD_VERSION = "1.0.0"
JAR_NAME = f"{MOD_ID}-{MOD_VERSION}.jar"
FIXED_ZIP_TIME = (1980, 1, 1, 0, 0, 0)


def find_jdk_tool(name: str) -> str:
    c = []
    if os.environ.get("JAVA_HOME"):
        c.append(Path(os.environ["JAVA_HOME"]) / "bin" / name)
    w = shutil.which(name)
    if w:
        c.append(Path(w))
    c += [Path(p) for p in sorted(glob.glob("/workspace/mobs_build/jdk*/bin/" + name), reverse=True)]
    c += [Path(p) for p in sorted(glob.glob("/workspace/tmp/jdk-*/bin/" + name), reverse=True)]
    for p in c:
        if p and p.is_file():
            return str(p)
    raise SystemExit(f"JDK 도구를 찾지 못했습니다: {name}")


def find_mc_jar() -> Path:
    env = os.environ.get("MC_OFFICIAL_JAR")
    if env and os.path.isfile(env):
        return Path(env)
    roots = [os.environ.get("GRADLE_USER_HOME"), "/workspace/mobs_build/gradlehome",
             os.path.expanduser("~/.gradle")]
    for r in roots:
        if not r:
            continue
        hits = sorted(glob.glob(os.path.join(r, "caches/neoformruntime/intermediate_results/rename_*_output.jar")))
        if hits:
            return Path(hits[-1])
    raise SystemExit("MC 공식 이름 jar 를 찾지 못했습니다. MC_OFFICIAL_JAR 환경변수로 지정하세요.")


def find_neoforge_jar() -> Path:
    env = os.environ.get("NEOFORGE_JAR")
    if env and os.path.isfile(env):
        return Path(env)
    for p in ("/workspace/tmp/nf/neoforge-universal.jar", "/workspace/tmp/neoforge.jar"):
        if os.path.isfile(p):
            return Path(p)
    for r in (os.environ.get("GRADLE_USER_HOME"), "/workspace/mobs_build/gradlehome",
              os.path.expanduser("~/.gradle")):
        if not r:
            continue
        hits = sorted(glob.glob(os.path.join(r, "caches/modules-2/files-2.1/net.neoforged/neoforge/*/*/neoforge-*-universal.jar")))
        if hits:
            return Path(hits[-1])
    raise SystemExit("NeoForge universal jar 를 찾지 못했습니다. NEOFORGE_JAR 환경변수로 지정하세요.")


def collect_classpath() -> str:
    mc = find_mc_jar()
    nf = find_neoforge_jar()
    gecko = MODS_DIR / "geckolib-neoforge-1.21.1-4.9.6.jar"
    if not gecko.is_file():
        raise SystemExit(f"GeckoLib jar 없음: {gecko}")
    jars = {str(mc), str(nf), str(gecko)}
    # BOMD · CerbonsAPI — 공허의 꽃 믹신(BladeAction · PetalBladeRenderer) 타입 참조용 (팩에 이미 포함)
    # Mowzie's Mobs — 강철 기사 WroughtnautFxHook · WroughtnautFxHookMixin 타입 참조용 (EntityWroughtnaut · LLibrary Animation)
    # Epic Fight — EpicFightAttackNoMoveMixin 핸들러 파라미터 타입(LivingEntityPatch · AssetAccessor) 참조용 (2027-01-02)
    for extra in ("BOMD-NeoForge-1.21-1.3.3.jar", "CerbonsAPI-NeoForge-1.21-1.3.0.jar",
                  "mowziesmobs-1.21.1-1.8.2.jar", "epic-fight-21.18.0-mc1.21.1-neoforge.jar"):
        ep = MODS_DIR / extra
        if ep.is_file():
            jars.add(str(ep))
    for r in (os.environ.get("GRADLE_USER_HOME"), "/workspace/mobs_build/gradlehome",
              os.path.expanduser("~/.gradle")):
        if not r:
            continue
        base = os.path.join(r, "caches/modules-2/files-2.1")
        if os.path.isdir(base):
            for dp, dn, fn in os.walk(base):
                for f in fn:
                    if f.endswith(".jar") and not f.endswith("-sources.jar") and not f.endswith("-javadoc.jar"):
                        jars.add(os.path.join(dp, f))
            break
    return ":".join(sorted(jars))


def main() -> int:
    no_copy = "--no-copy" in sys.argv
    javac = find_jdk_tool("javac")
    cp = collect_classpath()
    src = sorted(str(p) for p in (HERE / "src/main/java").rglob("*.java"))
    if not src:
        raise SystemExit("자바 소스가 없습니다.")

    if CLASSES.exists():
        shutil.rmtree(CLASSES)
    CLASSES.mkdir(parents=True)
    r = subprocess.run([javac, "-proc:none", "-encoding", "UTF-8", "-parameters",
                        "-cp", cp, "-d", str(CLASSES)] + src, capture_output=True, text=True)
    sys.stderr.write(r.stderr)
    if r.returncode != 0:
        raise SystemExit(f"javac 실패 (exit {r.returncode})")

    # jar 내용 = 컴파일 클래스 + 리소스
    jar_path = BUILD / JAR_NAME
    if jar_path.exists():
        jar_path.unlink()
    resources = HERE / "src/main/resources"
    files = []
    for dp, dn, fn in os.walk(CLASSES):
        for f in fn:
            p = Path(dp) / f
            files.append((p, p.relative_to(CLASSES).as_posix()))
    for dp, dn, fn in os.walk(resources):
        for f in fn:
            p = Path(dp) / f
            files.append((p, p.relative_to(resources).as_posix()))
    files.sort(key=lambda t: t[1])
    with zipfile.ZipFile(jar_path, "w", zipfile.ZIP_DEFLATED) as z:
        for p, arc in files:
            zi = zipfile.ZipInfo(arc, FIXED_ZIP_TIME)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, p.read_bytes())

    n_cls = sum(1 for _, a in files if a.endswith(".class"))
    n_res = len(files) - n_cls
    print(f"[raks_mobs] jar -> {jar_path} ({jar_path.stat().st_size:,} B · class {n_cls} · resource {n_res})")

    if not no_copy:
        MODS_DIR.mkdir(parents=True, exist_ok=True)
        out = MODS_DIR / JAR_NAME
        shutil.copyfile(jar_path, out)
        print(f"[raks_mobs] 복사 -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
