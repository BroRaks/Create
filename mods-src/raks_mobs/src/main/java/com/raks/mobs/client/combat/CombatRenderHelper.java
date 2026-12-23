package com.raks.mobs.client.combat;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.raks.mobs.RaksMobs;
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
            int style = styleOfPlayer(player);
            if (style == CombatStyle.NONE) return;
            if (isDrawingBow(player)) return; // 바닐라 활 당김 자세 유지
            long now = System.nanoTime();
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
                applyHandTransform(pose, style, itemStyle, arm, a, now);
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

    private static void applyHandTransform(PoseStack pose, int style, int itemStyle, HumanoidArm arm,
                                           CombatMotionClient.Anim a, long now) {
        float s = handScale(style, itemStyle);
        pose.scale(s, s, s);
        boolean left = arm == HumanoidArm.LEFT;
        // 무기 유형별 미세 각도 — 대검은 살짝 세우고, 쌍도는 좌우 대칭 역수 파지 느낌
        switch (style) {
            case CombatStyle.GREATSWORD:
            case CombatStyle.HALBERD:
                pose.mulPose(Axis.ZP.rotationDegrees(left ? -5.0F : 5.0F));
                break;
            case CombatStyle.DUAL:
                pose.mulPose(Axis.ZP.rotationDegrees(left ? 20.0F : -20.0F));
                break;
            case CombatStyle.STAFF:
                pose.mulPose(Axis.ZP.rotationDegrees(left ? -4.0F : 4.0F));
                break;
            default:
                break;
        }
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
                // PlayerModel 공간: +x=왼쪽, +y=아래, +z=등쪽
                if (style == CombatStyle.DUAL && mStyle == CombatStyle.DAGGER && oStyle == CombatStyle.DAGGER) {
                    backItem(event, pose, player, main, -0.10F, 0.66F, 0.17F, -46.0F, 3.0F);
                    backItem(event, pose, player, off, 0.10F, 0.66F, 0.17F, 46.0F, 3.0F);
                } else {
                    ItemStack weapon = ItemStack.EMPTY;
                    if (mStyle != CombatStyle.NONE && mStyle != CombatStyle.SHIELD) weapon = main;
                    else if (oStyle != CombatStyle.NONE && oStyle != CombatStyle.SHIELD) weapon = off;
                    if (weapon.isEmpty()) return;
                    switch (style) {
                        case CombatStyle.GREATSWORD:
                            backItem(event, pose, player, weapon, 0.0F, 0.56F, 0.19F, -38.0F, 4.0F); break;
                        case CombatStyle.HALBERD:
                            backItem(event, pose, player, weapon, 0.0F, 0.54F, 0.20F, -42.0F, 4.8F); break;
                        case CombatStyle.STAFF:
                            backItem(event, pose, player, weapon, 0.02F, 0.56F, 0.19F, 34.0F, 4.2F); break;
                        case CombatStyle.BOW:
                            backItem(event, pose, player, weapon, 0.0F, 0.52F, 0.20F, -28.0F, 3.6F); break;
                        case CombatStyle.TOME:
                            backItem(event, pose, player, weapon, -0.14F, 0.46F, 0.19F, -14.0F, 2.8F); break;
                        case CombatStyle.TALISMAN:
                            backItem(event, pose, player, weapon, 0.0F, 0.58F, 0.18F, -34.0F, 3.2F); break;
                        case CombatStyle.DAGGER:
                            backItem(event, pose, player, weapon, -0.24F, 0.70F, 0.16F, -22.0F, 2.6F); break;
                        case CombatStyle.FAN:
                            backItem(event, pose, player, weapon, 0.26F, 0.72F, 0.15F, 22.0F, 2.6F); break;
                        case CombatStyle.CHARM:
                        case CombatStyle.BEADS:
                        case CombatStyle.BELL:
                            backItem(event, pose, player, weapon, 0.27F, 0.72F, 0.15F, 18.0F, 2.2F); break;
                        default:
                            backItem(event, pose, player, weapon, 0.0F, 0.58F, 0.19F, -30.0F, 3.4F); break;
                    }
                }
            } finally {
                pose.popPose();
            }
        } catch (Throwable t) {
            logError("sheathe", t);
        }
    }

    private static void backItem(RenderLivingEvent.Post<?, ?> event, PoseStack base, Player player, ItemStack stack,
                                 float tx, float ty, float tz, float tiltZ, float scale) {
        if (stack == null || stack.isEmpty()) return;
        PoseStack pose = base;
        pose.pushPose();
        try {
            pose.translate(tx, ty, tz);
            pose.mulPose(Axis.ZP.rotationDegrees(tiltZ));
            pose.scale(scale, scale, scale);
            Minecraft mc = Minecraft.getInstance();
            if (mc == null) return;
            mc.getItemRenderer().renderStatic(player, stack, ItemDisplayContext.FIXED, false, pose,
                    event.getMultiBufferSource(), player.level(), event.getPackedLight(),
                    OverlayTexture.NO_OVERLAY, (int) (player.getId() * 31 + 7));
        } finally {
            pose.popPose();
        }
    }
}
