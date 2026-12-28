package com.raks.mobs.fish;

import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.CustomData;

import java.util.HashMap;
import java.util.Map;

/**
 * 🐟 낚시 3D 물고기 53종 (KubeJS kubejs:fish_*) — 공용 읽기 도우미 · cm 비례 스케일 표.
 *
 *   · 아이템 자체는 KubeJS 가 등록한 바닐라 Item(kubejs:fish_<base>) 이고, 낚시 성공 시
 *     Fishing_Server_v1.js 가 minecraft:custom_data 에
 *       fish_base(문자열) · fish_size(cm, double) · fish_weight(kg, double) · fish_tier(normal/big/whale)
 *     를 넣어 둔다. raks_mobs 는 그 값을 읽어 3D 모델(raks_mobs:geo/entity/fish_<base>.geo.json)을
 *     "실제 cm 크기 그대로" 손에 들고/머리 위로 들어 자랑하게 그린다.
 *
 *   · 스케일 공식 (16px = 1블록 = 1m, 모델은 x·z 가운데 0 · 배 밑면 y=0 으로 정규화):
 *       1m 이하: worldLen = clamp(cm/100 × 2.0, 0.35, 10.0)         (100cm → 2.0블록)
 *       1m 초과: worldLen = 2.0 + (cm/100 − 1) × 1.0, clamp 10.0     (400cm → 5.0블록 · 900cm → 10.0블록)
 *       S(base, cm) = worldLen(cm) / (Lz_px / 16)
 *     → 2026-12-29: 4.2 상한에 400cm 가오리와 900cm 범고래가 같이 묶이던 것을 풀어
 *       큰 물고기일수록 확실히 웅장하게(900cm = 400cm 의 2배) 보이도록 확장.
 *     · 1인칭은 FP_WORLD_MAX(7.0블록) 로 따로 상한을 둬 화면을 완전히 가리지 않게 한다.
 *     무게(kg)는 크기 스케일과 무관(툴팁·표시용).
 */
public final class FishItems {
    public static final String NS = "kubejs";
    public static final String PREFIX = "fish_";
    public static final float WORLD_MIN = 0.35F;   // 가시성 하한 35cm (소형어도 손에 또렷하게)
    /** 2026-12-29 형락님 제보 — 400cm 가오리와 900cm 범고래가 4.2 상한에 함께 걸려 같은 크기로 보이던 문제 수정: 4.2 → 10.0블록. */
    public static final float WORLD_MAX = 10.00F;
    public static final float DEFAULT_WORLD = 0.80F;
    /** 1m 이하 소형어 배율 — 100cm 까지는 cm/100 × 2.0 블록 (예: 30cm→0.6 · 100cm→2.0). */
    public static final float DISPLAY_SCALE = 2.0F;
    /** 1m 초과 대형어 증가량 — 1m(2.0블록) 이후 1m 마다 1.0블록씩 커진다 (400cm→5.0 · 900cm→10.0). */
    public static final float LARGE_BLOCK_PER_M = 1.0F;
    /** 1인칭 상한 — 화면을 완전히 가리지 않도록 3인칭(WORLD_MAX 10.0)과 분리한 7.0블록. */
    public static final float FP_WORLD_MAX = 7.00F;

    /** base → 모델 바운딩 {Lz(몸길이 px), Ly(높이 px)} — v5 자산 실측 (fish3d_v3_work/v5/preview/model_stats_v5.json). */
    private static final Map<String, float[]> SIZE = new HashMap<>();

    static {
        SIZE.put("fish_crucian", new float[]{21.929F, 12.929F});
        SIZE.put("fish_minnow", new float[]{21.237F, 7.015F});
        SIZE.put("fish_anchovy", new float[]{21.318F, 5.706F});
        SIZE.put("fish_mackerel", new float[]{14.000F, 6.700F});            // Hybrid Aquatic 1.7.5 mackerel
        SIZE.put("fish_goby", new float[]{19.666F, 8.233F});
        SIZE.put("fish_horse_mackerel", new float[]{18.000F, 11.000F});     // Hybrid Aquatic 1.7.5 trevally
        SIZE.put("fish_carp", new float[]{17.000F, 8.850F});                // Hybrid Aquatic 1.7.5 carp
        SIZE.put("fish_trout", new float[]{40.000F, 16.000F});              // Hybrid Aquatic 1.7.5 trout
        SIZE.put("fish_bream", new float[]{25.029F, 12.230F});
        SIZE.put("fish_seabass", new float[]{17.000F, 11.560F});            // Hybrid Aquatic 1.7.5 sea_bass
        SIZE.put("fish_rockfish", new float[]{13.500F, 9.750F});            // Hybrid Aquatic 1.7.5 rockfish
        SIZE.put("fish_squid", new float[]{33.028F, 5.246F});
        SIZE.put("fish_mandarin", new float[]{19.330F, 10.720F});
        SIZE.put("fish_amberjack", new float[]{32.570F, 11.110F});
        SIZE.put("fish_king_salmon", new float[]{35.306F, 13.026F});
        SIZE.put("fish_tuna", new float[]{50.000F, 25.150F});               // Hybrid Aquatic 1.7.5 tuna
        SIZE.put("fish_pufferfish", new float[]{10.000F, 6.100F});          // Hybrid Aquatic 1.7.5 blowfish_medium
        SIZE.put("fish_eel", new float[]{36.525F, 6.513F});
        SIZE.put("fish_flatfish", new float[]{23.224F, 5.702F});
        SIZE.put("fish_catfish", new float[]{24.810F, 12.130F});            // naturalist catfish
        SIZE.put("fish_octopus", new float[]{17.520F, 6.000F});             // Hybrid Aquatic 1.7.5 octopus
        SIZE.put("fish_golden_carp", new float[]{30.401F, 15.369F});
        SIZE.put("fish_marlin", new float[]{45.978F, 11.869F});
        SIZE.put("fish_anglerfish", new float[]{14.240F, 7.460F});          // Hybrid Aquatic 1.7.5 anglerfish
        SIZE.put("fish_swordfish", new float[]{58.826F, 23.413F});
        SIZE.put("fish_coelacanth", new float[]{31.000F, 14.260F});         // Hybrid Aquatic 1.7.5 coelacanth
        SIZE.put("fish_dragon_carp", new float[]{33.905F, 15.988F});
        SIZE.put("fish_shark", new float[]{44.700F, 15.551F});              // 기존 자체 상어 — 그대로 유지
        SIZE.put("fish_oarfish", new float[]{90.000F, 31.910F});            // Hybrid Aquatic 1.7.5 oarfish
        SIZE.put("fish_orca", new float[]{105.000F, 37.000F});              // Hybrid Aquatic 1.7.5 orca
        SIZE.put("fish_whale", new float[]{192.000F, 39.920F});             // naturalist whale
        SIZE.put("fish_great_white_shark", new float[]{82.610F, 31.640F});  // Hybrid Aquatic 1.7.5 great_white_shark
        SIZE.put("fish_sunfish", new float[]{55.000F, 79.500F});            // Hybrid Aquatic 1.7.5 ocean_sunfish
        // ── 2026-12-26 Hybrid Aquatic 1.7.5 공식 모델 추가 20종 (총 53종) ──
        SIZE.put("fish_clownfish", new float[]{9.500F, 6.180F});   // Hybrid Aquatic 1.7.5 clownfish_big
        SIZE.put("fish_goldfish", new float[]{16.000F, 11.009F});   // Hybrid Aquatic 1.7.5 common_goldfish
        SIZE.put("fish_betta", new float[]{9.750F, 7.000F});   // Hybrid Aquatic 1.7.5 betta
        SIZE.put("fish_piranha", new float[]{8.910F, 7.000F});   // Hybrid Aquatic 1.7.5 piranha
        SIZE.put("fish_flying_fish", new float[]{12.743F, 5.657F});   // Hybrid Aquatic 1.7.5 flying_fish
        SIZE.put("fish_seahorse", new float[]{5.753F, 7.598F});   // Hybrid Aquatic 1.7.5 seahorse
        SIZE.put("fish_moray_eel", new float[]{31.000F, 9.000F});   // Hybrid Aquatic 1.7.5 moray_eel
        SIZE.put("fish_barracuda", new float[]{58.000F, 18.921F});   // Hybrid Aquatic 1.7.5 barracuda
        SIZE.put("fish_mahi", new float[]{33.650F, 15.414F});   // Hybrid Aquatic 1.7.5 mahi_mahi
        SIZE.put("fish_lionfish", new float[]{15.000F, 12.882F});   // Hybrid Aquatic 1.7.5 lionfish
        SIZE.put("fish_cuttlefish", new float[]{16.696F, 4.802F});   // Hybrid Aquatic 1.7.5 cuttlefish
        SIZE.put("fish_golden_dorado", new float[]{38.000F, 14.613F});   // Hybrid Aquatic 1.7.5 golden_dorado
        SIZE.put("fish_flower_crab", new float[]{7.836F, 4.026F});   // Hybrid Aquatic 1.7.5 flower_crab
        SIZE.put("fish_lobster", new float[]{13.733F, 4.872F});   // Hybrid Aquatic 1.7.5 lobster
        SIZE.put("fish_hammerhead", new float[]{53.178F, 20.149F});   // Hybrid Aquatic 1.7.5 hammerhead_shark
        SIZE.put("fish_manta_ray", new float[]{43.000F, 3.000F});   // Hybrid Aquatic 1.7.5 manta_ray
        SIZE.put("fish_seadragon", new float[]{18.312F, 10.576F});   // Hybrid Aquatic 1.7.5 leafy_seadragon
        SIZE.put("fish_giant_squid", new float[]{136.000F, 14.000F});   // Hybrid Aquatic 1.7.5 giant_squid
        SIZE.put("fish_whale_shark", new float[]{141.388F, 50.912F});   // Hybrid Aquatic 1.7.5 whale_shark
        SIZE.put("fish_basking_shark", new float[]{98.193F, 34.907F});   // Hybrid Aquatic 1.7.5 basking_shark
    }

    /** base → 모델 최하단 y(px) — 2026-12-25 v5 자산 실측(geo bbox min y). 거의 0, 몇 종만 음수/양수. */
    private static final Map<String, Float> BOTTOM = new HashMap<>();
    static {
        // 2026-12-29 GeckoLib 규약(load_geo_gl·bone_matrices_gl)으로 53종 geo bbox minY 재실측: **53종 전부 0.000px**
        //   (배 밑면 y=0 정규화). swordfish 는 6f8bf56 에서 잘려 있던 지느러미 23큐브를 6f8bf56~1 원본으로 복원한 뒤
        //   다시 minY 0 · Lz 58.826 · Ly 23.413 (SIZE 표와 일치). 예전 anchovy/shark/marlin/swordfish 비-GeckoLib 값은 0 으로 정정.
    }

    /** 물고기 모델 최하단 y(px) — 모르는 종은 0. */
    public static float bottomPx(String base) {
        Float v = base == null ? null : BOTTOM.get(base);
        return v == null ? 0F : v;
    }

    private FishItems() {}

    public static boolean known(String base) {
        return base != null && SIZE.containsKey(base);
    }

    /** 모델 길이(px). 모르는 종이면 0. */
    public static float lzPx(String base) {
        float[] s = base == null ? null : SIZE.get(base);
        return s == null ? 0F : s[0];
    }

    /** 모델 높이(px). 모르는 종이면 0. */
    public static float lyPx(String base) {
        float[] s = base == null ? null : SIZE.get(base);
        return s == null ? 0F : s[1];
    }

    /** kubejs:fish_* 아이템인지. */
    public static boolean isFishItem(ItemStack stack) {
        if (stack == null || stack.isEmpty()) return false;
        try {
            ResourceLocation key = BuiltInRegistries.ITEM.getKey(stack.getItem());
            return key != null && NS.equals(key.getNamespace()) && key.getPath().startsWith(PREFIX);
        } catch (Throwable ignored) {
            return false;
        }
    }

    /** 아이템 id 경로 (kubejs:fish_tuna → fish_tuna). */
    public static String pathOf(ItemStack stack) {
        try {
            ResourceLocation key = BuiltInRegistries.ITEM.getKey(stack.getItem());
            return key == null ? "" : key.getPath();
        } catch (Throwable ignored) {
            return "";
        }
    }

    public static CompoundTag tagOf(ItemStack stack) {
        if (stack == null || stack.isEmpty()) return null;
        try {
            CustomData cd = stack.get(DataComponents.CUSTOM_DATA);
            if (cd != null) return cd.copyTag();
        } catch (Throwable ignored) {}
        return null;
    }

    /** 어종 base — custom_data fish_base 우선, 없으면 아이템 id 경로. */
    public static String baseOf(ItemStack stack) {
        CompoundTag tag = tagOf(stack);
        if (tag != null) {
            try {
                String b = tag.getString("fish_base");
                if (b != null && !b.isEmpty()) return b.startsWith(NS + ":") ? b.substring(NS.length() + 1) : b;
            } catch (Throwable ignored) {}
        }
        return pathOf(stack);
    }

    /** 잡은 크기(cm). 없으면 0 이하. */
    public static double sizeCmOf(ItemStack stack) {
        CompoundTag tag = tagOf(stack);
        if (tag == null) return -1.0;
        try {
            if (tag.contains("fish_size")) return tag.getDouble("fish_size");
        } catch (Throwable ignored) {}
        return -1.0;
    }

    public static double weightKgOf(ItemStack stack) {
        CompoundTag tag = tagOf(stack);
        if (tag == null) return -1.0;
        try {
            if (tag.contains("fish_weight")) return tag.getDouble("fish_weight");
        } catch (Throwable ignored) {}
        return -1.0;
    }

    /** fish_tier → 0 normal · 1 big(대어) · 2 whale(월척). */
    public static int tierOf(ItemStack stack) {
        CompoundTag tag = tagOf(stack);
        if (tag == null) return 0;
        try {
            String t = tag.getString("fish_tier");
            if ("whale".equals(t)) return 2;
            if ("big".equals(t)) return 1;
        } catch (Throwable ignored) {}
        return 0;
    }

    /** 월드 몸길이(블록 = m). cm 이 없으면 DEFAULT_WORLD. */
    public static float worldLenOf(double cm) {
        if (!(cm > 0.0) || !Double.isFinite(cm)) return DEFAULT_WORLD;
        float m = (float) (cm / 100.0);
        float w = (m <= 1.0F) ? m * DISPLAY_SCALE
                              : DISPLAY_SCALE + (m - 1.0F) * LARGE_BLOCK_PER_M;
        if (w < WORLD_MIN) w = WORLD_MIN;
        if (w > WORLD_MAX) w = WORLD_MAX;
        return w;
    }

    /** 1인칭 몸길이(블록) — 월드 크기를 FP_WORLD_MAX(7.0블록) 에서 따로 상한. */
    public static float firstPersonLenOf(double cm) {
        return Math.min(worldLenOf(cm), FP_WORLD_MAX);
    }

    /** 3인칭·다른 플레이어 시야 모델 배율 S = worldLen(cm) / (Lz_px / 16). */
    public static float sizeScale(String base, double cm) {
        float lz = lzPx(base);
        if (!(lz > 0F)) return 1.0F;
        return worldLenOf(cm) / (lz / 16.0F);
    }

    /** 1인칭 모델 배율 S = min(worldLen, FP_WORLD_MAX) / (Lz_px / 16). */
    public static float firstPersonScale(String base, double cm) {
        float lz = lzPx(base);
        if (!(lz > 0F)) return 1.0F;
        return firstPersonLenOf(cm) / (lz / 16.0F);
    }
}
