package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.entity.RakMob;
import com.raks.mobs.entity.TownNpc;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderNameTagEvent;
import net.neoforged.neoforge.common.util.TriState;

/**
 * 바닐라 흰색 이름표 100% 차단.
 *  · raks_mobs 5종 + RRPG 스크립트가 소환한 태그(rrpg_zone_spawn · rrpg_boss · rrpg_boss_minion ·
 *    rrpg_boss_add · rrpg_meadow_mushroom · rrpg_meadow_red_sporeling · rrpg_dummy) 엔티티는
 *    RenderNameTagEvent 단계에서 렌더 자체를 DENY.
 *  · RPG 상단 체력바 HUD(RpgLevel_Client)는 getName()/persistentData 로 따로 그린다.
 *
 * 👻 2026-12-29 — 관전 모드 플레이어 은신 안전망 (형락님 제보: "관전모드인데 사람들이 나보인데").
 *    관전 모드(또는 투명)인 플레이어의 머리 위 이름표는, 보는 본인이 관전자가 아닐 때 전부 DENY 한다.
 *    (바닐라 shouldShowName 은 isInvisibleTo 로 이미 막지만, 다른 모드·이벤트 경로가 이름표를 다시 그리는 경우까지 덮는다.
 *     HealthBars 모드의 이름표·체력바는 그 모드가 isSpectator 를 스스로 제외하므로 그대로 둔다.)
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class NameTagHider {
    private static final String[] HIDDEN_TAGS = {
            "rrpg_zone_spawn", "rrpg_boss", "rrpg_boss_minion", "rrpg_boss_add",
            "rrpg_meadow_mushroom", "rrpg_meadow_red_sporeling", "rrpg_dummy", "rrpg_dummy_label"
    };

    private NameTagHider() {}

    @SubscribeEvent
    public static void onRenderNameTag(RenderNameTagEvent event) {
        Entity e = event.getEntity();
        if (e == null) return;
        // 👻 관전 모드 플레이어의 이름표 — 본인 외 타 플레이어에게는 숨긴다
        if (e instanceof Player player && isHiddenPlayerToViewer(player)) {
            event.setCanRender(TriState.FALSE);
            return;
        }
        // 모험가 마을 NPC 는 한글 이름표 하나만 깔끔하게 보여 준다 (중복 이름표 없음).
        if (e instanceof TownNpc) return;
        if (e instanceof RakMob) {
            event.setCanRender(TriState.FALSE);
            return;
        }
        String typeKey = "";
        try {
            typeKey = String.valueOf(net.minecraft.core.registries.BuiltInRegistries.ENTITY_TYPE.getKey(e.getType()));
        } catch (Throwable ignored) {}
        if (typeKey.startsWith(RaksMobs.MODID + ":")) {
            event.setCanRender(TriState.FALSE);
            return;
        }
        for (String tag : HIDDEN_TAGS) {
            if (e.getTags().contains(tag)) {
                event.setCanRender(TriState.FALSE);
                return;
            }
        }
    }

    /** 관전 모드(또는 투명)인 '남'을 관전자가 아닌 본인이 볼 때. */
    private static boolean isHiddenPlayerToViewer(Player player) {
        try {
            if (!(player.isSpectator() || player.isInvisible())) return false;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null) return false;
            if (player == mc.player) return false;
            if (mc.player != null && mc.player.isSpectator()) return false;
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
