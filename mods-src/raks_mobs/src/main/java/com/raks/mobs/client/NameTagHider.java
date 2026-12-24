package com.raks.mobs.client;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.entity.RakMob;
import com.raks.mobs.entity.TownNpc;
import net.minecraft.world.entity.Entity;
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
}
