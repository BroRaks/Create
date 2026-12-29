package com.raks.mobs.mixin;

import com.raks.mobs.client.fx.VoidBlossomFxHook;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * ☣️ 공허의 꽃 포자탄 SP-B「독성 균사 격자 타일」 — 착탄 순간 1회(handleEntityEvent(byte)5 HEAD)에 15×15 장판 1장 (클라이언트).
 *
 *  · BOMD 1.3.3 SporeBallProjectile.doExplosion: broadcastEntityEvent((byte)5) → RiftBurst(SPORE_INDICATOR, SPORE, riftTime 30틱 = 1,500ms)
 *    → buildBlockCircle(7.0) = 반경 7 원 149칸에 spore_indicator 패킷 149개.
 *  · handleEntityEvent(byte)5 는 클라이언트에서 착탄 1회당 한 번 호출된다(원본은 꽃잎 파티클만 띄운다 — 그대로 통과).
 *  · 중심 = blockPosition + 0.5 (서버 doExplosion 의 RiftBurst 중심과 같은 식) · 바닥 높이 = blockPosition.getY() (바닥 위 공기 블록 = 원본 `+` 파티클의 up.y).
 *  · → VoidBlossomFxHook.onSporeBallBurst → RaksFx.vbSpore(중심, 반폭 7.5, 1,500ms) 1장 + vbSporeImpact(반폭 7.5, 520ms, delay 1,500ms) 1장.
 *  · 그 1.5초 창의 spore_indicator 149패킷은 VoidBlossomIndicatorMixin → VoidBlossomFxHook.applyIndicator 가 원본 `+` 숨김만 한다(1×1 타일 0장).
 *  · BOMD 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.projectile.SporeBallProjectile", remap = false)
public abstract class VoidBlossomSporeBallMixin {

    @Inject(method = "handleEntityEvent(B)V", at = @At("HEAD"), remap = false)
    private void raks_mobs$voidBlossomSporeBurst(byte id, CallbackInfo ci) {
        try {
            if (id != 5) return;
            Entity self = (Entity) (Object) this;
            BlockPos bp = self.blockPosition();
            VoidBlossomFxHook.onSporeBallBurst(bp.getX() + 0.5, bp.getY(), bp.getZ() + 0.5);
        } catch (Throwable ignored) {}
    }
}
