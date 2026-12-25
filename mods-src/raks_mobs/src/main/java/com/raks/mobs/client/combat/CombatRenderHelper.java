package com.raks.mobs.client.combat;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import org.joml.Matrix3f;
import org.joml.Quaternionf;
import org.joml.Vector3f;
import com.raks.mobs.RaksMobs;
import com.raks.mobs.client.fx.WeaponTrail;
import com.raks.mobs.combat.CombatStyle;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.ArmedModel;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.model.PlayerModel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.layers.ItemInHandLayer;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.neoforged.neoforge.client.event.RenderLivingEvent;
import net.neoforged.neoforge.items.IItemHandler;

import java.lang.reflect.Method;
import java.util.Optional;

/**
 * RRPG 독자 전투 모션 — 3인칭(옆에서 보는 다른 플레이어 포함) 무기 자세·스윙·가드·납도 렌더러.
 *
 *  · kubejs:rrpg · kubejs:rrpg_boss 에서만 동작한다. 생활 월드(오버월드·네더·엔더)는 100% 바닐라
 *    (applyPose / overrideHeldItem / renderSheathed 모두 isRrpg() 로 즉시 반환).
 *  · 호출 경로:
 *      - PlayerModelMixin(setupAnim TAIL)   → applyPose()      : 팔·몸통 회전 (무기별 자세·스윙·가드·패링)
 *      - ItemInHandLayerMixin(renderArmWithItem HEAD) → overrideHeldItem() : 손에 든 무기의 크기/각도
 *        (납도 중엔 손에서 숨김)
 *      - CombatRenderEvents(RenderLivingEvent.Post)  → renderSheathed() : 비전투 6.5초 뒤 등에 매기
 *  · 모델 좌표계(PlayerModel): +x = 캐릭터 왼쪽, -x = 오른쪽, +y = 아래, -y = 위, -z = 정면, +z = 등.
 *    팔 xRot 이 음수일수록 앞으로 올라간다(바닐라 활 자세가 -π/2). 오른팔 yRot 음수 = 몸 안쪽,
 *    왼팔 yRot 양수 = 몸 안쪽.
 */
public final class CombatRenderHelper {
    private CombatRenderHelper() {}

    private static boolean errorLogged = false;

    private static void logError(String where, Throwable t) {
        if (errorLogged) return;
        errorLogged = true;
        try {
            RaksMobs.LOGGER.error("[raks_mobs] 전투모션 렌더 오류(" + where + ")", t);
        } catch (Throwable ignored) {}
    }

    // ════════════════════════════════════════════════════════════════
    //  공용 판정
    // ════════════════════════════════════════════════════════════════
    public static String itemIdOf(ItemStack stack) {
        if (stack == null || stack.isEmpty()) return "";
        try {
            return String.valueOf(BuiltInRegistries.ITEM.getKey(stack.getItem()));
        } catch (Throwable t) {
            return "";
        }
    }

    public static boolean isRrpg(Entity e) {
        if (e == null) return false;
        try {
            Level lv = e.level();
            if (lv == null) return false;
            return CombatStyle.isRrpgDimId(String.valueOf(lv.dimension().location()));
        } catch (Throwable t) {
            return false;
        }
    }

    public static int styleOfPlayer(Player p) {
        if (p == null) return CombatStyle.NONE;
        try {
            return CombatStyle.styleOf(itemIdOf(p.getMainHandItem()), itemIdOf(p.getOffhandItem()));
        } catch (Throwable t) {
            return CombatStyle.NONE;
        }
    }

    private static boolean isDrawingBow(Player p) {
        try {
            if (!p.isUsingItem()) return false;
            ItemStack use = p.getUseItem();
            if (use.isEmpty()) return false;
            int s = CombatStyle.baseStyle(itemIdOf(use));
            return s == CombatStyle.BOW;
        } catch (Throwable t) {
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  포즈 값 (라디안 · 모델 좌표계)
    // ════════════════════════════════════════════════════════════════
    //   2026-12-25: 쌍도 전투 대기·달리기·6콤보를 위해 몸통 기울기(bodyX) · 머리(headX) ·
    //   양다리(legX/Z) 오프셋을 Pose 에 추가했다. 모두 0 = 바닐라 자세(기존 무기 자세 그대로).
    static final class Pose {
        float rX, rY, rZ, lX, lY, lZ, bodyY;
        float bodyX, headX;
        float rLegX, rLegY, rLegZ, lLegX, lLegY, lLegZ;

        void set(Pose o) {
            rX = o.rX; rY = o.rY; rZ = o.rZ;
            lX = o.lX; lY = o.lY; lZ = o.lZ;
            bodyY = o.bodyY;
            bodyX = o.bodyX; headX = o.headX;
            rLegX = o.rLegX; rLegY = o.rLegY; rLegZ = o.rLegZ;
            lLegX = o.lLegX; lLegY = o.lLegY; lLegZ = o.lLegZ;
        }

        void clear() {
            rX = 0F; rY = 0F; rZ = 0F; lX = 0F; lY = 0F; lZ = 0F; bodyY = 0F;
            bodyX = 0F; headX = 0F;
            rLegX = 0F; rLegY = 0F; rLegZ = 0F; lLegX = 0F; lLegY = 0F; lLegZ = 0F;
        }

        void setBlend(Pose a, Pose b, float t) {
            rX = Mth.lerp(t, a.rX, b.rX); rY = Mth.lerp(t, a.rY, b.rY); rZ = Mth.lerp(t, a.rZ, b.rZ);
            lX = Mth.lerp(t, a.lX, b.lX); lY = Mth.lerp(t, a.lY, b.lY); lZ = Mth.lerp(t, a.lZ, b.lZ);
            bodyY = Mth.lerp(t, a.bodyY, b.bodyY);
            bodyX = Mth.lerp(t, a.bodyX, b.bodyX); headX = Mth.lerp(t, a.headX, b.headX);
            rLegX = Mth.lerp(t, a.rLegX, b.rLegX); rLegY = Mth.lerp(t, a.rLegY, b.rLegY); rLegZ = Mth.lerp(t, a.rLegZ, b.rLegZ);
            lLegX = Mth.lerp(t, a.lLegX, b.lLegX); lLegY = Mth.lerp(t, a.lLegY, b.lLegY); lLegZ = Mth.lerp(t, a.lLegZ, b.lLegZ);
        }

        void armR(float x, float y, float z) { rX = x; rY = y; rZ = z; }
        void armL(float x, float y, float z) { lX = x; lY = y; lZ = z; }
    }

    private static float smooth(float t) {
        t = Mth.clamp(t, 0F, 1F);
        return t * t * (3F - 2F * t);
    }

    private static float easeOut(float t) {
        t = Mth.clamp(t, 0F, 1F);
        return 1F - (1F - t) * (1F - t);
    }

    static void idlePose(int style, String itemId, Pose p) {
        p.clear();
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (CombatStyle.isTwoHandedSword(itemId)) {
                    // 2026-12-25 형락님(tmp/gs_790) — 양손검 대기: 가슴 앞에서 양손을 가운데로 모아
                    //   검을 수직으로 쥐는 가드 자세 (양팔꿈치 바깥 · 양손 모음 · 칼끝 위)
                    p.armR(-1.40F, -0.60F, 0.55F); p.armL(-1.40F, 0.60F, -0.55F);
                } else {
                    // 한손검 대기 — 오른손 한 자루만 · 왼손은 자연스럽게 떨어뜨림(바닐라 팔 0)
                    p.armR(-0.80F, 0.10F, 0.16F);
                    p.bodyY = 0.10F;
                }
                break;
            case CombatStyle.HALBERD:
                // 2026-12-25 형락님 — 오른팔을 몸 앞으로 굽혀 안고 검을 몸 앞 대각선 가드 자세로 쥔다
                //   (기존: 팔을 오른쪽 바깥으로 뻗어 검끝이 바닥으로 처지던 자세)
                p.armR(-1.22F, -0.46F, 0.10F); p.armL(-1.16F, 0.60F, -0.16F); p.bodyY = 0.12F; break;
            case CombatStyle.DUAL:
                // 2026-12-25 쌍도 전투 대기 (idle_dualwield_combat — 참고 영상 1000030720~0722)
                //   낮은 와이드 스탠스(다리 벌림·앞뒤 디딤) · 상체 전경 ≈20° · 머리 정면 보정
                //   오른손 역수(몸 뒤·바깥쪽 낮게) · 왼손 가슴 앞 가드
                p.armR(0.12F, -0.20F, 0.52F);
                p.armL(-1.08F, 0.42F, -0.16F);
                p.bodyY = 0.18F;
                p.bodyX = 0.34F;
                p.headX = -0.24F;
                p.rLegX = 0.26F; p.rLegZ = 0.36F;
                p.lLegX = -0.44F; p.lLegZ = -0.34F;
                break;
            case CombatStyle.DAGGER:
                p.armR(-0.85F, -0.15F, 0.25F); p.armL(-0.30F, 0.10F, 0.0F); p.bodyY = -0.08F; break;
            case CombatStyle.SHIELD:
                p.armR(-0.75F, -0.25F, 0.10F); p.armL(-1.15F, 0.50F, 0.0F); p.bodyY = 0.06F; break;
            case CombatStyle.STAFF:
                p.armR(-1.00F, -0.35F, 0.12F); p.armL(-0.85F, 0.60F, 0.0F); p.bodyY = 0.08F; break;
            case CombatStyle.TOME:
                p.armR(-0.55F, -0.15F, 0.08F); p.armL(-1.15F, 0.40F, 0.15F); break;
            case CombatStyle.TALISMAN:
                p.armR(-0.90F, -0.20F, 0.25F); p.armL(-0.35F, 0.15F, 0.0F); p.bodyY = -0.06F; break;
            case CombatStyle.CHARM:
            case CombatStyle.BEADS:
            case CombatStyle.BELL:
                p.armR(-1.00F, -0.20F, 0.20F); p.armL(-0.40F, 0.15F, 0.0F); break;
            case CombatStyle.FAN:
                p.armR(-1.00F, -0.30F, 0.25F); p.armL(-0.40F, 0.15F, 0.0F); p.bodyY = -0.06F; break;
            case CombatStyle.BOW:
                p.armR(-0.55F, -0.10F, 0.0F); p.armL(-1.35F, 0.18F, 0.0F); p.bodyY = 0.16F; break;
            default: break;
        }
    }

    private static Pose guardPose(int style, String itemId) {
        Pose p = new Pose();
        idlePose(style, itemId, p);
        boolean twoH = CombatStyle.isTwoHandedSword(itemId);
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (twoH) {
                    p.armR(-1.48F, -0.52F, 0.44F); p.armL(-1.48F, 0.52F, -0.44F); p.bodyY = 0F;
                } else {
                    p.armR(-1.25F, -0.22F, 0.14F); p.bodyY = 0.10F;
                }
                break;
            case CombatStyle.HALBERD:
                p.armR(-1.35F, -0.45F, 0.0F); p.armL(-1.30F, 0.55F, 0.0F); p.bodyY = 0.15F; break;
            case CombatStyle.DUAL:
                p.armR(-1.30F, -0.90F, 0.20F); p.armL(-1.30F, 0.90F, -0.20F); p.bodyY = 0F; break;
            case CombatStyle.SHIELD:
                p.armR(-0.50F, -0.25F, 0.0F); p.armL(-1.25F, 0.55F, 0.0F); p.bodyY = 0.12F; break;
            default: break;
        }
        return p;
    }

    private static Pose parryPose(int style, String itemId) {
        Pose p = guardPose(style, itemId);
        boolean twoH = CombatStyle.isTwoHandedSword(itemId);
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (twoH) {
                    p.armR(-1.62F, -0.25F, 0.25F); p.armL(-1.58F, 0.30F, -0.20F); p.bodyY = 0.0F;
                } else {
                    p.armR(-1.55F, -0.28F, 0.10F); p.bodyY = 0.05F;
                }
                break;
            case CombatStyle.HALBERD:
                p.armR(-1.62F, -0.08F, 0.0F); p.armL(-1.52F, 0.42F, 0.0F); p.bodyY = 0.0F; break;
            case CombatStyle.DUAL:
                p.armR(-1.45F, 0.35F, 0.25F); p.armL(-1.45F, -0.35F, -0.25F); p.bodyY = 0F; break;
            case CombatStyle.SHIELD:
                p.armR(-0.60F, -0.30F, 0.0F); p.armL(-1.45F, 0.35F, 0.0F); p.bodyY = 0.05F; break;
            default: break;
        }
        return p;
    }

    /** 스윙 단계별 휘두름 키프레임 (windup → strike). */
    //   2026-12-25 형락님 — 4종 무기 평타 콤보 (2타 반복인 무기는 3타 없음):
    //     · 한손검(검방 포함) 3타: ① 오른쪽→왼쪽 가로 ② 왼쪽→오른쪽 가로 ③ 위→아래 내려치기
    //     · 양손검(warrior_sword) 2타: ① 왼쪽 대각 상단→오른쪽 하단 ② 오른쪽 대각 상단→왼쪽 하단 (X자)
    //     · 단검(역수) 2타: ① 왼쪽 대각 상단→대각 아래 내려꽂기 ② 오른쪽 대각 상단→대각 아래 내려꽂기
    //     · 쌍도(crescent) 2타: ① 깊게 상체 비틀어 사선 가로 ② 낮은 자세로 숙여 양팔 뒤로 확 젖히는 반대 대각

    /** 한손검 3타 — shield=true 면 왼팔은 방패 가드(-1.15, 0.50, 0)를 유지한다. */
    private static void buildOneHandSwordKeys(int st, boolean shield, Pose wind, Pose strike) {
        if (st == 0) {              // 1타: 오른쪽 → 왼쪽 가로 베기
            wind.armR(-1.45F, 0.95F, 0.30F); wind.bodyY = 0.42F;
            strike.armR(-1.30F, -0.75F, 0.35F); strike.bodyY = -0.50F; strike.bodyX = 0.12F;
            if (!shield) { wind.armL(0.0F, 0.10F, 0.0F); strike.armL(-0.20F, 0.12F, -0.10F); }
        } else if (st == 1) {       // 2타: 왼쪽 → 오른쪽 가로 베기
            wind.armR(-1.42F, -0.70F, 0.28F); wind.bodyY = -0.44F;
            strike.armR(-1.32F, 0.98F, 0.30F); strike.bodyY = 0.48F; strike.bodyX = 0.12F;
            if (!shield) { wind.armL(0.0F, 0.10F, 0.0F); strike.armL(-0.20F, 0.12F, -0.10F); }
        } else {                    // 3타: 위 → 아래 내려치기
            wind.armR(-2.70F, -0.10F, 0.08F); wind.bodyY = 0.06F; wind.bodyX = -0.10F;
            strike.armR(-0.60F, -0.12F, 0.10F); strike.bodyY = -0.04F; strike.bodyX = 0.30F;
            if (!shield) { wind.armL(-0.35F, 0.15F, -0.12F); strike.armL(-0.25F, 0.12F, -0.10F); }
        }
        if (shield) {
            wind.armL(-1.15F, 0.50F, 0.0F); strike.armL(-1.15F, 0.50F, 0.0F);
        }
    }

    /** 양손검 2타 X자 대각 베기. */
    private static void buildTwoHandSwordKeys(int st, Pose wind, Pose strike) {
        if (st == 0) {              // 1타: 왼쪽 대각 상단 → 오른쪽 하단
            wind.armR(-2.30F, -0.78F, 0.22F); wind.armL(-2.16F, -0.28F, -0.22F);
            wind.bodyY = -0.44F; wind.bodyX = -0.08F;
            strike.armR(-0.78F, 0.76F, 0.26F); strike.armL(-0.92F, 0.26F, -0.08F);
            strike.bodyY = 0.46F; strike.bodyX = 0.28F;
        } else {                    // 2타: 오른쪽 대각 상단 → 왼쪽 하단
            wind.armR(-2.30F, 0.74F, 0.30F); wind.armL(-2.28F, 0.52F, 0.02F);
            wind.bodyY = 0.44F; wind.bodyX = -0.08F;
            strike.armR(-0.86F, -0.56F, 0.22F); strike.armL(-0.80F, -0.26F, -0.26F);
            strike.bodyY = -0.46F; strike.bodyX = 0.28F;
        }
    }

    /** 단검(역수) 2타 — 주먹을 대각 위에서 대각 아래로 내려꽂는다. */
    private static void buildDaggerKeys(int st, Pose wind, Pose strike) {
        if (st == 0) {   // 1타: 왼쪽 대각 상단 → 대각 아래(오른쪽)로 내려꽂기
            wind.armR(-2.25F, -0.80F, 0.22F); wind.armL(-0.30F, 0.10F, 0.0F);
            wind.bodyY = -0.28F; wind.bodyX = -0.04F;
            strike.armR(-0.50F, 0.62F, 0.30F); strike.armL(-0.30F, 0.12F, -0.06F);
            strike.bodyY = 0.34F; strike.bodyX = 0.22F;
        } else {         // 2타: 오른쪽 대각 상단 → 대각 아래(왼쪽)로 내려꽂기
            wind.armR(-2.25F, 0.78F, 0.30F); wind.armL(-0.30F, 0.10F, 0.0F);
            wind.bodyY = 0.28F; wind.bodyX = -0.04F;
            strike.armR(-0.50F, -0.60F, 0.28F); strike.armL(-0.30F, 0.12F, -0.06F);
            strike.bodyY = -0.34F; strike.bodyX = 0.22F;
        }
    }

    /** 쌍도 2타 — ① 깊게 상체 비틀어 사선 가로 베기 ② 낮은 자세로 숙이며 양팔 뒤로 확 젖히는 반대 대각 베기. */
    private static void buildDualKeys(int st, Pose wind, Pose strike) {
        if (st == 0) {
            wind.armR(-0.90F, 1.02F, 0.52F); wind.armL(-1.35F, 0.52F, -0.25F);
            wind.bodyY = 0.85F; wind.bodyX = 0.18F; wind.headX = -0.12F;
            wind.rLegX = 0.18F; wind.rLegZ = 0.36F; wind.lLegX = -0.30F; wind.lLegZ = -0.34F;
            strike.armR(-1.35F, -0.85F, 0.45F); strike.armL(-0.95F, -0.95F, -0.50F);
            strike.bodyY = -0.80F; strike.bodyX = 0.30F; strike.headX = -0.18F;
            strike.rLegX = 0.26F; strike.rLegZ = 0.36F; strike.lLegX = -0.34F; strike.lLegZ = -0.34F;
        } else {
            wind.armR(-1.25F, -0.65F, 0.30F); wind.armL(-1.15F, 0.15F, -0.25F);
            wind.bodyY = -0.50F; wind.bodyX = 0.60F; wind.headX = -0.30F;
            wind.rLegX = 0.30F; wind.rLegZ = 0.34F; wind.lLegX = -0.42F; wind.lLegZ = -0.34F;
            strike.armR(0.78F, 0.82F, 0.70F); strike.armL(0.78F, -0.82F, -0.70F);
            strike.bodyY = 0.55F; strike.bodyX = 0.72F; strike.headX = -0.36F;
            strike.rLegX = 0.34F; strike.rLegZ = 0.44F; strike.lLegX = -0.48F; strike.lLegZ = -0.44F;
        }
    }

    /** 스킬 「가로 베기」 — 수평 가로 베기 (kind 0). 오른쪽으로 크게 당겼다가 왼쪽으로 수평으로 가로지른다. */
    private static void buildSkillKeys(int style, String itemId, int kind, Pose wind, Pose strike) {
        boolean twoH = style == CombatStyle.GREATSWORD && CombatStyle.isTwoHandedSword(itemId);
        boolean shield = style == CombatStyle.SHIELD;
        wind.armR(-1.52F, 1.02F, 0.28F); wind.bodyY = 0.58F; wind.bodyX = 0.04F;
        strike.armR(-1.28F, -0.78F, 0.36F); strike.bodyY = -0.70F; strike.bodyX = 0.18F;
        if (twoH) {
            wind.armL(-1.42F, 0.55F, 0.00F); strike.armL(-1.18F, -0.45F, -0.10F);
        } else if (shield) {
            wind.armL(-1.15F, 0.50F, 0.0F); strike.armL(-1.15F, 0.50F, 0.0F);
        } else {
            wind.armL(-0.25F, 0.15F, -0.10F); strike.armL(-0.30F, 0.12F, -0.10F);
        }
    }

    private static void buildKeys(int style, int stage, int hand, String itemId, Pose wind, Pose strike) {
        int comboLen = CombatStyle.comboLenOf(style, itemId);
        int st = Math.floorMod(stage, comboLen);
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (CombatStyle.isTwoHandedSword(itemId)) buildTwoHandSwordKeys(st, wind, strike);
                else buildOneHandSwordKeys(st, false, wind, strike);
                break;
            case CombatStyle.HALBERD: {
                if (st == 0) { // 가로베기 (오른쪽 위 → 왼쪽 아래)
                    wind.armR(-1.35F, -0.95F, 0.30F); wind.armL(-1.10F, 0.40F, 0.0F); wind.bodyY = 0.42F;
                    strike.armR(-1.20F, 0.55F, 0.05F); strike.armL(-1.05F, 0.05F, 0.0F); strike.bodyY = -0.46F;
                } else if (st == 1) { // 내려찍기
                    wind.armR(-2.55F, -0.15F, 0.0F); wind.armL(-2.45F, 0.28F, 0.0F); wind.bodyY = 0.05F;
                    strike.armR(-0.55F, -0.30F, 0.0F); strike.armL(-0.62F, 0.50F, 0.0F); strike.bodyY = -0.05F;
                } else { // 올려베기
                    wind.armR(-0.50F, -0.30F, 0.0F); wind.armL(-0.55F, 0.50F, 0.0F); wind.bodyY = 0.08F;
                    strike.armR(-2.35F, -0.15F, 0.0F); strike.armL(-2.20F, 0.30F, 0.0F); strike.bodyY = -0.08F;
                }
                break;
            }
            case CombatStyle.DUAL:
                buildDualKeys(st, wind, strike);
                break;
            case CombatStyle.DAGGER:
                buildDaggerKeys(st, wind, strike);
                break;
            case CombatStyle.TALISMAN:
            case CombatStyle.CHARM:
            case CombatStyle.BEADS:
            case CombatStyle.BELL:
            case CombatStyle.FAN: {
                boolean fan = (style == CombatStyle.FAN);
                if (st == 0) {
                    wind.armR(fan ? -1.10F : -1.35F, fan ? -1.15F : -0.75F, fan ? 0.40F : 0.35F); wind.bodyY = 0.32F;
                    strike.armR(fan ? -1.10F : -1.05F, fan ? 0.85F : 0.40F, fan ? 0.25F : 0.25F); strike.bodyY = -0.34F;
                } else if (st == 1) {
                    wind.armR(fan ? -0.55F : -0.75F, -0.35F, 0.25F); wind.bodyY = -0.14F;
                    strike.armR(fan ? -1.55F : -1.40F, -0.30F, 0.20F); strike.bodyY = 0.12F;
                } else {
                    wind.armR(-0.95F, -0.32F, 0.28F); wind.bodyY = 0.05F;
                    strike.armR(fan ? -1.45F : -1.50F, fan ? 0.10F : -0.08F, fan ? 0.05F : 0.05F); strike.bodyY = -0.10F;
                }
                break;
            }
            case CombatStyle.SHIELD:
                buildOneHandSwordKeys(st, true, wind, strike);
                break;
            case CombatStyle.STAFF: {
                if (st == 0) {
                    wind.armR(-1.30F, -1.00F, 0.25F); wind.armL(-0.85F, 0.65F, 0.0F); wind.bodyY = 0.40F;
                    strike.armR(-1.15F, 0.60F, 0.10F); strike.armL(-0.85F, 0.55F, 0.0F); strike.bodyY = -0.42F;
                } else if (st == 1) {
                    wind.armR(-2.35F, -0.20F, 0.0F); wind.armL(-2.15F, 0.35F, 0.0F); wind.bodyY = 0.05F;
                    strike.armR(-0.55F, -0.25F, 0.0F); strike.armL(-0.50F, 0.45F, 0.0F); strike.bodyY = -0.05F;
                } else {
                    wind.armR(-0.80F, -0.35F, 0.15F); wind.armL(-0.75F, 0.50F, 0.0F);
                    strike.armR(-1.50F, -0.10F, 0.0F); strike.armL(-1.45F, 0.15F, 0.0F);
                }
                break;
            }
            case CombatStyle.TOME: {
                if (st == 0) {
                    wind.armR(-1.70F, -0.20F, 0.10F); wind.armL(-0.90F, 0.45F, 0.10F);
                    strike.armR(-1.05F, -0.10F, 0.05F); strike.armL(-1.35F, 0.15F, 0.0F);
                } else if (st == 1) {
                    wind.armR(-0.80F, -0.10F, 0.05F); wind.armL(-1.50F, 0.35F, 0.10F);
                    strike.armR(-1.50F, -0.15F, 0.05F); strike.armL(-0.90F, 0.40F, 0.05F);
                } else {
                    wind.armR(-0.70F, -0.15F, 0.05F); wind.armL(-0.70F, 0.25F, 0.05F);
                    strike.armR(-1.45F, -0.10F, 0.0F); strike.armL(-1.45F, 0.12F, 0.0F);
                }
                break;
            }
            case CombatStyle.BOW: {
                if (st == 0) { wind.armR(-1.25F, -0.60F, 0.20F); strike.armR(-1.00F, 0.50F, 0.20F); }
                else if (st == 1) { wind.armR(-0.70F, -0.35F, 0.10F); strike.armR(-1.40F, -0.25F, 0.10F); }
                else { wind.armR(-0.90F, -0.30F, 0.10F); strike.armR(-1.50F, -0.05F, 0.0F); }
                break;
            }
            default:
                buildOneHandSwordKeys(st, false, wind, strike);
                break;
        }
    }

    private static void blendAttack(Pose idle, Pose wind, Pose strike, float prog, Pose out) {
        if (prog < 0.18F) {
            out.setBlend(idle, wind, smooth(prog / 0.18F));
        } else if (prog < 0.52F) {
            out.setBlend(wind, strike, smooth((prog - 0.18F) / 0.34F));
        } else {
            out.setBlend(strike, idle, smooth((prog - 0.52F) / 0.48F));
        }
    }

    private static void attackPose(int style, String itemId, int stage, int hand, float prog, Pose out) {
        Pose idle = new Pose();
        idlePose(style, itemId, idle);
        Pose wind = new Pose();
        wind.set(idle);
        Pose strike = new Pose();
        strike.set(idle);
        buildKeys(style, stage, hand, itemId, wind, strike);
        blendAttack(idle, wind, strike, prog, out);
    }

    private static void skillAttackPose(int style, String itemId, int kind, float prog, Pose out) {
        Pose idle = new Pose();
        idlePose(style, itemId, idle);
        Pose wind = new Pose();
        wind.set(idle);
        Pose strike = new Pose();
        strike.set(idle);
        buildSkillKeys(style, itemId, kind, wind, strike);
        blendAttack(idle, wind, strike, prog, out);
    }

    // ════════════════════════════════════════════════════════════════
    //  ① PlayerModel.setupAnim TAIL — 팔·몸통 자세
    // ════════════════════════════════════════════════════════════════
    // ════════════════════════════════════════════════════════════════
    //  2026-12-25 쌍도 달리기 · 빈손 달리기 (참고 영상 1000030723 · 1000030724)
    // ════════════════════════════════════════════════════════════════
    /** 질주 정도 0..1 — 실제로 달리고 있을 때만(아이템 사용·탑승·수영·활공 제외). */
    private static float sprintAmount(Player player) {
        try {
            if (player == null || !player.isSprinting()) return 0F;
            if (player.isUsingItem() || player.isPassenger() || player.isInWater() || player.isSwimming() || player.isFallFlying()) return 0F;
            float sp = 1F;
            try { sp = player.walkAnimation.speed(1.0F); } catch (Throwable t) { sp = 1F; }
            return Mth.clamp(sp * 1.35F, 0F, 1F);
        } catch (Throwable t) {
            return 0F;
        }
    }

    /** 쌍도 달리기 — 상체를 더 숙이고 양팔을 뒤·바깥으로 뻗은 역수 질주. */
    private static Pose dualRunPose() {
        Pose p = new Pose();
        p.armR(0.92F, -0.30F, 0.62F);
        p.armL(0.92F, 0.30F, -0.62F);
        p.bodyY = 0.06F;
        p.bodyX = 0.50F;
        p.headX = -0.34F;
        p.rLegZ = 0.16F; p.lLegZ = -0.16F;
        return p;
    }

    /**
     * 빈손 달리기 — 상체를 숙이고 양팔을 크게 흔들며 에너지 있게 질주 (참고 영상 1000030724).
     *  · 무기 없음(style NONE) 이거나 무기를 납도해 손이 빈 상태에서 질주할 때만.
     *  · 다리는 바닐라 질주 주기 그대로 두고, 팔 스윙을 바닐라 위상(limbSwing)에 맞춰 1.55배로 키운다.
     */
    private static void applyBareSprintPose(PlayerModel<?> model, Player player, boolean trulyEmptyHands,
                                            float limbSwing, float limbSwingAmount) {
        try {
            if (trulyEmptyHands) {
                try {
                    if (!player.getMainHandItem().isEmpty() || !player.getOffhandItem().isEmpty()) return;
                } catch (Throwable t) { return; }
            }
            float w = sprintAmount(player);
            if (!(w > 0.001F)) return;
            float swing = Mth.cos(limbSwing * 0.6662F) * limbSwingAmount;
            model.rightArm.xRot = (-swing) * 1.55F * w - 0.34F * w;
            model.leftArm.xRot = (swing) * 1.55F * w - 0.34F * w;
            model.rightArm.yRot = -0.10F * w;
            model.leftArm.yRot = 0.10F * w;
            model.rightArm.zRot = 0.16F * w;
            model.leftArm.zRot = -0.16F * w;
            model.body.xRot += 0.36F * w;
            model.head.xRot -= 0.26F * w;
        } catch (Throwable ignored) {}
    }

    public static void applyPose(PlayerModel<?> model, LivingEntity entity, float limbSwing, float limbSwingAmount, float ageInTicks) {
        try {
            if (model == null || entity == null) return;
            if (!(entity instanceof Player player)) return;
            if (!isRrpg(player)) return;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null) return;
            if (mc.player == player && mc.options != null && mc.options.getCameraType().isFirstPerson()) return;
            long now = System.nanoTime();
            // 회피기(스텝·구르기) — 무기 스타일·납도와 무관하게 전용 자세를 먼저 덮어쓴다
            DodgeView dv = dodgeView(player.getId(), now);
            if (dv.active) {
                applyDodgeLimbPose(model, player, dv);
                return;
            }
            int style = styleOfPlayer(player);
            if (isDrawingBow(player)) return; // 바닐라 활 당김 자세 유지
            boolean sheathed = style != CombatStyle.NONE && CombatMotionClient.isSheathed(player.getId(), style, now);
            // 2026-12-25 빈손 달리기 — 빈손(무기 없음) 또는 무기를 납도해 손이 빈 상태에서 질주하면
            //   상체를 숙이고 양팔을 크게 흔드는 질주 자세로 덮어쓴다 (참고 영상 1000030724).
            if (style == CombatStyle.NONE || sheathed) {
                applyBareSprintPose(model, player, style == CombatStyle.NONE, limbSwing, limbSwingAmount);
                return;
            }

            CombatMotionClient.Anim a = CombatMotionClient.animOf(player.getId());
            String itemId = itemIdOf(player.getMainHandItem());
            Pose p = new Pose();
            idlePose(style, itemId, p);
            float breath = Mth.sin(ageInTicks * 0.08F) * 0.03F;
            p.rX += breath;
            p.lX += breath;

            boolean swinging = false;
            // 스킬 전용 스윙 모션(가로 베기 등) — 평타 스윙보다 먼저 본다
            if (a != null && a.skillDurNs > 0L) {
                long el = now - a.skillStartNs;
                if (el >= 0L && el < a.skillDurNs) {
                    float prog = (float) ((double) el / (double) a.skillDurNs);
                    skillAttackPose(style, itemId, a.skillKind, Mth.clamp(prog, 0F, 1F), p);
                    swinging = true;
                }
            }
            if (!swinging && a != null && a.swingDurNs > 0L) {
                long el = now - a.swingStartNs;
                if (el >= 0L && el < a.swingDurNs) {
                    float prog = (float) ((double) el / (double) a.swingDurNs);
                    attackPose(style, itemId, a.swingStage, a.swingHand, Mth.clamp(prog, 0F, 1F), p);
                    swinging = true;
                }
            }
            boolean guarding = a != null && a.guard;
            if (a != null && a.guard) {
                long el = now - a.guardStartNs;
                float g = el <= 0L ? 1F : Mth.clamp((float) ((double) el / 140_000_000.0), 0F, 1F);
                Pose gp = guardPose(style, itemId);
                Pose cur = new Pose();
                cur.set(p);
                p.setBlend(cur, gp, smooth(g));
            }
            if (a != null) {
                long pe = now - a.parryNs;
                if (pe >= 0L && pe < 180_000_000L) {
                    float w = 1F - (float) ((double) pe / 180_000_000.0);
                    Pose pp = parryPose(style, itemId);
                    Pose cur = new Pose();
                    cur.set(p);
                    p.setBlend(cur, pp, easeOut(w));
                }
                long ge = now - a.guardHitNs;
                if (ge >= 0L && ge < 120_000_000L) {
                    float w = (1F - (float) ((double) ge / 120_000_000.0)) * 0.5F;
                    p.rX += 0.14F * w;
                    p.lX += 0.14F * w;
                }
            }
            // 2026-12-25 쌍도 달리기 — 전투 자세(발도) 중 질주하면 상체를 더 숙이고
            //   양팔을 뒤·바깥으로 뻗은 역수 질주로 블렌딩 (참고 영상 1000030723).
            if (style == CombatStyle.DUAL && !swinging && !guarding) {
                float runW = sprintAmount(player);
                if (runW > 0.001F) {
                    Pose rp = dualRunPose();
                    Pose cur = new Pose();
                    cur.set(p);
                    p.setBlend(cur, rp, runW);
                }
            }

            // 바닐라 기준값(걷기 다리 주기·몸통·머리) 위에 오프셋을 더한다 (모두 0 이면 기존과 동일)
            float baseBodyX = model.body.xRot, baseHeadX = model.head.xRot;
            float baseRLX = model.rightLeg.xRot, baseRLZ = model.rightLeg.zRot;
            float baseLLX = model.leftLeg.xRot, baseLLZ = model.leftLeg.zRot;
            boolean mirror = player.getMainArm() == HumanoidArm.LEFT;
            if (!mirror) {
                model.rightArm.xRot = p.rX; model.rightArm.yRot = p.rY; model.rightArm.zRot = p.rZ;
                model.leftArm.xRot = p.lX; model.leftArm.yRot = p.lY; model.leftArm.zRot = p.lZ;
                if (Math.abs(p.bodyY) > 0.001F || style == CombatStyle.DUAL) model.body.yRot = p.bodyY;
                model.body.xRot = baseBodyX + p.bodyX;
                model.head.xRot = baseHeadX + p.headX;
                model.rightLeg.xRot = baseRLX + p.rLegX; model.rightLeg.zRot = baseRLZ + p.rLegZ; model.rightLeg.yRot = p.rLegY;
                model.leftLeg.xRot = baseLLX + p.lLegX; model.leftLeg.zRot = baseLLZ + p.lLegZ; model.leftLeg.yRot = p.lLegY;
            } else {
                // 왼손잡이 — 좌우 반전 (yRot·zRot 부호 반전)
                model.rightArm.xRot = p.lX; model.rightArm.yRot = -p.lY; model.rightArm.zRot = -p.lZ;
                model.leftArm.xRot = p.rX; model.leftArm.yRot = -p.rY; model.leftArm.zRot = -p.rZ;
                if (Math.abs(p.bodyY) > 0.001F || style == CombatStyle.DUAL) model.body.yRot = -p.bodyY;
                model.body.xRot = baseBodyX + p.bodyX;
                model.head.xRot = baseHeadX + p.headX;
                model.rightLeg.xRot = baseRLX + p.lLegX; model.rightLeg.zRot = baseRLZ - p.lLegZ; model.rightLeg.yRot = p.lLegY;
                model.leftLeg.xRot = baseLLX + p.rLegX; model.leftLeg.zRot = baseLLZ - p.rLegZ; model.leftLeg.yRot = p.rLegY;
            }
        } catch (Throwable t) {
            logError("pose", t);
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  ② ItemInHandLayer.renderArmWithItem HEAD — 손에 든 무기 크기·각도 / 납도 중 숨김
    // ════════════════════════════════════════════════════════════════
    public static boolean overrideHeldItem(ItemInHandLayer<?, ?> layer, LivingEntity entity, ItemStack stack,
                                           ItemDisplayContext ctx, HumanoidArm arm, PoseStack pose,
                                           MultiBufferSource buffer, int light, ItemInHandRenderer iihr) {
        try {
            if (layer == null || stack == null || stack.isEmpty()) return false;
            if (!(entity instanceof Player player)) return false;
            if (!isRrpg(player)) return false;
            // 2026-12-25 형락님 — 은신(투명) 상태에서는 손에 든 3D 무기도 그리지 않는다.
            if (player.isInvisible()) return true;
            int itemStyle = CombatStyle.baseStyle(itemIdOf(stack));
            if (itemStyle == CombatStyle.NONE || itemStyle == CombatStyle.SHIELD) return false; // 비무기·방패는 바닐라
            int style = styleOfPlayer(player);
            if (style == CombatStyle.NONE) return false;
            long now = System.nanoTime();
            if (CombatMotionClient.isSheathed(player.getId(), style, now)) {
                return true; // 손에서 숨김 — 등 렌더(RenderLivingEvent.Post)로 이동
            }
            if (style == CombatStyle.BOW) return false; // 활은 바닐라 활 모델 그대로 (팔 자세만 우리 것)
            return renderHeldInternal(layer, player, stack, ctx, arm, pose, buffer, light, iihr, style);
        } catch (Throwable t) {
            logError("hand", t);
            return false;
        }
    }

    /**
     * 쌍단검(crescent_twin_daggers)을 한 손에 들고 오프핸드가 비어 있을 때, 반대 손에도 같은 단검을 그린다.
     *  (ItemInHandLayer.render TAIL 에서 호출 — 오프핸드에 실제 아이템이 있으면 건드리지 않는다.)
     */
    public static void renderOffhandPair(ItemInHandLayer<?, ?> layer, LivingEntity entity, PoseStack pose,
                                         MultiBufferSource buffer, int light, ItemInHandRenderer iihr) {
        try {
            if (layer == null) return;
            if (!(entity instanceof Player player)) return;
            if (!isRrpg(player)) return;
            if (player.isInvisible()) return;                                  // 은신 시 쌍단검 보조손도 숨김
            ItemStack main = player.getMainHandItem();
            if (!isCrescentTwin(main)) return;
            if (!player.getOffhandItem().isEmpty()) return;            // 보조손에 방패 등 실제 아이템이 있으면 덮지 않는다
            int style = styleOfPlayer(player);
            if (style != CombatStyle.DUAL) return;
            long now = System.nanoTime();
            if (CombatMotionClient.isSheathed(player.getId(), style, now)) return;
            HumanoidArm arm = player.getMainArm() == HumanoidArm.RIGHT ? HumanoidArm.LEFT : HumanoidArm.RIGHT;
            ItemDisplayContext ctx = arm == HumanoidArm.LEFT ? ItemDisplayContext.THIRD_PERSON_LEFT_HAND : ItemDisplayContext.THIRD_PERSON_RIGHT_HAND;
            renderHeldInternal(layer, player, main, ctx, arm, pose, buffer, light, iihr, style);
        } catch (Throwable t) {
            logError("handPair", t);
        }
    }

    private static boolean renderHeldInternal(ItemInHandLayer<?, ?> layer, Player player, ItemStack stack,
                                              ItemDisplayContext ctx, HumanoidArm arm, PoseStack pose,
                                              MultiBufferSource buffer, int light, ItemInHandRenderer iihr, int style) {
        long now = System.nanoTime();
        int itemStyle = CombatStyle.baseStyle(itemIdOf(stack));
        {
            CombatMotionClient.Anim a = CombatMotionClient.animOf(player.getId());
            pose.pushPose();
            try {
                Object pm = layer.getParentModel();
                if (pm instanceof ArmedModel) {
                    ((ArmedModel) pm).translateToHand(arm, pose);
                }
                // 바닐라 3인칭 손 기준틀 그대로
                pose.mulPose(Axis.XP.rotationDegrees(-90.0F));
                pose.mulPose(Axis.YP.rotationDegrees(180.0F));
                pose.translate(arm == HumanoidArm.LEFT ? -0.0625F : 0.0625F, 0.125F, -0.625F);
                applyHandTransform(pose, style, itemStyle, arm, a, now,
                        (pm instanceof PlayerModel<?>) ? (PlayerModel<?>) pm : null, player, itemIdOf(stack));
                // 3인칭 실시간 「검선」 궤적 샘플 — 스윙·스킬 모션 중에만(대기 중 0%). (포즈는 이미 카메라 상대 월드 좌표)
                try {
                    boolean sampling = false;
                    int wk = FirstPersonSwingRenderer.weaponClass(style, itemIdOf(stack));
                    if (a != null && wk >= 0) {
                        if (a.skillDurNs > 0L) {
                            long els = now - a.skillStartNs;
                            if (els >= 0L && els < a.skillDurNs) sampling = true;
                        }
                        if (!sampling && a.swingDurNs > 0L) {
                            long el = now - a.swingStartNs;
                            if (el >= 0L && el < a.swingDurNs) sampling = true;
                        }
                    }
                    if (sampling) {
                        boolean leftHand = arm == HumanoidArm.LEFT;
                        WeaponTrail.sampleFromPose(Minecraft.getInstance(), pose, stack, ctx, leftHand, wk,
                                player.getId() * 2 + (leftHand ? 1 : 0));
                    }
                } catch (Throwable ignored) {}
                iihr.renderItem(player, stack, ctx, arm == HumanoidArm.LEFT, pose, buffer, light);
            } finally {
                pose.popPose();
            }
            return true;
        }
    }

    private static float handScale(int style, int itemStyle, String itemId) {
        switch (style) {
            case CombatStyle.GREATSWORD:
                // 2026-12-25 — 양손 대검은 1.50(묵직하게 크게) · 한손검은 1.00(바닐라 검 크기)
                return CombatStyle.isTwoHandedSword(itemId) ? 1.50F : 1.00F;
            case CombatStyle.HALBERD: return 1.68F;
            case CombatStyle.DUAL: return 1.08F;
            case CombatStyle.DAGGER: return 1.02F;
            case CombatStyle.STAFF: return 1.22F;
            case CombatStyle.TOME: return 1.12F;
            case CombatStyle.TALISMAN: return 1.14F;
            case CombatStyle.FAN: return 1.18F;
            case CombatStyle.CHARM:
            case CombatStyle.BEADS:
            case CombatStyle.BELL: return 1.06F;
            default: return 1.0F;
        }
    }

    /**
     * 3인칭 표시 회전(handheld thirdperson [0,-90,55])의 블레이드 로컬 방향 = Ry(-90°)·Rz(55°)·(0,1,0) = (0, cos55, -sin55).
     *  (2026-12-25 수정: 기존 Rz(55°)·(0,1,0) 는 Ry(-90°) 를 빠뜨려 칼날이 목표 방향과 0.33~0.40 밖에 정렬되지 않았다.)
     */
    private static final float BLADE_LOCAL_X = 0F;
    private static final float BLADE_LOCAL_Y = (float) Math.cos(Math.toRadians(55.0));
    private static final float BLADE_LOCAL_Z = -(float) Math.sin(Math.toRadians(55.0));
    private static final float DEG_RAD = (float) (Math.PI / 180.0);

    private static void applyHandTransform(PoseStack pose, int style, int itemStyle, HumanoidArm arm,
                                           CombatMotionClient.Anim a, long now, PlayerModel<?> model,
                                           Player player, String itemId) {
        float s = handScale(style, itemStyle, itemId);
        pose.scale(s, s, s);
        boolean left = arm == HumanoidArm.LEFT;
        // 무기 유형별 미세 각도 — 대검은 살짝 세우고, 쌍도는 좌우 대칭 역수 파지 느낌
        float styleZ = 0F;
        switch (style) {
            case CombatStyle.GREATSWORD:
            case CombatStyle.HALBERD:
                styleZ = left ? -5.0F : 5.0F;
                break;
            case CombatStyle.DUAL:
                styleZ = left ? 20.0F : -20.0F;
                break;
            case CombatStyle.STAFF:
                styleZ = left ? -4.0F : 4.0F;
                break;
            default:
                break;
        }
        if (styleZ != 0F) pose.mulPose(Axis.ZP.rotationDegrees(styleZ));
        // ── 칼날 방향 교정 (2026-12-24 형락님 "무기들도 칼날이 상대방으로 가야해") ──
        //   팔 자세(현재 ModelPart 회전)로 정해지는 손 기준틀을 그대로 계산해, 무기 칼날(+y)이
        //   모델 정면(-z = 캐릭터가 바라보는 상대 방향)을 향하도록 최소 회전(Quaternionf.rotationTo)을 건다.
        //   결과: idle·가드·스윙 모두 칼날의 정면 성분 ≥ 0.72 (옆/뒤를 향하지 않는다).
        try {
            if (model != null) {
                var part = left ? model.leftArm : model.rightArm;
                float rx = part.xRot, ry = part.yRot, rz = part.zRot;
                Matrix3f H = new Matrix3f().rotationZ(rz)
                        .mul(new Matrix3f().rotationY(ry))
                        .mul(new Matrix3f().rotationX(rx))
                        .mul(new Matrix3f().rotationX(-90F * DEG_RAD))
                        .mul(new Matrix3f().rotationY((float) Math.PI));
                if (styleZ != 0F) H.mul(new Matrix3f().rotationZ(styleZ * DEG_RAD));
                float[] aim = bladeAim(style, itemStyle, arm, player, itemId, a, now);
                Vector3f dDes = new Vector3f(aim[0], aim[1], aim[2]);
                Vector3f dLocal = H.transpose(new Matrix3f()).transform(dDes);
                Quaternionf q = new Quaternionf().rotationTo(
                        BLADE_LOCAL_X, BLADE_LOCAL_Y, BLADE_LOCAL_Z, dLocal.x, dLocal.y, dLocal.z);
                pose.mulPose(q);
            }
        } catch (Throwable ignored) {}
    }

    /**
     * 3인칭 무기 칼날이 향할 방향 — 모델 공간 (+x=캐릭터 왼쪽, -y=위, -z=정면).
     * 반환은 정규화된 {x, y, z}. 정면 성분(-z)은 활성 스윙에서도 항상 0.74 이상 →
     * 칼날(끝/날 방향)이 옆이나 뒤가 아닌 상대(정면)를 향한다.
     *  · idle: 정면+약간 위+몸 안쪽 · guard/parry: 정면 위주
     *  · swing: 들어올림(정면 0.74~0.86) → 중앙 타격(정면 0.95~1.0) → idle 복귀
     */
    static float[] bladeAim(int style, int itemStyle, HumanoidArm arm, Player player, String itemId,
                            CombatMotionClient.Anim a, long now) {
        float s = (arm == HumanoidArm.RIGHT) ? 1F : -1F;   // + = 캐릭터 왼쪽(+x)
        boolean twoH = CombatStyle.isTwoHandedSword(itemId);
        // 2026-12-25 무기별 대기 칼끝 방향
        //   · 양손검(tmp/gs_790): 가슴 앞 가드 — 칼을 거의 수직으로 세운다
        //   · 한손검(검방 포함): 앞으로 비스듬히 — 오른손 한 자루
        //   · 단검·쌍도(역수) · 기타: 기존 범용
        float[] idle;
        if (style == CombatStyle.GREATSWORD) {
            if (twoH) idle = new float[]{0.10F, 0.95F, 0.28F};
            else idle = new float[]{0.04F * s, 0.50F, 0.86F};
        } else if (style == CombatStyle.SHIELD) {
            idle = new float[]{0.04F * s, 0.50F, 0.86F};
        } else {
            idle = new float[]{0.16F * s, 0.40F, 0.90F};
        }
        float lat = idle[0], up = idle[1], fwd = idle[2];
        boolean guard = a != null && a.guard;
        boolean parry = a != null && (now - a.parryNs) >= 0L && (now - a.parryNs) < 220_000_000L;
        if (guard) { lat = 0.04F * s; up = 0.30F; fwd = 0.95F; }
        if (parry) { lat = 0.0F; up = 0.20F; fwd = 0.98F; }
        boolean didSkill = false;
        // ── 스킬 「가로 베기」 — 수평 가로 베기 (kind 0) ──
        if (a != null && !guard && !parry && a.skillDurNs > 0L) {
            long el = now - a.skillStartNs;
            if (el >= 0L && el < a.skillDurNs) {
                float prog = (float) ((double) el / (double) a.skillDurNs);
                float[] w = skillAimKeys(style, twoH, arm, 0);
                float[] st = skillAimKeys(style, twoH, arm, 1);
                float[] cur;
                if (prog < 0.18F) cur = lerp3(idle, w, smooth(prog / 0.18F));
                else if (prog < 0.52F) cur = lerp3(w, st, smooth((prog - 0.18F) / 0.34F));
                else cur = lerp3(st, idle, smooth((prog - 0.52F) / 0.48F));
                lat = cur[0]; up = cur[1]; fwd = cur[2];
                didSkill = true;
            }
        }
        if (!didSkill && a != null && !guard && !parry && a.swingDurNs > 0L) {
            long el = now - a.swingStartNs;
            if (el >= 0L && el < a.swingDurNs) {
                float prog = (float) ((double) el / (double) a.swingDurNs);
                int comboLen = CombatStyle.comboLenOf(style, itemId);
                int stage = Math.floorMod(a.swingStage, comboLen);
                HumanoidArm main = player != null ? player.getMainArm() : HumanoidArm.RIGHT;
                HumanoidArm off = main == HumanoidArm.RIGHT ? HumanoidArm.LEFT : HumanoidArm.RIGHT;
                boolean active;
                if (style == CombatStyle.DUAL) {
                    active = true;   // 쌍도 — 양손 칼날 모두 목표를 따라간다
                } else {
                    HumanoidArm actArm = (a.swingHand == 1) ? off : main;
                    active = arm == actArm;
                }
                if (active) {
                    float[] w = aimKeys(style, stage, arm, itemId, 0);
                    float[] st = aimKeys(style, stage, arm, itemId, 1);
                    float[] cur;
                    if (prog < 0.18F) {
                        cur = lerp3(idle, w, smooth(prog / 0.18F));
                    } else if (prog < 0.52F) {
                        cur = lerp3(w, st, smooth((prog - 0.18F) / 0.34F));
                    } else {
                        cur = lerp3(st, idle, smooth((prog - 0.52F) / 0.48F));
                    }
                    lat = cur[0]; up = cur[1]; fwd = cur[2];
                }
            }
        }
        // (lat, up, fwd) → 모델 공간 (+x=왼쪽, -y=위, -z=정면)
        float x = lat, y = -up, z = -fwd;
        if (isReverseGripItem(itemId)) {
            // 역수 그립 — aim 은 손잡이(폼멜) 쪽 방향이라 칼날은 그 반대(아래·후방)를 향한다 (양손 쌍단검 모두).
            x = -x; y = -y; z = -z;
        }
        float len = (float) Math.sqrt(x * x + y * y + z * z);
        if (!(len > 1e-5F)) return new float[]{0F, -0.40F, -0.92F};
        return new float[]{x / len, y / len, z / len};
    }

    private static float[] lerp3(float[] a, float[] b, float t) {
        return new float[]{a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t};
    }

    /** 스킬 「가로 베기」 칼끝 목표 — 오른쪽으로 크게 당김(kind 0) → 왼쪽으로 수평 가로지름(kind 1). */
    private static float[] skillAimKeys(int style, boolean twoH, HumanoidArm arm, int kind) {
        if (twoH) {
            if (kind == 0) return new float[]{-0.88F, 0.25F, 0.40F};
            return new float[]{0.88F, 0.06F, 0.47F};
        }
        if (kind == 0) return new float[]{-0.86F, 0.28F, 0.42F};
        return new float[]{0.88F, 0.10F, 0.46F};
    }

    /** 무기군·콤보단계·팔별 목표 (가로, 위, 정면). kind 0 = 들어올림 · 1 = 중앙 타격. */
    private static float[] aimKeys(int style, int stage, HumanoidArm arm, String itemId, int kind) {
        float s = (arm == HumanoidArm.RIGHT) ? 1F : -1F;
        String id = itemId == null ? "" : itemId.toLowerCase();
        boolean mace = id.contains("mace") || id.contains("hammer");
        boolean twoH = CombatStyle.isTwoHandedSword(itemId);
        boolean left = arm == HumanoidArm.LEFT;
        float lat, up, fwd;
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (twoH) {
                    if (stage == 0) {            // 1타: 왼쪽 대각 상단 → 오른쪽 하단
                        lat = 0.66F; up = 0.56F; fwd = 0.50F;
                        if (kind == 1) { lat = -0.66F; up = -0.50F; fwd = 0.56F; }
                    } else {                     // 2타: 오른쪽 대각 상단 → 왼쪽 하단 (X자 교차)
                        lat = -0.66F; up = 0.56F; fwd = 0.50F;
                        if (kind == 1) { lat = 0.66F; up = -0.50F; fwd = 0.56F; }
                    }
                } else {
                    // 한손검 3타 — 1타 오른→왼 가로 · 2타 왼→오른 가로 · 3타 위→아래
                    if (stage == 1) {
                        lat = 0.74F; up = 0.28F; fwd = 0.62F;
                        if (kind == 1) { lat = -0.76F; up = 0.08F; fwd = 0.64F; }
                    } else if (stage == 2) {
                        lat = 0.02F; up = 0.86F; fwd = 0.50F;
                        if (kind == 1) { lat = 0.02F; up = -0.56F; fwd = 0.83F; }
                    } else {
                        lat = -0.75F; up = 0.28F; fwd = 0.60F;
                        if (kind == 1) { lat = 0.76F; up = 0.08F; fwd = 0.64F; }
                    }
                }
                break;
            case CombatStyle.DUAL: {
                // 2026-12-25 쌍도 2타 (역수 — aim 은 손잡이 방향, 칼날은 반대)
                if (stage == 0) {                // 1타: 깊게 상체 비틀어 사선 가로 베기
                    lat = left ? 0.80F : 0.55F; up = left ? -0.10F : 0.45F; fwd = left ? 0.55F : 0.72F;
                    if (kind == 1) {
                        lat = left ? -0.85F : -0.80F; up = left ? 0.15F : 0.20F; fwd = left ? 0.50F : -0.56F;
                    }
                } else {                         // 2타: 낮은 자세 반대 대각 — 양팔 뒤로 확 젖힘
                    lat = left ? -0.45F : -0.65F; up = left ? 0.05F : 0.10F; fwd = left ? -0.89F : -0.75F;
                    if (kind == 1) {
                        lat = left ? -0.85F : 0.85F; up = 0.22F; fwd = 0.48F;
                    }
                }
                break;
            }
            case CombatStyle.DAGGER:
                // 2026-12-25 단검(역수) 2타 — 주먹을 대각 위 → 대각 아래로 내려꽂아 찌르기.
                //   aim 의 up 성분이 +면 칼날은 아래(−y)를 향한다(역수).
                if (stage == 0) {                // 1타: 왼쪽 대각 상단 → 대각 아래(오른쪽)
                    lat = 0.10F * s; up = 0.86F; fwd = -0.22F;
                    if (kind == 1) { lat = 0.30F * s; up = 0.84F; fwd = -0.45F; }
                } else {                         // 2타: 오른쪽 대각 상단 → 대각 아래(왼쪽)
                    lat = -0.10F * s; up = 0.86F; fwd = -0.22F;
                    if (kind == 1) { lat = -0.30F * s; up = 0.84F; fwd = -0.45F; }
                }
                break;
            case CombatStyle.HALBERD:
                if (mace) {                  // 둔기·망치 — 내려찍기 / 가로 휩쓰기
                    if (stage == 1) {
                        lat = -0.46F * s; up = 0.40F; fwd = 0.79F;
                        if (kind == 1) { lat = 0.14F * s; up = 0.16F; fwd = 0.97F; }
                    } else {
                        lat = -0.16F * s; up = 0.64F; fwd = 0.75F;
                        if (kind == 1) { lat = 0.05F * s; up = -0.16F; fwd = 0.98F; }
                    }
                } else {                     // 창·도끼창 — 1·3타 찌르기, 2타 회전 휩쓰기
                    if (stage == 1) {
                        lat = -0.50F * s; up = 0.38F; fwd = 0.78F;
                        if (kind == 1) { lat = 0.14F * s; up = 0.16F; fwd = 0.97F; }
                    } else {
                        lat = -0.32F * s; up = 0.20F; fwd = 0.93F;
                        if (kind == 1) { lat = 0.0F; up = 0.04F; fwd = 1.0F; }
                    }
                }
                break;
            case CombatStyle.STAFF:
            case CombatStyle.TOME:
            case CombatStyle.CHARM:
            case CombatStyle.FAN:
            case CombatStyle.BEADS:
            case CombatStyle.BELL:
                if (stage == 2) {            // 전방 방출/찌르기
                    lat = -0.28F * s; up = 0.20F; fwd = 0.94F;
                    if (kind == 1) { lat = 0.0F; up = 0.06F; fwd = 1.0F; }
                } else if (stage == 1) {     // 대각 내려베기
                    lat = 0.36F * s; up = 0.46F; fwd = 0.81F;
                    if (kind == 1) { lat = -0.08F * s; up = 0.16F; fwd = 0.98F; }
                } else {                     // 넓은 쓸기
                    lat = -0.50F * s; up = 0.40F; fwd = 0.77F;
                    if (kind == 1) { lat = 0.14F * s; up = 0.18F; fwd = 0.97F; }
                }
                break;
            default:                         // 한손검(검방·부적검 포함) 3타
                if (stage == 1) {            // 2타: 왼쪽 → 오른쪽 가로 베기
                    lat = 0.74F; up = 0.28F; fwd = 0.62F;
                    if (kind == 1) { lat = -0.76F; up = 0.08F; fwd = 0.64F; }
                } else if (stage == 2) {     // 3타: 위 → 아래 내려치기
                    lat = 0.02F; up = 0.86F; fwd = 0.50F;
                    if (kind == 1) { lat = 0.02F; up = -0.56F; fwd = 0.83F; }
                } else {                     // 1타: 오른쪽 → 왼쪽 가로 베기
                    lat = -0.75F; up = 0.28F; fwd = 0.60F;
                    if (kind == 1) { lat = 0.76F; up = 0.08F; fwd = 0.64F; }
                }
                break;
        }
        return new float[]{lat, up, fwd};
    }

    // ════════════════════════════════════════════════════════════════
    //  ③ RenderLivingEvent.Post — 비전투 자동 납도(등에 비스듬히 매기)
    // ════════════════════════════════════════════════════════════════
    public static void renderSheathed(RenderLivingEvent.Post<?, ?> event) {
        try {
            if (event == null) return;
            Entity e = event.getEntity();
            if (!(e instanceof Player player)) return;
            if (!isRrpg(player)) return;
            if (player.isSpectator() || player.isInvisible()) return;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.player == null) return;
            if (mc.player == player && mc.options != null && mc.options.getCameraType().isFirstPerson()) return;
            int style = styleOfPlayer(player);
            if (style == CombatStyle.NONE) return;
            long now = System.nanoTime();
            if (!CombatMotionClient.isSheathed(player.getId(), style, now)) return;

            ItemStack main = player.getMainHandItem();
            ItemStack off = player.getOffhandItem();
            int mStyle = CombatStyle.baseStyle(itemIdOf(main));
            int oStyle = CombatStyle.baseStyle(itemIdOf(off));

            PoseStack pose = event.getPoseStack();
            float pt = Mth.rotLerp(event.getPartialTick(), player.yBodyRotO, player.yBodyRot);
            pose.pushPose();
            try {
                pose.mulPose(Axis.YP.rotationDegrees(180.0F - pt));
                pose.scale(-1.0F, -1.0F, 1.0F);
                pose.translate(0.0F, -1.501F, 0.0F);
                // 배낭(Sophisticated Backpacks · Curios back) 착용 시 등 납도 무기를 뒤로 살짝 뺀다
                float extraZ = hasBackpack(player) ? BACKPACK_Z : 0.0F;
                // PlayerModel 공간: +x=왼쪽, +y=아래, +z=등쪽
                if (style == CombatStyle.DUAL && mStyle == CombatStyle.DAGGER && oStyle == CombatStyle.DAGGER) {
                    // 쌍도 — 허리 양옆에 하나씩(손잡이 전방 · 칼날 뒤쪽 대각선 아래) · 손에 든 것과 1:1 크기
                    sideItem(event, pose, player, main, -0.33F, 0.84F, 0.04F, handScale(style, mStyle, itemIdOf(main)), false);
                    sideItem(event, pose, player, off, 0.33F, 0.84F, 0.04F, handScale(style, oStyle, itemIdOf(off)), true);
                } else {
                    ItemStack weapon = ItemStack.EMPTY;
                    if (mStyle != CombatStyle.NONE && mStyle != CombatStyle.SHIELD) weapon = main;
                    else if (oStyle != CombatStyle.NONE && oStyle != CombatStyle.SHIELD) weapon = off;
                    if (weapon.isEmpty()) return;
                    boolean offHand = (weapon == off);
                    float hs = handScale(style, style == CombatStyle.SHIELD ? mStyle : CombatStyle.baseStyle(itemIdOf(weapon)), itemIdOf(weapon));
                    switch (style) {
                        case CombatStyle.GREATSWORD:
                            backItem(event, pose, player, weapon, 0.0F, 0.60F, 0.19F, -38.0F, 1.275F, hs, extraZ, offHand); break;
                        case CombatStyle.HALBERD:
                            backItem(event, pose, player, weapon, 0.0F, 0.58F, 0.20F, -42.0F, 1.43F, hs, extraZ, offHand); break;
                        case CombatStyle.STAFF:
                            backItem(event, pose, player, weapon, 0.02F, 0.60F, 0.19F, 34.0F, 1.0F, hs, extraZ, offHand); break;
                        case CombatStyle.BOW:
                            backItem(event, pose, player, weapon, 0.0F, 0.56F, 0.20F, -28.0F, 0.85F, hs, extraZ, offHand); break;
                        case CombatStyle.TOME:
                            backItem(event, pose, player, weapon, -0.14F, 0.50F, 0.19F, -14.0F, 2.8F, hs, extraZ, offHand); break;
                        case CombatStyle.TALISMAN:
                            backItem(event, pose, player, weapon, 0.0F, 0.60F, 0.18F, -34.0F, 3.2F, hs, extraZ, offHand); break;
                        case CombatStyle.DAGGER: {
                            // 2026-12-25 형락님 "단도는 전투대기일때 등쪽 허리에 가로로 차고있게 하자"
                            //  · 단도 1자루 = 등쪽 허리(+z)에 가로로 수평(아래 3°) · 손잡이 오른쪽(−x) · 칼끝 왼쪽(+x).
                            //  · 그립 기준 3D 모델(rogue_dagger·crescent 단독)만. 그 외(바닐라 단검 등)는 기존 허리 옆 유지.
                            if (isGripAnchored3D(itemIdOf(weapon))) {
                                backWaistItem(event, pose, player, weapon, hs, extraZ);
                            } else {
                                sideItem(event, pose, player, weapon, offHand ? 0.33F : -0.33F, 0.84F, 0.04F, hs, offHand);
                            }
                            break;
                        }
                        case CombatStyle.FAN:
                            backItem(event, pose, player, weapon, 0.26F, 0.72F, 0.15F, 22.0F, 2.6F, hs, extraZ, offHand); break;
                        case CombatStyle.CHARM:
                        case CombatStyle.BEADS:
                        case CombatStyle.BELL:
                            backItem(event, pose, player, weapon, 0.27F, 0.72F, 0.15F, 18.0F, 2.2F, hs, extraZ, offHand); break;
                        default:
                            backItem(event, pose, player, weapon, 0.0F, 0.60F, 0.19F, -30.0F, 3.4F, hs, extraZ, offHand); break;
                    }
                }
            } finally {
                pose.popPose();
            }
        } catch (Throwable t) {
            logError("sheathe", t);
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  ④ 회피기 모션 — 스텝(진행 방향으로 낮게 기운 대시) · 구르기(전신 360° ease-in-out)
    // ════════════════════════════════════════════════════════════════
    static final class DodgeView {
        boolean active;
        float prog;
        int kind; // 0 = step · 1 = roll
        int dir;  // 0 = 앞 · 1 = 뒤 · 2 = 좌 · 3 = 우
    }

    static DodgeView dodgeView(int entityId, long nowNs) {
        DodgeView v = new DodgeView();
        CombatMotionClient.Anim a = CombatMotionClient.animOf(entityId);
        if (a == null || a.dodgeDurNs <= 0L) return v;
        long el = nowNs - a.dodgeStartNs;
        if (el < 0L || el >= a.dodgeDurNs) return v;
        double pr = (double) el / (double) a.dodgeDurNs;
        v.active = true;
        v.prog = (float) (pr < 0.0 ? 0.0 : (pr > 1.0 ? 1.0 : pr));
        v.kind = a.dodgeKind;
        int d = a.dodgeDir;
        v.dir = d < 0 ? 0 : (d > 3 ? 3 : d);
        return v;
    }

    private static float easeInOutCubic(float t) {
        t = Mth.clamp(t, 0F, 1F);
        if (t < 0.5F) return 4F * t * t * t;
        float u = -2F * t + 2F;
        return 1F - (u * u * u) / 2F;
    }

    /** 모델 좌표계 기준 회피 자세(팔·다리·몸통·머리) — 바닐라 자세에서 회피 자세로 블렌딩. */
    private static void applyDodgeLimbPose(PlayerModel<?> model, Player player, DodgeView dv) {
        Pose cur = new Pose();
        cur.rX = model.rightArm.xRot; cur.rY = model.rightArm.yRot; cur.rZ = model.rightArm.zRot;
        cur.lX = model.leftArm.xRot; cur.lY = model.leftArm.yRot; cur.lZ = model.leftArm.zRot;
        cur.bodyY = model.body.yRot;
        float vBodyX = model.body.xRot, vBodyZ = model.body.zRot;
        float vHeadX = model.head.xRot, vHeadY = model.head.yRot;
        float vRLegX = model.rightLeg.xRot, vRLegY = model.rightLeg.yRot, vRLegZ = model.rightLeg.zRot;
        float vLLegX = model.leftLeg.xRot, vLLegY = model.leftLeg.yRot, vLLegZ = model.leftLeg.zRot;

        Pose tgt = new Pose();
        tgt.rX = 0F; tgt.rY = 0F; tgt.rZ = 0F; tgt.lX = 0F; tgt.lY = 0F; tgt.lZ = 0F; tgt.bodyY = 0F;
        float tBodyX = 0F, tBodyZ = 0F, tHeadX = 0F, tHeadY = 0F;
        float tRLegX = 0F, tRLegY = 0F, tRLegZ = 0F;
        float tLLegX = 0F, tLLegY = 0F, tLLegZ = 0F;
        float w;
        if (dv.kind == 1) {
            // 구르기 — 몸을 공처럼 웅크린다 (팔·다리를 가슴 쪽으로 접고 고개 숙임)
            tBodyX = 0.55F; tHeadX = 0.42F; tHeadY = 0F;
            tgt.armR(-1.35F, -0.25F, -0.38F);
            tgt.armL(-1.35F, 0.25F, 0.38F);
            tRLegX = -1.55F; tRLegZ = 0.05F;
            tLLegX = -1.45F; tLLegZ = -0.05F;
            float fin = smooth(dv.prog / 0.16F);
            float fout = smooth((1F - dv.prog) / 0.16F);
            w = Math.min(fin, fout);
        } else {
            // ── 2026-12-24 개편 — '볼링핀 기울기' 제거: 낮게 숙인(8~12°) 애슬레틱 사이드 스텝 ──
            //   · 전신을 통째로 돌리던 루트 회전은 applyDodgeTransform 에서 없앴고(회전 0),
            //     여기서는 상체(body)만 8~12° 낮게 숙이고 · 넓은 보폭 다리 · 양팔 균형 가드를 만든다.
            //   · 등장(22%)은 빠르게, 마무리(34%)는 천천히 감속하는 엔벨로프 — 끝에 팔이 튕기지 않는다.
            //     앞다리는 45% 지점까지 딛고(lead), 뒷다리는 25% 이후 끌어온다(trail).
            float fin = smooth(dv.prog / 0.22F);
            float fout = smooth(Math.max(0F, 1F - dv.prog) / 0.34F);
            w = Math.min(fin, fout);
            float lead = smooth(Math.min(1F, dv.prog / 0.45F));
            float trail = smooth(Math.max(0F, dv.prog - 0.25F) / 0.55F);
            if (dv.dir == 0) { // 앞 — 낮은 런지 대시
                tBodyX = 0.19F; tHeadX = -0.14F;                       // ≈ 11° 낮은 숙임
                tLLegX = -0.34F - 0.58F * lead; tLLegZ = -0.10F;       // 앞다리(왼) 크게 내딛음
                tRLegX = 0.30F + 0.42F * trail; tRLegZ = 0.14F;        // 뒷다리(오) 뒤로 밀어냄
                tgt.armR(-0.50F - 0.20F * w, 0.05F, -0.34F);
                tgt.armL(-0.62F - 0.18F * w, -0.05F, 0.30F);
            } else if (dv.dir == 1) { // 뒤 — 낮은 백스텝 (몸을 젖히지 않고 낮게 유지)
                tBodyX = 0.10F; tHeadX = 0.05F;                        // ≈ 6°
                tLLegX = 0.30F + 0.30F * trail; tLLegZ = -0.14F;
                tRLegX = -0.26F - 0.34F * lead; tRLegZ = 0.14F;
                tgt.armR(-0.72F, 0.04F, -0.30F);
                tgt.armL(-0.66F, -0.04F, 0.34F);
            } else if (dv.dir == 2) { // 좌 — 왼다리 넓게 딛고 오른다리 끌어오는 사이드 스텝
                tBodyX = 0.14F; tBodyZ = 0.17F; tHeadX = -0.06F; tHeadY = -0.18F;   // 숙임 8° + 좌측 기울임 10°
                tLLegX = -0.20F - 0.20F * lead; tLLegZ = -0.10F - 0.66F * lead;     // 왼다리 바깥(-x=오른쪽? 모델 zRot −)로 넓게
                tRLegX = 0.16F + 0.22F * trail; tRLegZ = 0.04F + 0.20F * trail;     // 오른다리 뒤에 끌리며 밀어냄
                tgt.armR(-0.58F, 0.10F, -0.52F);                       // 오른팔 균형 가드(옆으로)
                tgt.armL(-0.34F - 0.24F * w, -0.18F, 0.42F);           // 왼팔 앞 가드
            } else { // 우 — 좌우 대칭
                tBodyX = 0.14F; tBodyZ = -0.17F; tHeadX = -0.06F; tHeadY = 0.18F;
                tRLegX = -0.20F - 0.20F * lead; tRLegZ = 0.10F + 0.66F * lead;
                tLLegX = 0.16F + 0.22F * trail; tLLegZ = -0.04F - 0.20F * trail;
                tgt.armL(-0.58F, -0.10F, 0.52F);
                tgt.armR(-0.34F - 0.24F * w, 0.18F, -0.42F);
            }
        }

        Pose out = new Pose();
        out.setBlend(cur, tgt, w);
        float bodyX = Mth.lerp(w, vBodyX, tBodyX);
        float bodyZ = Mth.lerp(w, vBodyZ, tBodyZ);
        float headX = Mth.lerp(w, vHeadX, tHeadX);
        float headY = Mth.lerp(w, vHeadY, tHeadY);
        float rLegX = Mth.lerp(w, vRLegX, tRLegX), rLegY = Mth.lerp(w, vRLegY, tRLegY), rLegZ = Mth.lerp(w, vRLegZ, tRLegZ);
        float lLegX = Mth.lerp(w, vLLegX, tLLegX), lLegY = Mth.lerp(w, vLLegY, tLLegY), lLegZ = Mth.lerp(w, vLLegZ, tLLegZ);

        boolean mirror = player.getMainArm() == HumanoidArm.LEFT;
        if (!mirror) {
            model.rightArm.xRot = out.rX; model.rightArm.yRot = out.rY; model.rightArm.zRot = out.rZ;
            model.leftArm.xRot = out.lX; model.leftArm.yRot = out.lY; model.leftArm.zRot = out.lZ;
            model.body.yRot = out.bodyY;
            model.body.zRot = bodyZ;
            model.rightLeg.xRot = rLegX; model.rightLeg.yRot = rLegY; model.rightLeg.zRot = rLegZ;
            model.leftLeg.xRot = lLegX; model.leftLeg.yRot = lLegY; model.leftLeg.zRot = lLegZ;
        } else {
            model.rightArm.xRot = out.lX; model.rightArm.yRot = -out.lY; model.rightArm.zRot = -out.lZ;
            model.leftArm.xRot = out.rX; model.leftArm.yRot = -out.rY; model.leftArm.zRot = -out.rZ;
            model.body.yRot = -out.bodyY;
            model.body.zRot = -bodyZ;
            model.rightLeg.xRot = lLegX; model.rightLeg.yRot = -lLegY; model.rightLeg.zRot = -lLegZ;
            model.leftLeg.xRot = rLegX; model.leftLeg.yRot = -rLegY; model.leftLeg.zRot = -rLegZ;
        }
        model.body.xRot = bodyX;
        model.head.xRot = headX;
        model.head.yRot = headY;
    }

    private static int transformEntityId = Integer.MIN_VALUE;

    /**
     * RenderLivingEvent.Pre — 회피 중 전신 변환(구르기 360° 회전 · 스텝 기울임).
     *  · 이벤트는 LivingEntityRenderer.render 의 pushPose 이전에 오므로 여기서 pushPose 하고
     *    짝을 이루는 RenderLivingEvent.Post(finishDodgeTransform) 에서 popPose 한다.
     *  · 축·부호(월드 좌표, yaw 기준): 앞 f=(-sin y, cos y) · 오른쪽 r=(-cos y, -sin y).
     *      앞 구르기 = 오른쪽 축으로 −360° · 뒤 구르기 = +360° · 우 구르기 = 앞 축으로 +360° · 좌 구르기 = −360°.
     *  · 스텝은 루트 회전 없이 낮은 드롭만 — 상체 8~12° 숙임·넓은 보폭·균형 가드는 applyDodgeLimbPose 담당.
     */
    public static void applyDodgeTransform(RenderLivingEvent.Pre<?, ?> event) {
        try {
            if (event == null) return;
            Entity e = event.getEntity();
            if (!(e instanceof Player player)) return;
            if (!isRrpg(player)) return;
            if (player.isSpectator() || player.isInvisible()) return;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null) return;
            if (mc.player == player && mc.options != null && mc.options.getCameraType().isFirstPerson()) return;
            long now = System.nanoTime();
            DodgeView dv = dodgeView(player.getId(), now);
            if (!dv.active) return;
            float yaw = Mth.rotLerp(event.getPartialTick(), player.yBodyRotO, player.yBodyRot);
            double rad = yaw * Math.PI / 180.0;
            double fx = -Math.sin(rad);
            double fz = Math.cos(rad);
            double rx = -fz;
            double rz = fx;
            double ax, az;
            float angle;
            float pivotY;
            float drop;
            if (dv.kind == 1) {
                float ang = easeInOutCubic(dv.prog) * (float) (Math.PI * 2.0);
                if (dv.dir == 0) { ax = rx; az = rz; angle = -ang; }
                else if (dv.dir == 1) { ax = rx; az = rz; angle = ang; }
                else if (dv.dir == 2) { ax = fx; az = fz; angle = -ang; }
                else { ax = fx; az = fz; angle = ang; }
                pivotY = 0.85F;
                drop = -0.10F * Mth.sin((float) Math.PI * dv.prog);
            } else {
                // 2026-12-24 개편 — 스텝: 전신을 통째로 기울이던 '볼링핀' 루트 회전(구 0.26~0.30 rad) 제거.
                //   루트는 낮은 자세로 살짝 내려앉는(드롭) 것만 하고, 상체 기울기(8~12°)·넓은 보폭은
                //   applyDodgeLimbPose 가 몸통(body.zRot/xRot)과 양다리로 만든다. 루트 회전 = 0.
                float w = Mth.sin((float) Math.PI * dv.prog);
                ax = rx; az = rz; angle = 0F;
                if (dv.dir == 0) drop = -0.07F * w;
                else if (dv.dir == 1) drop = -0.04F * w;
                else drop = -0.09F * w;
                pivotY = 0.05F;
            }
            PoseStack pose = event.getPoseStack();
            pose.pushPose();
            pose.translate(0.0F, pivotY + drop, 0.0F);
            pose.mulPose(new Quaternionf().rotationAxis(angle, (float) ax, 0.0F, (float) az));
            pose.translate(0.0F, -pivotY, 0.0F);
            transformEntityId = player.getId();
        } catch (Throwable t) {
            logError("dodge", t);
        }
    }

    /** RenderLivingEvent.Post — applyDodgeTransform 이 push 한 포즈를 되돌린다. */
    public static void finishDodgeTransform(RenderLivingEvent.Post<?, ?> event) {
        if (transformEntityId == Integer.MIN_VALUE) return;
        try {
            Entity e = event == null ? null : event.getEntity();
            if (e instanceof Player p && p.getId() == transformEntityId) {
                event.getPoseStack().popPose();
                transformEntityId = Integer.MIN_VALUE;
            }
        } catch (Throwable t) {
            transformEntityId = Integer.MIN_VALUE;
            logError("dodgePop", t);
        }
    }

    /** 등/허리 납도 display 가 '그립=원점 · 칼날=BLADE_LOCAL' 로 설계된 커스텀 3D 무기인가. */
    private static boolean isGripAnchored3D(String id) {
        return "kubejs:novice_wooden_sword".equals(id) || "kubejs:warrior_sword".equals(id)
                || "kubejs:rogue_dagger".equals(id) || "kubejs:crescent_twin_daggers".equals(id)
                || "kubejs:mage_staff".equals(id);
    }

    /**
     * 역수 그립(reverse grip) 무기인가 — 2026-12-25 형락님: "쌍단검은 칼날 전방아니고 후방이야", "그냥 단검도".
     *  · 도적 단검(rogue_dagger) · 싱글/쌍단검(crescent_twin_daggers)은 칼날이 뒤쪽(후방)을 향해 쥔다.
     *  · 1인칭(FirstPersonSwingRenderer) · 3인칭(bladeAim) 양쪽에서 이 판정을 쓴다. 크기·대칭은 그대로.
     */
    public static boolean isReverseGripItem(String itemId) {
        return "kubejs:rogue_dagger".equals(itemId) || "kubejs:crescent_twin_daggers".equals(itemId);
    }

    public static boolean isCrescentTwin(ItemStack stack) {
        return stack != null && !stack.isEmpty() && "kubejs:crescent_twin_daggers".equals(itemIdOf(stack));
    }

    /**
     * 등 납도 — 손에 들었을 때(thirdperson_righthand × handScale)와 1:1 동일한 월드 크기.
     *  · 3D 그립 기준 모델(isGripAnchored3D): display 가 그립=원점 · 칼날=BLADE_LOCAL 이므로
     *      Ry(90)·Rx(-125) 로 칼날을 위(0,-1,0)·평면을 등(+z)으로 세운 뒤 tiltZ 만큼 사선으로 기울인다.
     *      scale = handScale(style) → 손에 들었을 때와 같은 배율(1:1).
     *  · 그 외(바닐라 검·활·마도서 등): 기존 FIXED 렌더 유지(legacyScale).
     */
    private static void backItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                 float tx, float ty, float tz, float tiltZ, float legacyScale, float handS, float extraZ,
                                 boolean leftHand) {
        if (stack == null || stack.isEmpty()) return;
        String id = itemIdOf(stack);
        PoseStack pose = base;
        pose.pushPose();
        try {
            boolean grip = isGripAnchored3D(id);
            if (grip) {
                // 2026-12-25 형락님 "등납도가 왜 칼날이 하늘이야" — 180° 반전 교정.
                //  그립(손잡이)을 오른쪽 어깨 위(+x=왼쪽이므로 −x)로 옮기고, 칼날이 왼쪽 아래 대각선으로 뻗는다.
                tx = "kubejs:mage_staff".equals(id) ? -0.22F : -0.24F;
                ty = "kubejs:mage_staff".equals(id) ? 0.46F : 0.44F;
                tiltZ = tiltZ + 180.0F;
            }
            pose.translate(tx, ty, tz + extraZ);
            pose.mulPose(Axis.ZP.rotationDegrees(tiltZ));
            if (grip) {
                pose.mulPose(Axis.YP.rotationDegrees(90.0F));
                pose.mulPose(Axis.XP.rotationDegrees(-125.0F));
                pose.scale(handS, handS, handS);
                renderStaticItem(event, player, stack, pose,
                        leftHand ? ItemDisplayContext.THIRD_PERSON_LEFT_HAND : ItemDisplayContext.THIRD_PERSON_RIGHT_HAND, leftHand);
            } else {
                // kubejs:archer_bow — third(0.62) / fixed(0.5133) = 1.208 → 손에 들었을 때와 1:1
                float sc = "kubejs:archer_bow".equals(id) ? 1.208F : legacyScale;
                pose.scale(sc, sc, sc);
                renderStaticItem(event, player, stack, pose, ItemDisplayContext.FIXED, false);
            }
        } finally {
            pose.popPose();
        }
    }

    /** 등쪽 허리 가로 납도 위치(PlayerModel pose 공간 블록: +y 위 · +x 왼쪽 · +z 등). */
    private static final float WAIST_X = -0.33F;   // 그립(손잡이) = 오른쪽 허리
    private static final float WAIST_Y = 0.84F;    // 허리 높이
    private static final float WAIST_Z = 0.20F;    // 등 바깥(+ 망토·갑옷 위로 뜨게)
    /**
     * 등쪽 허리 가로 납도 — 단도 1자루 (2026-12-25 형락님).
     *  · 그립을 등쪽 허리(+z) 오른쪽에 두고, 칼날(+x = 왼쪽)로 가로 수평(아래 3°) — 손잡이는 오른손 쪽.
     *  · 회전 Rx(90)·Ry(−57.87)·Rz(−90): BLADE_LOCAL(0, cos55, −sin55) → (0.999, −0.05, 0),
     *    칼면 법선(−1,0,0) → (0,0,1) → 칼을 등에 납작하게 밀착(칼날이 밖을 향하지 않는다).
     */
    private static void backWaistItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                      float handS, float extraZ) {
        if (stack == null || stack.isEmpty()) return;
        PoseStack pose = base;
        pose.pushPose();
        try {
            pose.translate(WAIST_X, WAIST_Y, WAIST_Z + extraZ);
            pose.mulPose(Axis.XP.rotationDegrees(90.0F));
            pose.mulPose(Axis.YP.rotationDegrees(-57.87F));
            pose.mulPose(Axis.ZP.rotationDegrees(-90.0F));
            pose.scale(handS, handS, handS);
            renderStaticItem(event, player, stack, pose, ItemDisplayContext.THIRD_PERSON_RIGHT_HAND, false);
        } finally {
            pose.popPose();
        }
    }

    /**
     * 허리 옆(사이드 벨트) 납도 — 단검·쌍도. 손잡이(폼멜)는 플레이어 앞(−z)을 향하고 칼날은 뒤(+z)·아래 대각선으로 뻗는다.
     *  · 3D 그립 기준 display: BLADE_LOCAL(0, cos55, -sin55) → Rx(115°) 로 (0, 0.5, 0.866) (뒤·아래 30°) · Ry(∓10°) 바깥쪽.
     *  · 그립(원점)을 허리 옆(tx=±0.33, ty=0.84)에 두고, scale = handScale(style) → 손에 든 것과 1:1.
     */
    private static void sideItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                 float tx, float ty, float tz, float handS, boolean leftHand) {
        if (stack == null || stack.isEmpty()) return;
        PoseStack pose = base;
        pose.pushPose();
        try {
            pose.translate(tx, ty, tz);
            pose.mulPose(Axis.YP.rotationDegrees(leftHand ? 10.0F : -10.0F));   // +x=왼쪽 → 왼허리는 +, 오른허리는 −
            pose.mulPose(Axis.XP.rotationDegrees(115.0F));                      // 칼날 → 뒤·아래 대각선
            pose.scale(handS, handS, handS);
            renderStaticItem(event, player, stack, pose,
                    leftHand ? ItemDisplayContext.THIRD_PERSON_LEFT_HAND : ItemDisplayContext.THIRD_PERSON_RIGHT_HAND, leftHand);
        } finally {
            pose.popPose();
        }
    }

    private static void renderStaticItem(RenderLivingEvent.Post<?, ?> event, Player player, ItemStack stack, PoseStack pose,
                                         ItemDisplayContext ctx, boolean leftHand) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null) return;
        mc.getItemRenderer().renderStatic(player, stack, ctx, leftHand, pose,
                event.getMultiBufferSource(), player.level(), event.getPackedLight(),
                OverlayTexture.NO_OVERLAY, (int) (player.getId() * 31 + 7));
    }

    // ── 배낭 착용 감지 (Sophisticated Backpacks · Curios 'back' 슬롯) ──────────
    /** 등 납도 무기를 배낭 뒤로 살짝 빼는 Z 오프셋(모델 블록). */
    static final float BACKPACK_Z = 0.17F;

    private static boolean isBackpackStack(ItemStack stack) {
        if (stack == null || stack.isEmpty()) return false;
        String id = itemIdOf(stack).toLowerCase();
        return id.contains("backpack");
    }

    /**
     * 배낭 착용 여부. Curios API 는 컴파일 의존성을 두지 않고 리플렉션으로 조회한다(Curios 없으면 false).
     *  · 1) CuriosApi.getCuriosInventory(player).getEquippedCurios() → 모든 장착 큐리오스(back 슬롯 포함) 검사
     *  · 2) 폴백 — 갑옷 슬롯 · 보조손에 backpack 아이템이 있으면 true
     */
    static boolean hasBackpack(Player player) {
        if (player == null) return false;
        try {
            Class<?> api = Class.forName("top.theillusivec4.curios.api.CuriosApi");
            Method getInv = api.getMethod("getCuriosInventory", LivingEntity.class);
            Object opt = getInv.invoke(null, player);
            if (opt instanceof Optional<?> o && o.isPresent()) {
                Class<?> invIf = Class.forName("top.theillusivec4.curios.api.type.capability.ICuriosItemHandler");
                Method getEq = invIf.getMethod("getEquippedCurios");
                Object eq = getEq.invoke(o.get());
                if (eq instanceof IItemHandler h) {
                    int n = h.getSlots();
                    for (int i = 0; i < n; i++) {
                        if (isBackpackStack(h.getStackInSlot(i))) return true;
                    }
                }
            }
        } catch (Throwable ignored) {}
        try {
            for (ItemStack s : player.getArmorSlots()) {
                if (isBackpackStack(s)) return true;
            }
        } catch (Throwable ignored) {}
        try {
            if (isBackpackStack(player.getOffhandItem())) return true;
        } catch (Throwable ignored) {}
        return false;
    }
}
