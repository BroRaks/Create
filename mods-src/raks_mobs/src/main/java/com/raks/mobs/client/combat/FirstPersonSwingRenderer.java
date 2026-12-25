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
    private static final float[][] K_SWORD = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.160F, -0.183F, 0.506F, -0.028F, -85.000F, -10.000F, 10.000F},
            {0.460F, -0.680F, 0.154F, -0.174F, -75.000F, -50.000F, -40.000F},
            {0.700F, -1.210F, 0.193F, -0.168F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_SWORD_1 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.160F, -1.177F, 0.563F, -0.194F, -85.000F, 10.000F, -60.000F},
            {0.460F, -0.515F, 0.376F, -0.032F, -85.000F, 20.000F, 0.000F},
            {0.700F, -0.163F, 0.274F, -0.034F, -85.000F, 20.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_SWORD_2 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.180F, -0.287F, 0.215F, -0.032F, -85.000F, 40.000F, 0.000F},
            {0.480F, -0.532F, 0.285F, -0.064F, -75.000F, 30.000F, 0.000F},
            {0.720F, -1.148F, 0.799F, -0.188F, -85.000F, 30.000F, -60.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_GREATSWORD = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.220F, -0.106F, 0.550F, -0.058F, -85.000F, -10.000F, 10.000F},
            {0.540F, -0.390F, 0.427F, -0.078F, -85.000F, -10.000F, 10.000F},
            {0.780F, -1.308F, 0.160F, -0.198F, -85.000F, -20.000F, -50.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_GREATSWORD_1 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.240F, -0.570F, 0.738F, -0.124F, -55.000F, 25.000F, -15.000F},
            {0.560F, -0.532F, 0.285F, -0.094F, -75.000F, 30.000F, 0.000F},
            {0.800F, -0.651F, 0.170F, -0.056F, -80.000F, 70.000F, 0.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    private static final float[][] K_GREATSWORD_2 = {
            {0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F},
            {0.220F, -0.275F, 0.178F, -0.062F, -85.000F, 40.000F, 0.000F},
            {0.540F, -0.945F, 0.565F, -0.217F, -75.000F, 30.000F, -60.000F},
            {0.780F, -1.188F, 0.820F, -0.218F, -85.000F, 30.000F, -60.000F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F, 0.000F}
    };
    // ════════════════════════════════════════════════════════════════════════
    //  2026-12-25 역수 그립(rogue_dagger · crescent_twin_daggers) 1인칭 키프레임
    //   행: {t, x, y, z, rx, ry, rz} (바닐라 기준 자세 = 0 델타)
    //   · applyReverseGrip(기준 자세) 위에 곱해지는 델타 — t=0/1 은 0(역수 대기 자세).
    //   · 목표(view 공간: 그립 위치 g · 칼날 방향 v · 칼날면 법선 w)에서 역산한 값.
    //   · 왼손(쌍단검)은 같은 표를 sg=-1 로 그려 좌우 대칭 트윈 스윙.
    // ════════════════════════════════════════════════════════════════════════
    private static final float[][] K_DAGGER_0 = {   // ① 우상→좌하 대각 베기 (들어올림 → 중앙 가로지름 → 좌하 여운)
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.079F, 0.176F, 0.036F, 45.0F, -4.5F, -77.0F},
            {0.420F, 0.142F, 0.353F, 0.221F, 13.5F, 1.6F, -5.7F},
            {0.660F, 0.199F, 0.419F, 0.385F, -5.2F, -2.4F, 3.3F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DAGGER_1 = {   // ② 좌하→우상 올려 베기 (낮게 모았다가 오른쪽 위로 치켜올림)
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, 0.075F, 0.375F, 0.264F, 4.2F, 2.2F, -4.5F},
            {0.420F, 0.035F, 0.421F, 0.241F, 60.2F, -10.9F, -125.4F},
            {0.660F, 0.107F, 0.321F, 0.265F, 61.2F, -15.6F, -133.4F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DAGGER_2 = {   // ③ 전방 찌르기 (오른쪽 허리로 당겼다가 조준점으로 런지)
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.105F, 0.063F, 0.097F, -5.3F, 7.3F, -10.4F},
            {0.400F, 0.086F, 0.538F, 0.130F, 12.8F, 36.0F, -51.5F},
            {0.600F, 0.142F, 0.584F, 0.111F, 15.8F, 38.2F, -55.8F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DAGGER_3 = {   // ④ 강타 큰 대각 베기 (높이 치켜들었다가 좌하로 크게 내리침)
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.017F, 0.197F, 0.061F, 47.3F, -7.6F, -87.1F},
            {0.420F, 0.147F, 0.445F, 0.213F, 17.3F, 1.4F, -7.0F},
            {0.680F, 0.206F, 0.442F, 0.413F, -8.5F, -4.7F, 5.9F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_0 = {   // ① 점프 벌림 찍기 — 양칼 집게손 위로 벌렸다가 중앙 아래로 합쳐 찍기
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.049F, 0.251F, 0.130F, 46.0F, -2.9F, -81.9F},
            {0.420F, 0.154F, 0.306F, 0.264F, -6.4F, -4.3F, 5.9F},
            {0.640F, 0.161F, 0.331F, 0.338F, -17.7F, -1.5F, -0.1F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_1 = {   // ② 좌→우 가로 크로스 베기 — 양손 옆에서 중앙을 가로질러 교차
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.055F, 0.305F, 0.341F, 82.7F, 6.1F, -135.7F},
            {0.420F, 0.134F, 0.348F, 0.218F, 17.5F, 3.4F, -13.6F},
            {0.640F, 0.168F, 0.394F, 0.405F, -3.9F, 3.9F, -6.0F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_2 = {   // ③ 숙여 쌍단검 동시 찌르기 런지 — 양칼 조준점으로 동시 돌진
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.127F, 0.069F, 0.164F, -14.1F, 16.9F, -17.5F},
            {0.400F, 0.118F, 0.518F, 0.170F, 11.9F, 39.5F, -52.7F},
            {0.600F, 0.163F, 0.563F, 0.156F, 14.6F, 41.8F, -56.6F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
    };
    private static final float[][] K_DUAL_3 = {   // ④ 우사선 쓸어 베기 + 스핀 회수 — 위-안쪽에서 바깥 아래로 쓸어내림
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, 0.065F, 0.302F, 0.214F, 42.3F, 1.3F, -71.3F},
            {0.240F, 0.081F, 0.439F, 0.351F, 62.7F, -1.3F, -119.8F},
            {0.320F, 0.227F, 0.525F, 0.357F, 54.9F, -31.7F, -161.9F},
            {0.400F, 0.221F, 0.501F, 0.353F, 55.1F, -44.7F, -190.0F},
            {0.480F, 0.219F, 0.459F, 0.334F, 39.7F, -51.7F, -220.2F},
            {0.660F, 0.158F, 0.475F, 0.348F, 47.6F, -51.9F, -209.9F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, -360.0F}
    };
    private static final float[][] K_DUAL_4 = {   // ⑤ 양팔 T자 수평 펼침 바깥 베기 — 모았다가 좌우로 활짝 벌리며 베기
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.160F, -0.039F, 0.269F, 0.219F, 12.7F, 26.8F, -44.7F},
            {0.240F, 0.012F, 0.396F, 0.419F, 93.2F, 25.9F, -139.3F},
            {0.320F, 0.191F, 0.497F, 0.412F, 73.0F, -40.0F, -171.8F},
            {0.400F, 0.246F, 0.489F, 0.355F, 54.3F, -43.3F, -188.2F},
            {0.500F, 0.259F, 0.496F, 0.345F, 49.8F, -42.0F, -189.8F},
            {0.660F, 0.253F, 0.484F, 0.357F, 55.7F, -40.4F, -181.5F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, -360.0F}
    };
    private static final float[][] K_DUAL_5 = {   // ⑥ 연속 X자 교차 베기 — 상단 → 중앙 교차 → 다시 상단으로 연속 V
            {0.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F},
            {0.140F, -0.079F, 0.165F, 0.069F, 43.8F, 1.6F, -76.6F},
            {0.400F, 0.114F, 0.367F, 0.207F, 9.2F, 2.3F, -5.8F},
            {0.620F, 0.021F, 0.433F, 0.257F, 57.4F, -10.6F, -120.3F},
            {0.800F, 0.067F, 0.372F, 0.293F, 65.3F, -15.3F, -137.4F},
            {1.000F, 0.000F, 0.000F, 0.000F, 0.0F, 0.0F, 0.0F}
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

    /** 쌍도 6콤보 키프레임 (stage 0..5). */
    private static float[][] dualKeys(int stage) {
        switch (Math.floorMod(stage, 6)) {
            case 1: return K_DUAL_1;
            case 2: return K_DUAL_2;
            case 3: return K_DUAL_3;
            case 4: return K_DUAL_4;
            case 5: return K_DUAL_5;
            default: return K_DUAL_0;
        }
    }

    private static float[][] keysFor(int style, int wk, int stage) {
        if (style == CombatStyle.DUAL) return dualKeys(stage);
        int st = Math.max(0, Math.min(3, stage));
        switch (wk) {
            case RaksFx.WC_GREATSWORD:
                return st == 1 ? K_GREATSWORD_1 : (st >= 2 ? K_GREATSWORD_2 : K_GREATSWORD);
            case RaksFx.WC_DAGGER:
                return st == 1 ? K_DAGGER_1 : (st == 2 ? K_DAGGER_2 : (st == 3 ? K_DAGGER_3 : K_DAGGER_0));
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
        boolean rev = CombatRenderHelper.isReverseGripItem(CombatRenderHelper.itemIdOf(stack));
        float sw = event.getSwingProgress();
        if (!player.swinging && sw <= 0.001F && !dualMirror && !rev) return;  // 스윙 중에만 바닐라 스윙을 대체(쌍단검 보조손·역수 그립은 대기 중에도)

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

        boolean mainArmIsLeft = player.getMainArm() == HumanoidArm.LEFT;
        boolean left = offHandEvent ? !mainArmIsLeft : mainArmIsLeft;   // 이 이벤트가 그리는 실제 팔(왼팔 여부)
        float sg = left ? -1F : 1F;
        float s = Math.max(0F, Math.min(1F, sw));
        if (style == CombatStyle.DUAL) {
            // 양손 트윈 스윙: 왼손은 살짝 늦게 따라오는 위상차(0.05)로 교차 리듬을 만든다
            s = offHandEvent ? Math.max(0F, Math.min(1F, sw - 0.05F)) : s;
        }
        PoseStack ps = event.getPoseStack();
        ps.pushPose();
        try {
            // 바닐라 1인칭 손 기준점 (ItemInHandRenderer.applyItemArmTransform 과 같은 값)
            ps.translate(sg * 0.56F, -0.52F + event.getEquipProgress() * -0.6F, -0.72F);
            if (rev) applyReverseGrip(ps, sg);
            applyPose(ps, keysFor(style, wk, stage), s, sg);
            ItemDisplayContext ctx = left ? ItemDisplayContext.FIRST_PERSON_LEFT_HAND : ItemDisplayContext.FIRST_PERSON_RIGHT_HAND;
            // 실시간 「검선」 궤적 샘플 — 스윙 중에만. 1인칭은 「화면(view) 좌표」 그대로 쌓아
            //  카메라가 돌아도 리본이 화면 속 칼날에 그대로 붙어 있게 한다(월드 좌표 → 시선 이동 시 허공에 분리되던 문제 수정).
            boolean swingingNow = player.swinging || sw > 0.001F;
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
        float[][] k = keysFor(0, wk, stage);
        return k == null ? 0 : k.length;
    }

    /** QA/디버그용 — 스타일·무기군·단계의 키프레임 개수 (쌍도 6콤보 포함). */
    public static int keyframeCount(int style, int wk, int stage) {
        float[][] k = keysFor(style, wk, stage);
        return k == null ? 0 : k.length;
    }
}
