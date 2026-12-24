package com.raks.mobs.client.combat;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.raks.mobs.RaksMobs;
import com.raks.mobs.client.fx.RaksFx;
import com.raks.mobs.combat.CombatStyle;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderHandEvent;

/**
 * RRPG 1인칭 무기 휘두르기 모션 대개편 (2026-12-24).
 *
 *  · RenderHandEvent 는 1인칭 손(아이템)을 그리기 직전에 발화하는 취소 가능 이벤트다.
 *    kubejs:rrpg · kubejs:rrpg_boss 에서 무기를 들고 스윙 중이면 바닐라 이벤트를 취소하고
 *    무기군(한손검·대검·단검/쌍도·창/도끼창·둔기/망치·지팡이)별 고유 1인칭 스윙 키프레임으로 다시 그린다.
 *  · 생활 월드(overworld·nether·end)와 비무기는 isRrpg() 게이트에서 즉시 반환 → 100% 바닐라 그대로.
 *  · 활(스타일 BOW)은 바닐라 조준 자세를 유지한다.
 *  · 스윙 단계(콤보 1·2·3타 / 쌍도 4타)는 CombatMotionClient 의 서버 브로드캐스트 상태에서 읽는다.
 *  · 키프레임: {t(0..1), x, y, z, rotX°, rotY°, rotZ°} — 델타(0 = 바닐라 파지 자세) 기준.
 *    t=0 과 t=1 이 모두 0 이라 스윙 시작·종료가 바닐라 파지 자세와 매끄럽게 이어진다.
 *    보간은 구간별 smoothstep — 들어올림(windup) → 베기(strike) → 여운(follow) → 복귀.
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class FirstPersonSwingRenderer {
    private FirstPersonSwingRenderer() {}

    private static boolean errorLogged = false;

    // ════════════════════════════════════════════════════════════════
    //  키프레임 표 — 행: {t, x, y, z, rx, ry, rz}
    // ════════════════════════════════════════════════════════════════
    // 한손검 — 경쾌한 대각 사선 베기 콤보 (1타 오른→왼, 2타 왼→오른, 3타 올려베기)
    private static final float[][] K_SWORD = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.16F, 0.10F, 0.08F, 0.04F, -10F, -32F, 28F},
            {0.50F, -0.20F, -0.10F, -0.16F, 16F, 36F, -68F},
            {0.72F, -0.24F, -0.12F, -0.10F, 10F, 42F, -74F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_SWORD_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.16F, -0.10F, 0.06F, 0.04F, -8F, 32F, -26F},
            {0.50F, 0.22F, -0.10F, -0.16F, 18F, -36F, 66F},
            {0.72F, 0.26F, -0.12F, -0.10F, 12F, -42F, 72F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_SWORD_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.18F, 0.04F, -0.18F, 0.02F, 24F, -12F, 40F},
            {0.50F, -0.02F, 0.20F, -0.18F, -34F, -8F, -44F},
            {0.72F, 0.0F, 0.14F, -0.10F, -24F, -4F, -30F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    // 대검 — 묵직하게 들어올렸다가 크게 쓸어 넘기는 횡베기(1·3타) / 내려찍기(2타)
    private static final float[][] K_GREATSWORD = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.24F, 0.18F, 0.14F, 0.08F, -16F, -50F, 34F},
            {0.58F, -0.34F, -0.06F, -0.22F, 6F, 55F, -60F},
            {0.76F, -0.40F, -0.10F, -0.14F, 2F, 64F, -70F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_GREATSWORD_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.26F, 0.04F, 0.30F, 0.06F, -64F, -10F, 6F},
            {0.56F, 0.0F, -0.28F, -0.22F, 44F, -4F, -6F},
            {0.74F, 0.0F, -0.18F, -0.14F, 30F, 0F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_GREATSWORD_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.22F, 0.02F, -0.26F, 0.04F, 36F, -10F, 28F},
            {0.56F, -0.04F, 0.24F, -0.20F, -50F, -6F, -32F},
            {0.76F, -0.02F, 0.16F, -0.12F, -34F, -2F, -20F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    // 단검·쌍도 — 빠르고 절도 있는 좌·우 교차 대각 베기 · 3타 찌르기 · 4타 X 피니시
    private static final float[][] K_DAGGER = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.10F, 0.08F, 0.04F, 0.0F, -6F, -26F, 22F},
            {0.42F, -0.18F, -0.08F, -0.14F, 12F, 30F, -64F},
            {0.62F, -0.22F, -0.10F, -0.10F, 8F, 34F, -70F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_DAGGER_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.10F, -0.08F, 0.04F, 0.0F, -6F, 26F, -22F},
            {0.42F, 0.20F, -0.08F, -0.14F, 14F, -30F, 62F},
            {0.62F, 0.24F, -0.10F, -0.10F, 10F, -34F, 68F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_DAGGER_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.16F, 0.02F, 0.02F, 0.12F, 8F, -18F, 0F},
            {0.42F, 0.0F, -0.02F, -0.40F, -6F, 8F, 0F},
            {0.60F, 0.0F, 0.0F, -0.14F, 0F, 0F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_DAGGER_3 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.10F, 0.12F, 0.06F, 0.0F, -8F, -36F, 28F},
            {0.42F, -0.22F, -0.10F, -0.16F, 14F, 40F, -70F},
            {0.62F, -0.26F, -0.12F, -0.10F, 10F, 46F, -76F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    // 창·도끼창 — 화면 중앙으로 쭉 찔렀다가 당기는 찌르기(1·3타) · 2타 큰 휩쓸기
    private static final float[][] K_SPEAR = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.20F, -0.20F, 0.03F, 0.14F, 10F, 12F, 4F},
            {0.46F, -0.30F, 0.00F, -0.46F, -8F, 4F, 0F},
            {0.64F, -0.26F, 0.0F, -0.20F, 0F, 4F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_SPEAR_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.18F, 0.12F, 0.10F, 0.05F, -8F, -42F, 26F},
            {0.54F, -0.28F, -0.06F, -0.20F, 8F, 48F, -56F},
            {0.74F, -0.32F, -0.10F, -0.12F, 4F, 56F, -64F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_SPEAR_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.22F, -0.22F, 0.04F, 0.16F, 12F, 14F, 4F},
            {0.46F, -0.32F, 0.00F, -0.58F, -10F, 4F, 0F},
            {0.64F, -0.28F, 0.0F, -0.26F, 0F, 4F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    // 둔기·망치 — 높이 치켜들었다가 묵직하게 찍는 내리치기(1·3타) · 2타 큰 옆 쓸기
    private static final float[][] K_MACE = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.26F, 0.04F, 0.30F, 0.08F, -68F, -8F, 6F},
            {0.54F, 0.0F, -0.28F, -0.22F, 48F, -2F, -4F},
            {0.72F, 0.0F, -0.20F, -0.16F, 36F, 0F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_MACE_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.22F, 0.18F, 0.20F, 0.06F, -18F, -48F, 30F},
            {0.54F, -0.32F, -0.12F, -0.20F, 16F, 52F, -56F},
            {0.74F, -0.36F, -0.14F, -0.12F, 10F, 60F, -62F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_MACE_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.28F, 0.04F, 0.34F, 0.08F, -74F, -8F, 6F},
            {0.54F, 0.0F, -0.32F, -0.24F, 54F, -2F, -4F},
            {0.72F, 0.0F, -0.22F, -0.16F, 40F, 0F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    // 지팡이·마도서·부적 — 청록/보라 마법 궤적을 그리듯 부드럽게 휘두르고, 3타는 전방 방출
    private static final float[][] K_STAFF = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.18F, 0.10F, 0.06F, 0.04F, -8F, -26F, 20F},
            {0.52F, -0.16F, 0.04F, -0.14F, 8F, 28F, -40F},
            {0.72F, -0.20F, 0.02F, -0.08F, 4F, 34F, -46F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_STAFF_1 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.18F, -0.10F, 0.06F, 0.04F, -8F, 26F, -20F},
            {0.52F, 0.18F, 0.04F, -0.14F, 8F, -28F, 40F},
            {0.72F, 0.22F, 0.02F, -0.08F, 4F, -34F, 46F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };
    private static final float[][] K_STAFF_2 = {
            {0F, 0F, 0F, 0F, 0F, 0F, 0F},
            {0.24F, 0.0F, 0.12F, 0.10F, -26F, 0F, 8F},
            {0.52F, 0.0F, 0.02F, -0.28F, 12F, 0F, -8F},
            {0.72F, 0.0F, 0.0F, -0.12F, 0F, 0F, 0F},
            {1F, 0F, 0F, 0F, 0F, 0F, 0F}
    };

    private static float[][] keysFor(int wk, int stage) {
        int st = Math.max(0, Math.min(3, stage));
        switch (wk) {
            case RaksFx.WC_GREATSWORD:
                return st == 1 ? K_GREATSWORD_1 : (st >= 2 ? K_GREATSWORD_2 : K_GREATSWORD);
            case RaksFx.WC_DAGGER:
                return st == 1 ? K_DAGGER_1 : (st == 2 ? K_DAGGER_2 : (st == 3 ? K_DAGGER_3 : K_DAGGER));
            case RaksFx.WC_SPEAR:
                return st == 1 ? K_SPEAR_1 : (st >= 2 ? K_SPEAR_2 : K_SPEAR);
            case RaksFx.WC_MACE:
                return st == 1 ? K_MACE_1 : (st >= 2 ? K_MACE_2 : K_MACE);
            case RaksFx.WC_STAFF:
                return st == 1 ? K_STAFF_1 : (st >= 2 ? K_STAFF_2 : K_STAFF);
            default:
                return st == 1 ? K_SWORD_1 : (st >= 2 ? K_SWORD_2 : K_SWORD);
        }
    }

    /** 스타일 + 아이템 ID → 무기군(wk). 활은 -1(바닐라 유지). KubeJS RpgWeaponFx_Server 의 cmWeaponClass 와 동일. */
    public static int weaponClass(int style, String itemId) {
        if (style == CombatStyle.BOW) return -1;
        if (style == CombatStyle.GREATSWORD) return RaksFx.WC_GREATSWORD;
        if (style == CombatStyle.DUAL || style == CombatStyle.DAGGER) return RaksFx.WC_DAGGER;
        if (style == CombatStyle.HALBERD) {
            String p = itemId == null ? "" : itemId.toLowerCase();
            if (p.contains("mace") || p.contains("hammer")) return RaksFx.WC_MACE;
            return RaksFx.WC_SPEAR;
        }
        if (style == CombatStyle.STAFF || style == CombatStyle.TOME || style == CombatStyle.CHARM
                || style == CombatStyle.FAN || style == CombatStyle.BEADS || style == CombatStyle.BELL) {
            return RaksFx.WC_STAFF;
        }
        return RaksFx.WC_SWORD;   // 검방(4)·부적검(7) 등 한손검 계열
    }

    @SubscribeEvent
    public static void onRenderHand(RenderHandEvent event) {
        if (event == null) return;
        try {
            handle(event);
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                try { RaksMobs.LOGGER.error("[raks_mobs] 1인칭 스윙 렌더 오류", t); } catch (Throwable ignored) {}
            }
        }
    }

    private static void handle(RenderHandEvent event) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null || mc.gameRenderer == null) return;
        if (event.getHand() != InteractionHand.MAIN_HAND) return;     // 왼손(방패 등)은 바닐라 그대로
        LocalPlayer player = mc.player;
        if (!CombatRenderHelper.isRrpg(player)) return;                // 생활 월드 100% 바닐라
        ItemStack stack = event.getItemStack();
        if (stack == null || stack.isEmpty()) return;
        int style = CombatRenderHelper.styleOfPlayer(player);
        if (style == CombatStyle.NONE) return;
        int wk = weaponClass(style, CombatRenderHelper.itemIdOf(stack));
        if (wk < 0) return;                                            // 활 — 바닐라 조준 유지
        float sw = event.getSwingProgress();
        if (!player.swinging && sw <= 0.001F) return;                 // 스윙 중에만 바닐라 스윙을 대체

        // 콤보 단계 — 서버가 브로드캐스트한 CombatMotionClient 상태(최근 스윙)에서 읽는다
        int stage = 0;
        try {
            CombatMotionClient.Anim a = CombatMotionClient.animOf(player.getId());
            long now = System.nanoTime();
            if (a != null && a.seen && a.swingDurNs > 0L) {
                long dt = now - a.swingStartNs;
                if (dt >= 0L && dt < 800_000_000L) stage = a.swingStage;
            }
        } catch (Throwable ignored) {}

        boolean left = player.getMainArm() == HumanoidArm.LEFT;
        float sg = left ? -1F : 1F;
        PoseStack ps = event.getPoseStack();
        ps.pushPose();
        try {
            // 바닐라 1인칭 손 기준점 (ItemInHandRenderer.applyItemArmTransform 과 같은 값)
            ps.translate(sg * 0.56F, -0.52F + event.getEquipProgress() * -0.6F, -0.72F);
            applyPose(ps, keysFor(wk, stage), Math.max(0F, Math.min(1F, sw)), sg);
            ItemDisplayContext ctx = left ? ItemDisplayContext.FIRST_PERSON_LEFT_HAND : ItemDisplayContext.FIRST_PERSON_RIGHT_HAND;
            mc.gameRenderer.itemInHandRenderer.renderItem(player, stack, ctx, left, ps, event.getMultiBufferSource(), event.getPackedLight());
        } finally {
            ps.popPose();
        }
        event.setCanceled(true);
    }

    /** 키프레임 보간 — 구간별 smoothstep(가속→감속). 0 키 = 바닐라 파지 자세. */
    private static void applyPose(PoseStack ps, float[][] keys, float s, float sg) {
        if (keys == null || keys.length == 0) return;
        float[] a = keys[0];
        float[] b = keys[keys.length - 1];
        if (s <= keys[0][0]) {
            a = keys[0]; b = keys[0];
        } else if (s >= keys[keys.length - 1][0]) {
            a = keys[keys.length - 1]; b = a;
        } else {
            for (int i = 0; i < keys.length - 1; i++) {
                if (s >= keys[i][0] && s <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
            }
        }
        float span = b[0] - a[0];
        float u = span <= 1e-5F ? 0F : (s - a[0]) / span;
        u = Math.max(0F, Math.min(1F, u));
        float e = u * u * (3F - 2F * u);
        float x = a[1] + (b[1] - a[1]) * e;
        float y = a[2] + (b[2] - a[2]) * e;
        float z = a[3] + (b[3] - a[3]) * e;
        float rx = a[4] + (b[4] - a[4]) * e;
        float ry = a[5] + (b[5] - a[5]) * e;
        float rz = a[6] + (b[6] - a[6]) * e;
        if (x != 0F || y != 0F || z != 0F) ps.translate(x * sg, y, z);
        if (rx != 0F) ps.mulPose(Axis.XP.rotationDegrees(rx));
        if (ry != 0F) ps.mulPose(Axis.YP.rotationDegrees(ry * sg));
        if (rz != 0F) ps.mulPose(Axis.ZP.rotationDegrees(rz * sg));
    }

    /** QA/디버그용 — 무기군·단계의 키프레임 개수. */
    public static int keyframeCount(int wk, int stage) {
        float[][] k = keysFor(wk, stage);
        return k == null ? 0 : k.length;
    }
}
