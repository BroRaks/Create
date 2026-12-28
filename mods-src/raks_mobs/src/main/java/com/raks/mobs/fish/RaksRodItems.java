package com.raks.mobs.fish;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.Rarity;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.event.BuildCreativeModeTabContentsEvent;
import net.neoforged.neoforge.registries.DeferredItem;
import net.neoforged.neoforge.registries.DeferredRegister;

/**
 * 🎣 커스텀 낚싯대 10종 — raks_mobs 아이템 등록 (2026-12-25 · 2026-12-28 신규 5종 추가).
 *
 *   · ID 를 KubeJS 그대로(kubejs:rod_wood … kubejs:rod_celestial) 유지하려고
 *     DeferredRegister.Items 의 네임스페이스만 "kubejs" 로 둔다.
 *     → 상점·업그레이드·툴팁·lang·모델 경로(assets/kubejs/...) 전부 무변경.
 *   · 아이템 클래스만 raks_mobs 의 RaksFishingRodItem(진짜 FishingRodItem) — 실제 찌(FishingHook)가 날아간다.
 *   · 내구도: 10종 전부 무제한 (2026-12-26) — durability 컴포넌트를 주지 않는다(손상·파손·내구도 바 없음).
 *     RaksFishingRodItem 이 찌 회수 시에도 hurtAndBreak 를 부르지 않고, 구버전에 지급된 MAX_DAMAGE/DAMAGE 스택은
 *     inventoryTick 에서 컴포넌트를 걷어내 정리한다.
 *   · KubeJS Fishing_Shared_v1.js 는 이 10종을 더 이상 StartupEvents.registry('item') 로 등록하지 않는다
 *     (같은 ID 를 두 번 등록하면 크래시). 표(RODS)와 lang(item.kubejs.rod_*)·모델(rod_<base> 3D + _cast)은 그대로.
 */
public final class RaksRodItems {
    public static final DeferredRegister.Items ITEMS = DeferredRegister.createItems("kubejs");

    public static final DeferredItem<RaksFishingRodItem> ROD_WOOD = ITEMS.register("rod_wood",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.COMMON)));
    public static final DeferredItem<RaksFishingRodItem> ROD_BAMBOO = ITEMS.register("rod_bamboo",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.COMMON)));
    public static final DeferredItem<RaksFishingRodItem> ROD_BRONZE = ITEMS.register("rod_bronze",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.RARE)));
    public static final DeferredItem<RaksFishingRodItem> ROD_DEEPSEA = ITEMS.register("rod_deepsea",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.RARE)));
    public static final DeferredItem<RaksFishingRodItem> ROD_DRAGON = ITEMS.register("rod_dragon",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));
    // 2026-12-28 — 신규 5종(Lv.6~10): 10종 1:1 매핑(기존 5종 Lv.1~5 그대로 + 신규 5종 Lv.6~10)
    public static final DeferredItem<RaksFishingRodItem> ROD_ASTRAL = ITEMS.register("rod_astral",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));
    public static final DeferredItem<RaksFishingRodItem> ROD_CRIMSON = ITEMS.register("rod_crimson",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));
    public static final DeferredItem<RaksFishingRodItem> ROD_GLACIAL = ITEMS.register("rod_glacial",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));
    public static final DeferredItem<RaksFishingRodItem> ROD_ECLIPSE = ITEMS.register("rod_eclipse",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));
    public static final DeferredItem<RaksFishingRodItem> ROD_CELESTIAL = ITEMS.register("rod_celestial",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).rarity(Rarity.EPIC)));

    private RaksRodItems() {}

    public static void register(IEventBus modBus) {
        ITEMS.register(modBus);
        modBus.addListener(RaksRodItems::onBuildCreativeTab);
    }

    /**
     * 크리에이티브 KubeJS 탭에 낚싯대 5종 추가.
     * KubeJS 탭은 KubeJS 가 등록한 아이템만 자동으로 담는데, 낚싯대는 raks_mobs 가
     * kubejs 네임스페이스로 등록해서 탭 배정이 없어 안 보였다. (물고기·미끼는 KubeJS 등록이라 보임)
     */
    private static void onBuildCreativeTab(BuildCreativeModeTabContentsEvent event) {
        if (!"kubejs".equals(event.getTabKey().location().getNamespace())) return;
        event.accept(ROD_WOOD.get());
        event.accept(ROD_BAMBOO.get());
        event.accept(ROD_BRONZE.get());
        event.accept(ROD_DEEPSEA.get());
        event.accept(ROD_DRAGON.get());
        event.accept(ROD_ASTRAL.get());
        event.accept(ROD_CRIMSON.get());
        event.accept(ROD_GLACIAL.get());
        event.accept(ROD_ECLIPSE.get());
        event.accept(ROD_CELESTIAL.get());
    }
}
