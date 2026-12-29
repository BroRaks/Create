package com.raks.mobs.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.client.fish.RenderEntityTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 🎣 PlayerRenderer(LivingEntityRenderer.render) 최상위에서 '지금 그리는 플레이어'를 RenderEntityTracker 에 push/pop.
 *    그림자 패스(Iris ShadowRenderer.renderPlayerEntity)도 이 경로로 들어오므로, 캡처 쪽에서
 *    메인 카메라 상대 좌표인지 검증해 걸러낸다.
 *
 * 👻 2026-12-29 — 관전 모드 플레이어 은신 안전망 (형락님 제보: "관전모드인데 사람들이 나보인데").
 *    바닐라에서는 관전자가 서버에서 invisible 플래그(ServerPlayer#updateInvisibilityStatus → setInvisible(true))로
 *    표시되어 LivingEntityRenderer 가 몸체·이름표를 그리지 않는다. 그런데 NeoForge 의 RenderLivingEvent.Pre 는
 *    이 메서드 맨 앞에서 발행되고(Epic Fight 등은 그 이벤트에서 바닐라 렌더를 취소하고 자체 아마추어 모델을 그린다),
 *    그 경로가 invisible/spectator 를 제대로 거르지 못하면 관전자가 다른 사람에게 보인다.
 *    그래서 이 메서드의 HEAD(NeoForge 이벤트 발행보다 먼저)에서
 *      · 그려지는 대상이 '나 아닌 관전 모드 플레이어'이고
 *      · 보는 본인이 관전자가 아니면
 *    통째로 취소한다. (본인이 관전자일 때는 바닐라처럼 반투명 머리/모두 보이게 그대로 둔다.)
 */
@Mixin(LivingEntityRenderer.class)
public abstract class LivingEntityRendererMixin {

    private static final String RENDER =
            "render(Lnet/minecraft/world/entity/LivingEntity;FFLcom/mojang/blaze3d/vertex/PoseStack;"
            + "Lnet/minecraft/client/renderer/MultiBufferSource;I)V";

    /** 관전 모드인 '남'을, 관전자가 아닌 본인에게 그리려는 순간인가. */
    private static boolean raks_mobs$hideSpectatorFromOthers(Player player) {
        try {
            if (player == null || !player.isSpectator()) return false;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null) return false;
            if (player == mc.player) return false;          // 본인(F5 머리)은 그대로
            return mc.player != null && !mc.player.isSpectator(); // 보는 본인이 관전자면 바닐라 그대로
        } catch (Throwable ignored) {
            return false;
        }
    }

    @Inject(method = RENDER, at = @At("HEAD"), cancellable = true)
    private void raks_mobs$pushLivingEntity(LivingEntity entity, float yaw, float partial, PoseStack pose,
                                           MultiBufferSource buffer, int light, CallbackInfo ci) {
        try {
            if (entity instanceof Player player) {
                // 👻 관전 모드 플레이어는 타 플레이어에게 몸체·스킨·장비·손 아이템을 전혀 그리지 않는다.
                if (raks_mobs$hideSpectatorFromOthers(player)) {
                    ci.cancel();
                    return;
                }
                RenderEntityTracker.push(player, partial);
            }
        } catch (Throwable ignored) {}
    }

    @Inject(method = RENDER, at = @At("RETURN"))
    private void raks_mobs$popLivingEntity(LivingEntity entity, float yaw, float partial, PoseStack pose,
                                          MultiBufferSource buffer, int light, CallbackInfo ci) {
        try {
            if (entity instanceof Player) RenderEntityTracker.pop();
        } catch (Throwable ignored) {}
    }
}
