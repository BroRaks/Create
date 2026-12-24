package com.raks.mobs.combat;

import java.util.HashMap;
import java.util.Map;

/**
 * raks_mobs 독자 전투 시스템 — 무기 유형(스타일) · 차원 · 상수 단일 표 (공용 · 클라/서버 공용).
 *
 *  · Better Combat / Combat Roll / Player Animation Lib 3종을 제거하고 raks_mobs 안에서 직접
 *    무기 유형별 3인칭 자세·모션·납도·참격·우클릭 가드·저스트 패링을 그린다.
 *  · 이 표는 다음 두 곳이 같은 규칙을 쓴다:
 *      ① Java 렌더러(CombatRenderHelper) — 손에 든 아이템으로 스타일 판정
 *      ② KubeJS 서버/클라(RpgCombatMotion_Server/Client_v1.js · RpgWeaponFx_Server_v1.js) — 스타일 ID·가드·패링
 *    → 한쪽만 바뀌면 combat_motion_qa/run_qa.py 가 잡는다 (49종 커스텀 무기 kind 표 대조).
 *  · 활동 차원: kubejs:rrpg · kubejs:rrpg_boss 에서만 ON. 생활 월드(오버월드·네더·엔더)는 100% 바닐라.
 */
public final class CombatStyle {
    private CombatStyle() {}

    // ── 스타일 ID (KubeJS 와 공유하는 정수 — 바꾸면 QA 상수표도 함께) ──
    public static final int NONE = 0;
    public static final int GREATSWORD = 1;   // 대검(양손): kubejs:warrior_sword · 바닐라 검 6종
    public static final int DUAL = 2;         // 쌍도(쌍수 단검): 도적 양손 단검
    public static final int DAGGER = 3;       // 단도(한손): 단검 1자루
    public static final int SHIELD = 4;       // 검방: 방패 + 한손 무기 (또는 방패 단독)
    public static final int STAFF = 5;        // 지팡이·주술봉·신장대 (양손)
    public static final int TOME = 6;         // 마도서
    public static final int TALISMAN = 7;     // 부적검 (도사 한손 검)
    public static final int CHARM = 8;        // 부적 (종이)
    public static final int FAN = 9;          // 부채
    public static final int BEADS = 10;       // 염주
    public static final int BELL = 11;        // 방울
    public static final int BOW = 12;         // 활·석궁 (양손)
    public static final int HALBERD = 13;     // 도끼창·삼지창·철퇴 (양손 중량)

    // ── 차원 ──
    public static final String DIM_RRPG = "kubejs:rrpg";
    public static final String DIM_RRPG_BOSS = "kubejs:rrpg_boss";

    // ── 전투 상수 (KubeJS 와 동일 값 — QA 가 대조) ──
    /** 우클릭 가드 시작 후 저스트 패링 판정 윈도우(ms). 약 4~5틱. */
    public static final long PARRY_WINDOW_MS = 220L;
    /** 비전투 자동 납도까지의 시간(ms). 공격·스킬·가드 시 즉시 발도. */
    public static final long SHEATHE_DELAY_MS = 6500L;
    /** 일반(타이밍 실패) 가드의 피해 경감 비율 (0.65 = 65% 경감, 35%만 받음). */
    public static final double GUARD_REDUCE = 0.65D;
    /** 패링 성공 후 재패링 쿨타임(ms) — 연타 어뷰징 방지. */
    public static final long PARRY_COOLDOWN_MS = 900L;
    /** 가드 재입력 최소 간격(ms) — 우클릭 연타로 패링 윈도우를 계속 갱신하는 어뷰징 방지. */
    public static final long GUARD_REPRESS_MS = 350L;
    /** 저스트 패링 순간의 짧은 히트스톱(ms). */
    public static final long PARRY_HITSTOP_MS = 80L;

    // ── 회피기(스텝·구르기) — 왼쪽 Alt · 4방향 · 무적 프레임 (KubeJS 서버/클라와 동일 값 · QA 대조) ──
    /** 스텝(짧게 톡) 지속(ms). */
    public static final long STEP_DURATION_MS = 260L;
    /** 스텝 무적 프레임(ms). */
    public static final long STEP_IFRAME_MS = 260L;
    /** 스텝 쿨타임(ms) — 구르기와 공유. */
    public static final long STEP_COOLDOWN_MS = 1000L;
    /** 스텝 수평 추진 속도(블록/틱). */
    public static final double STEP_SPEED = 0.82D;
    /** 구르기(길게 누름 · 더블탭) 지속(ms). */
    public static final long ROLL_DURATION_MS = 420L;
    /** 구르기 무적 프레임(ms). */
    public static final long ROLL_IFRAME_MS = 350L;
    /** 구르기 쿨타임(ms) — 스텝과 공유. */
    public static final long ROLL_COOLDOWN_MS = 1400L;
    /** 구르기 수평 추진 속도(블록/틱). */
    public static final double ROLL_SPEED = 1.03D;
    /** 왼쪽 Alt 를 이 시간(ms) 이상 누르면 스텝 → 구르기로 전환. */
    public static final long DODGE_HOLD_MS = 180L;
    /** 왼쪽 Alt 더블탭 판정 간격(ms). */
    public static final long DODGE_DOUBLE_TAP_MS = 300L;
    /** 누른 직후 스텝이 발동된 뒤 이 시간(ms) 안의 구르기 요청은 스텝을 구르기로 승격(쿨타임 공유 예외). */
    public static final long DODGE_UPGRADE_WINDOW_MS = 320L;

    private static final Map<String, Integer> CUSTOM = new HashMap<>();
    private static final Map<String, Integer> VANILLA = new HashMap<>();

    static {
        // 커스텀 RPG 무기 49종 — RpgCustomWeapons_Shared_v1.js kind 와 1:1
        put(CUSTOM, DAGGER, "breeze_dagger", "dawn_dagger", "frost_dagger", "gale_twin_dagger",
                "ember_dagger", "tide_dagger", "bloom_dagger", "thunder_dagger", "moonlit_dagger",
                "abyss_dagger", "kagura_dagger", "celestial_dagger");
        put(CUSTOM, BOW, "breeze_bow", "forest_bow", "tide_bow", "ember_bow", "thunder_bow",
                "frost_bow", "windcaller_bow", "amos_bow");
        put(CUSTOM, STAFF, "breeze_staff", "ember_staff", "frost_staff", "tide_staff", "bloom_staff",
                "thunder_staff", "geo_staff", "abyss_staff", "kagura_staff");
        put(CUSTOM, TOME, "skyward_atlas");
        put(CUSTOM, TALISMAN, "cheongpung_talisman", "eumyang_talisman", "baekho_talisman",
                "taegeuk_sword", "cheonji_talisman");
        put(CUSTOM, CHARM, "jinyeon_talisman", "hwayeom_talisman", "hyeonmu_talisman");
        put(CUSTOM, FAN, "reed_fan", "pungnyeong_fan", "byeokryeok_fan", "seonnyeo_fan");
        put(CUSTOM, BEADS, "suho_beads", "banya_beads");
        put(CUSTOM, BELL, "moon_bell");
        put(CUSTOM, STAFF, "cheongryong_rod", "juhak_rod", "cheonpung_gohei", "yeouiju_staff");

        // 직업 기본 무기 5종(전사 검·도적 단검·법사 지팡이·도사 부적검·균사왕 도끼창)
        put(CUSTOM, GREATSWORD, "warrior_sword");
        put(CUSTOM, DAGGER, "rogue_dagger");
        put(CUSTOM, STAFF, "mage_staff");
        put(CUSTOM, TALISMAN, "shaman_talisman");
        put(CUSTOM, HALBERD, "mycelia_halberd");

        // 바닐라 (minecraft 네임스페이스)
        putNs(VANILLA, "minecraft:", GREATSWORD, "wooden_sword", "stone_sword", "iron_sword", "golden_sword",
                "diamond_sword", "netherite_sword");
        putNs(VANILLA, "minecraft:", HALBERD, "trident", "mace");
        putNs(VANILLA, "minecraft:", BOW, "bow", "crossbow");
        putNs(VANILLA, "minecraft:", SHIELD, "shield");
    }

    private static void put(Map<String, Integer> map, int style, String... names) {
        putNs(map, "kubejs:", style, names);
    }

    private static void putNs(Map<String, Integer> map, String ns, int style, String... names) {
        for (String n : names) map.put(ns + n, style);
    }

    private static String pathOf(String id) {
        if (id == null) return "";
        String s = id.trim().toLowerCase();
        if (s.isEmpty() || s.equals("minecraft:air") || s.equals("air")) return "";
        int i = s.indexOf(':');
        return i >= 0 ? s.substring(i + 1) : s;
    }

    public static boolean isShieldId(String id) {
        if (id == null) return false;
        String s = id.trim().toLowerCase();
        if (s.isEmpty() || s.equals("minecraft:air")) return false;
        String path = pathOf(s);
        return s.equals("minecraft:shield") || path.endsWith("_shield") || path.equals("shield");
    }

    /** 아이템 단독 스타일 (쌍수·검방 조합은 styleOf(main, off) 가 판정). */
    public static int baseStyle(String itemId) {
        if (itemId == null) return NONE;
        String id = itemId.trim().toLowerCase();
        if (id.isEmpty() || id.equals("minecraft:air") || id.equals("air")) return NONE;
        if (isShieldId(id)) return SHIELD;
        Integer c = CUSTOM.get(id);
        if (c != null) return c;
        Integer v = VANILLA.get(id);
        if (v != null) return v;
        // 표에 없는 것 — 이름 규칙 폴백 (KubeJS 판정과 동일)
        String path = pathOf(id);
        if (path.endsWith("_dagger") || path.equals("dagger")) return DAGGER;
        if (path.endsWith("_sword") || path.equals("sword")) return GREATSWORD;
        if (path.endsWith("_staff") || path.endsWith("_rod") || path.endsWith("_gohei") || path.equals("staff")) return STAFF;
        if (path.endsWith("_tome") || path.equals("tome")) return TOME;
        if (path.endsWith("_bow") || path.equals("bow") || path.equals("crossbow")) return BOW;
        return NONE;
    }

    /** 주손·왼손 아이템을 함께 보고 최종 스타일 판정 (쌍도 · 검방 포함). */
    public static int styleOf(String mainId, String offId) {
        int main = baseStyle(mainId);
        boolean shieldOff = isShieldId(offId);
        if (main == SHIELD) {
            return SHIELD;
        }
        if (shieldOff && (main == GREATSWORD || main == HALBERD || main == DAGGER || main == TALISMAN || main == STAFF)) {
            return SHIELD;
        }
        if (main == DAGGER && baseStyle(offId) == DAGGER) {
            return DUAL;
        }
        if (main == NONE && shieldOff) {
            return SHIELD;
        }
        return main;
    }

    /** 우클릭 가드 + 저스트 패링 가능한 장비: 방패 · 대검 · 쌍도 (도끼창 포함 중량 양손). */
    public static boolean isGuardCapable(int style) {
        return style == SHIELD || style == GREATSWORD || style == HALBERD || style == DUAL;
    }

    public static boolean isRrpgDimId(String dim) {
        return DIM_RRPG.equals(dim) || DIM_RRPG_BOSS.equals(dim);
    }

    public static String nameOf(int style) {
        switch (style) {
            case GREATSWORD: return "greatsword";
            case DUAL: return "dual";
            case DAGGER: return "dagger";
            case SHIELD: return "shield";
            case STAFF: return "staff";
            case TOME: return "tome";
            case TALISMAN: return "talisman";
            case CHARM: return "charm";
            case FAN: return "fan";
            case BEADS: return "beads";
            case BELL: return "bell";
            case BOW: return "bow";
            case HALBERD: return "halberd";
            default: return "none";
        }
    }
}
