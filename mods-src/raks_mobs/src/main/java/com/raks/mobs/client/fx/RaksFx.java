package com.raks.mobs.client.fx;

import com.raks.mobs.ModSounds;
import net.minecraft.client.Minecraft;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundSource;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * raks_mobs 독자 3D 포탈 · 레이드 바닥 장판 공용 상태/API (클라이언트 전용).
 *
 *  · KubeJS 클라이언트 스크립트(client_scripts/BossDungeon_Client_v1.js ·
 *    RpgBossSpore_Client_v1.js)가 Java.loadClass('com.raks.mobs.client.fx.RaksFx') 로
 *    정적 메서드를 직접 호출한다. (모든 인자는 double — Rhino 숫자 변환 안전)
 *  · 실제 그리기는 RaksFxRenderer 가 RenderLevelStageEvent(AFTER_PARTICLES) 에서 한다.
 *  · 텍스처: assets/raks_mobs/textures/fx/*.png (오리지널 생성물 · 바닐라 보라 포탈 0%)
 */
public final class RaksFx {
    private RaksFx() {}

    public static final int SHAPE_CIRCLE = 0;   // 원형 장판 (예고) — 고대비 테두리 + 안쪽→바깥으로 차오름
    public static final int SHAPE_RING = 1;     // 도넛 링 (지진 파동)
    public static final int SHAPE_CONE = 2;     // 부채꼴 (휩쓸기)
    public static final int SHAPE_LINE = 3;     // 직선 (탄막 궤적)
    public static final int SHAPE_SAFE = 4;     // 청록 안전 구역
    public static final int IMPACT_CIRCLE = 5;  // 충격파 확산 (원)
    public static final int IMPACT_CONE = 6;    // 충격파 확산 (부채꼴)
    public static final int IMPACT_RING = 7;    // 충격파 확산 (링)
    // ── 2026-12-24 연속 포자 포격 (Volley Barrage) ──
    //   바닥 장판(안쪽→바깥 채움 + 고대비 테두리) + 하늘에서 떨어지는 점선 궤적 · 발광 구체를 한 효과로 그린다.
    //   inner = 하늘 높이(블록) · w = 사선 가로 오프셋 · dirRad = 타일 중심→하늘 방향 · r = 장판 반경
    public static final int SHAPE_VOLLEY_AIM = 8;   // 조준 포격 — 진홍 타일 + 황금 링(고정 전 추적 가능)
    public static final int SHAPE_VOLLEY_AREA = 9;  // 광역 포자 장판 — 네온 보라/마젠타

    // ── 2026-12-25 보스 사각형 격자 예고 장판 + 수직 빛기둥 (두 보스 공통 · 모든 바닥 장판 통일) ──
    //   마크는 블록 단위 → 타일 중심을 (floor(x)+0.5, floor(z)+0.5) 로 스냅해 블록 격자에 딱 맞춘다.
    //   이중 사각 테두리 프레임 + 안쪽에서 조여드는 사각 게이지(진홍=조준 · 호박/금=광역 · 청록=안전).
    public static final int SHAPE_SQUARE = 10;      // 정사각 타일 예고 (r = 반폭 블록 · kind = 0 광역 / 1 조준 / 2 안전)
    public static final int SHAPE_BEAM = 11;        // 하늘 → 타일 중앙 수직 빛기둥 낙하 (r = 반폭 · inner = 높이)
    public static final int IMPACT_SQUARE = 12;     // 정사각 충격파 확산 (타일 모양 그대로)

    // ── 2026-12-25 보스 2종 내려찍기 3D 이펙트 (균사체 포자 군주 · 삼두 흑요석 드래곤) ──
    //   ① 궤적: 보스(대검/양 날개)가 위에서 아래로 내려꽂히는 동안 크게 휘어지며 내려오는 반투명 3D 곡선 리본 잔상.
    //   ② 착탄: 블록 격자에 딱 맞는 발광 사각 테두리 충격파 확산 + 사각형 안쪽에서 솟아오르는 3D 바위 계단·블록 파편.
    //   ※ 전부 시각 전용 — 실제 월드 블록은 절대 부수지 않는다. 바닐라 파티클 0.
    public static final int SHAPE_SLAM_TRAIL = 13;  // 내려찍기 궤적 리본 (r = 반폭 · inner = 낙하 높이 · dirRad = 보스 yaw · kind = 스타일)
    public static final int IMPACT_SLAM = 14;       // 내려찍기 착탄 (r = 반폭 · kind = 스타일 · aux = 파편 시드)

    // ── 2026-12-28 공허의 꽃(Void Blossom) 전용 고대비 예고 + 굵은 수직 빔 ──
    //   2026-12-29 S2-C「코어 플라즈마 버스트」 — 바닥 장판은 전부 사각 (반폭 반지름 — 블록 격자에 스냅).
    //   커스텀 연속 포격(2중 사각 텔레그래프 SHAPE_VB_SQUARE·추적 키·연속 빔 낙하)은 삭제(2026-12-29).
    public static final int SHAPE_VB_CIRCLE = 16;   // 사각 장판 예고 (r = 반폭 블록 · v3 코어 플라즈마) — 함수 이름은 기존 호환 유지
    public static final int SHAPE_VB_BEAM = 17;     // 굵은 수직 빛기둥 (r = 반폭 · inner = 높이)
    public static final int SHAPE_VB_LINE = 18;     // 직선 밴드 예고 (r = 반폭 · inner = 길이 · dirRad = 방향) — BL-B 크리스탈 블레이드 라인
    public static final int SHAPE_VB_IMPACT = 19;   // 착탄 사각 충격파 (r = 반지름 · v3 impact_square_wave)
    // ── 2026-12-30 공허의 꽃 포자탄 SP-B「독성 균사 격자 타일」 · 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 ──
    public static final int SHAPE_VB_SPORE = 20;    // 포자탄 15×15 독성 균사 격자 장판 (SP-B · 1,500ms · 반폭 7.5)
    public static final int IMPACT_VB_SPORE = 21;   // 포자탄 착탄 — SP-B 독 폭발 (520ms · 요철 사각 파면·물결 링·사각 블록 파편 26·독 방울)
    public static final int SHAPE_VB_TRAIL = 22;    // 꽃잎 칼날 관통 궤적 — BL-B 크리스탈 블레이드 잔상 (220ms)
    // ── 2026-12-30 공허의 꽃 2페 즉사기 「공허의 개화」 WP-A 사각 격자 리비전 ──
    //   판정 경계 = 아레나 전투 반경 r=32 원(빠져나갈 수 없는 배리어 안) · 안전 성소 = 정확히 6×6블록(반폭 3.0).
    public static final int SHAPE_VB_WIPE = 23;     // 아레나 전체(66×66·r=32 클립) 사각 격자 예고 — 중심→바깥 사각 확장 6,000ms
    public static final int SHAPE_VB_SAFE = 24;     // 에메랄드 성소 6×6 사각 — 바닥 룬 + 4모서리 크리스탈 오벨리스크 + 사각 보호벽
    public static final int IMPACT_VB_WIPE = 25;    // 공허의 개화 폭발 — 성소 바깥 4분할 쿼드 마스킹(스텐실 없음) · 900ms
    // ── 2026-12-30 1:1 정확한 피격 칸 타일 (강철 기사 C안 · Cataclysm 8종 공용 범용 렌더러) ──
    //   블록 1셀 = 1블록 · 실제 판정 공식에 '셀 중심'이 들어가는 칸만 칠한다(ExactTileGrid).
    //   장식 바깥 테두리 0 — 지역 경계에 맞닿은 셀 변에만 얇은 경계선 + 옅은 1×1 셀 격자.
    //   kind = 영역 코드(ExactTileGrid.REGION_*): 0 원 · 1 링 · 2 부채꼴 · 3 직선 · 4 사각 · 5 등 뒤 약점 · 6 발구르기 고리 · 7 발구르기 위험대
    //   r=반지름/길이 · inner=안쪽 반지름/고리 거리 · w=직선 반폭/고리 상자 반폭 · halfRad=부채꼴 반각(rad) · dirRad=방향 · color/color2=보스 테마 틴트
    public static final int SHAPE_EXACT_TELE = 26;     // 1:1 정확한 피격 칸 예고 (충전 게이지 → 임박)
    public static final int SHAPE_EXACT_IMPACT = 27;   // 1:1 정확한 피격 칸 착탄 섬광 (같은 칸 · 페이드)
    //   강철 기사 전용(C안 백금 황금 기사단) — WroughtnautFxHook 이 매 클라 틱 키잉("wn:<key>")으로 민다.
    //   kind = WroughtnautPatterns.V_* (0 내려찍기 예고 · 1 내려찍기 착탄 · 2 등 뒤 약점 · 3 발구르기 고리 · 4 360°차징 · 5 360°착탄 · 6 발구르기 예고)
    public static final int SHAPE_KNIGHT_FX = 28;
    // ── 2026-12-31 같은 패턴 통짜 묶음 (형락님 "한칸한칸 네모 → 같은 패턴이면 묶어서 하나로") ──
    //   1×1 타일 N장 대신 같은 패턴 = 통짜 1장. 판정(1블록=1셀)은 서버 그대로 — 렌더링만 합친다.
    public static final int SHAPE_VB_RECT = 29;     // 공허의 꽃 통짜 사각 장판 (r = 반폭 X · w = 반폭 Z — VB-2 3×5 · VB-3 3×3)
    public static final int IMPACT_VB_RECT = 31;    // 공허의 꽃 통짜 사각 착탄 충격파 (r · w)
    public static final int SHAPE_VB_MERGED = 32;   // 공허의 꽃 원작 인디케이터 군집 통짜 장판 (exactCells 합집합 — 가시 13칸 · 파도 고리 · 포자 폴백)
    public static final int IMPACT_VB_MERGED = 33;  // 같은 군집 통짜 착탄 충격파
    public static final int SLAM_SPORE = 0;         // 균사체 포자 군주 — 독빛 청록/진홍 보라 대검 궤적
    public static final int SLAM_DRAGON = 1;        // 삼두 흑요석 드래곤 — 딥 퍼플/청백 양 날개 궤적

    private static double clampD(double v, double lo, double hi, double def) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return def;
        return Math.max(lo, Math.min(hi, v));
    }

    // ── RRPG 4직업 Lv.5 스킬 전용 3D 이펙트 (2026-12-25 · RpgSkillLv5Fx_Client_v1.js 가 호출) ──
    //   기존 가산(emissive translucent) 3D 파이프라인을 확장한 스킬별 고정 렌더러 16종.
    //   kind 0..15 → RaksFxRenderer.drawLv5 / 모든 효과는 durNanos 로 자동 만료 + 동시 상한 MAX_LV5.
    public static final int FX_LV5 = 30;        // Lv.5 스킬 전용 3D 복합 이펙트 (kind = 스킬 번호)
    public static final int LV5_W_SWEEP = 0;    // 전사 · 넓게 베기 — 청록/황금/진홍 다층 회전 대참격 호 + 나선 검기
    public static final int LV5_W_QUAKE = 1;    // 전사 · 대지 가르기 — 하늘 낙하 거대 검광 기둥 + 대지 분쇄 충격파 링·균열
    public static final int LV5_W_GUARD = 2;    // 전사 · 방패 태세 — 황금/청록 육각 결계 돔 + 회전 마법진
    public static final int LV5_W_ROAR = 3;     // 전사 · 전투의 함성 — 진홍/황금 3겹 확산 포효 링 + 화염 오라 기둥
    public static final int LV5_R_POISON = 4;   // 도적 · 독 칼날 — 맹독 찌르기 스파이크 + 독 장막 확산 링
    public static final int LV5_R_SHADOW = 5;   // 도적 · 그림자 이동 — 출발/도착 그림자 잔상 기둥 + 나선 사라짐
    public static final int LV5_R_DANCE = 6;    // 도적 · 난도질 — 고속 보라/청백 3연 교차 참격 호
    public static final int LV5_R_FOCUS = 7;    // 도적 · 전투 집중 — 회전 단검 폭풍 링 + 집중 광선
    public static final int LV5_A_VOLLEY = 8;   // 궁수 · 연속 사격 — 에메랄드/금빛 화살 광탄 3연 발사
    public static final int LV5_A_PIERCE = 9;   // 궁수 · 관통 사격 — 전방 26칸 관통 바람 나선 리본
    public static final int LV5_A_RAIN = 10;    // 궁수 · 화살비 — 하늘 다중 화살 기둥 2파도 + 착탄 충격파 링
    public static final int LV5_A_TRAP = 11;    // 궁수 · 덩굴 덫 — 에메랄드 덩굴 나선 폭발 + 뿌리 균열
    public static final int LV5_M_FIRE = 12;    // 법사 · 화염 폭발 — 화염 구체/불기둥 + 회전 마법진 충격파 링
    public static final int LV5_M_ICE = 13;     // 법사 · 얼음 창 — 전방 얼음 결정 폭발 + 눈꽃 서리 파동
    public static final int LV5_M_TALISMAN = 14; // 법사 · 빛의 부적 — 빛 부적 카드 3연사 + 정화 파동
    public static final int LV5_M_WARD = 15;    // 법사 · 강화 결계 — 회전 마법진 + 수호 돔
    // ── 2026-12-25 도적 1차 4스킬 리워크 전용 3D 이펙트 (기존 0..15 16종 100% 보존 + 신규 4종) ──
    public static final int LV5_R_THRUST = 16;  // 도적 · 연속 찌르기 — 보라/청백 교차 2연 찌르기 스파이크 + 촉 섬광
    public static final int LV5_R_DASH = 17;    // 도적 · 그림자 이동 — 출발 잔상 수축 + 5칸 암자색 그림자 리본 + 도착 베기 호
    public static final int LV5_R_AMBUSH = 18;  // 도적 · 암습 — 출발지 그림자 링 + 등 뒤 순간이동 기둥 + 붉은/보라 표식 (aux 0 출발 · 1 등 뒤 도착)
    public static final int LV5_R_VEIL = 19;    // 도적 · 연막 — 3D 볼륨 연막 구름 확산 + 은신 오라 (aux 0 연막 · 1 은신 타격 연기 폭발)
    public static final int LV5_KIND_COUNT = 20;
    public static final int MAX_LV5 = 48;       // 동시 최대 Lv.5 이펙트 수 (초과 시 가장 오래된 것부터 자동 제거)

    public static final String DIM_BOSS = "kubejs:rrpg_boss";

    public static final class Fx {
        public final int shape;
        public final String dim;
        public double x, z;
        public final double y;
        public final double r, inner, w;
        public final double halfRad, dirRad;
        public final long startNanos, durNanos;
        public final int color;
        // 전투모션 전용: sweep(호 전체 각도 rad) · tilt(사선 기울기 rad) · pitch(시선 상하 rad) · dir(±1 스윕 방향) · wk(무기군)
        public final double sweep, tilt, pitch, dir;
        public final int wk;
        // Lv.5 스킬 전용(FX_LV5): kind = 스킬 번호(0..15) · color2 = 보조/accent 색 · aux = 각도 등 보조값
        public final int kind;
        public final int color2;
        public final double aux;
        // 연속 포격 전용 — key: 조준 타일 추적 갱신용 키 · locked: 착탄 0.7초 전 위치 고정 표시
        public volatile String key = "";
        public volatile boolean locked = false;
        // 「공허의 개화」 폭발(IMPACT_VB_WIPE) 전용 — 아레나 중심 기준 성소(6×6) 오프셋(블록)과 반폭(3.0).
        //   스텐실 없이 성소 사각형 '바깥'만 남는 사각 쿼드 조각으로 그리기 위한 마스킹 값.
        public double safeDx = 0.0, safeDz = 0.0, safeHalf = 0.0;
        /** 1:1 정확한 피격 칸 셀 목록(ExactTileGrid.collect 결과 · 렌더러가 1회 계산해 캐시 · packed long 정렬). */
        public volatile long[] exactCells = null;
        /** 통짜 묶음 캐시 — 셀 합집합을 병합 사각형(mergeRects)·바깥 경계선(boundaryRuns)으로 1회 계산해 둔다. */
        public volatile int[] mergedRects = null;
        public volatile int[] mergedRuns = null;

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color, 0, 0, 0, 1, 0);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color, sweep, tilt, pitch, dir, 0);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir, int wk) {
            this(shape, dim, x, y, z, r, inner, w, halfRad, dirRad, startNanos, durNanos, color,
                    sweep, tilt, pitch, dir, wk, 0xFFFFFF, 0, 0.0);
        }

        Fx(int shape, String dim, double x, double y, double z, double r, double inner, double w,
           double halfRad, double dirRad, long startNanos, long durNanos, int color,
           double sweep, double tilt, double pitch, double dir, int wk,
           int color2, int kind, double aux) {
            this.shape = shape; this.dim = dim == null ? "" : dim;
            this.x = x; this.y = y; this.z = z;
            this.r = r; this.inner = inner; this.w = w;
            this.halfRad = halfRad; this.dirRad = dirRad;
            this.startNanos = startNanos; this.durNanos = Math.max(50_000_000L, durNanos);
            this.color = color & 0xFFFFFF;
            this.sweep = sweep; this.tilt = tilt; this.pitch = pitch; this.dir = dir;
            this.wk = Math.max(0, Math.min(5, wk));
            this.kind = kind;
            this.color2 = color2 & 0xFFFFFF;
            this.aux = aux;
        }

        public boolean ready(long now) { return now >= startNanos; }
        public boolean expired(long now) { return now > startNanos + durNanos; }
        public float progress(long now) {
            if (now <= startNanos) return 0F;
            long end = startNanos + durNanos;
            if (now >= end) return 1F;
            return (float) ((now - startNanos) / (double) durNanos);
        }
    }

    public static final class Portal {
        public volatile String id = "";
        public volatile String dim = "";
        public volatile double x, y, z, radius, height;
        /** 포탈 스킨 — "" 기존 기본 세트 · "p2" 아케인 볼텍스(보스 포탈) · "t2" 사이언 하이퍼드라이브(마을↔1섬 관문) */
        public volatile String style = "";
    }

    private static volatile String currentDim = "";
    /** 동시 활성 이펙트 상한 — 2026-12-29 공허의 꽃 실제 가시 좌표 1:1 타일(파도 링 한 번에 760장 · 동시 ~1,250장)을 수용하려고 192 → 4096. */
    public static final int MAX_EFFECTS = 4096;
    private static final List<Fx> EFFECTS = new CopyOnWriteArrayList<>();
    private static final Map<String, Portal> PORTALS = new ConcurrentHashMap<>();
    private static final Map<String, Fx> KEYED = new ConcurrentHashMap<>();

    // ── 2026-12-24 타격감 개편 — 미세 카메라 흔들림(임팩트 셰이크) ──
    //   RaksFxRenderer 가 ViewportEvent.ComputeCameraAngles 에서 shakeOffset 을 더한다.
    //   bossImpact() 가 발동한다. 절대 마감 시각으로만 관리(최대 1.2초).
    private static volatile long shakeStartNs = 0L;
    private static volatile long shakeUntilNs = 0L;
    private static volatile double shakePowerDeg = 0.0;

    public static void shake(double powerDeg, double ms) {
        long now = System.nanoTime();
        double p = clampD(powerDeg, 0.0, 2.5, 0.0);
        if (p <= 0.0) return;
        long dur = (long) (clampD(ms, 0.0, 1200.0, 0.0) * 1_000_000.0);
        long end = now + dur;
        if (end > shakeUntilNs) {
            shakeStartNs = now;
            shakeUntilNs = end;
            shakePowerDeg = p;
        }
    }

    public static long shakeStartNs() { return shakeStartNs; }
    public static long shakeUntilNs() { return shakeUntilNs; }
    public static double shakePowerDeg() { return shakePowerDeg; }
    public static void clearShake() { shakeUntilNs = 0L; shakeStartNs = 0L; shakePowerDeg = 0.0; }

    /** 현재 보고 있는 차원 (KubeJS 가 클라 틱마다 호출). 차원이 바뀌면 다른 차원 장판은 정리. */
    public static void setDim(String dim) {
        String d = dim == null ? "" : dim;
        if (d.equals(currentDim)) return;
        currentDim = d;
        final String nd = d;
        EFFECTS.removeIf(f -> !f.dim.equals(nd));
        KEYED.clear();
    }

    public static String getDim() { return currentDim; }

    public static void clearEffects() { EFFECTS.clear(); KEYED.clear(); }

    public static void clearPortals() { PORTALS.clear(); }

    public static void clearAll() { EFFECTS.clear(); PORTALS.clear(); KEYED.clear(); }

    public static int activeCount() { return EFFECTS.size(); }

    public static int portalCount() { return PORTALS.size(); }

    private static void add(int shape, double x, double y, double z, double r, double inner, double w,
                            double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        double halfRad = Math.toRadians(Math.max(0.0, Math.min(180.0, halfDeg)));
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, w, halfRad, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        EFFECTS.add(f);
        while (EFFECTS.size() > MAX_EFFECTS) {
            try { EFFECTS.remove(0); } catch (Throwable ignored) { break; }
        }
    }

    // ── 예고 장판 ──────────────────────────────────────────────────
    public static void teleCircle(double x, double y, double z, double r, double durMs, double delayMs, double color) {
        add(SHAPE_CIRCLE, x, y, z, r, 0, 0, 0, 0, durMs, delayMs, color);
    }

    public static void teleRing(double x, double y, double z, double inner, double outer, double durMs, double delayMs, double color) {
        add(SHAPE_RING, x, y, z, outer, inner, 0, 0, 0, durMs, delayMs, color);
    }

    public static void teleCone(double x, double y, double z, double radius, double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        add(SHAPE_CONE, x, y, z, radius, 0, 0, halfDeg, dirRad, durMs, delayMs, color);
    }

    public static void teleLine(double x, double y, double z, double length, double width, double dirRad, double durMs, double delayMs, double color) {
        add(SHAPE_LINE, x, y, z, length, 0, width, 0, dirRad, durMs, delayMs, color);
    }

    public static void teleSafe(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        add(SHAPE_SAFE, x, y, z, radius, 0, 0, 0, 0, durMs, delayMs, color);
    }

    // ── 2026-12-24 연속 포자 포격 — 바닥 장판 + 하늘 궤적/낙하 구체 ─────────
    /** 조준 포격 타일 (키잉) — 같은 key 로 다시 부르면 위치만 갱신하고 진행도는 유지한다. */
    public static void teleVolleyAimKeyed(String key, double x, double y, double z, double r,
                                          double skyH, double tilt, double dirRad,
                                          double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        String k = key == null ? "" : key;
        Fx ex = k.isEmpty() ? null : KEYED.get(k);
        if (ex != null && !ex.expired(now)) {
            ex.x = x; ex.z = z;
            return;
        }
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        Fx f = new Fx(SHAPE_VOLLEY_AIM, currentDim, x, y, z, r, skyH, tilt, 0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        f.key = k;
        EFFECTS.add(f);
        if (!k.isEmpty()) KEYED.put(k, f);
        trimEffects();
    }

    /** 광역 포자 포격 타일 — 고정 위치 + 하늘 궤적(시차 delay 지원). */
    public static void teleVolleyArea(double x, double y, double z, double r,
                                      double skyH, double tilt, double dirRad,
                                      double durMs, double delayMs, double color) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        Fx f = new Fx(SHAPE_VOLLEY_AREA, currentDim, x, y, z, r, skyH, tilt, 0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF);
        EFFECTS.add(f);
        trimEffects();
    }

    // ── 2026-12-25 사각형 격자 예고 타일 · 수직 빛기둥 · 사각 충격파 ──────────
    private static void addSquare(int shape, double x, double y, double z, double r, double inner, double w,
                                  double durMs, double delayMs, double color, double color2, double kind, double aux) {
        long now = System.nanoTime();
        long delay = (long) Math.max(0.0, delayMs) * 1_000_000L;
        long dur = (long) Math.max(50.0, durMs) * 1_000_000L;
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, w, 0.0, 0.0,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF, 0, 0, 0, 1, 0,
                ((int) Math.floor(color2)) & 0xFFFFFF, (int) Math.floor(kind), aux);
        EFFECTS.add(f);
        trimEffects();
    }

    /**
     * 정사각 격자 예고 타일 — 중심을 블록 격자(floor(x)+0.5, floor(z)+0.5)에 딱 맞춰 스냅한다.
     *  @param halfSize 타일 반폭(블록, 0.5 = 1×1블록 · 1.5 = 3×3블록)
     *  @param mode 0 = 광역(호박/금) · 1 = 조준(진홍) · 2 = 안전(청록)
     *  @param color 주 색(게이지 · 채움) · @param accent 테두리 색
     */
    public static void teleSquare(double x, double y, double z, double halfSize, double durMs, double delayMs,
                                  double color, double accent, double mode) {
        double hs = clampD(halfSize, 0.25, 24.0, 1.5);
        // 타일을 목표점에 가장 가깝게 두면서 왼쪽 아래 모서리를 블록 경계(정수)에 맞춘다 → 사각형 변이 항상 정수 블록 선과 일치.
        double gx = Math.round(x - hs) + hs;
        double gz = Math.round(z - hs) + hs;
        addSquare(SHAPE_SQUARE, gx, y, gz, hs, 0.0, 0.0, durMs, delayMs, color, accent, clampD(mode, 0.0, 2.0, 0.0), 0.0);
    }

    /**
     * 하늘에서 타일 중앙으로 내리꽂히는 수직 빛기둥 (착탄).
     *  @param width 반폭(블록, 0.35~1.2) · @param height 하늘 높이(블록, 12~40)
     *  @param color 바깥 광휘 색 · @param coreColor 심부 코어 색(보통 흰색·연금)
     */
    public static void beamStrike(double x, double y, double z, double width, double height,
                                  double durMs, double delayMs, double color, double coreColor) {
        double w = clampD(width, 0.15, 3.0, 0.5);
        double h = clampD(height, 8.0, 64.0, 26.0);
        addSquare(SHAPE_BEAM, x, y, z, w, h, 0.0, clampD(durMs, 120.0, 2000.0, 440.0), delayMs, color, coreColor, 0.0, 0.0);
    }

    /** 정사각 충격파 확산 (타일 경계 모양 그대로). */
    public static void impactSquare(double x, double y, double z, double halfSize, double durMs, double delayMs,
                                    double color, double accent) {
        double hs = clampD(halfSize, 0.25, 24.0, 1.5);
        addSquare(IMPACT_SQUARE, Math.round(x - hs) + hs, y, Math.round(z - hs) + hs, hs, 0.0, 0.0,
                clampD(durMs, 120.0, 2000.0, 420.0), delayMs, color, accent, 0.0, 0.0);
    }

    // ── 2026-12-25 보스 내려찍기 궤적 리본 · 착탄 사각 충격파/파편 ─────────────
    private static void addSlam(int shape, double x, double y, double z, double r, double inner, double dirRad,
                                double durMs, double delayMs, double color, double accent, double style, double aux) {
        long now = System.nanoTime();
        long delay = (long) (clampD(delayMs, 0.0, 10000.0, 0.0) * 1_000_000.0);
        long dur = (long) (clampD(durMs, 120.0, 6000.0, 900.0) * 1_000_000.0);
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, 0.0, 0.0, dirRad,
                now + delay, dur, ((int) Math.floor(color)) & 0xFFFFFF, 0, 0, 0, 1, 0,
                ((int) Math.floor(accent)) & 0xFFFFFF, (int) Math.floor(clampD(style, 0.0, 1.0, 0.0)), aux);
        EFFECTS.add(f);
        trimEffects();
    }

    /**
     * 보스 내려찍기 궤적 — 위에서 아래로 내리꽂히는 동안 크게 휘어지며 내려오는 반투명 3D 곡선 리본 잔상.
     *  · 지속시간 durMs 의 앞 80% 동안 리본이 위→지면으로 휘어 내려오고, 나머지 20% 는 잔상 페이드아웃.
     *    (서버는 durMs = 예고 시간 × 1.25 로 보내 착탄 순간에 정확히 지면에 닿게 한다.)
     *  @param halfSize 착탄 사각 타일 반폭(블록) — 리본 크기가 비례
     *  @param height   낙하 높이(블록)
     *  @param yawRad   보스/무기의 진행 방향(rad · MC forward = (-sin, cos))
     *  @param style    0 = 균사체 포자 군주(중앙 대검 + 양옆 파동) · 1 = 삼두 흑요석 드래곤(양 날개)
     */
    public static void slamTrail(double x, double y, double z, double halfSize, double height, double yawRad,
                                 double durMs, double delayMs, double color, double accent, double style) {
        double hs = clampD(halfSize, 0.5, 24.0, 5.0);
        double h = clampD(height, 4.0, 56.0, hs * 2.2);
        addSlam(SHAPE_SLAM_TRAIL, Math.round(x - hs) + hs, y, Math.round(z - hs) + hs, hs, h, yawRad,
                durMs, delayMs, color, accent, style, 0.0);
    }

    /**
     * 보스 내려찍기 착탄 — 블록 격자에 딱 맞는 발광 사각 테두리 충격파 확산 + 사각형 안쪽 3D 바위 계단·블록 파편.
     *  · 파편은 위로 살짝 솟구쳤다 가라앉는 순수 시각 연출 (월드 블록 파괴 0).
     *  @param halfSize 착탄 사각 타일 반폭(블록) — 중심은 블록 격자에 스냅된다
     *  @param style    0 = 균사체 포자 군주 · 1 = 삼두 흑요석 드래곤
     */
    public static void slamImpact(double x, double y, double z, double halfSize, double durMs, double delayMs,
                                  double color, double accent, double style) {
        double hs = clampD(halfSize, 0.5, 24.0, 5.0);
        double seed = x * 0.137 + z * 0.731 + hs * 0.353;
        seed = seed - Math.floor(seed);
        addSlam(IMPACT_SLAM, Math.round(x - hs) + hs, y, Math.round(z - hs) + hs, hs, 0.0, 0.0,
                clampD(durMs, 200.0, 4000.0, 800.0), delayMs, color, accent, style, seed);
    }

    /** 조준 고정 — 착탄 0.7초 전에 타일이 멈춘 순간을 표시(황금 링 맥박). */
    public static void lockVolley(String key) {
        if (key == null) return;
        Fx f = KEYED.get(key);
        if (f != null) f.locked = true;
    }

    // ── 2026-12-28 공허의 꽃(Void Blossom) 전용 고대비 예고 · 굵은 빔 (2026-12-29 S2-C 사각 장판) ─────
    private static Fx addVb(int shape, double x, double y, double z, double r, double inner, double w,
                            double dirRad, double durMs, double delayMs) {
        long now = System.nanoTime();
        long delay = (long) (clampD(delayMs, 0.0, 10000.0, 0.0) * 1_000_000.0);
        long dur = (long) (clampD(durMs, 60.0, 8000.0, 1500.0) * 1_000_000.0);
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, w, 0.0, dirRad, now + delay, dur, 0xFFFFFF,
                0, 0, 0, 1, 0, 0xFFFFFF, 0, 0.0);
        EFFECTS.add(f);
        trimEffects();
        return f;
    }

    /**
     * 2026-12-31 공허의 꽃 통짜 사각 장판 — 1×1 타일 N장 대신 같은 패턴 통짜 1장 (VB-2 3×5 · VB-3 3×3).
     *  반폭 (halfW, halfD) 를 블록 경계(정수)에 스냅 → 바깥 경계가 정확히 2*halfW × 2*halfD 블록.
     */
    public static void vbRect(double x, double y, double z, double halfW, double halfD, double durMs, double delayMs) {
        double hw = clampD(halfW, 0.5, 32.0, 1.5);
        double hd = clampD(halfD, 0.5, 32.0, 1.5);
        double x0 = Math.round(x - hw), x1 = Math.round(x + hw);
        double z0 = Math.round(z - hd), z1 = Math.round(z + hd);
        if (x1 <= x0) x1 = x0 + Math.max(1.0, Math.round(hw * 2.0));
        if (z1 <= z0) z1 = z0 + Math.max(1.0, Math.round(hd * 2.0));
        addVb(SHAPE_VB_RECT, (x0 + x1) * 0.5, y, (z0 + z1) * 0.5, (x1 - x0) * 0.5, 0.0, (z1 - z0) * 0.5, 0.0, durMs, delayMs);
    }

    /** 공허의 꽃 통짜 사각 착탄 충격파 — vbRect 와 같은 경계 스냅 · 같은 반폭(r=halfW · w=halfD). */
    public static void vbRectImpact(double x, double y, double z, double halfW, double halfD, double durMs, double delayMs) {
        double hw = clampD(halfW, 0.5, 32.0, 1.5);
        double hd = clampD(halfD, 0.5, 32.0, 1.5);
        double x0 = Math.round(x - hw), x1 = Math.round(x + hw);
        double z0 = Math.round(z - hd), z1 = Math.round(z + hd);
        if (x1 <= x0) x1 = x0 + Math.max(1.0, Math.round(hw * 2.0));
        if (z1 <= z0) z1 = z0 + Math.max(1.0, Math.round(hd * 2.0));
        addVb(IMPACT_VB_RECT, (x0 + x1) * 0.5, y, (z0 + z1) * 0.5, (x1 - x0) * 0.5, 0.0, (z1 - z0) * 0.5, 0.0,
                clampD(durMs, 180.0, 1600.0, 520.0), delayMs);
    }

    /**
     * 공허의 꽃 원작 인디케이터 군집 통짜 장판 1장 — 1×1 타일 여러 장(가시 13칸 · 파도 고리 · 포자 폴백)을
     *  셀 합집합 하나로 묶는다(렌더러가 병합 사각형 + 바깥 경계선으로 그린다 — 판정 셀 무변경).
     *  x,z = 군집 중심(월드) · r = 최대 반지름(그라데이션용) · cells = packed 셀 좌표(정렬).
     */
    public static void vbMergedTele(double x, double y, double z, double maxR, double durMs, double delayMs, long[] cells) {
        if (cells == null || cells.length == 0) return;
        Fx f = addVb(SHAPE_VB_MERGED, x, y, z, maxR, 0.0, 0.0, 0.0, durMs, delayMs);
        f.exactCells = cells;
    }

    /** 같은 군집 통짜 착탄 충격파 1장 (SpikeS2CPacket 착탄 13·149·464·760겹 → 1장). */
    public static void vbMergedImpact(double x, double y, double z, double maxR, double durMs, double delayMs, long[] cells) {
        if (cells == null || cells.length == 0) return;
        Fx f = addVb(IMPACT_VB_MERGED, x, y, z, maxR, 0.0, 0.0, 0.0, clampD(durMs, 180.0, 1600.0, 520.0), delayMs);
        f.exactCells = cells;
    }

    /** 공허의 꽃 사각 장판 예고 — 반폭 half(블록)를 블록 격자에 스냅해 정사각형 변이 정수 블록 선과 일치한다. */
    public static void vbCircle(double x, double y, double z, double half, double durMs, double delayMs) {
        double hs = clampD(half, 0.5, 32.0, 3.0);
        double gx = Math.round(x - hs) + hs;
        double gz = Math.round(z - hs) + hs;
        addVb(SHAPE_VB_CIRCLE, gx, y, gz, hs, 0.0, 0.0, 0.0, durMs, delayMs);
    }

    /** 공허의 꽃 직선 밴드 예고 — 중심 기준 길이 2*length · 폭 2*halfWidth · 방향 dirRad. */
    public static void vbLine(double x, double y, double z, double halfWidth, double length, double dirRad,
                              double durMs, double delayMs) {
        double hw = clampD(halfWidth, 0.4, 12.0, 1.4);
        double hl = clampD(length, 1.0, 40.0, 8.0);
        addVb(SHAPE_VB_LINE, x, y, z, hw, hl, 0.0, dirRad, durMs, delayMs);
    }

    /** 공허의 꽃 굵은 수직 빛기둥 — 하늘 → 바닥. r = 반폭(블록) · inner = 높이. */
    public static void vbBeam(double x, double y, double z, double halfWidth, double height,
                              double durMs, double delayMs) {
        double hw = clampD(halfWidth, 0.35, 4.0, 1.3);
        double h = clampD(height, 12.0, 64.0, 30.0);
        addVb(SHAPE_VB_BEAM, x, y, z, hw, h, 0.0, 0.0, clampD(durMs, 180.0, 1500.0, 520.0), delayMs);
    }

    /** 공허의 꽃 착탄 사각 충격파 — r = 반폭(블록). */
    public static void vbImpact(double x, double y, double z, double radius, double durMs, double delayMs) {
        double r = clampD(radius, 0.5, 28.0, 3.0);
        addVb(SHAPE_VB_IMPACT, x, y, z, r, 0.0, 0.0, 0.0, clampD(durMs, 180.0, 1600.0, 520.0), delayMs);
    }

    /**
     * 공허의 꽃 포자탄 SP-B「독성 균사 격자 타일」 장판 — 반폭 half(블록)를 블록 격자에 스냅해 정사각형 변이 정수 블록 선과 일치.
     *  반폭 7.5 = 15×15 블록 (BOMD 반경 7 원 149칸 외접) · 예고 1,500ms · 가운데→바깥 독 웅덩이 격자.
     */
    public static void vbSpore(double x, double y, double z, double half, double durMs, double delayMs) {
        double hs = clampD(half, 0.5, 32.0, 7.5);
        double gx = Math.round(x - hs) + hs;
        double gz = Math.round(z - hs) + hs;
        addVb(SHAPE_VB_SPORE, gx, y, gz, hs, 0.0, 0.0, 0.0, durMs, delayMs);
    }

    /**
     * 공허의 꽃 포자탄 착탄 — SP-B 독 폭발 (요철 사각 파면 2겹 + 물결 링 + 사각 블록 파편 26개 + 독 방울/포자 구름 · 520ms).
     *  r = 반폭(블록 · 장판과 같은 7.5) · 중심은 vbSpore 와 같은 블록 격자 스냅.
     */
    public static void vbSporeImpact(double x, double y, double z, double radius, double durMs, double delayMs) {
        double r = clampD(radius, 0.5, 32.0, 7.5);
        double gx = Math.round(x - r) + r;
        double gz = Math.round(z - r) + r;
        addVb(IMPACT_VB_SPORE, gx, y, gz, r, 0.0, 0.0, 0.0, clampD(durMs, 180.0, 1600.0, 520.0), delayMs);
    }

    /**
     * 공허의 꽃 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 관통 궤적 — 중심 기준 길이 2*length · 폭 2*halfWidth · 방향 dirRad.
     *  도달 시각(비행 시간)에 맞춰 delayMs 로 발사한다 (기본 220ms).
     */
    public static void vbTrail(double x, double y, double z, double halfWidth, double length, double dirRad,
                               double durMs, double delayMs) {
        double hw = clampD(halfWidth, 0.4, 12.0, 1.5);
        double hl = clampD(length, 1.0, 40.0, 8.0);
        addVb(SHAPE_VB_TRAIL, x, y, z, hw, hl, 0.0, dirRad, clampD(durMs, 60.0, 2000.0, 220.0), delayMs);
    }

    // ── 2026-12-30 공허의 꽃 2페 즉사기 「공허의 개화」 WP-A 사각 격자 리비전 ────────────────────────
    private static Fx addVbWipe(int shape, double x, double y, double z, double r, double durMs, double delayMs,
                                double safeDx, double safeDz, double safeHalf) {
        long now = System.nanoTime();
        long delay = (long) (clampD(delayMs, 0.0, 10000.0, 0.0) * 1_000_000.0);
        long dur = (long) (clampD(durMs, 120.0, 15000.0, 6000.0) * 1_000_000.0);
        Fx f = new Fx(shape, currentDim, x, y, z, r, 0.0, 0.0, 0.0, 0.0, now + delay, dur, 0xFFFFFF,
                0, 0, 0, 1, 0, 0xFFFFFF, 0, 0.0);
        f.safeDx = safeDx; f.safeDz = safeDz; f.safeHalf = safeHalf;
        EFFECTS.add(f);
        trimEffects();
        return f;
    }

    /**
     * 공허의 개화 — 아레나 전체 사각 격자 예고 (중심→바깥 사각 확장 · 6,000ms).
     *  half = 반폭(블록 · 33.0 = 66×66 캔버스 — 판정 반경 r=32 원은 텍스처가 정확히 잘라 그린다).
     *  중심은 블록 격자에 스냅 → 격자선이 실제 블록 경계와 1:1로 겹친다.
     */
    public static void vbWipe(double x, double y, double z, double half, double durMs, double delayMs) {
        double hs = clampD(half, 8.0, 48.0, 33.0);
        double gx = Math.round(x - hs) + hs;
        double gz = Math.round(z - hs) + hs;
        addVbWipe(SHAPE_VB_WIPE, gx, y, gz, hs, clampD(durMs, 120.0, 15000.0, 6000.0), delayMs, 0.0, 0.0, 0.0);
    }

    /**
     * 에메랄드 성소 — 정확히 6×6블록(반폭 3.0) 사각 안전 타일.
     *  바닥 룬(vb_safe) + 판정 경계 그 자리의 4모서리 크리스탈 오벨리스크 + 4면 사각 반투명 보호벽(vb_safe_wall).
     *  중심은 정수 블록 좌표(판정 |p.x-safeX|<=half && |p.z-safeZ|<=half 와 1:1) — 서버가 보낸 성소 중심 그대로.
     */
    public static void vbSafe(double x, double y, double z, double half, double durMs, double delayMs) {
        double hs = clampD(half, 1.0, 8.0, 3.0);
        addVbWipe(SHAPE_VB_SAFE, x, y, z, hs, clampD(durMs, 120.0, 15000.0, 6900.0), delayMs, 0.0, 0.0, 0.0);
    }

    /**
     * 공허의 개화 폭발 — 아레나 전체(반폭 33.0) 중 성소(safeDx·safeDz = 아레나 중심 기준 블록 오프셋 · safeHalf = 3.0)
     *  '바깥'만 스텐실 없이 사각 쿼드 조각으로 그린다. 안쪽(성소 6×6)은 전혀 그리지 않는다. 900ms.
     */
    public static void vbWipeBlast(double x, double y, double z, double half,
                                   double safeDx, double safeDz, double safeHalf,
                                   double durMs, double delayMs) {
        double hs = clampD(half, 8.0, 48.0, 33.0);
        double gx = Math.round(x - hs) + hs;
        double gz = Math.round(z - hs) + hs;
        addVbWipe(IMPACT_VB_WIPE, gx, y, gz, hs, clampD(durMs, 150.0, 3000.0, 900.0), delayMs,
                safeDx + (gx - x), safeDz + (gz - z), clampD(safeHalf, 1.0, 8.0, 3.0));
    }

    /** 공허의 개화 연출(예고·성소·폭발)을 즉시 제거 — 전투가 일찍 끝났을 때 클라 wipe_end 가 호출. */
    public static void clearVbWipe() {
        EFFECTS.removeIf(f -> f.shape == SHAPE_VB_WIPE || f.shape == SHAPE_VB_SAFE || f.shape == IMPACT_VB_WIPE);
    }

    // ── 2026-12-30 1:1 정확한 피격 칸 타일 (범용 · Cataclysm 8종 / 강철 기사) ─────────────
    private static void addExact(int shape, double region, double x, double y, double z, double r, double inner, double w,
                                 double halfDeg, double dirRad, double durMs, double delayMs, double color, double color2) {
        long now = System.nanoTime();
        long delay = (long) (clampD(delayMs, 0.0, 10000.0, 0.0) * 1_000_000.0);
        long dur = (long) (clampD(durMs, 80.0, 15000.0, 900.0) * 1_000_000.0);
        double hr = Math.toRadians(clampD(halfDeg, 0.0, 180.0, 0.0));
        int rg = (int) Math.floor(clampD(region, 0.0, 7.0, 0.0));
        Fx f = new Fx(shape, currentDim, x, y, z, r, inner, w, hr, dirRad, now + delay, dur,
                ((int) Math.floor(color)) & 0xFFFFFF, 0, 0, 0, 1, 0,
                ((int) Math.floor(color2)) & 0xFFFFFF, rg, 0.0);
        EFFECTS.add(f);
        trimEffects();
    }

    /**
     * 범용 1:1 정확한 피격 칸 예고 장판 (Cataclysm 8종 rrpg_boss_cataclysm_fx → RpgBossCataclysm_Client_v1.js).
     *  @param region 영역 코드 — 0 원(r) · 1 링(inner~r) · 2 부채꼴(r·halfDeg·dirRad) · 3 직선(len=r·w 반폭·dirRad) · 4 사각(r)
     *  @param color 주 색(보스 팔레트 주색) · @param color2 경계·강조 색(보스 팔레트 보조색)
     */
    public static void exactTele(double region, double x, double y, double z, double r, double inner, double w,
                                 double halfDeg, double dirRad, double durMs, double delayMs, double color, double color2) {
        addExact(SHAPE_EXACT_TELE, region, x, y, z, r, inner, w, halfDeg, dirRad, durMs, delayMs, color, color2);
    }

    /** 범용 1:1 정확한 피격 칸 착탄 섬광 (예고와 같은 영역 · 같은 칸 · durMs 동안 페이드). */
    public static void exactImpact(double region, double x, double y, double z, double r, double inner, double w,
                                   double halfDeg, double dirRad, double durMs, double delayMs, double color, double color2) {
        addExact(SHAPE_EXACT_IMPACT, region, x, y, z, r, inner, w, halfDeg, dirRad, durMs, delayMs, color, color2);
    }

    /**
     * 강철 기사 1:1 정확한 피격 칸 장판 (C안 백금 황금 기사단) — WroughtnautFxHook 이 클라 틱마다 같은 key 로 갱신한다.
     *  · 같은 key 의 이전 장판은 지워지고 이번 틱 상태로 교체 · durMs(기본 240ms) 안에 갱신이 끊기면 자동 소멸.
     *  @param variant WroughtnautPatterns.V_* (0 내려찍기 예고 · 1 착탄 · 2 등 뒤 약점 · 3 발구르기 고리 · 4 360° 차징 · 5 360° 착탄 · 6 발구르기 예고)
     *  @param dirRad 보스 바라보는 방향(라디안) · r/inner/w 치수 · aux 진행도 0..1
     */
    public static void knightFx(String key, double variant, double x, double y, double z, double dirRad,
                                double r, double inner, double w, double aux, double durMs) {
        String k = key == null ? "" : key;
        if (!k.isEmpty()) {
            Fx ex = KEYED.remove(k);
            if (ex != null) EFFECTS.remove(ex);
        }
        long now = System.nanoTime();
        long dur = (long) (clampD(durMs, 60.0, 2000.0, 240.0) * 1_000_000.0);
        int v = (int) Math.floor(clampD(variant, 0.0, WroughtnautPatterns.VARIANT_COUNT - 1, 0.0));
        double halfRad = WroughtnautPatterns.halfRadOf(v);
        Fx f = new Fx(SHAPE_KNIGHT_FX, currentDim, x, y, z, r, inner, w, halfRad, dirRad, now, dur, 0xFFC24A,
                0, 0, 0, 1, 0, 0xFFF1C8, v, clampD(aux, 0.0, 1.0, 0.0));
        f.key = k;
        EFFECTS.add(f);
        if (!k.isEmpty()) KEYED.put(k, f);
        trimEffects();
    }

    /** 강철 기사 장판 키잉("wn:") 전부 제거 — 전투 종료·차원 이탈 정리용. */
    public static void clearKnightFx() {
        EFFECTS.removeIf(f -> f.shape == SHAPE_KNIGHT_FX && (f.key == null || f.key.startsWith("wn:")));
        KEYED.entrySet().removeIf(e -> e.getKey() != null && e.getKey().startsWith("wn:"));
    }

    /** 이 영역(ExactTileGrid.REGION_*)의 정확한 피격 칸 목록 — 렌더러/테스트 공용. */
    public static long[] exactCells(int region, double ox, double oz, double r, double inner, double w, double halfDeg, double dirRad) {
        return ExactTileGrid.collect(region, ox, oz, r, inner, w, Math.toRadians(Math.max(0.0, Math.min(180.0, halfDeg))), dirRad);
    }

    /** 키잉 효과 즉시 제거 (중도 취소·정리용). */
    public static void clearFx(String key) {
        if (key == null) return;
        Fx f = KEYED.remove(key);
        if (f != null) EFFECTS.remove(f);
    }

    private static void trimEffects() {
        while (EFFECTS.size() > MAX_EFFECTS) {
            try { Fx old = EFFECTS.remove(0); if (old != null && !old.key.isEmpty()) KEYED.remove(old.key, old); } catch (Throwable ignored) { break; }
        }
    }

    // ── 충격파 ─────────────────────────────────────────────────────
    public static void impactCircle(double x, double y, double z, double radius, double durMs, double delayMs, double color) {
        add(IMPACT_CIRCLE, x, y, z, radius, 0, 0, 0, 0, durMs, delayMs, color);
    }

    public static void impactCone(double x, double y, double z, double radius, double halfDeg, double dirRad, double durMs, double delayMs, double color) {
        add(IMPACT_CONE, x, y, z, radius, 0, 0, halfDeg, dirRad, durMs, delayMs, color);
    }

    public static void impactRing(double x, double y, double z, double inner, double outer, double durMs, double delayMs, double color) {
        add(IMPACT_RING, x, y, z, outer, inner, 0, 0, 0, durMs, delayMs, color);
    }

    // ── RRPG 4직업 Lv.5 스킬 전용 3D 이펙트 (2026-12-25) ────────────────
    /**
     * 스킬별 3D 복합 이펙트 1개를 등록한다 (클라 전용 · RpgSkillLv5Fx_Client_v1.js 가 호출).
     *  @param kind     LV5_* 상수 (0..15) — RaksFxRenderer.drawLv5 의 스킬별 렌더러
     *  @param x,y,z    기준점. 지면 고정 스킬은 발/지면 높이, 조준 사격(8·9·14)은 눈 높이, 독 칼날(4)은 대상 중심
     *  @param yawDeg   MC yaw(도 · 0=남) — 전방(-sin,cos) 기준
     *  @param radius   스킬 반경/사거리(블록) — 렌더러가 효과 크기로 사용
     *  @param durMs    160~5000ms 로 클램프 · 지나면 자동 만료
     *  @param delayMs  0~5000ms 지연 시작
     *  @param color    주 색(0xRRGGBB) · @param color2 보조/accent 색
     *  @param aux      보조값 — 조준 스킬은 pitch(도), 얼음 창은 콘 각도(도), 화살비는 파도 수
     */
    public static void lv5(double kind, double x, double y, double z, double yawDeg, double radius,
                           double durMs, double delayMs, double color, double color2, double aux) {
        long now = System.nanoTime();
        long delay = (long) (clampD(delayMs, 0.0, 5000.0, 0.0) * 1_000_000.0);
        long dur = (long) (clampD(durMs, 160.0, 5000.0, 620.0) * 1_000_000.0);
        int k = (int) Math.floor(clampD(kind, 0.0, LV5_KIND_COUNT - 1, 0.0));
        int c1 = ((int) Math.floor(color)) & 0xFFFFFF;
        int c2 = ((int) Math.floor(color2)) & 0xFFFFFF;
        double yawRad = Math.toRadians(clampD(yawDeg, -720.0, 720.0, 0.0));
        double r = clampD(radius, 0.5, 40.0, 3.0);
        Fx f = new Fx(FX_LV5, currentDim, x, y, z, r, 0, 0, 0, yawRad,
                now + delay, dur, c1, 0, 0, 0, 1, 0, c2, k, clampD(aux, -360.0, 360.0, 0.0));
        EFFECTS.add(f);
        trimLv5();
        trimEffects();
    }

    private static void trimLv5() {
        int count = 0;
        for (Fx f : EFFECTS) { if (f.shape == FX_LV5) count++; }
        int i = 0;
        while (count > MAX_LV5 && i < EFFECTS.size()) {
            Fx f = EFFECTS.get(i);
            if (f.shape == FX_LV5) {
                EFFECTS.remove(i);
                count--;
                if (!f.key.isEmpty()) KEYED.remove(f.key, f);
            } else {
                i++;
            }
        }
    }

    public static int lv5Count() {
        int count = 0;
        for (Fx f : EFFECTS) { if (f.shape == FX_LV5) count++; }
        return count;
    }

    // ── 포탈 (실시간 회전) ──────────────────────────────────────────
    public static void setPortal(String id, String dim, double x, double y, double z, double radius, double height) {
        setPortal(id, dim, x, y, z, radius, height, "");
    }

    /** 포탈 스킨 지정 등록 — style "p2"(보스·아케인 볼텍스) / "t2"(마을↔1섬 관문·사이언 하이퍼드라이브) / "" 기본. */
    public static void setPortal(String id, String dim, double x, double y, double z, double radius, double height, String style) {
        String key = id == null ? "" : id;
        Portal p = PORTALS.computeIfAbsent(key, k -> new Portal());
        p.id = key;
        p.dim = dim == null ? "" : dim;
        p.x = x; p.y = y; p.z = z;
        p.radius = Math.max(0.3, radius);
        p.height = Math.max(0.8, height);
        p.style = style == null ? "" : style;
    }

    public static void clearPortal(String id) {
        if (id == null) return;
        PORTALS.remove(id);
    }

    static List<Fx> snapshot() { return new ArrayList<>(EFFECTS); }

    static Collection<Portal> portals() { return new ArrayList<>(PORTALS.values()); }

    static void prune(long nowNanos) {
        EFFECTS.removeIf(f -> f.expired(nowNanos));
        if (!KEYED.isEmpty()) KEYED.entrySet().removeIf(e -> e.getValue().expired(nowNanos));
    }
}
