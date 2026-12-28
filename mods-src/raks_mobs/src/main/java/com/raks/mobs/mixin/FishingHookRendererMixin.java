package com.raks.mobs.mixin;

import com.raks.mobs.client.fish.FishingRodTipPos;
import net.minecraft.client.renderer.entity.FishingHookRenderer;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 🎣 FishingHookRenderer.getPlayerHandPos RETURN (2026-12-28) — 1인칭 커스텀 낚싯대(kubejs:rod_*)를
 * 들고 있을 때 낚싯줄 시작점을 모델 팁의 실제 월드 좌표로 바꾼다 (FishingRodTipPos 계산).
 *
 *   · 1.21.1 Mojang 매핑: private Vec3 getPlayerHandPos(Player player, float swingSin, float partialTicks)
 *       — 두 번째 float 은 Mth.sin(sqrt(getAttackAnim)*π) 로 '휘두름' 값이고, 세 번째가 partialTicks 다(바이트코드 확인).
 *       이전 핸들러는 인자 이름을 반대로 적어 swingSin 을 partialTicks 로 넘겼다 — 이름·전달을 바로잡았다.
 *   · firstPersonTipOrNull 은 owner == Minecraft.getInstance().player && 1인칭일 때만 값을 돌려주므로
 *     다른 플레이어의 찌나 3인칭에서는 null → 바닐라 계산(그 플레이어의 몸 기준 3인칭 손)이 그대로 쓰인다.
 *   · 계산 실패(예외) 시 cir 을 건드리지 않아 바닐라 값이 그대로 쓰인다.
 */
@Mixin(FishingHookRenderer.class)
public abstract class FishingHookRendererMixin {

    @Inject(method = "getPlayerHandPos(Lnet/minecraft/world/entity/player/Player;FF)Lnet/minecraft/world/phys/Vec3;",
            at = @At("RETURN"), cancellable = true)
    private void raks_mobs$rodTipStart(Player player, float swingSin, float partialTicks, CallbackInfoReturnable<Vec3> cir) {
        try {
            Vec3 tip = FishingRodTipPos.firstPersonTipOrNull(player, partialTicks);
            if (tip != null) cir.setReturnValue(tip);
        } catch (Throwable ignored) {}
    }
}
