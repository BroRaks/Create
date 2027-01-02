package com.raks.mobs.mixin;

import com.raks.mobs.compat.EpicFightAttackNoMove;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
import yesman.epicfight.api.asset.AssetAccessor;
import yesman.epicfight.world.capabilities.entitypatch.LivingEntityPatch;

/**
 * ⚔️ Epic Fight 21.18.0 ActionAnimation 루트 모션 조정 — common 믹신(서버·클라 공통 · 2026-12-31 · 2027-01-02 확장).
 *
 *   형락님(2026-12-31): "그리고 epic Fight 모드때문에 때릴때 앞으로 걸어나가는거 안걸어나가지게해줘"
 *   형락님(2027-01-02): "w누르고 공격하면 공격전진 있어야함" · "구르기가 구르는 모션도없고 그냥 순간이동방식임" · "Epic Fight 모드 회피기 처럼 굴러야함"
 *
 *   ── Epic Fight 21.18.0 실제 바이트코드(javap -c -p)로 확인한 이동 경로 ───────────
 *     ActionAnimation.tick(LivingEntityPatch) / linkTick(...)
 *       → ActionAnimation.move(LivingEntityPatch, AssetAccessor)
 *           → validateMovement(...)  (shouldMoveOnCurrentSide · MOVE_ON_LINK · MOVE_TIME)
 *           → Vec3 v = getCoordVector(LivingEntityPatch, AssetAccessor)   ← ★ 여기
 *           → ((LivingEntity) patch.getOriginal()).move(MoverType.SELF, v)
 *     · getCoordVector 를 선언한 클래스는 jar 전체에서 ActionAnimation · ComboAttackAnimation 둘뿐이고
 *       ComboAttackAnimation 도 super(AttackAnimation → ActionAnimation) 를 먼저 호출한다.
 *       → ActionAnimation.getCoordVector RETURN 한 곳만 후킹하면 AttackAnimation·DodgeAnimation 계열 전부를 덮는다.
 *     · 메서드 descriptor: (Lyesman/epicfight/world/capabilities/entitypatch/LivingEntityPatch;
 *                           Lyesman/epicfight/api/asset/AssetAccessor;)Lnet/minecraft/world/phys/Vec3;
 *       (protected · 가상 디스패치 — 하위 클래스 오버라이드도 결국 이 super 를 탄다)
 *     · 루트 모션은 클라이언트 쪽 패치에서만 적용된다(PlayerPatch.shouldMoveOnCurrentSide = isLogicalClient · 서버 패치는 false).
 *
 *   ── 동작 (판정은 EpicFightAttackNoMove.adjustCoord) ────────────────────────────────
 *     · AttackAnimation 계열 + 플레이어 패치 + 모험 월드(kubejs:rrpg · kubejs:rrpg_boss):
 *         - W(전진 키) 누름 → 원래 벡터 그대로(전진 공격)
 *         - W 안 누름      → 수평(x, z)만 0, y(수직)는 그대로(제자리 공격)
 *     · DodgeAnimation(구르기 roll_forward/backward · 스텝 step_forward/backward …): 절대 막지 않는다.
 *       대신 raks_mobs:dodge_motion 으로 동기화된 배율(스킬 Lv.1~5 성장 거리 ÷ EF 원본 거리)을 수평(x, z)에 곱한다.
 *     · 몹·보스 패치, 생활 월드(overworld 등), 그 외 ActionAnimation → 전부 그대로.
 *
 *   ── 안전성 ─────────────────────────────────────────────────────────────────────
 *     · @Pseudo + targets 문자열: Epic Fight 미설치 시 조용히 건너뜀.
 *     · 핸들러 파라미터 타입은 타깃 메서드의 실제 타입(LivingEntityPatch<?>, AssetAccessor<?>)과
 *       1:1 로 맞춘다 — Object 로 두면 Mixin 이 InvalidInjectionException(Invalid descriptor)으로
 *       모드 로딩 단계에서 죽는다(2027-01-02 1.5.80 부팅 크래시 원인).
 *     · 클라이언트 전용 클래스(Minecraft · LocalPlayer · options.keyUp)를 참조하지 않는다 — W 입력은
 *       EF 가 이미 동기화하는 PlayerPatch.dx/dz(리플렉션)로 읽으므로 DEDICATED_SERVER 에서도 안전하다.
 *     · 모든 실패는 조용히 원래 값 유지(try/catch) — 공격 판정·모션 재생 자체는 건드리지 않는다.
 */
@Pseudo
@Mixin(targets = "yesman.epicfight.api.animation.types.ActionAnimation", remap = false)
public abstract class EpicFightAttackNoMoveMixin {

    @Inject(
            method = "getCoordVector(Lyesman/epicfight/world/capabilities/entitypatch/LivingEntityPatch;"
                    + "Lyesman/epicfight/api/asset/AssetAccessor;)Lnet/minecraft/world/phys/Vec3;",
            at = @At("RETURN"),
            cancellable = true,
            remap = false)
    private void raks_mobs$adjustRootMotion(LivingEntityPatch<?> patch, AssetAccessor<?> accessor,
                                            CallbackInfoReturnable<Vec3> cir) {
        try {
            Vec3 v = cir.getReturnValue();
            if (v == null) return;
            double[] adjusted = EpicFightAttackNoMove.adjustCoord(this, patch, v.x, v.y, v.z);
            if (adjusted != null) {
                cir.setReturnValue(new Vec3(adjusted[0], adjusted[1], adjusted[2]));
            }
        } catch (Throwable ignored) {
            // 어떤 예외가 나도 원래 루트 모션 값을 그대로 둔다.
        }
    }
}
