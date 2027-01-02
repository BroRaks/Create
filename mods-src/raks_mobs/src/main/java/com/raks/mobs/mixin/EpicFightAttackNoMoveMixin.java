package com.raks.mobs.mixin;

import com.raks.mobs.compat.EpicFightAttackNoMove;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.Vec3;
import net.minecraft.world.phys.shapes.VoxelShape;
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
            Vec3 out = (adjusted != null) ? new Vec3(adjusted[0], adjusted[1], adjusted[2]) : v;
            boolean changed = (adjusted != null);
            // 2027-01-02 (형락님 1.5.83 피드백 "구르면 공허아래로도 떨어진다") — 회피기(DodgeAnimation) 공허 낙하 방지.
            //   EF 루트 모션은 매 틱 수평 좌표만큼 LivingEntity.move(SELF) 로 민다. 이동 목표 지점 아래에 발판이
            //   전혀 없으면(공허·낙차 구멍) 이번 틱 수평 이동만 0 으로 막는다 — 모션·회전·y 는 그대로, 바닥을 뚫거나
            //   공허로 떨어지지 않는다. 물/용암(유체) 위·벽·바닥이 있으면 정상 통과.
            if (EpicFightAttackNoMove.isDodgeAnimation(this)) {
                Vec3 safe = raks_mobs$guardVoidEdge(patch, out);
                if (safe != out) {
                    out = safe;
                    changed = true;
                }
            }
            if (changed) {
                cir.setReturnValue(out);
            }
        } catch (Throwable ignored) {
            // 어떤 예외가 나도 원래 루트 모션 값을 그대로 둔다.
        }
    }

    /** 회피기 루트 모션 공허 낙하 가드 — RRPG 모험 차원의 플레이어가 지면에 있을 때만, 목표 지점에 발판·벽·유체가 전혀 없으면 수평 이동 0. */
    private static Vec3 raks_mobs$guardVoidEdge(LivingEntityPatch<?> patch, Vec3 v) {
        try {
            if (patch == null || v == null) return v;
            if (v.x == 0.0D && v.z == 0.0D) return v;
            Entity e = patch.getOriginal();
            if (!(e instanceof Player)) return v;
            Level level = e.level();
            if (level == null) return v;
            String dim = String.valueOf(level.dimension().location());
            if (!"kubejs:rrpg".equals(dim) && !"kubejs:rrpg_boss".equals(dim)) return v;
            // 지금 서 있는 자리에도 발판이 없으면(이미 공중·낙하 중) EF/바닐라 중력에 맡긴다.
            //   (EF 루트 모션은 y=0 으로 LivingEntity.move 를 불러 onGround 가 false 로 바뀔 수 있어 위치로 판정한다)
            if (!raks_mobs$supportedAt(level, e.getX(), e.getY(), e.getZ())) return v;
            double px = e.getX() + v.x;
            double pz = e.getZ() + v.z;
            double py = e.getY();
            if (raks_mobs$supportedAt(level, px, py, pz)) return v;
            // 발밑에도, 발·머리 높이에도 충돌 블록이 없고 유체도 없으면 — 공허/구멍 위로 밀지 않는다.
            return new Vec3(0.0D, v.y, 0.0D);
        } catch (Throwable ignored) {
            return v;
        }
    }

    /**
     * 그 지점(발 위치)에 설 수 있는 바닥·벽·유체가 있는지 — 아래로 1.1칸까지 발판(반칸·한칸 단차 포함) · 발·머리 높이의 벽 · 유체 검사.
     *   반칸 슬라브에서 내려서는 것 같은 1칸 이하 단차는 정상 통과하고, 그보다 깊은 낙차(절벽·공허)만 막는다.
     */
    private static boolean raks_mobs$supportedAt(Level level, double px, double py, double pz) {
        try {
            if (raks_mobs$solidAt(level, BlockPos.containing(px, py - 0.1D, pz))) return true;   // 발밑 발판(바로 아래 칸)
            if (raks_mobs$solidAt(level, BlockPos.containing(px, py - 0.6D, pz))) return true;   // 반칸 낮은 발판(슬라브·계단)
            if (raks_mobs$solidAt(level, BlockPos.containing(px, py - 1.1D, pz))) return true;   // 1칸 낮은 발판
            if (raks_mobs$solidAt(level, BlockPos.containing(px, py + 0.1D, pz))) return true;   // 벽/계단 등
            if (raks_mobs$solidAt(level, BlockPos.containing(px, py + 1.0D, pz))) return true;   // 벽
            BlockState feet = level.getBlockState(BlockPos.containing(px, py + 0.1D, pz));
            if (feet != null && !feet.getFluidState().isEmpty()) return true;                     // 물·용암 위(공허 아님)
            return false;
        } catch (Throwable ignored) {
            return true;   // 판정 실패 시 막지 않는다(안전 기본값)
        }
    }

    private static boolean raks_mobs$solidAt(Level level, BlockPos pos) {
        try {
            BlockState st = level.getBlockState(pos);
            if (st == null || st.isAir()) return false;
            VoxelShape shape = st.getCollisionShape(level, pos);
            return shape != null && !shape.isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }
}
