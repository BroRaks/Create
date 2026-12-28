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
 * 🎣 FishingHookRenderer.getPlayerHandPos RETURN — 바닐라 FishingHookRenderer 가 쓰는 줄 시작점을 우리 것으로 바꾼다.
 * (찌 엔티티 렌더러는 raks_mobs FishingHookKitRenderer 로 교체돼 있으므로 이 믹스인은 바닐라 렌더가 돌 때의 안전망이다.)
 *
 *   · 1순위: 실제로 그려진 모델 팁 캡처(FishingRodTipPos.anchoredTipOrNull) — 1인칭·3인칭·다른 플레이어 모두 1:1.
 *   · 2순위: 정적 1인칭 계산(firstPersonTipOrNull — sway·swing 포함).
 *   · 3순위: 우리 낚싯대를 든 플레이어면 바닐라 3인칭 식(thirdPersonHand). 그 밖(바닐라 낚싯대 등)은 바닐라 값 유지.
 *
 *   1.21.1 Mojang 매핑: private Vec3 getPlayerHandPos(Player player, float swingSin, float partialTicks)
 *       — 두 번째 float 은 Mth.sin(sqrt(getAttackAnim)·π) 로 '휘두름' 값이고, 세 번째가 partialTicks 다(바이트코드 확인).
 */
@Mixin(FishingHookRenderer.class)
public abstract class FishingHookRendererMixin {

    @Inject(method = "getPlayerHandPos(Lnet/minecraft/world/entity/player/Player;FF)Lnet/minecraft/world/phys/Vec3;",
            at = @At("RETURN"), cancellable = true)
    private void raks_mobs$rodTipStart(Player player, float swingSin, float partialTicks, CallbackInfoReturnable<Vec3> cir) {
        try {
            Vec3 tip = FishingRodTipPos.anchoredTipOrNull(player, partialTicks);
            if (tip == null) tip = FishingRodTipPos.firstPersonTipOrNull(player, partialTicks);
            if (tip == null && FishingRodTipPos.holdsOurRod(player)) tip = FishingRodTipPos.thirdPersonHand(player, partialTicks);
            if (tip != null) cir.setReturnValue(tip);
        } catch (Throwable ignored) {}
    }
}
