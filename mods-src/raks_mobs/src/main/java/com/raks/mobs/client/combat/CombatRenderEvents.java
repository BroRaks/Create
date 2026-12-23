package com.raks.mobs.client.combat;

import com.raks.mobs.RaksMobs;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderLivingEvent;

/**
 * 클라이언트 렌더 이벤트 — 비전투 자동 납도(등에 매기) 렌더.
 *  · RenderLivingEvent.Post: LivingEntityRenderer.render 의 push/pop 뒤 → poseStack 은 엔티티 발 위치(카메라 상대).
 *    renderSheathed 가 몸통 회전·스케일을 직접 복원해 PlayerModel 공간에서 등을 향해 무기를 그린다.
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class CombatRenderEvents {
    private CombatRenderEvents() {}

    @SubscribeEvent
    public static void onRenderLivingPost(RenderLivingEvent.Post<?, ?> event) {
        CombatRenderHelper.renderSheathed(event);
    }
}
