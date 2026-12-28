package com.raks.mobs.client.fish;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.fish.RaksFishingRodItem;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Camera;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.FishingRodItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.Vec3;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * 🎣 1인칭 커스텀 낚싯대(kubejs:rod_*)의 "실제 모델 팁" 월드 좌표 계산 (2026-12-28).
 *
 *   바닐라 FishingHookRenderer.getPlayerHandPos 는 근평면 위 고정점(0.525·side, -0.1)을 써서 낚싯줄이
 *   모델 팁과 어긋난다. 또한 바닐라 코드는 `stack.is(Items.FISHING_ROD)` 로 손을 고르는데 우리 커스텀
 *   낚싯대는 별도 아이템 인스턴스라 반대손으로 잡히는 문제도 있었다.
 *
 *   여기서는 1인칭 손 아이템 렌더와 똑같은 변환을 그대로 계산한다 (1.21.1 공식 jar 바이트코드와 동일):
 *     view = armOffset(side·0.56, -0.52, -0.72) + ( ItemTransform(firstperson_*) )
 *     ItemTransform.apply: translate(translation/16 · (leftHand ? x*-1)) → rotateXYZ(rotX, rotY(좌손 반전), rotZ(좌손 반전)) → scale
 *     model point(px) → (px/16 − 0.5)
 *   world = camera.getPosition() + camera.rotation() · view   (camera.rotation() 는 view→world — Camera.rotation() 확인)
 *
 *   팁 좌표는 정리된 rod_<key>.json / rod_<key>_cast.json 20개(10종 × 기본/캐스팅) 모델의 최상단 팁 꼭짓점(16px 단위)이다.
 *   display.firstperson 값은 10종 모두 동일: rot [0, 90, 25] · trans [0, 1.6, 0.8] · scale 0.68.
 */
public final class FishingRodTipPos {
    private FishingRodTipPos() {}

    /**
     * 정리된 모델(2026-12-28) 기준 팁 꼭짓점 (px). [base idx][cast ? 1 : 0][x,y,z]
     *   · 기본(대기) = 모델 최상단 꼭짓점.
     *   · 캐스팅(_cast) = 2026-12-29 휨 방향 교정(모델 전방 = 앞으로 휘는 자세) 뒤 **팁 방향 최전방 꼭짓점**
     *     (줄 요소 제외 · 샤프트 마지막 세그먼트 방향 −112.5° 로의 투영 최대). 휘어 누운 자세에서는 최상단이 휨 중간이 되므로.
     */
    private static final float[][][] TIP_PX = {
            // wood
            { { 16.240f, 15.541f, 8.480f }, { 18.298f, 13.471f, 7.650f } },
            // bamboo
            { { 15.054f, 16.910f, 8.080f }, { 18.298f, 13.471f, 7.650f } },
            // bronze
            { { 16.567f, 16.982f, 8.280f }, { 19.685f, 12.745f, 7.720f } },
            // deepsea
            { { 16.242f, 15.559f, 8.470f }, { 18.021f, 12.752f, 7.580f } },
            // dragon
            { { 16.974f, 17.137f, 8.200f }, { 19.192f, 12.230f, 7.300f } },
            // astral (Lv.6 성운 — 2026-12-28 신규)
            { { 16.438f, 17.363f, 7.900f }, { 20.002f, 12.362f, 7.900f } },
            // crimson (Lv.7 진홍 용린)
            { { 16.212f, 17.078f, 7.740f }, { 19.564f, 12.219f, 7.740f } },
            // glacial (Lv.8 만년설)
            { { 15.253f, 16.578f, 7.450f }, { 19.047f, 12.348f, 7.450f } },
            // eclipse (Lv.9 일식)
            { { 16.518f, 17.769f, 7.790f }, { 20.178f, 11.936f, 7.790f } },
            // celestial (Lv.10 천상의 신성)
            { { 16.241f, 17.140f, 7.810f }, { 19.337f, 12.230f, 7.810f } }
    };
    private static final String[] BASES = {
            "rod_wood", "rod_bamboo", "rod_bronze", "rod_deepsea", "rod_dragon",
            "rod_astral", "rod_crimson", "rod_glacial", "rod_eclipse", "rod_celestial"
    };

    // display.firstperson_righthand (10종 공통)
    private static final float ROT_X = 0.0F, ROT_Y = 90.0F, ROT_Z = 25.0F;
    private static final float TRANS_X = 0.0F, TRANS_Y = 1.6F, TRANS_Z = 0.8F, SCALE = 0.68F;
    // display.firstperson_lefthand (JSON 값 · apply(true) 가 y·z 회전과 x 이동을 반전한다)
    private static final float LEFT_ROT_Y = -90.0F, LEFT_ROT_Z = -25.0F;

    // 1인칭 손 기준 위치 (ItemInHandRenderer.applyItemArmTransform: equipProgress=0 일 때)
    private static final float ARM_X = 0.56F, ARM_Y = -0.52F, ARM_Z = -0.72F;

    /** 내 클라이언트의 장착 파츠(낚싯대 커스텀 탭 상태에서 KubeJS 가 갱신) — FishingHookKitRenderer 가 쓴다. */
    public static volatile String localBobber = "bobber_basic";
    public static volatile String localHook = "hook_iron";
    public static volatile String localLine = "line_nylon";

    public static void setLocalParts(String bobber, String hook, String line) {
        if (bobber != null && bobber.startsWith("bobber_")) localBobber = bobber;
        if (hook != null && hook.startsWith("hook_")) localHook = hook;
        if (line != null && line.startsWith("line_")) localLine = line;
    }

    /** 낚싯대 base 인덱스(0~9), 아니면 -1. */
    private static int baseIndex(String path) {
        for (int i = 0; i < BASES.length; i++) if (BASES[i].equals(path)) return i;
        return -1;
    }

    private static String pathOf(ItemStack st) {
        if (st == null || st.isEmpty()) return "";
        try {
            ResourceLocation rl = BuiltInRegistries.ITEM.getKey(st.getItem());
            return rl == null ? "" : rl.getPath();
        } catch (Throwable ignored) {
            return "";
        }
    }

    /**
     * 훅을 던진 소유자가 1인칭 로컬 플레이어이고 커스텀 낚싯대를 들고 있으면 실제 모델 팁의 월드 좌표를 돌려준다.
     * 그 밖에는 null (바닐라 계산 사용).
     */
    public static Vec3 firstPersonTipOrNull(Player owner, float partialTicks) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || owner == null || mc.player == null || owner != mc.player) return null;
        try {
            if (mc.options == null || mc.options.getCameraType() == null || !mc.options.getCameraType().isFirstPerson()) return null;
        } catch (Throwable ignored) {
            return null;
        }
        ItemStack main = owner.getMainHandItem();
        ItemStack off = owner.getOffhandItem();
        boolean isMainArm = owner.getMainArm() == HumanoidArm.RIGHT;
        int idx;
        boolean rightArm;
        if (main.getItem() instanceof FishingRodItem) {
            idx = baseIndex(pathOf(main));
            if (idx < 0) return null;
            rightArm = isMainArm;
        } else if (off.getItem() instanceof FishingRodItem) {
            idx = baseIndex(pathOf(off));
            if (idx < 0) return null;
            rightArm = !isMainArm;
        } else {
            return null;
        }
        boolean cast = owner.fishing != null;
        float[] tip = TIP_PX[idx][cast ? 1 : 0];
        return computeWorld(owner, partialTicks, tip, rightArm);
    }

    /** 같은 계산을 밖에서(다른 코드/테스트) 쓸 수 있게 노출. */
    public static Vec3 computeWorld(Player player, float partialTicks, float[] tipPx, boolean rightArm) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.gameRenderer == null) return null;
        Camera cam;
        try { cam = mc.gameRenderer.getMainCamera(); } catch (Throwable t) { return null; }
        if (cam == null) return null;

        float[] view = firstPersonViewTip(tipPx, rightArm);
        Vector3f p = new Vector3f(view[0], view[1], view[2]);
        // view → world (camera.rotation() = view→world; Camera.rotation 은 rotationYXZ(π−yRot, −xRot, 0) 로 확인)
        try { p.rotate(cam.rotation()); } catch (Throwable t) { return null; }
        Vec3 cp = cam.getPosition();
        if (cp == null) return null;
        return new Vec3(cp.x + p.x, cp.y + p.y, cp.z + p.z);
    }

    /**
     * 팁(px) → 1인칭 뷰 공간 좌표 (카메라 앞 −z, 오른쪽 +x, 위 +y). 순수 계산 — 단위 테스트(RodTipMathTest)용으로 분리.
     *   ItemTransform.apply: translate → mulPose(rotationXYZ) → scale (점에는 scale→rot→trans 순서)
     *   + ItemInHandRenderer.applyItemArmTransform: (side·0.56, −0.52, −0.72)
     */
    public static float[] firstPersonViewTip(float[] tipPx, boolean rightArm) {
        boolean leftHand = !rightArm;
        Vector3f p = new Vector3f(tipPx[0] / 16.0F - 0.5F, tipPx[1] / 16.0F - 0.5F, tipPx[2] / 16.0F - 0.5F);
        p.mul(SCALE);
        float rx = ROT_X;
        float ry = leftHand ? LEFT_ROT_Y : ROT_Y;
        float rz = leftHand ? LEFT_ROT_Z : ROT_Z;
        float tx = leftHand ? -TRANS_X : TRANS_X;
        if (leftHand) { ry = -ry; rz = -rz; }
        Quaternionf rot = new Quaternionf().rotationXYZ((float) Math.toRadians(rx), (float) Math.toRadians(ry), (float) Math.toRadians(rz));
        p.rotate(rot);
        p.add(tx / 16.0F, TRANS_Y / 16.0F, TRANS_Z / 16.0F);
        int side = rightArm ? 1 : -1;
        p.add(side * ARM_X, ARM_Y, ARM_Z);
        return new float[] { p.x, p.y, p.z };
    }

    /** 단위 테스트용 — base 인덱스(0~9) 팁 px 을 그대로 읽는다. */
    public static float[] tipPxForTest(int baseIdx, boolean cast) {
        return TIP_PX[baseIdx][cast ? 1 : 0].clone();
    }

    public static String baseNameForTest(int baseIdx) {
        return BASES[baseIdx];
    }

    /** 다른 플레이어(3인칭)의 대략 손 위치 — 낚싯줄 시작점용. */
    public static Vec3 thirdPersonHand(Player player, float partialTicks) {
        try {
            Vec3 eye = player.getEyePosition(partialTicks);
            Vec3 look = player.getLookAngle();
            return eye.add(look.x * 0.45, -0.25, look.z * 0.45);
        } catch (Throwable t) {
            return player.position();
        }
    }

    /** 낚싯줄 파츠 색 (RGB). */
    public static int lineColor(String lineBase) {
        if (lineBase == null) return 0xE8F0F0;
        if (lineBase.equals("line_mono")) return 0xEAFF3C;
        if (lineBase.equals("line_pe")) return 0x6ED65A;
        if (lineBase.equals("line_fluoro")) return 0xC6ECFA;
        if (lineBase.equals("line_titanium")) return 0xE8D48A;
        return 0xE8F0F0;
    }

    /** 낚싯대 스택의 레벨(1~10) — 편의 래퍼. */
    public static int rodLevel(ItemStack stack) {
        try { return RaksFishingRodItem.rodLevelOf(stack); } catch (Throwable t) { return 0; }
    }

    /** PoseStack 사용 흔적(외부에서 리셋할 일이 없음) — unused import 방지용. */
    static void noop(PoseStack ps) {}
}
