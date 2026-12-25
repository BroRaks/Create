package com.raks.mobs.client.combat;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.raks.mobs.RaksMobs;
import com.raks.mobs.client.fx.RaksFx;
import com.raks.mobs.client.fx.WeaponTrail;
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
    //   2026-12-24 개편: 칼이 화면 우하단 밖으로 사라지지 않고 조준점(화면 중앙)을 크게
    //   가로지르도록, 무기 촬영점(모델 중심)이 NDC 오른쪽/왼쪽 → 중앙 → 반대쪽을 스윕하는
    //   역산 키프레임으로 교체했다. 모든 활성 구간(rx≈-85°)에서 칼날(+y)이 정면(-z)을 향해
    //   상대방을 찌르듯 향한다(정면 성분 0.76~0.91, 중앙 타격 순간 0.82~0.91).
    //   행 순서: 0 = 바닐라 파지(화면 우하단), 1 = 들어올림, 2 = 중앙 타격, 3 = 여운, 4 = 복귀.
    // ════════════════════════════════════════════════════════════════
    private static final float[][] K_SWORD = { // 한손검 3타 ① 오른쪽 → 왼쪽 가로 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.306F, 0.031F, 0.010F, -64.6F, -50.8F, -76.3F},
            {0.270F, -0.176F, 0.074F, 0.196F, 26.6F, -73.3F, 57.6F},
            {0.400F, -0.191F, 0.457F, 0.245F, 76.6F, -13.4F, 130.1F},
            {0.520F, -0.302F, 0.492F, 0.261F, 76.5F, -4.1F, 129.4F},
            {0.640F, -0.417F, 0.525F, 0.273F, 75.9F, 4.8F, 128.2F},
            {0.820F, -0.048F, 0.084F, 0.146F, -2.6F, -32.1F, 40.8F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_SWORD_1 = { // 한손검 3타 ② 왼쪽 → 오른쪽 가로 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.486F, 0.166F, 0.007F, 67.8F, -44.1F, 67.0F},
            {0.270F, -0.612F, 0.077F, 0.200F, -51.0F, -66.1F, -22.6F},
            {0.400F, -0.732F, 0.335F, 0.255F, -77.3F, 4.3F, -45.6F},
            {0.520F, -0.599F, 0.356F, 0.270F, -76.6F, 9.8F, -50.0F},
            {0.640F, -0.463F, 0.377F, 0.283F, -75.8F, 14.8F, -54.7F},
            {0.820F, -0.214F, 0.070F, 0.135F, -34.2F, -18.0F, -30.8F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_SWORD_2 = { // 한손검 3타 ③ 위 → 아래 내려치기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.250F, 0.216F, 0.195F, -36.4F, -71.4F, -8.0F},
            {0.280F, -0.303F, 0.286F, 0.365F, -74.8F, -69.3F, 1.9F},
            {0.420F, -0.463F, 0.465F, 0.320F, -109.5F, -249.1F, 0.3F},
            {0.530F, -0.482F, 0.478F, 0.304F, -119.1F, -250.2F, -1.1F},
            {0.640F, -0.500F, 0.484F, 0.278F, -128.9F, -251.0F, -2.3F},
            {0.820F, -0.186F, 0.044F, 0.297F, -54.4F, -366.9F, -0.7F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, -360.0F, 0.0F}
    };
    private static final float[][] K_GREATSWORD = { // 양손검 2타 ① 왼쪽 대각 상단 → 오른쪽 하단

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.369F, 0.253F, -0.227F, 9.9F, 27.8F, 46.6F},
            {0.310F, -0.421F, 0.026F, 0.286F, -36.2F, 5.9F, 23.1F},
            {0.460F, -0.722F, 0.315F, 0.520F, 23.0F, 71.5F, -100.9F},
            {0.570F, -0.746F, 0.386F, 0.479F, 40.9F, 45.4F, -122.1F},
            {0.680F, -0.732F, 0.431F, 0.393F, 33.2F, 26.8F, -118.4F},
            {0.820F, -0.401F, 0.019F, 0.235F, -14.4F, 19.8F, -30.2F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_GREATSWORD_1 = { // 양손검 2타 ② 오른쪽 대각 상단 → 왼쪽 하단 (X자)

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.455F, 0.222F, -0.191F, 27.7F, -2.7F, -30.3F},
            {0.310F, -0.506F, 0.025F, 0.312F, -26.8F, 28.5F, -13.8F},
            {0.460F, -0.275F, 0.331F, 0.520F, -55.5F, -59.0F, 43.7F},
            {0.570F, -0.244F, 0.402F, 0.484F, -8.1F, -58.4F, 98.7F},
            {0.680F, -0.244F, 0.447F, 0.405F, -0.8F, -43.1F, 115.0F},
            {0.820F, 0.015F, -0.015F, 0.283F, -29.2F, -5.4F, 30.2F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_SKILL = { // 스킬 「가로 베기」 (한손검·검방) — 수평 가로 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.263F, 0.137F, -0.020F, -70.6F, -38.8F, -93.4F},
            {0.290F, -0.187F, 0.070F, 0.158F, 12.0F, -74.1F, 35.7F},
            {0.420F, -0.247F, 0.461F, 0.217F, 76.4F, -12.3F, 128.7F},
            {0.540F, -0.369F, 0.497F, 0.258F, 76.4F, -5.0F, 128.7F},
            {0.660F, -0.494F, 0.532F, 0.297F, 76.1F, 2.2F, 128.2F},
            {0.820F, -0.083F, 0.088F, 0.153F, -3.1F, -31.8F, 39.7F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_SKILL_2H = { // 스킬 「가로 베기」 (양손검) — 수평 가로 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.180F, -0.500F, 0.234F, -0.166F, 25.9F, -9.0F, -44.0F},
            {0.320F, -0.285F, -0.062F, 0.203F, -21.2F, 15.5F, 9.9F},
            {0.460F, -0.047F, 0.401F, 0.315F, -23.5F, -33.0F, 80.0F},
            {0.570F, -0.140F, 0.456F, 0.326F, -17.9F, -32.5F, 90.1F},
            {0.680F, -0.242F, 0.510F, 0.332F, -13.4F, -30.6F, 99.4F},
            {0.820F, 0.015F, 0.030F, 0.201F, -20.4F, -1.7F, 34.2F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DAGGER_0 = { // 역수 단검 2타 ① 왼쪽 대각 상단 → 대각 아래로 내려꽂기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, 0.661F, 0.447F, 0.810F, -11.7F, -50.4F, 53.5F},
            {0.420F, 0.207F, 0.279F, 0.228F, -12.1F, -18.3F, 22.3F},
            {0.640F, 0.101F, 0.237F, 0.156F, -3.9F, -13.6F, 22.9F},
            {0.820F, 0.035F, 0.083F, 0.059F, -2.8F, -1.7F, 8.5F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DAGGER_1 = { // 역수 단검 2타 ② 오른쪽 대각 상단 → 대각 아래로 내려꽂기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, 0.346F, -0.124F, 0.178F, -10.0F, -18.6F, 24.7F},
            {0.420F, 0.375F, 0.549F, 0.549F, -10.5F, -55.1F, 57.5F},
            {0.640F, 0.380F, 0.674F, 0.692F, 2.0F, -56.9F, 76.1F},
            {0.820F, 0.143F, 0.191F, 0.279F, -20.6F, -7.9F, 16.2F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_0 = { // 역수 쌍도 2타 ① 깊게 상체 비틀어 사선 가로 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.058F, 0.075F, 0.075F, 42.2F, 1.7F, -71.4F},
            {0.400F, 0.097F, 0.366F, 0.255F, 5.6F, 4.0F, -8.2F},
            {0.620F, 0.182F, 0.419F, 0.353F, 4.1F, -1.0F, 2.3F},
            {0.820F, 0.069F, 0.159F, 0.134F, 1.6F, -0.3F, 0.9F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_1 = { // 역수 쌍도 2타 ② 낮은 자세로 숙여 양팔 뒤로 확 젖히는 반대 대각 베기

            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, 0.145F, 0.459F, 0.453F, 35.8F, 11.4F, -63.7F},
            {0.400F, 0.166F, 0.438F, 0.497F, 99.3F, -83.8F, -184.2F},
            {0.620F, -0.037F, 0.315F, 0.433F, 84.9F, -55.1F, -179.5F},
            {0.820F, -0.033F, 0.015F, 0.204F, -34.3F, -3.7F, -356.2F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, -360.0F}
    };

    private static final float[][] K_SPEAR = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.180F, -0.263F, 0.327F, -0.028F, -85.000F, -10.000F, 10.000F},
            {0.460F, -0.515F, 0.385F, -0.402F, -85.000F, 20.000F, 0.000F},
            {0.700F, -0.651F, 0.461F, -0.364F, -85.000F, 20.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_SPEAR_1 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.200F, -0.106F, 0.536F, -0.058F, -85.000F, -10.000F, 10.000F},
            {0.500F, -0.390F, 0.427F, -0.078F, -85.000F, -10.000F, 10.000F},
            {0.740F, -1.253F, 0.188F, -0.198F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_SPEAR_2 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.180F, -0.298F, 0.293F, -0.028F, -85.000F, -10.000F, 10.000F},
            {0.460F, -0.515F, 0.385F, -0.502F, -85.000F, 20.000F, 0.000F},
            {0.700F, -0.651F, 0.461F, -0.464F, -85.000F, 20.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_MACE = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.220F, -0.170F, 0.655F, -0.038F, -85.000F, -10.000F, 10.000F},
            {0.520F, -0.680F, 0.154F, -0.184F, -75.000F, -50.000F, -40.000F},
            {0.760F, -1.171F, 0.138F, -0.178F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_MACE_1 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.200F, -0.079F, 0.550F, -0.058F, -85.000F, -10.000F, 10.000F},
            {0.520F, -0.390F, 0.427F, -0.078F, -85.000F, -10.000F, 10.000F},
            {0.760F, -1.253F, 0.188F, -0.198F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_MACE_2 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.240F, -0.607F, 0.752F, -0.124F, -55.000F, 25.000F, -15.000F},
            {0.540F, -0.532F, 0.285F, -0.094F, -75.000F, 30.000F, 0.000F},
            {0.780F, -0.651F, 0.156F, -0.056F, -80.000F, 70.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_STAFF = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.200F, -0.059F, 0.552F, -0.078F, -85.000F, -10.000F, 10.000F},
            {0.500F, -0.680F, 0.154F, -0.204F, -75.000F, -50.000F, -40.000F},
            {0.740F, -1.264F, 0.184F, -0.218F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_STAFF_1 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.200F, -1.221F, 0.643F, -0.194F, -85.000F, 10.000F, -60.000F},
            {0.500F, -0.515F, 0.376F, -0.062F, -85.000F, 20.000F, 0.000F},
            {0.740F, -0.189F, 0.248F, -0.034F, -85.000F, 20.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_STAFF_2 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.200F, -0.324F, 0.362F, 0.002F, -85.000F, -10.000F, 10.000F},
            {0.480F, -0.515F, 0.385F, -0.282F, -85.000F, 20.000F, 0.000F},
            {0.720F, -0.651F, 0.461F, -0.364F, -85.000F, 20.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };

    /**
     * 2026-12-25 형락님 — 4종 무기 평타 콤보 키프레임 선택.
     *   · 한손검(검방 포함) 3타: K_SWORD(오→왼 가로) · K_SWORD_1(왼→오 가로) · K_SWORD_2(위→아래)
     *   · 양손검 2타: K_GREATSWORD(좌상→우하) · K_GREATSWORD_1(우상→좌하) — 3타 없음
     *   · 단검(역수) 2타: K_DAGGER_0 · K_DAGGER_1 — 3타 없음
     *   · 쌍도(역수) 2타: K_DUAL_0 · K_DUAL_1 — 3타 없음
     *   · 창·둔기·지팡이: 기존 3타 표 유지
     */
    private static float[][] keysFor(int style, int wk, int stage, String itemId) {
        int st = Math.max(0, stage);
        if (style == CombatStyle.DUAL) return (st % 2 == 1) ? K_DUAL_1 : K_DUAL_0;
        if (style == CombatStyle.DAGGER) return (st % 2 == 1) ? K_DAGGER_1 : K_DAGGER_0;
        if (style == CombatStyle.GREATSWORD) {
            if (CombatStyle.isTwoHandedSword(itemId)) return (st % 2 == 1) ? K_GREATSWORD_1 : K_GREATSWORD;
            int k3 = Math.floorMod(st, 3);
            return k3 == 1 ? K_SWORD_1 : (k3 == 2 ? K_SWORD_2 : K_SWORD);
        }
        if (style == CombatStyle.SHIELD) {
            int k3 = Math.floorMod(st, 3);
            return k3 == 1 ? K_SWORD_1 : (k3 == 2 ? K_SWORD_2 : K_SWORD);
        }
        switch (wk) {
            case RaksFx.WC_GREATSWORD:
                return (st % 2 == 1) ? K_GREATSWORD_1 : K_GREATSWORD;
            case RaksFx.WC_DAGGER:
                return (st % 2 == 1) ? K_DAGGER_1 : K_DAGGER_0;
            case RaksFx.WC_SPEAR:
                return st == 1 ? K_SPEAR_1 : (st >= 2 ? K_SPEAR_2 : K_SPEAR);
            case RaksFx.WC_MACE:
                return st == 1 ? K_MACE_1 : (st >= 2 ? K_MACE_2 : K_MACE);
            case RaksFx.WC_STAFF:
                return st == 1 ? K_STAFF_1 : (st >= 2 ? K_STAFF_2 : K_STAFF);
            default:
                int k3 = Math.floorMod(st, 3);
                return k3 == 1 ? K_SWORD_1 : (k3 == 2 ? K_SWORD_2 : K_SWORD);
        }
    }

    /** 스킬 전용 스윙 키프레임 — kind 0 = 수평 가로 베기(전사 whirl_slash 계열). 양손검은 무게감용 표. */
    public static float[][] skillKeys(int style, int wk, String itemId) {
        if (style == CombatStyle.GREATSWORD && CombatStyle.isTwoHandedSword(itemId)) return K_SKILL_2H;
        return K_SKILL;
    }

    /** 스타일 + 아이템 ID → 무기군(wk). 활은 -1(바닐라 유지). KubeJS RpgWeaponFx_Server 의 cmWeaponClass 와 동일. */
    public static int weaponClass(int style, String itemId) {
        if (style == CombatStyle.BOW) return -1;
        if (style == CombatStyle.GREATSWORD) {
            // 2026-12-25 — 양손검(warrior_sword)만 대검(WC_GREATSWORD) · 한손검은 WC_SWORD (트레일 색·모션 표)
            return CombatStyle.isTwoHandedSword(itemId) ? RaksFx.WC_GREATSWORD : RaksFx.WC_SWORD;
        }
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
        LocalPlayer player = mc.player;
        if (!CombatRenderHelper.isRrpg(player)) return;                // 생활 월드 100% 바닐라
        boolean offHandEvent = event.getHand() == InteractionHand.OFF_HAND;
        ItemStack stack = event.getItemStack();
        int style = CombatRenderHelper.styleOfPlayer(player);
        if (style == CombatStyle.NONE) return;
        // 2026-12-25: 쌍단검(crescent_twin_daggers)·쌍도(DUAL)는 양손에 들고 있는다 —
        //   오프핸드가 비어 있어도 반대손에 같은 단검을 대칭으로 그린다(보조손에 실제 아이템이 있으면 덮지 않는다).
        boolean dualMirror = false;
        if (stack == null || stack.isEmpty()) {
            if (offHandEvent && style == CombatStyle.DUAL && CombatRenderHelper.isCrescentTwin(player.getMainHandItem())) {
                stack = player.getMainHandItem();
                dualMirror = true;
            } else {
                return;
            }
        }
        // 2026-12-25: 쌍도(DUAL)는 양손 스윙 — 왼손(OFF_HAND) 이벤트도 우리 키프레임으로 그린다.
        //   다른 무기는 기존대로 왼손(방패 등) 바닐라 유지.
        if (offHandEvent && style != CombatStyle.DUAL) return;
        int wk = weaponClass(style, CombatRenderHelper.itemIdOf(stack));
        if (wk < 0) return;                                            // 활 — 바닐라 조준 유지
        // 2026-12-25 형락님 — 도적 단검(rogue_dagger) · 쌍단검(crescent_twin_daggers)은 역수 그립(칼날 후방).
        //   대기 중에도 우리 경로로 그려 기본 역수 회전을 적용한다.
        String heldId = CombatRenderHelper.itemIdOf(stack);
        boolean rev = CombatRenderHelper.isReverseGripItem(heldId);
        float sw = event.getSwingProgress();
        // 콤보 단계 + 스킬 모션 — 서버가 브로드캐스트한 CombatMotionClient 상태에서 읽는다
        int stage = 0;
        int skillKind = -1;
        float skillS = 0F;
        try {
            CombatMotionClient.Anim a = CombatMotionClient.animOf(player.getId());
            long now = System.nanoTime();
            if (a != null && a.seen) {
                if (a.skillDurNs > 0L) {
                    long dt = now - a.skillStartNs;
                    if (dt >= 0L && dt < a.skillDurNs) {
                        skillKind = a.skillKind;
                        skillS = (float) Math.max(0.0, Math.min(1.0, (double) dt / (double) a.skillDurNs));
                    }
                }
                if (a.swingDurNs > 0L) {
                    long dt = now - a.swingStartNs;
                    if (dt >= 0L && dt < 800_000_000L) stage = a.swingStage;
                }
            }
        } catch (Throwable ignored) {}
        boolean skillActive = skillKind >= 0;
        if (!skillActive && !player.swinging && sw <= 0.001F && !dualMirror && !rev) return;  // 스윙 중에만 바닐라 스윙을 대체(쌍단검 보조손·역수 그립은 대기 중에도)

        boolean mainArmIsLeft = player.getMainArm() == HumanoidArm.LEFT;
        boolean left = offHandEvent ? !mainArmIsLeft : mainArmIsLeft;   // 이 이벤트가 그리는 실제 팔(왼팔 여부)
        float sg = left ? -1F : 1F;
        float s = Math.max(0F, Math.min(1F, sw));
        float[][] keys;
        if (skillActive) {
            // 스킬 「가로 베기」 — 서버 스킬 모션 시간(예: 460ms)을 그대로 진행도로 쓴다(바닐라 swingTime 과 무관).
            s = offHandEvent ? Math.max(0F, Math.min(1F, skillS - 0.05F)) : skillS;
            keys = skillKeys(style, wk, heldId);
        } else {
            if (style == CombatStyle.DUAL) {
                // 양손 트윈 스윙: 왼손은 살짝 늦게 따라오는 위상차(0.05)로 교차 리듬을 만든다
                s = offHandEvent ? Math.max(0F, Math.min(1F, sw - 0.05F)) : s;
            }
            keys = keysFor(style, wk, stage, heldId);
        }
        PoseStack ps = event.getPoseStack();
        ps.pushPose();
        try {
            // 바닐라 1인칭 손 기준점 (ItemInHandRenderer.applyItemArmTransform 과 같은 값)
            ps.translate(sg * 0.56F, -0.52F + event.getEquipProgress() * -0.6F, -0.72F);
            if (rev) applyReverseGrip(ps, sg);
            applyPose(ps, keys, s, sg);
            ItemDisplayContext ctx = left ? ItemDisplayContext.FIRST_PERSON_LEFT_HAND : ItemDisplayContext.FIRST_PERSON_RIGHT_HAND;
            // 실시간 「검선」 궤적 샘플 — 스윙 중에만. 1인칭은 「화면(view) 좌표」 그대로 쌓아
            //  카메라가 돌아도 리본이 화면 속 칼날에 그대로 붙어 있게 한다(월드 좌표 → 시선 이동 시 허공에 분리되던 문제 수정).
            boolean swingingNow = skillActive || player.swinging || sw > 0.001F;
            if (swingingNow) {
                try { WeaponTrail.sampleFromPose(mc, ps, stack, ctx, left, wk, player.getId() * 2 + (left ? 1 : 0), true); } catch (Throwable ignored) {}
            }
            mc.gameRenderer.itemInHandRenderer.renderItem(player, stack, ctx, left, ps, event.getMultiBufferSource(), event.getPackedLight());
        } finally {
            ps.popPose();
        }
        event.setCanceled(true);
    }

    /**
     * 2026-12-25 형락님 — 도적 단검(rogue_dagger) · 쌍단검(crescent_twin_daggers) 1인칭 역수 그립 (전면 재설계).
     *
     *  · 기존(버그): 아이템 중심(0.061, 0.433, 0.057)을 축으로 Z 180° + X −38° 를 걸어
     *    손이 아니라 아이템 중앙이 피벗이 됐고, 칼이 화면 우측 상단 모서리로 날아가 거꾸로 매달렸다.
     *  · 수정: 「그립(손잡이 가운데)」을 피벗으로 잡는다.
     *      ① 그립을 원하는 1인칭 대기 위치 p=(0.56, −0.16, −0.60) 로 옮기고   (anchor 기준 상대값 p−anchor = (0, 0.36, 0.12))
     *      ② 그립을 중심으로 회전 R = Rx(−14.054°)·Ry(−45.201°)·Rz(118.437°)
     *         → 바닐라 세로(위) 칼날을 「좌하·앞 대각선」으로 눕혀, 우하단 손에서 화면 중앙 쪽으로
     *           비스듬히 누인 역수 그립(칼끝이 안쪽 아래)으로 만든다.
     *      ③ 그립 원점을 바닐라 그립 위치(0.0392, 0.2809, 0.060) 로 되돌린다.
     *  · 왼손(쌍단검)은 sg=−1 미러(X·R·X: Ry·Rz 부호 반전 + p.x·grip.x 반전) → 완벽한 좌우 대칭.
     *  · 모델(단검·쌍단검)의 1인칭 display(그립 위치·스케일)는 그대로 — 회전·이동만 역수로 바꾼다.
     */
    private static final float REV_PX = 0.000F;      // p−anchor (x)  = 0.56 − 0.56
    private static final float REV_PY = 0.360F;      // p−anchor (y)  = −0.16 − (−0.52)
    private static final float REV_PZ = 0.120F;      // p−anchor (z)  = −0.60 − (−0.72)
    private static final float REV_GX = 0.0392F;     // 바닐라 그립 위치(view, anchor 상대)
    private static final float REV_GY = 0.2809F;
    private static final float REV_GZ = 0.0600F;
    private static final float REV_RX = -14.054F;
    private static final float REV_RY = -45.201F;
    private static final float REV_RZ = 118.437F;

    private static void applyReverseGrip(PoseStack ps, float sg) {
        ps.translate(sg * REV_PX, REV_PY, REV_PZ);
        ps.mulPose(Axis.XP.rotationDegrees(REV_RX));
        ps.mulPose(Axis.YP.rotationDegrees(REV_RY * sg));
        ps.mulPose(Axis.ZP.rotationDegrees(REV_RZ * sg));
        ps.translate(-sg * REV_GX, -REV_GY, -REV_GZ);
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
        float[][] k = keysFor(0, wk, stage, "");
        return k == null ? 0 : k.length;
    }

    /** QA/디버그용 — 스타일·무기군·단계의 키프레임 개수. */
    public static int keyframeCount(int style, int wk, int stage) {
        float[][] k = keysFor(style, wk, stage, "");
        return k == null ? 0 : k.length;
    }

    /** QA/디버그용 — 스타일·무기군·단계·아이템의 키프레임 개수. */
    public static int keyframeCount(int style, int wk, int stage, String itemId) {
        float[][] k = keysFor(style, wk, stage, itemId);
        return k == null ? 0 : k.length;
    }
}
