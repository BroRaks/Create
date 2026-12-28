package com.raks.mobs.client.fish;

import com.mojang.blaze3d.vertex.PoseStack;
import com.raks.mobs.fish.RaksFishingRodItem;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.FishingRodItem;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

/**
 * 🎣 커스텀 낚싯대(kubejs:rod_*)의 "실제 모델 팁" 좌표 계산 — 낚싯줄 시작점.
 *
 * <h3>1. 왜 정적 계산만으로는 안 맞았나 (2026-12-29 형락님 제보: 1인칭 줄 시작점이 허공)</h3>
 *   바닐라 1인칭 손 렌더(`ItemInHandRenderer.renderHandsWithItems` → `renderArmWithItem`, 1.21.1 실제 바이트코드)은
 *   정적 `firstperson_righthand` 변환만 쓰지 않는다. 손 poseStack 에는 <b>매 프레임 상태 기반 변환</b>이 더해진다:
 *     view = sway · T_swing · T_arm(equip) · R_attack(swing) · ItemTransform(firstperson_*) · (px/16 − 0.5)
 *     · sway : `mulPose(XP((getViewXRot(partial) − lerp(xBobO,xBob,partial)) * 0.1))`
 *              `mulPose(YP((getViewYRot(partial) − lerp(yBobO,yBob,partial)) * 0.1))`  ← renderHandsWithItems
 *     · swing: `translate(side·−0.4·sin(√s·π), 0.2·sin(√s·2π), −0.2·sin(s·π))` + `applyItemArmAttackTransform`
 *     · arm  : `translate(side·0.56, −0.52 + equipProgress·−0.6, −0.72)`
 *   sway 의 yBob 은 `yBob += (getYRot() − yBob)·0.5`(LocalPlayer.aiStep) 라서 yaw 가 ±180° 경계를 넘을 때
 *   (바라보는 방향이 북쪽 근처일 때) 잠시 최대 ±36° 어긋난다 — 그 순간 손에 든 낚싯대가 화면에서 최대 ±18° 돌아 그려진다.
 *   형락님 1인칭 사진의 실제 어긋남은 이 sway 회전뿐이었다(카메라 원점 기준 Ry −15.0° · 팁 화면 오차 ≈ 590px,
 *   `downloads/fishing_line_tip_fix_preview.png` 전/후 비교). 정적 수식만 쓰던 예전 코드는 sway·swing·equip 를
 *   전혀 몰라서 줄이 낚싯대 팁이 아닌 "정지 자세의 팁"에 붙었다.
 *
 * <h3>2. 그래서 이제 어떻게 구하나</h3>
 *   · <b>1순위 — 실제 렌더 포즈 캡처</b>: `ItemRendererMixin` 이 `ItemRenderer.renderStatic(LivingEntity,…)` HEAD 에서
 *     그 프레임에 손에 든 낚싯대를 그리려는 poseStack 행렬을 그대로 넘겨준다(`captureRenderPose`).
 *     여기서 `ItemTransform.apply(leftHand)`(우리 20개 모델 공통 display 값)와 `translate(−0.5,−0.5,−0.5)` 를 곱해
 *     팁 꼭짓점을 변환하면 <b>그 프레임에 실제로 그려진 낚싯대 끝과 완전히 같은 점</b>이 나온다.
 *     1인칭(로컬)은 뷰 공간으로 저장(다음 프레임 카메라 회전은 현재 값으로 다시 곱함 → 카메라 회전 지연 0),
 *     3인칭(나·다른 플레이어)은 카메라 기준 월드 벡터로 저장 → `camera.getPosition() + v` 가 월드 팁.
 *     팔 각도·걷기 스윙·스윙 애니·sway·장착 딥·좌/우손 모두 poseStack 이 이미 포함하므로 손대지 않아도 1:1.
 *     (훅은 월드 렌더 단계에서 그려져 1프레임 전 캡처를 쓴다 — 정지 낚시에선 오차 0, 빠른 회전 중에도 ≤1프레임)
 *   · <b>2순위 — 정적 계산(폴백)</b>: 캡처가 없는 첫 프레임·F1(손 숨김) 등에는 아래 `firstPersonTipOrNull` 이
 *     sway·swing 까지 포함한 바닐라 체인을 그대로 계산한다(equipProgress 만 0 가정 — 캡처가 곧 덮는다).
 *   · <b>3순위 — 3인칭 폴백</b>: 캡처 전에는 바닐라 `FishingHookRenderer.getPlayerHandPos` 3인칭 식 그대로(몸 기준).
 */
public final class FishingRodTipPos {
    private FishingRodTipPos() {}

    private static final float DEG = (float) (Math.PI / 180.0);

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

    // ── rod_<base>.json / rod_<base>_cast.json 20개 공통 display 값 (2026-12-29 QA 가 JSON 20개와 대조) ──
    //   firstperson_righthand : rotation [0, 90, 25] · translation [0, 1.6, 0.8] · scale 0.68
    //   thirdperson_righthand : rotation [0, 90, 55] · translation [0, 4.0, 2.5] · scale 0.85
    //   *_lefthand 는 오른손 값의 거울(-Y,-Z,-X). ItemTransform.apply(true) 가 Y·Z 회전과 X 이동을 다시 뒤집으므로
    //   (translation.x = 0) 좌/우손 모두 같은 회전·이동이 된다 — 아래 applyRodDisplay 가 apply(true) 를 그대로 옮긴다.
    private static final float FP_ROT_X = 0.0F, FP_ROT_Y = 90.0F, FP_ROT_Z = 25.0F;
    private static final float FP_TRANS_X = 0.0F, FP_TRANS_Y = 1.6F, FP_TRANS_Z = 0.8F, FP_SCALE = 0.68F;
    private static final float TP_ROT_X = 0.0F, TP_ROT_Y = 90.0F, TP_ROT_Z = 55.0F;
    private static final float TP_TRANS_X = 0.0F, TP_TRANS_Y = 4.0F, TP_TRANS_Z = 2.5F, TP_SCALE = 0.85F;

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

    // ════════════════════════════════════════════════════════════════
    //  다른 플레이어의 장착 파츠 (2026-12-29 — 멀티플레이 외형 동기화)
    // ════════════════════════════════════════════════════════════════
    /**
     * 다른 플레이어 uuid → { bobber, line, hook }.
     * KubeJS Fishing_Client_v1.js 가 서버 `fishing:player_parts { uuid, bobber, line, hook }` 를 받을 때마다
     * setPlayerParts 로 갱신하고, 퇴장(remove:1)·접속 종료에서는 지운다.
     * FishingHookKitRenderer 는 소유자가 내가 아니면 여기서 그 플레이어의 찌·줄·바늘·LED 를 그대로 그린다.
     */
    public static final java.util.concurrent.ConcurrentHashMap<String, String[]> PLAYER_PARTS =
            new java.util.concurrent.ConcurrentHashMap<>();

    /** 다른 플레이어의 장착 파츠 저장 — null/빈 값/틀린 접두사는 각각 기본 파츠로 채운다. */
    public static void setPlayerParts(String uuid, String bobber, String line, String hook) {
        if (uuid == null || uuid.isEmpty()) return;
        String b = (bobber != null && bobber.startsWith("bobber_")) ? bobber : "bobber_basic";
        String l = (line != null && line.startsWith("line_")) ? line : "line_nylon";
        String h = (hook != null && hook.startsWith("hook_")) ? hook : "hook_iron";
        PLAYER_PARTS.put(uuid, new String[] { b, l, h });
    }

    /** 플레이어 한 명의 동기화 파츠 제거(퇴장). */
    public static void removePlayerParts(String uuid) {
        if (uuid == null) return;
        PLAYER_PARTS.remove(uuid);
    }

    /** 동기화된 다른 플레이어 파츠 전체 초기화(접속 종료·서버 전환). */
    public static void clearPlayerParts() {
        PLAYER_PARTS.clear();
    }

    /** 다른 플레이어 uuid 의 { bobber, line, hook } — 동기화 값이 없으면 null(렌더러가 기본 외형으로 폴백). */
    public static String[] playerPartsOrNull(String uuid) {
        if (uuid == null) return null;
        return PLAYER_PARTS.get(uuid);
    }

    // ════════════════════════════════════════════════════════════════
    //  렌더 포즈 캡처 (ItemRendererMixin → captureRenderPose)
    // ════════════════════════════════════════════════════════════════
    /** [playerId] → { x, y, z, nanoTime, kind(1=뷰 공간 · 3=카메라 기준 월드) } */
    private static final java.util.Map<Integer, double[]> CAPTURED = new java.util.concurrent.ConcurrentHashMap<>();
    /** 캡처가 이보다 오래되면 폴백(손을 숨김 F1 · 아이템 교체 · 시야 이탈 등) */
    private static final long CAPTURE_TTL_NS = 2_000_000_000L;

    /**
     * ItemRenderer.renderStatic(LivingEntity, …) HEAD 에서 호출 — 그 프레임에 낚싯대를 그리려는 poseStack 행렬을 그대로 받는다.
     *   · FIRST_PERSON_*  : poseStack 에 이미 R_cam(뷰→월드) 이 들어있다 → 결과에서 R_cam⁻¹ 을 곱해 뷰 공간으로 저장.
     *   · THIRD_PERSON_*  : poseStack 이 이미 카메라 기준 월드(엔티티 translate + 팔 포즈) → 그대로 저장.
     */
    public static void captureRenderPose(Player player, ItemStack stack, ItemDisplayContext ctx, boolean leftHand, Matrix4f poseBefore) {
        if (player == null || stack == null || ctx == null || poseBefore == null) return;
        try {
            int kind;
            switch (ctx) {
                case FIRST_PERSON_RIGHT_HAND:
                case FIRST_PERSON_LEFT_HAND:
                    kind = 1;
                    break;
                case THIRD_PERSON_RIGHT_HAND:
                case THIRD_PERSON_LEFT_HAND:
                    kind = 3;
                    break;
                default:
                    return;
            }
            int idx = baseIndex(pathOf(stack));
            if (idx < 0) return;
            boolean cast = isCast(player, stack);
            float[] tip = TIP_PX[idx][cast ? 1 : 0];
            Vector3f v = rodTipFromPose(poseBefore, kind == 1, leftHand, tip);
            if (v == null) return;
            if (kind == 1) {
                Camera cam = mainCamera();
                if (cam != null) {
                    try { v.rotate(new Quaternionf(cam.rotation()).conjugate()); } catch (Throwable ignored) {}
                }
                putCapture(player.getId(), v.x, v.y, v.z, 1);
            } else {
                putCapture(player.getId(), v.x, v.y, v.z, 3);
            }
        } catch (Throwable ignored) {}
    }

    private static void putCapture(int id, float x, float y, float z, int kind) {
        double[] c = CAPTURED.get(id);
        long now = System.nanoTime();
        if (c == null) {
            CAPTURED.put(id, new double[] { x, y, z, now, kind });
        } else {
            c[0] = x; c[1] = y; c[2] = z; c[3] = now; c[4] = kind;
        }
    }

    /**
     * 순수 계산(단위 테스트용): renderStatic 직전 pose 행렬 × [ItemTransform.apply(leftHand) · translate(−0.5)] × 모델 팁(px).
     * 결과 = 렌더 공간(카메라 기준) 좌표. poseStack 에 들어있는 그대로의 변환만 곱하므로 실제로 그려진 팁과 1:1 이다.
     */
    public static Vector3f rodTipFromPose(Matrix4f poseBefore, boolean firstPerson, boolean leftHand, float[] tipPx) {
        if (poseBefore == null || tipPx == null) return null;
        Matrix4f m = new Matrix4f(poseBefore);
        applyRodDisplay(m, firstPerson, leftHand);
        return m.transformPosition(new Vector3f(tipPx[0] / 16.0F - 0.5F, tipPx[1] / 16.0F - 0.5F, tipPx[2] / 16.0F - 0.5F));
    }

    /**
     * ItemTransform.apply(leftHand, poseStack) + ItemRenderer.render 의 translate(-0.5,-0.5,-0.5) 를 Matrix4f 에 그대로 옮긴 것.
     *   translate(i·tx, ty, tz) → mulPose(rotationXYZ(rx, ry', rz')) → scale  (Deserializer 가 translation × 0.0625)
     *   ★ 좌손: 바닐라 ItemTransforms 는 FIRST_PERSON_LEFT_HAND 에 **JSON 의 firstperson_lefthand** 를 고르고
     *     apply(true) 가 Y·Z 회전과 X 이동을 다시 뒤집는다. 우리 20개 모델의 *_lefthand 는 오른손 값의 거울(−Y,−Z)이고
     *     translation.x = 0 이라 이중 반전이 상쇄되어 **좌·우손의 아이템 변환이 같다**(다른 점은 팔 위치 side·0.56 뿐).
     *     (2026-12-29 수정 — 예전 코드는 좌손에 한 번만 뒤집어 좌손 팁이 다른 자리에 있었다.)
     *   점에는 translate(-0.5) 가 마지막에 곱해지므로 rodTipFromPose 는 (px/16 − 0.5) 를 바로 쓴다.
     */
    public static void applyRodDisplay(Matrix4f m, boolean firstPerson, boolean leftHand) {
        float rx = firstPerson ? FP_ROT_X : TP_ROT_X;
        float ry = firstPerson ? FP_ROT_Y : TP_ROT_Y;
        float rz = firstPerson ? FP_ROT_Z : TP_ROT_Z;
        float tx = (firstPerson ? FP_TRANS_X : TP_TRANS_X) * 0.0625F;
        float ty = (firstPerson ? FP_TRANS_Y : TP_TRANS_Y) * 0.0625F;
        float tz = (firstPerson ? FP_TRANS_Z : TP_TRANS_Z) * 0.0625F;
        float sc = firstPerson ? FP_SCALE : TP_SCALE;
        // 좌손: JSON lefthand(=−Y,−Z 거울) 선택 + apply(true) 재반전 → 오른손과 같은 회전·이동 (위 주석)
        m.translate(tx, ty, tz);
        m.rotate(new Quaternionf().rotationXYZ(rx * DEG, ry * DEG, rz * DEG));
        m.scale(sc, sc, sc);
    }

    /**
     * 캡처된 실제 렌더 팁의 월드 좌표. 캡처가 없거나 오래됐으면 null (호출측이 정적 폴백으로).
     *   1인칭 뷰-공간 캡처: camPos + cam.rotation() · v  (현재 프레임 카메라 기준)
     *   3인칭 월드-상대 캡처: camPos + v
     */
    public static Vec3 anchoredTipOrNull(Player owner, float partialTicks) {
        if (owner == null) return null;
        try {
            if (!holdsOurRod(owner)) return null;
            double[] c = CAPTURED.get(owner.getId());
            if (c == null) return null;
            if (System.nanoTime() - (long) c[3] > CAPTURE_TTL_NS) return null;
            Camera cam = mainCamera();
            if (cam == null) return null;
            Vec3 cp = cam.getPosition();
            if (cp == null) return null;
            if ((int) c[4] == 1) {
                Vector3f p = new Vector3f((float) c[0], (float) c[1], (float) c[2]);
                p.rotate(cam.rotation());
                return new Vec3(cp.x + p.x, cp.y + p.y, cp.z + p.z);
            }
            return new Vec3(cp.x + c[0], cp.y + c[1], cp.z + c[2]);
        } catch (Throwable t) {
            return null;
        }
    }

    /** 테스트/디버그용 — 캡처 초기화 */
    public static void clearCaptures() {
        CAPTURED.clear();
    }

    /** 캐스팅(모델 overrides cast) 판정 — KubeJS Fishing_Shared_v1.js 의 cast 속성과 같은 규칙. */
    private static boolean isCast(Player p, ItemStack stack) {
        try {
            if (p.fishing == null) return false;
            if (p.getOffhandItem().getItem() == stack.getItem()
                    && p.getMainHandItem().getItem() instanceof FishingRodItem
                    && p.getMainHandItem().getItem() != stack.getItem()) return false;
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private static Camera mainCamera() {
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.gameRenderer == null) return null;
            return mc.gameRenderer.getMainCamera();
        } catch (Throwable t) {
            return null;
        }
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

    /** 이 스택이 우리 커스텀 낚싯대 10종 중 하나인가 (= 캡처 대상). */
    public static boolean isOurRod(ItemStack st) {
        return baseIndex(pathOf(st)) >= 0;
    }

    /** 지금 주손/보조손에 우리 커스텀 낚싯대를 들고 있는가. */
    public static boolean holdsOurRod(Player p) {
        if (p == null) return false;
        try {
            return isOurRod(p.getMainHandItem()) || isOurRod(p.getOffhandItem());
        } catch (Throwable t) {
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  정적 폴백 — 1인칭 (sway·swing 포함, 바닐라 체인 그대로)
    // ════════════════════════════════════════════════════════════════
    /**
     * 훅을 던진 소유자가 1인칭 로컬 플레이어이고 커스텀 낚싯대를 들고 있으면 정적 계산 팁 월드 좌표를 돌려준다.
     * 그 밖에는 null. (1순위는 anchoredTipOrNull 캡처 — 이건 캡처가 없을 때 폴백)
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

    /** 같은 계산을 밖에서(다른 코드/테스트) 쓸 수 있게 노출 — sway·swing 까지 포함. */
    public static Vec3 computeWorld(Player player, float partialTicks, float[] tipPx, boolean rightArm) {
        Camera cam = mainCamera();
        if (cam == null) return null;
        Vec3 cp;
        try { cp = cam.getPosition(); } catch (Throwable t) { return null; }
        if (cp == null) return null;

        float attackAnim = 0.0F;
        float swayX = 0.0F, swayY = 0.0F;
        try {
            if (player != null) {
                attackAnim = player.getAttackAnim(partialTicks);
                if (player instanceof LocalPlayer lp) {
                    float xb = Mth.lerp(partialTicks, lp.xBobO, lp.xBob);
                    float yb = Mth.lerp(partialTicks, lp.yBobO, lp.yBob);
                    swayX = (lp.getViewXRot(partialTicks) - xb) * 0.1F;
                    swayY = (lp.getViewYRot(partialTicks) - yb) * 0.1F;
                }
            }
        } catch (Throwable ignored) {}

        float[] view = firstPersonViewTip(tipPx, rightArm, attackAnim, swayX, swayY);
        Vector3f p = new Vector3f(view[0], view[1], view[2]);
        // view → world (camera.rotation() = view→world; Camera.setRotation = rotationYXZ(π−yaw, −pitch, 0))
        try { p.rotate(cam.rotation()); } catch (Throwable t) { return null; }
        return new Vec3(cp.x + p.x, cp.y + p.y, cp.z + p.z);
    }

    /** sway·swing 0 인 기존 공식 (단위 테스트·호환). */
    public static float[] firstPersonViewTip(float[] tipPx, boolean rightArm) {
        return firstPersonViewTip(tipPx, rightArm, 0.0F, 0.0F, 0.0F);
    }

    /**
     * 팁(px) → 1인칭 뷰 공간 좌표 (카메라 앞 −z, 오른쪽 +x, 위 +y).
     *   바닐라 순서(점에 적용되는 순서):
     *     ItemTransform(firstperson_*): (px/16−0.5) → ×scale → rotationXYZ(x, y', z') → +translation/16
     *     applyItemArmAttackTransform(swing) : Ry(side·(45+sin(s²π)·−20))·Rz(side·sw1·−20)·Rx(sw1·−80)·Ry(side·−45)
     *     translate(side·−0.4·sw1, 0.2·sw2, −0.2·sw3)                    (renderArmWithItem 스윙 이동)
     *     applyItemArmTransform: translate(side·0.56, −0.52, −0.72)       (equipProgress = 0 가정)
     *     sway: Rx(swayX)·Ry(swayY)  (renderHandsWithItems — 마지막에 뷰 전체를 회전)
     *   ※ poseStack 은 곱한 순서의 역순으로 점에 적용된다. Java 코드의 p.rotate() 순서에 주의.
     */
    public static float[] firstPersonViewTip(float[] tipPx, boolean rightArm, float attackAnim, float swayX, float swayY) {
        boolean leftHand = !rightArm;
        int side = rightArm ? 1 : -1;
        Vector3f p = new Vector3f(tipPx[0] / 16.0F - 0.5F, tipPx[1] / 16.0F - 0.5F, tipPx[2] / 16.0F - 0.5F);
        p.mul(FP_SCALE);
        float rx = FP_ROT_X;
        // 좌손도 같은 회전: JSON *_lefthand(거울 −Y,−Z) + apply(true) 재반전 → 오른손 값 그대로 (applyRodDisplay 주석)
        float ry = FP_ROT_Y;
        float rz = FP_ROT_Z;
        float tx = FP_TRANS_X;
        // ItemTransform.apply: translation 은 /16, 회전은 rotationXYZ (Z → Y → X 순 적용 = Rx·Ry·Rz)
        p.rotate(new Quaternionf().rotationXYZ(rx * DEG, ry * DEG, rz * DEG));
        p.add(tx * 0.0625F, FP_TRANS_Y * 0.0625F, FP_TRANS_Z * 0.0625F);

        float sw1 = 0.0F, sw2 = 0.0F, sw3 = 0.0F;
        if (attackAnim > 1.0E-4F) {
            float root = (float) Math.sqrt(attackAnim);
            sw1 = Mth.sin(root * (float) Math.PI);
            sw2 = Mth.sin(root * (float) Math.PI * 2.0F);
            sw3 = Mth.sin(attackAnim * (float) Math.PI);
            float fs = Mth.sin(attackAnim * attackAnim * (float) Math.PI);
            // applyItemArmAttackTransform: pose = …·Ry(a)·Rz(b)·Rx(c)·Ry(d) → 점에는 d → c → b → a 순
            p.rotate(new Quaternionf().rotationY(side * -45.0F * DEG));
            p.rotate(new Quaternionf().rotationX(sw1 * -80.0F * DEG));
            p.rotate(new Quaternionf().rotationZ(side * sw1 * -20.0F * DEG));
            p.rotate(new Quaternionf().rotationY(side * (45.0F + fs * -20.0F) * DEG));
        }
        // applyItemArmTransform (equipProgress = 0)
        p.add(side * ARM_X, ARM_Y, ARM_Z);
        if (attackAnim > 1.0E-4F) {
            // renderArmWithItem 스윙 이동: translate(side·−0.4·sin(√s·π), 0.2·sin(√s·2π), −0.2·sin(s·π))
            p.add(side * -0.4F * sw1, 0.2F * sw2, -0.2F * sw3);
        }
        // renderHandsWithItems sway: pose = Rx(swayX)·Ry(swayY) → 점에는 Y → X 순
        if (swayX != 0.0F || swayY != 0.0F) {
            p.rotate(new Quaternionf().rotationY(swayY * DEG));
            p.rotate(new Quaternionf().rotationX(swayX * DEG));
        }
        return new float[] { p.x, p.y, p.z };
    }

    /** 단위 테스트용 — base 인덱스(0~9) 팁 px 을 그대로 읽는다. */
    public static float[] tipPxForTest(int baseIdx, boolean cast) {
        return TIP_PX[baseIdx][cast ? 1 : 0].clone();
    }

    public static String baseNameForTest(int baseIdx) {
        return BASES[baseIdx];
    }

    /**
     * 3인칭 폴백 — 바닐라 FishingHookRenderer.getPlayerHandPos 3인칭 식 그대로(몸 기준 손 추정).
     * 캡처가 없는 첫 프레임에만 쓰인다. 캡처가 있으면 실제 모델 팁(anchoredTipOrNull)이 1순위.
     */
    public static Vec3 thirdPersonHand(Player player, float partialTicks) {
        try {
            int i = player.getMainArm() == HumanoidArm.RIGHT ? 1 : -1;
            if (!(player.getMainHandItem().getItem() instanceof FishingRodItem)) i = -i;
            float f = Mth.lerp(partialTicks, player.yBodyRotO, player.yBodyRot) * DEG;
            double s = Mth.sin(f);
            double c = Mth.cos(f);
            float sc = player.getScale();
            double d0 = i * 0.35 * sc;
            double d1 = 0.8 * sc;
            float crouch = player.isCrouching() ? -0.1875F : 0.0F;
            return player.getEyePosition(partialTicks).add(-c * d0 - s * d1, (double) crouch - 0.45 * sc, -s * d0 + c * d1);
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
