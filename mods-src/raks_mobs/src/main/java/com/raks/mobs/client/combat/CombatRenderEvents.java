package com.raks.mobs.client.combat;

import com.raks.mobs.RaksMobs;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderLivingEvent;

/**
 * 클라이언트 렌더 이벤트 — 비전투 자동 납도(등에 매기) + 회피기 전신 변환.
 *  · RenderLivingEvent.Pre : 회피 중 전신 360° 구르기 · 스텝 기울임 — poseStack 에 push 하고 변환한다.
 *  · RenderLivingEvent.Post: Pre 가 push 한 포즈를 pop 한 뒤, 비전투 납도(등에 매기)를 그린다.
 *    (Post 의 poseStack 은 엔티티 발 위치(카메라 상대) — renderSheathed 가 몸통 회전·스케일을 직접 복원)
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class CombatRenderEvents {
    private CombatRenderEvents() {}

    @SubscribeEvent
    public static void onRenderLivingPre(RenderLivingEvent.Pre<?, ?> event) {
        CombatRenderHelper.applyDodgeTransform(event);
    }

    @SubscribeEvent
    public static void onRenderLivingPost(RenderLivingEvent.Post<?, ?> event) {
        CombatRenderHelper.finishDodgeTransform(event);
        CombatRenderHelper.renderSheathed(event);
    }
}
