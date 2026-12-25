package com.raks.mobs.client.fish;

import com.raks.mobs.RaksMobs;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderHandEvent;
import net.neoforged.neoforge.client.event.RenderLivingEvent;

/**
 * 🐟 낚시 3D 물고기 클라이언트 렌더 훅.
 *   · RenderHandEvent          → 1인칭 손의 물고기(손에 들기 / 양손 번쩍 자랑 트로피 뷰)
 *   · RenderLivingEvent.Post   → 3인칭 양손 번쩍 자랑: 머리 위에 cm 비례 3D 물고기
 *   (3인칭 손에 들고 있기는 ItemInHandLayerMixin → Fish3DRenderer.overrideHeldItem,
 *    양팔 자세는 PlayerModelMixin → FishShowPose)
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class FishRenderEvents {
    private FishRenderEvents() {}

    @SubscribeEvent
    public static void onRenderHand(RenderHandEvent event) {
        try {
            if (Fish3DRenderer.handleFirstPerson(event)) event.setCanceled(true);
        } catch (Throwable ignored) {}
    }

    @SubscribeEvent
    public static void onRenderLivingPost(RenderLivingEvent.Post<?, ?> event) {
        try {
            Entity e = event.getEntity();
            if (e instanceof Player player) {
                Fish3DRenderer.renderShowOff(event.getPoseStack(), player, event.getPartialTick(),
                        event.getMultiBufferSource(), event.getPackedLight());
            }
        } catch (Throwable ignored) {}
    }
}
