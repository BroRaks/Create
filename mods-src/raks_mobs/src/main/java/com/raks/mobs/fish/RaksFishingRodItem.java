package com.raks.mobs.fish;

import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.stats.Stats;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResultHolder;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.FishingHook;
import net.minecraft.world.item.FishingRodItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.gameevent.GameEvent;

/**
 * 🎣 커스텀 낚싯대 10종 아이템(kubejs:rod_wood … rod_celestial) — 진짜 바닐라 낚싯대(FishingRodItem) (2026-12-25 · 2026-12-28 10종 1:1 개편).
 *
 *   · KubeJS 2101.7.2 에는 fishing_rod 아이템 빌더가 없어 일반 Item 으로만 등록할 수 있다.
 *     그래서 raks_mobs 가 상속 클래스로 등록하고(네임스페이스만 "kubejs" — ID 유지) KubeJS 등록은 뺐다.
 *   · 2026-12-28 — 아이템 10종 = 레벨 10단계 1:1 매핑: rod_wood(1) · rod_bamboo(2) · rod_bronze(3) · rod_deepsea(4) · rod_dragon(5)
 *     · rod_astral(6) · rod_crimson(7) · rod_glacial(8) · rod_eclipse(9) · rod_celestial(10).
 *     스택 custom_data.fish_rod_lv 가 있으면(1.5.66 세이브 승계) 그 값을 우선, 없으면 아이템 자체 레벨을 쓴다.
 *     (Fishing_Shared_v1.js RODS · RaksFishingRodItem.rodBiteMult 표와 같은 값)
 *   · 동작은 바닐라 FishingRodItem 과 같다:
 *       우클릭 → new FishingHook(player, level, luck, lureSpeed) → player.fishing = hook
 *       → 찌 비행·낚싯줄·물에 뜸·물거품 접근·찌 잠김(입질: handleEntityEvent 30)
 *       → 입질 중 우클릭 → retrieve() → NeoForge ItemFishedEvent (KubeJS onFished 가 드랍 취소 후 장력 미니게임 시작)
 *       → 입질 전 우클릭은 이벤트 없이 빈 회수.
 *   · use() 오버라이드 2가지:
 *       ① 던질 때 "입질까지의 대기(lureSpeed)" 를 낚싯대 레벨(fish_rod_lv)·파츠 찌(fishing_parts_v1)·미끼 5종 보정으로 바꾼다.
 *       ② 회수할 때 바닐라처럼 hurtAndBreak 를 부르지 않는다 — 내구도 무제한(2026-12-26).
 *   · 미끼 우선순위 (2026-12-28 C-1): ① [미끼] 탭에서 장착한 미끼(fishing_equip_v1)이 보조손/인벤에 있으면 그 미끼
 *       ② 없으면 보조손에 든 미끼 ③ 그 밖에는 미끼 없음 — 인벤토리에서 최고 티어 미끼를 몰래 쓰지 않는다.
 */
public class RaksFishingRodItem extends FishingRodItem {

    /** 바닐라 FishingHook.catchingFish: timeUntilLured nextInt(100,600) 평균 350틱 + timeUntilHooked nextInt(20,80) 평균 50틱 = 400틱, timeUntilLured 에서 lureSpeed 를 그대로 뺀다 */
    private static final int VANILLA_BITE_MEAN_TICKS = 400;
    /**
     * 2026-12-29 형락님 "물고기 입질시간 다시 원래대로 돌려" — 1.5.66(6f8bf56) 값으로 복구.
     *   FishingCore.FISHING.castWaitMinMs 5200 · castWaitMaxMs 11200 의 평균(8.2초) · floor 1800ms(1.8초)
     *   Lv.1 무장비 8.2s · Lv.5 + 카본찌 + 지렁이 ≈ 4.5s · Lv.10 + 카본찌 + 용왕 떡밥 ≈ 3.4s (비 3.0s)
     */
    private static final double BASE_WAIT_MS = (5200.0 + 11200.0) / 2.0;
    private static final double WAIT_FLOOR_MS = 1800.0;     // FishingCore.FISHING.castWaitFloorMs
    private static final double RAIN_WAIT_MULT = 0.88;      // FishingCore.FISHING.rainBiteMult
    /** 시간제한 하한 — 최소 약 1.8초까지 빠르게(1.5.66 은 560 클램프) */
    private static final int MAX_LURE = 560;

    /** Lv.1~10 biteMult — Fishing_Shared_v1.js RODS[].biteMult 와 같은 값 */
    private static final double[] ROD_BITE = {
            1.00, 0.965, 0.93, 0.895, 0.86, 0.825, 0.79, 0.755, 0.72, 0.66
    };
    /** 아이템 base 자체의 레벨(태그가 없을 때) — 10종 1:1 매핑(기존 5종 Lv.1~5 · 신규 5종 Lv.6~10) */
    private static final String[] ROD_BASES = {
            "rod_wood", "rod_bamboo", "rod_bronze", "rod_deepsea", "rod_dragon",
            "rod_astral", "rod_crimson", "rod_glacial", "rod_eclipse", "rod_celestial"
    };

    public RaksFishingRodItem(Properties properties) {
        super(properties);
    }

    @Override
    public InteractionResultHolder<ItemStack> use(Level level, Player player, InteractionHand hand) {
        ItemStack stack = player.getItemInHand(hand);

        if (player.fishing != null) {
            // 회수: 바닐라 retrieve → (입질 중이면) 룻테이블 + NeoForge ItemFishedEvent 발화.
            //   바닐라 FishingRodItem 은 여기서 stack.hurtAndBreak(i, ...) 를 부르지만, 우리 낚싯대는 내구도 무제한이라 부르지 않는다.
            if (!level.isClientSide) {
                player.fishing.retrieve(stack);
            }
            level.playSound(null, player.getX(), player.getY(), player.getZ(),
                    SoundEvents.FISHING_BOBBER_RETRIEVE, SoundSource.NEUTRAL,
                    1.0F, 0.4F / (level.getRandom().nextFloat() * 0.4F + 0.8F));
            player.gameEvent(GameEvent.ITEM_INTERACT_FINISH);
            return InteractionResultHolder.sidedSuccess(stack, level.isClientSide());
        }

        // 던지기 — 바닐라 FishingRodItem.use 와 같은 순서, lureSpeed 만 우리 보정
        level.playSound(null, player.getX(), player.getY(), player.getZ(),
                SoundEvents.FISHING_BOBBER_THROW, SoundSource.NEUTRAL,
                0.5F, 0.4F / (level.getRandom().nextFloat() * 0.4F + 0.8F));
        if (level instanceof ServerLevel serverLevel) {
            // 2026-12-28 형락님 "인첸트는 못하게할껀데" — 행운의 바다·미끼 인챈트 효과 0 고정
            int luck = 0;
            int lure = lureSpeedTicks(stack, serverLevel, player);
            serverLevel.addFreshEntity(new FishingHook(player, level, luck, lure));
        }
        player.awardStat(Stats.ITEM_USED.get(this));
        player.gameEvent(GameEvent.ITEM_INTERACT_START);
        return InteractionResultHolder.sidedSuccess(stack, level.isClientSide());
    }

    /**
     * 내구도 무제한 — 구버전(내구도 있던 시절)에 지급된 낚싯대 스택에는 MAX_DAMAGE/DAMAGE 컴포넌트가 남아 있어
     * 다른 경로(바닐라 hurtAndBreak 등)로 손상될 수 있다. 인벤토리 틱에서 그 컴포넌트를 걷어내 정리한다.
     * (컴포넌트가 없으면 ItemStack.isDamageableItem() == false → 어떤 경로로도 내구도가 줄거나 파손되지 않는다.)
     */
    @Override
    public void inventoryTick(ItemStack stack, Level level, Entity entity, int slotId, boolean isSelected) {
        if (!level.isClientSide) {
            if (stack.has(DataComponents.MAX_DAMAGE)) {
                try {
                    stack.remove(DataComponents.MAX_DAMAGE);
                    stack.remove(DataComponents.DAMAGE);
                } catch (Throwable ignored) {}
            }
            // 2026-12-28 — 낚싯대 인챈트 차단: 옛 세이브에 붙어 있던 행운의 바다·미끼 인챈트도 떼어 낸다(효과 0)
            if (stack.has(DataComponents.ENCHANTMENTS)) {
                try { stack.remove(DataComponents.ENCHANTMENTS); } catch (Throwable ignored) {}
            }
        }
    }

    // ── 낚싯대 인챈트 차단 (2026-12-28 형락님 "인첸트는 못하게할껀데") ──
    @Override
    public boolean isEnchantable(ItemStack stack) {
        return false;
    }

    @Override
    public int getEnchantmentValue() {
        return 0;
    }

    /** 내구도 바 항상 숨김. */
    @Override
    public boolean isBarVisible(ItemStack stack) {
        return false;
    }

    /**
     * 입질 대기 보정: waitMs = BASE(8200ms) × 낚싯대 레벨 biteMult × 찌 파츠 biteMult(fishing_parts_v2) × 미끼 biteMult × (비 0.88), floor 1800ms.
     *   바닐라 timeUntilLured = nextInt(100,600) − lureSpeed, timeUntilHooked = nextInt(20,80) 이므로
     *   평균 대기 틱 = 400 − lureSpeed → lure = 400 − waitMs/50 을 0~560 으로 자른다(1.5.66 복구).
     */
    public static int lureSpeedTicks(ItemStack stack, ServerLevel level, Player player) {
        double waitMs = BASE_WAIT_MS * rodBiteMult(stack) * bobberBiteMult(player) * bestBaitBiteMult(player);
        boolean rain = false;
        try { rain = level.isRaining(); } catch (Throwable ignored) {}
        if (rain) waitMs *= RAIN_WAIT_MULT;
        if (waitMs < WAIT_FLOOR_MS) waitMs = WAIT_FLOOR_MS;

        // 미끼(lure) 인챈트 효과는 더하지 않는다 — 낚싯대 인챈트 차단(2026-12-28)
        int lure = (int) Math.round(VANILLA_BITE_MEAN_TICKS - waitMs / 50.0);
        return Math.max(0, Math.min(MAX_LURE, lure));
    }

    /** 낚싯대 레벨(1~10) → biteMult. 스택 custom_data.fish_rod_lv 우선, 없으면 base 로 승계. */
    public static double rodBiteMult(ItemStack stack) {
        int lv = rodLevelOf(stack);
        if (lv < 1) lv = 1;
        if (lv > 10) lv = 10;
        return ROD_BITE[lv - 1];
    }

    /** 스택의 낚싯대 레벨(1~10). 낚싯대가 아니면 0. */
    public static int rodLevelOf(ItemStack stack) {
        String path = pathOf(stack);
        int legacy = legacyLevelOf(path);
        if (legacy <= 0) return 0;
        try {
            CompoundTag tag = FishItems.tagOf(stack);
            if (tag != null && tag.contains("fish_rod_lv")) {
                int lv = tag.getInt("fish_rod_lv");
                if (lv >= 1) return Math.min(10, lv);
            }
        } catch (Throwable ignored) {}
        return legacy;
    }

    private static int legacyLevelOf(String path) {
        if (path == null) return 0;
        for (int i = 0; i < ROD_BASES.length; i++) {
            if (path.endsWith(ROD_BASES[i])) return i + 1;
        }
        return 0;
    }

    /** 찌 파츠 biteMult — player persistentData fishing_parts_v2(없으면 v1) 의 equip.bobber (없으면 기본 1.0). 2026-12-29 T2~T5 상향값. */
    private static double bobberBiteMult(Player player) {
        String bob = extractQuoted(persistentStr(player, "fishing_parts_v2"), "bobber");
        if (bob == null || bob.isEmpty()) bob = extractQuoted(persistentStr(player, "fishing_parts_v1"), "bobber");
        if ("bobber_hole".equals(bob)) return 0.93;
        if ("bobber_bar".equals(bob)) return 0.89;
        if ("bobber_led".equals(bob)) return 0.85;
        if ("bobber_carbon".equals(bob)) return 0.80;
        return 1.0;
    }

    /**
     * 미끼 biteMult — KubeJS findBaitSlot 과 같은 규칙(C-1):
     *   ① 장착한 미끼(fishing_equip_v1 bait)이 보조손 또는 인벤토리에 있으면 그 미끼의 biteMult
     *   ② 없으면 보조손에 든 미끼 ③ 그 밖에는 1.0 (인벤토리 최고 티어 미끼를 임의로 쓰지 않는다)
     */
    private static double bestBaitBiteMult(Player player) {
        String eqBait = extractQuoted(persistentStr(player, "fishing_equip_v1"), "bait");
        if (eqBait != null && !eqBait.isEmpty()) {
            if (eqBait.equals(baitBaseOf(pathOf(player.getOffhandItem())))) {
                double m = baitMult(eqBait);
                if (m > 0.0) return m;
            }
            try {
                Inventory inv = player.getInventory();
                int size = Math.min(inv.getContainerSize(), 36);
                for (int i = 0; i < size; i++) {
                    if (eqBait.equals(baitBaseOf(pathOf(inv.getItem(i))))) {
                        double m = baitMult(eqBait);
                        if (m > 0.0) return m;
                    }
                }
            } catch (Throwable ignored) {}
            // 장착 미끼가 다 떨어졌으면 아래 보조손 미끼로 폴백
        }
        String offBase = baitBaseOf(pathOf(player.getOffhandItem()));
        double off = baitMult(offBase);
        return off > 0.0 ? off : 1.0;
    }

    /** 아이템 경로 → 미끼 base (bait_worm 등). 미끼가 아니면 "". */
    private static String baitBaseOf(String path) {
        if (path == null) return "";
        if (path.endsWith("bait_worm")) return "bait_worm";
        if (path.endsWith("bait_meal")) return "bait_meal";
        if (path.endsWith("bait_shrimp")) return "bait_shrimp";
        if (path.endsWith("bait_golden")) return "bait_golden";
        if (path.endsWith("bait_dragon")) return "bait_dragon";
        return "";
    }

    /** 미끼 5종 biteMult — Fishing_Shared_v1.js BAITS[].effects.biteMult 와 같은 값. 없으면 0. */
    private static double baitMult(String base) {
        if (base == null) return 0.0;
        switch (base) {
            case "bait_worm": return 0.82;
            case "bait_meal": return 0.92;
            case "bait_shrimp": return 0.86;
            case "bait_golden": return 0.80;
            case "bait_dragon": return 0.78;
            default: return 0.0;
        }
    }

    private static String persistentStr(Player player, String key) {
        // NeoForge 패치 메서드 Entity.getPersistentData() — 컴팩트 공식 이름 jar 에는 패치가 없어 컴파일 시점에 못 부르므로 리플렉션으로 읽는다.
        try {
            java.lang.reflect.Method m = player.getClass().getMethod("getPersistentData");
            Object pd = m.invoke(player);
            if (pd instanceof CompoundTag) return ((CompoundTag) pd).getString(key);
        } catch (Throwable ignored) {}
        return "";
    }

    /** JSON 문자열에서 "key":"value" 의 value 만 꺼낸다 (Gson 의존 없이). */
    private static String extractQuoted(String json, String key) {
        if (json == null || json.isEmpty()) return "";
        String pat = "\"" + key + "\"";
        int i = json.indexOf(pat);
        if (i < 0) return "";
        int colon = json.indexOf(':', i + pat.length());
        if (colon < 0) return "";
        int q1 = json.indexOf('"', colon + 1);
        if (q1 < 0) return "";
        int q2 = json.indexOf('"', q1 + 1);
        if (q2 < 0) return "";
        return json.substring(q1 + 1, q2);
    }

    private static String pathOf(ItemStack stack) {
        if (stack == null || stack.isEmpty()) return "";
        try {
            ResourceLocation key = BuiltInRegistries.ITEM.getKey(stack.getItem());
            return key == null ? "" : key.getPath();
        } catch (Throwable ignored) {
            return "";
        }
    }
}
