package com.raks.mobs.fish;

import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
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
import net.minecraft.world.item.enchantment.EnchantmentHelper;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.gameevent.GameEvent;

/**
 * 🎣 커스텀 낚싯대 5종(kubejs:rod_wood … rod_dragon) — 진짜 바닐라 낚싯대(FishingRodItem) (2026-12-25).
 *
 *   · KubeJS 2101.7.2 에는 fishing_rod 아이템 빌더가 없어 일반 Item 으로만 등록할 수 있다.
 *     그래서 raks_mobs 가 상속 클래스로 등록하고(네임스페이스만 "kubejs" — ID 유지) KubeJS 등록은 뺐다.
 *   · 동작은 바닐라 FishingRodItem 과 같다:
 *       우클릭 → new FishingHook(player, level, luck, lureSpeed) → player.fishing = hook
 *       → 찌 비행·낚싯줄 렌더·물에 뜸·물거품 접근·찌 잠김(입질: handleEntityEvent 30)
 *       → 입질 중 우클릭 → retrieve() → NeoForge ItemFishedEvent (KubeJS onFished 가 드랍 취소 후 장력 미니게임 시작)
 *       → 입질 전 우클릭은 이벤트 없이 빈 회수.
 *   · use() 오버라이드 2가지:
 *       ① 던질 때 "입질까지의 대기(lureSpeed)" 를 낚싯대 단계·미끼 보정으로 바꾼다.
 *       ② 회수할 때 바닐라처럼 hurtAndBreak 를 부르지 않는다 — 내구도 무제한(2026-12-26).
 *          (강/바다 판정은 여기서 하지 않는다 — Fishing_Server_v1.js 가 찌 위치 hook.blockPosition() 으로 판정.)
 *   · 내구도 무제한: 아이템에 durability 컴포넌트가 없고(undamageable), 구버전에 지급된 스택의
 *     MAX_DAMAGE/DAMAGE 컴포넌트는 inventoryTick 에서 제거하며, 내구도 바는 항상 숨긴다.
 */
public class RaksFishingRodItem extends FishingRodItem {

    /** 바닐라 FishingHook.catchingFish: timeUntilLured nextInt(100,600) 평균 350틱 + timeUntilHooked nextInt(20,80) 평균 50틱 = 400틱 */
    private static final int VANILLA_BITE_MEAN_TICKS = 400;
    /** FishingCore.FISHING.castWaitMinMs 5200 · castWaitMaxMs 11200 의 평균 */
    private static final double BASE_WAIT_MS = (5200.0 + 11200.0) / 2.0;
    private static final double WAIT_FLOOR_MS = 1800.0;     // FishingCore.FISHING.castWaitFloorMs
    private static final double RAIN_WAIT_MULT = 0.88;      // FishingCore.FISHING.rainBiteMult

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
            int luck = EnchantmentHelper.getFishingLuckBonus(serverLevel, stack, player);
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
        if (!level.isClientSide && stack.has(DataComponents.MAX_DAMAGE)) {
            try {
                stack.remove(DataComponents.MAX_DAMAGE);
                stack.remove(DataComponents.DAMAGE);
            } catch (Throwable ignored) {}
        }
    }

    /** 내구도 바 항상 숨김. */
    @Override
    public boolean isBarVisible(ItemStack stack) {
        return false;
    }

    /**
     * 우리 입질 대기 표(Fishing_Shared_v1.js castWaitMs: 5.2~11.2초 평균 8.2초, 하한 1.8초)를
     * 바닐라 평균 입질 틱(400틱)에 맞춘 lureSpeed(틱).
     *   lure = clamp(400 − waitMs/50, 0, 560)  (+ 바닐라 '미끼' 인챈트 보정)
     *   예) Lv.1·미끼없음 8.2초 → 236틱 / Lv.5·황금떡밥 4.6초 → 308틱
     */
    public static int lureSpeedTicks(ItemStack stack, ServerLevel level, Player player) {
        double waitMs = BASE_WAIT_MS * rodBiteMult(stack) * bestBaitBiteMult(player);
        boolean rain = false;
        try { rain = level.isRaining(); } catch (Throwable ignored) {}
        if (rain) waitMs *= RAIN_WAIT_MULT;
        if (waitMs < WAIT_FLOOR_MS) waitMs = WAIT_FLOOR_MS;

        int lure = (int) Math.round(VANILLA_BITE_MEAN_TICKS - waitMs / 50.0);
        try {
            lure += Math.round(EnchantmentHelper.getFishingTimeReduction(level, stack, player) * 20.0F);
        } catch (Throwable ignored) {}
        return Math.max(0, Math.min(560, lure));
    }

    /** 낚싯대 단계별 biteMult — Fishing_Shared_v1.js RODS[].biteMult 와 같은 값. */
    private static double rodBiteMult(ItemStack stack) {
        String path = pathOf(stack);
        if (path.endsWith("rod_bamboo")) return 0.93;
        if (path.endsWith("rod_bronze")) return 0.86;
        if (path.endsWith("rod_deepsea")) return 0.79;
        if (path.endsWith("rod_dragon")) return 0.72;
        return 1.00; // rod_wood · 기본
    }

    /** 미끼 biteMult — KubeJS findBaitSlot 과 같이 보조손 우선, 없으면 인벤토리에서 가장 좋은(티어 높은) 미끼. */
    private static double bestBaitBiteMult(Player player) {
        double off = baitBiteMult(pathOf(player.getOffhandItem()));
        if (off > 0.0) return off;
        double best = 0.0;
        double bestMult = 1.0;
        try {
            Inventory inv = player.getInventory();
            int size = Math.min(inv.getContainerSize(), 36);
            for (int i = 0; i < size; i++) {
                ItemStack st = inv.getItem(i);
                double[] m = baitOf(pathOf(st));
                if (m != null && m[0] > best) { best = m[0]; bestMult = m[1]; }
            }
        } catch (Throwable ignored) {}
        return best > 0.0 ? bestMult : 1.0;
    }

    private static double baitBiteMult(String path) {
        double[] m = baitOf(path);
        return m == null ? 0.0 : m[1];
    }

    /** [tier, biteMult] — Fishing_Shared_v1.js BAITS[].effects.biteMult (지렁이 0.90 · 새우 0.85 · 황금 0.78). */
    private static double[] baitOf(String path) {
        if (path == null) return null;
        if (path.endsWith("bait_worm")) return new double[]{1.0, 0.90};
        if (path.endsWith("bait_shrimp")) return new double[]{2.0, 0.85};
        if (path.endsWith("bait_golden")) return new double[]{3.0, 0.78};
        return null;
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
