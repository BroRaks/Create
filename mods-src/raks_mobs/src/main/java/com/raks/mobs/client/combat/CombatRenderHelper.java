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
    static final class Pose {
        float rX, rY, rZ, lX, lY, lZ, bodyY;

        void set(Pose o) {
            rX = o.rX; rY = o.rY; rZ = o.rZ;
            lX = o.lX; lY = o.lY; lZ = o.lZ;
            bodyY = o.bodyY;
        }

        void setBlend(Pose a, Pose b, float t) {
            rX = Mth.lerp(t, a.rX, b.rX); rY = Mth.lerp(t, a.rY, b.rY); rZ = Mth.lerp(t, a.rZ, b.rZ);
            lX = Mth.lerp(t, a.lX, b.lX); lY = Mth.lerp(t, a.lY, b.lY); lZ = Mth.lerp(t, a.lZ, b.lZ);
            bodyY = Mth.lerp(t, a.bodyY, b.bodyY);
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

    static void idlePose(int style, Pose p) {
        p.rX = 0F; p.rY = 0F; p.rZ = 0F; p.lX = 0F; p.lY = 0F; p.lZ = 0F; p.bodyY = 0F;
        switch (style) {
            case CombatStyle.GREATSWORD:
            case CombatStyle.HALBERD:
                p.armR(-1.00F, -0.30F, 0.18F); p.armL(-1.05F, 0.52F, -0.12F); p.bodyY = 0.10F; break;
            case CombatStyle.DUAL:
                p.armR(-0.95F, -0.18F, 0.35F); p.armL(-0.95F, 0.18F, -0.35F); break;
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

    private static Pose guardPose(int style) {
        Pose p = new Pose();
        idlePose(style, p);
        switch (style) {
            case CombatStyle.GREATSWORD:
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

    private static Pose parryPose(int style) {
        Pose p = guardPose(style);
        switch (style) {
            case CombatStyle.GREATSWORD:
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
    private static void buildKeys(int style, int stage, int hand, Pose wind, Pose strike) {
        int st = Math.floorMod(stage, 3);
        switch (style) {
            case CombatStyle.GREATSWORD:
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
            case CombatStyle.DUAL: {
                if (st == 0) { // 오른손 사선
                    wind.armR(-1.35F, -1.00F, 0.30F); wind.bodyY = 0.32F;
                    strike.armR(-1.15F, 0.45F, 0.20F); strike.bodyY = -0.36F;
                } else if (st == 1) { // 왼손 사선
                    wind.armL(-1.35F, 1.00F, -0.30F); wind.bodyY = -0.32F;
                    strike.armL(-1.15F, -0.45F, -0.20F); strike.bodyY = 0.36F;
                } else if (st == 2) { // 양손 찌르기
                    wind.armR(-0.85F, -0.45F, 0.35F); wind.armL(-0.85F, 0.45F, -0.35F); wind.bodyY = 0F;
                    strike.armR(-1.48F, -0.08F, 0.0F); strike.armL(-1.48F, 0.08F, 0.0F); strike.bodyY = 0F;
                } else { // X자 교차 피니시
                    wind.armR(-1.20F, 0.15F, 0.35F); wind.armL(-1.20F, -0.15F, -0.35F); wind.bodyY = 0F;
                    strike.armR(-1.30F, -0.85F, 0.20F); strike.armL(-1.30F, 0.85F, -0.20F); strike.bodyY = 0F;
                }
                break;
            }
            case CombatStyle.DAGGER:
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
            case CombatStyle.SHIELD: {
                wind.armL(-1.20F, 0.50F, 0.0F);
                strike.armL(-1.20F, 0.50F, 0.0F);
                if (st == 0) { wind.armR(-1.00F, -0.75F, 0.20F); strike.armR(-1.30F, 0.45F, 0.10F); }
                else if (st == 1) { wind.armR(-0.60F, -0.35F, 0.10F); strike.armR(-1.45F, -0.30F, 0.10F); }
                else { wind.armR(-0.90F, -0.35F, 0.15F); strike.armR(-1.50F, -0.05F, 0.0F); }
                break;
            }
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
                break;
        }
    }

    private static void attackPose(int style, int stage, int hand, float prog, Pose out) {
        Pose idle = new Pose();
        idlePose(style, idle);
        Pose wind = new Pose();
        wind.set(idle);
        Pose strike = new Pose();
        strike.set(idle);
        buildKeys(style, stage, hand, wind, strike);
        if (prog < 0.18F) {
            out.setBlend(idle, wind, smooth(prog / 0.18F));
        } else if (prog < 0.52F) {
            out.setBlend(wind, strike, smooth((prog - 0.18F) / 0.34F));
        } else {
            out.setBlend(strike, idle, smooth((prog - 0.52F) / 0.48F));
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  ① PlayerModel.setupAnim TAIL — 팔·몸통 자세
    // ════════════════════════════════════════════════════════════════
    public static void applyPose(PlayerModel<?> model, LivingEntity entity, float ageInTicks) {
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
            if (style == CombatStyle.NONE) return;
            if (isDrawingBow(player)) return; // 바닐라 활 당김 자세 유지
            if (CombatMotionClient.isSheathed(player.getId(), style, now)) return; // 납도 중엔 바닐라 자연 자세

            CombatMotionClient.Anim a = CombatMotionClient.animOf(player.getId());
            Pose p = new Pose();
            idlePose(style, p);
            float breath = Mth.sin(ageInTicks * 0.08F) * 0.03F;
            p.rX += breath;
            p.lX += breath;

            if (a != null && a.swingDurNs > 0L) {
                long el = now - a.swingStartNs;
                if (el >= 0L && el < a.swingDurNs) {
                    float prog = (float) ((double) el / (double) a.swingDurNs);
                    attackPose(style, a.swingStage, a.swingHand, Mth.clamp(prog, 0F, 1F), p);
                }
            }
            if (a != null && a.guard) {
                long el = now - a.guardStartNs;
                float g = el <= 0L ? 1F : Mth.clamp((float) ((double) el / 140_000_000.0), 0F, 1F);
                Pose gp = guardPose(style);
                Pose cur = new Pose();
                cur.set(p);
                p.setBlend(cur, gp, smooth(g));
            }
            if (a != null) {
                long pe = now - a.parryNs;
                if (pe >= 0L && pe < 180_000_000L) {
                    float w = 1F - (float) ((double) pe / 180_000_000.0);
                    Pose pp = parryPose(style);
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

            boolean mirror = player.getMainArm() == HumanoidArm.LEFT;
            if (!mirror) {
                model.rightArm.xRot = p.rX; model.rightArm.yRot = p.rY; model.rightArm.zRot = p.rZ;
                model.leftArm.xRot = p.lX; model.leftArm.yRot = p.lY; model.leftArm.zRot = p.lZ;
                if (Math.abs(p.bodyY) > 0.001F) model.body.yRot = p.bodyY;
            } else {
                // 왼손잡이 — 좌우 반전 (yRot·zRot 부호 반전)
                model.rightArm.xRot = p.lX; model.rightArm.yRot = -p.lY; model.rightArm.zRot = -p.lZ;
                model.leftArm.xRot = p.rX; model.leftArm.yRot = -p.rY; model.leftArm.zRot = -p.rZ;
                if (Math.abs(p.bodyY) > 0.001F) model.body.yRot = -p.bodyY;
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
            int itemStyle = CombatStyle.baseStyle(itemIdOf(stack));
            if (itemStyle == CombatStyle.NONE || itemStyle == CombatStyle.SHIELD) return false; // 비무기·방패는 바닐라
            int style = styleOfPlayer(player);
            if (style == CombatStyle.NONE) return false;
            long now = System.nanoTime();
            if (CombatMotionClient.isSheathed(player.getId(), style, now)) {
                return true; // 손에서 숨김 — 등 렌더(RenderLivingEvent.Post)로 이동
            }
            if (style == CombatStyle.BOW) return false; // 활은 바닐라 활 모델 그대로 (팔 자세만 우리 것)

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
                // 3인칭 실시간 「검선」 궤적 샘플 — 스윙 중에만. (포즈는 이미 카메라 상대 월드 좌표)
                try {
                    if (a != null && a.swingDurNs > 0L) {
                        long el = now - a.swingStartNs;
                        if (el >= 0L && el < a.swingDurNs) {
                            int wk = FirstPersonSwingRenderer.weaponClass(style, itemIdOf(stack));
                            if (wk >= 0) {
                                boolean leftHand = arm == HumanoidArm.LEFT;
                                WeaponTrail.sampleFromPose(Minecraft.getInstance(), pose, stack, ctx, leftHand, wk,
                                        player.getId() * 2 + (leftHand ? 1 : 0));
                            }
                        }
                    }
                } catch (Throwable ignored) {}
                iihr.renderItem(player, stack, ctx, arm == HumanoidArm.LEFT, pose, buffer, light);
            } finally {
                pose.popPose();
            }
            return true;
        } catch (Throwable t) {
            logError("hand", t);
            return false;
        }
    }

    private static float handScale(int style, int itemStyle) {
        switch (style) {
            case CombatStyle.GREATSWORD: return 1.50F;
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

    /** 3인칭 표시 회전(handheld thirdperson [0,-90,55])의 블레이드 로컬 방향 = Rz(55°)·(0,1,0). */
    private static final float BLADE_LOCAL_X = -(float) Math.sin(Math.toRadians(55.0));
    private static final float BLADE_LOCAL_Y = (float) Math.cos(Math.toRadians(55.0));
    private static final float BLADE_LOCAL_Z = 0F;
    private static final float DEG_RAD = (float) (Math.PI / 180.0);

    private static void applyHandTransform(PoseStack pose, int style, int itemStyle, HumanoidArm arm,
                                           CombatMotionClient.Anim a, long now, PlayerModel<?> model,
                                           Player player, String itemId) {
        float s = handScale(style, itemStyle);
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
        float[] idle = new float[]{0.16F * s, 0.40F, 0.90F};
        float lat = idle[0], up = idle[1], fwd = idle[2];
        boolean guard = a != null && a.guard;
        boolean parry = a != null && (now - a.parryNs) >= 0L && (now - a.parryNs) < 220_000_000L;
        if (guard) { lat = 0.04F * s; up = 0.30F; fwd = 0.95F; }
        if (parry) { lat = 0.0F; up = 0.20F; fwd = 0.98F; }
        if (a != null && !guard && !parry && a.swingDurNs > 0L) {
            long el = now - a.swingStartNs;
            if (el >= 0L && el < a.swingDurNs) {
                float prog = (float) ((double) el / (double) a.swingDurNs);
                int stage = Math.floorMod(a.swingStage, 4);
                HumanoidArm main = player != null ? player.getMainArm() : HumanoidArm.RIGHT;
                HumanoidArm off = main == HumanoidArm.RIGHT ? HumanoidArm.LEFT : HumanoidArm.RIGHT;
                boolean active;
                if (style == CombatStyle.DUAL) {
                    if (stage == 0) active = arm == main;
                    else if (stage == 1) active = arm == off;
                    else active = true;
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
        float len = (float) Math.sqrt(x * x + y * y + z * z);
        if (!(len > 1e-5F)) return new float[]{0F, -0.40F, -0.92F};
        return new float[]{x / len, y / len, z / len};
    }

    private static float[] lerp3(float[] a, float[] b, float t) {
        return new float[]{a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t};
    }

    /** 무기군·콤보단계·팔별 목표 (가로, 위, 정면). kind 0 = 들어올림 · 1 = 중앙 타격. */
    private static float[] aimKeys(int style, int stage, HumanoidArm arm, String itemId, int kind) {
        float s = (arm == HumanoidArm.RIGHT) ? 1F : -1F;
        String id = itemId == null ? "" : itemId.toLowerCase();
        boolean mace = id.contains("mace") || id.contains("hammer");
        float lat, up, fwd;
        switch (style) {
            case CombatStyle.GREATSWORD:
                if (stage == 1) {            // 내려찍기 — 위로 치켜들었다가 정면 아래로
                    lat = -0.12F * s; up = 0.66F; fwd = 0.74F;
                    if (kind == 1) { lat = 0.04F * s; up = -0.12F; fwd = 0.99F; }
                } else if (stage == 2) {     // 올려베기
                    lat = -0.20F * s; up = -0.42F; fwd = 0.86F;
                    if (kind == 1) { lat = 0.08F * s; up = 0.30F; fwd = 0.95F; }
                } else {                     // 가로베기
                    lat = -0.48F * s; up = 0.42F; fwd = 0.77F;
                    if (kind == 1) { lat = 0.14F * s; up = 0.18F; fwd = 0.97F; }
                }
                break;
            case CombatStyle.DUAL:
                if (stage == 3) {            // X자 교차 — 양손이 서로 반대 대각
                    float v = (arm == HumanoidArm.RIGHT) ? 1F : -1F;
                    lat = -0.40F * s; up = 0.48F * v; fwd = 0.78F;
                    if (kind == 1) { lat = 0.22F * s; up = 0.24F * v; fwd = 0.95F; }
                } else if (stage == 2) {     // 양손 찌르기
                    lat = -0.30F * s; up = 0.18F; fwd = 0.94F;
                    if (kind == 1) { lat = 0.0F; up = 0.04F; fwd = 1.0F; }
                } else {                     // 1·2타 교차 베기
                    lat = -0.46F * s; up = 0.44F; fwd = 0.77F;
                    if (kind == 1) { lat = 0.12F * s; up = 0.20F; fwd = 0.97F; }
                }
                break;
            case CombatStyle.DAGGER:
                if (stage == 2) {            // 찌르기
                    lat = -0.30F * s; up = 0.18F; fwd = 0.94F;
                    if (kind == 1) { lat = 0.0F; up = 0.05F; fwd = 1.0F; }
                } else if (stage == 1) {     // 역베기
                    lat = 0.40F * s; up = 0.40F; fwd = 0.82F;
                    if (kind == 1) { lat = -0.10F * s; up = 0.16F; fwd = 0.98F; }
                } else {                     // 기본 베기
                    lat = -0.46F * s; up = 0.44F; fwd = 0.77F;
                    if (kind == 1) { lat = 0.12F * s; up = 0.20F; fwd = 0.97F; }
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
            default:                         // 한손검(검방·부적검 포함)
                if (stage == 1) {
                    lat = 0.40F * s; up = 0.40F; fwd = 0.82F;
                    if (kind == 1) { lat = -0.10F * s; up = 0.16F; fwd = 0.98F; }
                } else if (stage == 2) {
                    lat = -0.20F * s; up = -0.42F; fwd = 0.86F;
                    if (kind == 1) { lat = 0.08F * s; up = 0.28F; fwd = 0.95F; }
                } else {
                    lat = -0.46F * s; up = 0.44F; fwd = 0.77F;
                    if (kind == 1) { lat = 0.12F * s; up = 0.20F; fwd = 0.97F; }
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
                    // 쌍도 — 등에서 배낭을 관통하던 큰 X자 납도를 허리 양옆(사이드 벨트)에 아담한 실사이즈 비율로 사선 납도
                    sideItem(event, pose, player, main, -0.33F, 0.80F, 0.10F, 62.0F, 135.0F, 0.80F);
                    sideItem(event, pose, player, off, 0.33F, 0.80F, 0.10F, 62.0F, -135.0F, 0.80F);
                } else {
                    ItemStack weapon = ItemStack.EMPTY;
                    if (mStyle != CombatStyle.NONE && mStyle != CombatStyle.SHIELD) weapon = main;
                    else if (oStyle != CombatStyle.NONE && oStyle != CombatStyle.SHIELD) weapon = off;
                    if (weapon.isEmpty()) return;
                    switch (style) {
                        case CombatStyle.GREATSWORD:
                            backItem(event, pose, player, weapon, 0.0F, 0.56F, 0.19F, -38.0F, 4.0F, extraZ); break;
                        case CombatStyle.HALBERD:
                            backItem(event, pose, player, weapon, 0.0F, 0.54F, 0.20F, -42.0F, 4.8F, extraZ); break;
                        case CombatStyle.STAFF:
                            backItem(event, pose, player, weapon, 0.02F, 0.56F, 0.19F, 34.0F, 4.2F, extraZ); break;
                        case CombatStyle.BOW:
                            backItem(event, pose, player, weapon, 0.0F, 0.52F, 0.20F, -28.0F, 3.6F, extraZ); break;
                        case CombatStyle.TOME:
                            backItem(event, pose, player, weapon, -0.14F, 0.46F, 0.19F, -14.0F, 2.8F, extraZ); break;
                        case CombatStyle.TALISMAN:
                            backItem(event, pose, player, weapon, 0.0F, 0.58F, 0.18F, -34.0F, 3.2F, extraZ); break;
                        case CombatStyle.DAGGER: {
                            // 단도 — 등이 아니라 허리 옆(사이드 벨트)에 아담한 실사이즈 비율로 수평/약간 사선 납도
                            boolean leftHip = (weapon == off);
                            sideItem(event, pose, player, weapon, leftHip ? 0.33F : -0.33F, 0.80F, 0.10F, 62.0F,
                                    leftHip ? -135.0F : 135.0F, 0.88F);
                            break;
                        }
                        case CombatStyle.FAN:
                            backItem(event, pose, player, weapon, 0.26F, 0.72F, 0.15F, 22.0F, 2.6F, extraZ); break;
                        case CombatStyle.CHARM:
                        case CombatStyle.BEADS:
                        case CombatStyle.BELL:
                            backItem(event, pose, player, weapon, 0.27F, 0.72F, 0.15F, 18.0F, 2.2F, extraZ); break;
                        default:
                            backItem(event, pose, player, weapon, 0.0F, 0.58F, 0.19F, -30.0F, 3.4F, extraZ); break;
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

    private static void backItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                 float tx, float ty, float tz, float tiltZ, float scale, float extraZ) {
        if (stack == null || stack.isEmpty()) return;
        PoseStack pose = base;
        pose.pushPose();
        try {
            pose.translate(tx, ty, tz + extraZ);
            pose.mulPose(Axis.ZP.rotationDegrees(tiltZ));
            pose.scale(scale, scale, scale);
            renderStaticItem(event, player, stack, pose);
        } finally {
            pose.popPose();
        }
    }

    /**
     * 허리 옆(사이드 벨트) 납도 — 단검·쌍도용.
     *  · 평면을 몸 옆·뒤 코너(정면에서 ±135°)로 돌리고(Ry yawZ) 칼날(+y)을 뒤·아래로 기울인다(Rx tiltX).
     *    → 뒤에서 보는 3인칭 시점에서도 칼날 면이 보이고 허리 옆에 밀착된다.
     *  · tx = ±0.33(허리 옆) · ty = 0.80(허리) · tz = 0.10(옆구리 살짝 뒤) · scale ≈ 1.1(실사이즈 비율).
     */
    private static void sideItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                 float tx, float ty, float tz, float tiltX, float yawZ, float scale) {
        if (stack == null || stack.isEmpty()) return;
        PoseStack pose = base;
        pose.pushPose();
        try {
            pose.translate(tx, ty, tz);
            pose.mulPose(Axis.XP.rotationDegrees(tiltX));
            pose.mulPose(Axis.YP.rotationDegrees(yawZ));
            pose.scale(scale, scale, scale);
            renderStaticItem(event, player, stack, pose);
        } finally {
            pose.popPose();
        }
    }

    private static void renderStaticItem(RenderLivingEvent.Post<?, ?> event, Player player, ItemStack stack, PoseStack pose) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null) return;
        mc.getItemRenderer().renderStatic(player, stack, ItemDisplayContext.FIXED, false, pose,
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
