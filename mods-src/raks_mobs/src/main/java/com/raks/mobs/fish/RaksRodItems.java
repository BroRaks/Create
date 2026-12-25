package com.raks.mobs.fish;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.Rarity;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.event.BuildCreativeModeTabContentsEvent;
import net.neoforged.neoforge.registries.DeferredItem;
import net.neoforged.neoforge.registries.DeferredRegister;

/**
 * 🎣 커스텀 낚싯대 5종 — raks_mobs 아이템 등록 (2026-12-25).
 *
 *   · ID 를 KubeJS 그대로(kubejs:rod_wood … kubejs:rod_dragon) 유지하려고
 *     DeferredRegister.Items 의 네임스페이스만 "kubejs" 로 둔다.
 *     → 상점·업그레이드·툴팁·lang·모델 경로(assets/kubejs/...) 전부 무변경.
 *   · 아이템 클래스만 raks_mobs 의 RaksFishingRodItem(진짜 FishingRodItem) — 실제 찌(FishingHook)가 날아간다.
 *   · 내구도: 나무128 · 대나무192 · 청동320 · 심해512 · 용왕1024 (입질 회수 1회당 1 감소 — Fishing_Server_v1.js damageRodBy(1)).
 *     0이 되면 바닐라대로 파손된다. 기존 보유 낚싯대는 손상 0(풀내구도)으로 시작한다.
 *   · KubeJS Fishing_Shared_v1.js 는 이 5종을 더 이상 StartupEvents.registry('item') 로 등록하지 않는다
 *     (같은 ID 를 두 번 등록하면 크래시). 표(RODS)와 lang(item.kubejs.rod_*)·모델(rod_<base> 3D + _cast)은 그대로.
 */
public final class RaksRodItems {
    public static final DeferredRegister.Items ITEMS = DeferredRegister.createItems("kubejs");

    public static final DeferredItem<RaksFishingRodItem> ROD_WOOD = ITEMS.register("rod_wood",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).durability(128).rarity(Rarity.COMMON)));
    public static final DeferredItem<RaksFishingRodItem> ROD_BAMBOO = ITEMS.register("rod_bamboo",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).durability(192).rarity(Rarity.COMMON)));
    public static final DeferredItem<RaksFishingRodItem> ROD_BRONZE = ITEMS.register("rod_bronze",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).durability(320).rarity(Rarity.RARE)));
    public static final DeferredItem<RaksFishingRodItem> ROD_DEEPSEA = ITEMS.register("rod_deepsea",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).durability(512).rarity(Rarity.RARE)));
    public static final DeferredItem<RaksFishingRodItem> ROD_DRAGON = ITEMS.register("rod_dragon",
            () -> new RaksFishingRodItem(new Item.Properties().stacksTo(1).durability(1024).rarity(Rarity.EPIC)));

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
    }
}
