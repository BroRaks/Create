package com.raks.mobs.mixin;

import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 🐗 숲 멧돼지 반피 이하 유턴 반격 (2026-12-26 형락님 "멧돼지는 도망가다가 갑자기 돌아서서 달려와서 때리는애들도 있게해")
 *
 * Naturalist 의 {@code Boar.isAggro()} 는 {@code getHealth() > getMaxHealth() / 2} 일 때만 true 라서,
 * 반피 이하가 되면
 *   · {@code Boar$BoarAvoidPlayerGoal}(우선순위 3 · canUse 의 {@code !isAggro()} 검사) → 켜짐(도주)
 *   · {@code Boar$BoarMeleeAttackGoal}(우선순위 4 · canUse 첫 줄의 {@code isAggro()} 검사) → 꺼짐(공격 불가)
 *   · {@code Boar.aiStep()} 의 {@code if (!isAggro()) stopBeingAngry()} → 매 틱 분노 해제
 * 가 되어, KubeJS 가 setTarget 을 아무리 걸어도 반피 이하 멧돼지는 되돌아와 때리지 못한다.
 *
 * → KubeJS(RRPG_MobSpawner_Server_v1.js)가 모험 차원 구역 스폰 숲 멧돼지(rrpg_zone_spawn)에게만 붙이는
 *   태그 {@value #RAKS_ENRAGED_TAG} 가 있는 개체는 isAggro() 가 항상 true 를 돌려주게 한다.
 *     · 도주 목표(BoarAvoidPlayerGoal) 꺼짐 → 유턴
 *     · 근접 공격 목표(BoarMeleeAttackGoal) 켜짐 → Boar 정품 돌진 · 근접 공격 · 공격 모션/사운드 그대로
 *     · aiStep 의 분노 해제도 막혀 setTarget / persistent anger 가 유지된다
 *   생활 월드 멧돼지는 이 태그를 절대 받지 않으므로 100% 원래 Naturalist AI 그대로다(모드 무관).
 *   Naturalist 미설치 환경에서는 믹스인이 조용히 건너뛴다(raks_mobs.mixins.json defaultRequire 0).
 */
@Mixin(targets = "com.crispytwig.naturalist.world.entity.animal.boar.Boar")
public abstract class BoarEnrageMixin {
    private static final String RAKS_ENRAGED_TAG = "rrpg_boar_enraged";

    @Inject(method = "isAggro()Z", at = @At("RETURN"), cancellable = true, remap = false)
    private void raks_mobs$forceAggroForEnragedBoar(CallbackInfoReturnable<Boolean> cir) {
        if (Boolean.TRUE.equals(cir.getReturnValue())) return;
        try {
            Entity self = (Entity) (Object) this;
            if (self.getTags().contains(RAKS_ENRAGED_TAG)) cir.setReturnValue(Boolean.TRUE);
        } catch (Throwable ignored) {}
    }
}
