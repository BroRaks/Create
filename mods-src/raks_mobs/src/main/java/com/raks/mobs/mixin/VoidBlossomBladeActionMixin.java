package com.raks.mobs.mixin;

import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity;
import com.cerbon.cerbons_api.api.static_utilities.MathUtils;
import com.raks.mobs.client.fx.VoidBlossomFxHook;
import com.raks.mobs.network.VoidBladeLinePayload;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;
import net.neoforged.neoforge.network.PacketDistributor;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

import java.util.function.BiConsumer;

/**
 * ⚔️ 공허의 꽃 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 — 실제 ±20° 라인 1:1 예고 (서버 · 전용 서버에서도 동작).
 *
 *  · BOMD 1.3.3 BladeAction.perform: +28 / +52 / +75틱에 각각 lambda$perform$5(target) 실행 —
 *    대상 AABB 중심 C · dir = 보스 눈 − C · left = dir × yAxis · angled = rotateVector(left, dir, randSign()×20°)
 *    → lineStart = C + angled×7.0 · lineEnd = C − angled×7.0 → MathUtils.lineCallback(lineStart, lineEnd, 11, throwProjectile).
 *  · 이 lineCallback 호출을 @Redirect 로 가로채 (원본 호출은 그대로 수행 = 투사체 발사·피해 100% 유지)
 *    실제 lineStart/lineEnd/보스 눈으로 VoidBlossomFxHook.planBladeVolley 를 계산한다.
 *  · RaksFx(렌더 목록)는 클라이언트 소유라, 서버에서는 보스 주변(반경 64) 플레이어들에게
 *    raks_mobs:void_blade_line 패킷(VoidBladeLinePayload)을 브로드캐스트한다 → 각 클라이언트가
 *    RaksFx.vbLine(BL-B 예고 · 수축 3.0→1.3블록 · 백열 코어 · dur = 도달 시간) + 도달 시각에 맞춘 RaksFx.vbTrail(220ms · 가로 크리스탈 파편 30개)를 띄운다.
 *    (통합 서버·단일 플레이어에서도 같은 패킷이 로컬 클라이언트로 전달된다.)
 *  · BOMD 미설치 환경에서는 믹스인이 조용히 건너뛴다(defaultRequire 0 · remap=false).
 */
@Mixin(targets = "com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.BladeAction", remap = false)
public abstract class VoidBlossomBladeActionMixin {

    @Shadow @Final private VoidBlossomEntity entity;

    @Redirect(
            method = "lambda$perform$5(Lnet/minecraft/world/entity/LivingEntity;)V",
            at = @At(value = "INVOKE",
                    target = "Lcom/cerbon/cerbons_api/api/static_utilities/MathUtils;lineCallback(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;ILjava/util/function/BiConsumer;)V"),
            remap = false)
    private void raks_mobs$voidBlossomBladeLine(Vec3 start, Vec3 end, int points, BiConsumer<Vec3, Integer> callback) {
        try {
            if (start != null && end != null && this.entity != null) {
                Vec3 eye = this.entity.getEyePosition();
                double[] plan = VoidBlossomFxHook.planBladeVolley(start.x, start.y, start.z, end.x, end.y, end.z,
                        eye.x, eye.y, eye.z);
                if (plan != null) {
                    Level level = this.entity.level();
                    if (level instanceof ServerLevel sl) {
                        PacketDistributor.sendToPlayersNear(sl, null, plan[0], plan[1], plan[2], 64.0,
                                new VoidBladeLinePayload(plan[0], plan[1], plan[2], plan[3], plan[4], plan[5], plan[6], plan[7]));
                    } else {
                        // 논리 클라이언트에서 호출되는 비정상 경로 → 로컬 렌더
                        VoidBlossomFxHook.applyBladeLine(plan[0], plan[1], plan[2], plan[3], plan[4], plan[5], plan[6], plan[7]);
                    }
                }
            }
        } catch (Throwable ignored) {}
        // 원본 그대로 — 11발 꽃잎 칼날 발사 (게임플레이·피해 무변경)
        MathUtils.lineCallback(start, end, points, callback);
    }
}
