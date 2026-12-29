package com.raks.mobs.client.fish;

import com.mojang.blaze3d.systems.RenderSystem;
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
import org.joml.Vector4f;

import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 🎣 커스텀 낚싯대(kubejs:rod_*)의 "실제 모델 팁" 좌표 계산 — 낚싯줄 시작점.
 *
 * <h3>2026-12-29 하늘 솟구침 긴급 수정 — 근본 원인</h3>
 *   · 이전 코드는 캡처를 {@code Map<Integer(player.getId()), double[]>} 단일 슬롯에 kind(1/3) 하나로 저장했다.
 *   · 셰이더(Iris/Complementary)가 켜져 있으면 EVERY 프레임 **그림자 패스**(ShadowRenderer.renderShadows)가
 *     모든 플레이어(1인칭 중인 로컬 플레이어 포함!)를 3인칭(THIRD_PERSON_*)으로 한 번 더 그린다.
 *     그 패스의 poseStack 에는 메인 카메라가 아닌 **그림자 전용 모델뷰 행렬**(태양 시점 회전·스냅)이 들어 있다.
 *   · 그래서 슬롯이 그림자 패스 캡처(다른 카메라 좌표계, kind=3)로 덮여 버린 뒤, 낚싯줄 렌더가
 *     거기에 **메인 카메라 위치를 더해** 세계 좌표로 써 버렸다 → 수십~수백 블록 하늘로 낚싯줄이 솟구치고,
 *     가끔 다른 유저 근처로 붙었다("한번씩 주변유저에게 낚싯줄 연결됨").
 *   · 수정: 캡처를 **플레이어 UUID 별 · 1인칭/3인칭 슬롯 분리** 맵으로 바꾸고,
 *     (a) RenderEntityTracker(ThreadLocal 스택 — LivingEntityRenderer → ItemInHandLayer → ItemInHandRenderer)의 현재 엔티티와
 *         renderStatic 의 entity 가 정확히 같을 때만 저장(모르면 버림),
 *     (b) 1인칭 슬롯은 로컬 플레이어 + 1P 카메라일 때만, 3인칭 슬롯은 1P 카메라 중 '로컬'의 3P 그리기(그림자 패스)는 거부,
 *     (c) 3인칭 캡처는 poseStack 이동열이 (플레이어 − 메인 카메라) 와 일치하고 결과 팁이 소유자 눈에서 3.5블록 안일 때만 저장,
 *     (d) 조회는 반드시 bobber 소유자 UUID 의 슬롯만(로컬 1P → 1P 슬롯만, 그 외 → 3P 슬롯만) 읽고,
 *         TTL(0.4초) · 뷰 팁 sanity · 눈에서 3.5블록 클램프를 통과한 것만 사용, 아니면 owner 기반 수학 폴백.
 *
 * <h3>2026-12-29 2차 수정 — "던지고 화면돌리면 줄위치 변경됨 · 1인칭도 동일"</h3>
 *   · 3인칭(사진: F5 에서 시점을 돌리면 줄 시작점이 허공 왼쪽으로 ~3.5블록 밀림):
 *     F5 카메라는 `Camera.setup(detached=true)` 에서 **눈 위치에서 시선 반대쪽 4블록 뒤로 move** 하므로,
 *     시점(yaw/pitch)을 돌리면 **camPos 가 플레이어 주위를 원호로 돈다**.
 *     그런데 1차 수정은 3P 캡처를 `tip − camPos`(카메라 기준 월드 벡터)로 저장하고 조회 때 **새 camPos** 를 더했다
 *     → 회전 전 프레임의 카메라 위치와의 차이만큼(최대 4~5블록, 3.5블록 클램프에 걸리면 폴백) 줄 시작점이 통째로 밀렸다.
 *     수정: 3P 는 **소유자 렌더 위치(getPosition(partial), lerpPos) 기준 상대 벡터 `tipWorld − ownerRenderPos`** 로 저장하고,
 *     조회 때 현재 프레임의 `owner.getPosition(partialTicks)` 를 더한다. 카메라 위치·회전과 무관하므로 아무리 돌려도 고정.
 *   · 1인칭(카메라 회전 시 줄 시작점이 낚싯대 끝보다 1프레임 늦게 따라옴):
 *     엔티티(찌)가 손(ItemInHandRenderer.renderHandsWithItems)보다 먼저 그려져, 조회는 **직전 프레임의 뷰 공간 팁**을 쓴다.
 *     손 체인의 카메라 의존 부분은 `renderHandsWithItems` 의 sway(`Rx((viewXRot−xBob)·0.1°)·Ry((viewYRot−yBob)·0.1°)`) 뿐인데,
 *     시선을 휙 돌리면 sway 가 프레임마다 수 도씩 변해(최대 ±18°) 그 차이만큼(수십~100px) 줄 시작점이 로드 끝에서 떨어져 보였다.
 *     수정: 1P 캡처에 sway X/Y·attackAnim 을 함께 저장하고, 조회 프레임의 같은 값으로 `M(now)·M(cap)⁻¹` 회전 보정한다
 *     (M = sway · 스윙 이동 · 팔 이동 · 스윙 회전). 나머지 팔·디스플레이·bobView·bobHurt 는 그대로라 1프레임 지연이 0 이 된다.
 *
 * <h3>1인칭(뷰 공간) · 3인칭(소유자 기준 월드) 좌표계 — 1.21.1 바닐라 바이트코드 확인</h3>
 *   · GameRenderer.renderItemInHand: poseStack = invert(conj(camera.rotation())) = R_cam(뷰→월드) 로 시작,
 *     GPU 모델뷰 = conj(camera.rotation()) = R_cam⁻¹. → 렌더 공간 = 뷰 공간. 즉 poseBefore = R_cam · (손 체인).
 *     1인칭 슬롯에는 conj(R_cam)·rodTipFromPose 결과(= 뷰 공간)를 저장하고, 조회 때 camPos + R_cam·v 로 월드 복원.
 *   · LevelRenderer.renderLevel: LevelRenderer 는 **새 PoseStack(identity)** 에 엔티티들을 그리고 뷰 회전은
 *     GPU 모델뷰 스택에만 곱한다. → 3인칭 poseBefore 는 '메인 카메라 기준 월드'(카메라 상대, world 축).
 *     3인칭 슬롯에는 그대로 저장하고, 조회 때 camPos + v.
 */
public final class FishingRodTipPos {
    private FishingRodTipPos() {}

    private static final float DEG = (float) (Math.PI / 180.0);

    /**
     * 정리된 모델(2026-12-28) 기준 팁 꼭짓점 (px). [base idx][cast ? 1 : 0][x,y,z]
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
            // astral
            { { 16.438f, 17.363f, 7.900f }, { 20.002f, 12.362f, 7.900f } },
            // crimson
            { { 16.212f, 17.078f, 7.740f }, { 19.564f, 12.219f, 7.740f } },
            // glacial
            { { 15.253f, 16.578f, 7.450f }, { 19.047f, 12.348f, 7.450f } },
            // eclipse
            { { 16.518f, 17.769f, 7.790f }, { 20.178f, 11.936f, 7.790f } },
            // celestial
            { { 16.241f, 17.140f, 7.810f }, { 19.337f, 12.230f, 7.810f } }
    };
    private static final String[] BASES = {
            "rod_wood", "rod_bamboo", "rod_bronze", "rod_deepsea", "rod_dragon",
            "rod_astral", "rod_crimson", "rod_glacial", "rod_eclipse", "rod_celestial"
    };

    // 20개 모델 공통 display 값 (JSON 20개와 대조 — QA)
    private static final float FP_ROT_X = 0.0F, FP_ROT_Y = 90.0F, FP_ROT_Z = 25.0F;
    private static final float FP_TRANS_X = 0.0F, FP_TRANS_Y = 1.6F, FP_TRANS_Z = 0.8F, FP_SCALE = 0.68F;
    private static final float TP_ROT_X = 0.0F, TP_ROT_Y = 90.0F, TP_ROT_Z = 55.0F;
    private static final float TP_TRANS_X = 0.0F, TP_TRANS_Y = 4.0F, TP_TRANS_Z = 2.5F, TP_SCALE = 0.85F;

    // 1인칭 손 기준 위치 (ItemInHandRenderer.applyItemArmTransform: equipProgress=0)
    private static final float ARM_X = 0.56F, ARM_Y = -0.52F, ARM_Z = -0.72F;

    /** 내 클라이언트의 장착 파츠 — FishingHookKitRenderer 가 쓴다. */
    public static volatile String localBobber = "bobber_basic";
    public static volatile String localHook = "hook_iron";
    public static volatile String localLine = "line_nylon";

    public static void setLocalParts(String bobber, String hook, String line) {
        if (bobber != null && bobber.startsWith("bobber_")) localBobber = bobber;
        if (hook != null && hook.startsWith("hook_")) localHook = hook;
        if (line != null && line.startsWith("line_")) localLine = line;
    }

    // ════════════════════════════════════════════════════════════════
    //  다른 플레이어의 장착 파츠 (멀티플레이 외형 동기화)
    // ════════════════════════════════════════════════════════════════
    public static final ConcurrentHashMap<String, String[]> PLAYER_PARTS = new ConcurrentHashMap<>();

    public static void setPlayerParts(String uuid, String bobber, String line, String hook) {
        if (uuid == null || uuid.isEmpty()) return;
        String b = (bobber != null && bobber.startsWith("bobber_")) ? bobber : "bobber_basic";
        String l = (line != null && line.startsWith("line_")) ? line : "line_nylon";
        String h = (hook != null && hook.startsWith("hook_")) ? hook : "hook_iron";
        PLAYER_PARTS.put(uuid, new String[] { b, l, h });
    }

    public static void removePlayerParts(String uuid) {
        if (uuid == null) return;
        PLAYER_PARTS.remove(uuid);
    }

    public static void clearPlayerParts() {
        PLAYER_PARTS.clear();
    }

    public static String[] playerPartsOrNull(String uuid) {
        if (uuid == null) return null;
        return PLAYER_PARTS.get(uuid);
    }

    // ════════════════════════════════════════════════════════════════
    //  렌더 포즈 캡처 저장소 — UUID 별 · 1P/3P 슬롯 분리
    // ════════════════════════════════════════════════════════════════
    /** 캡처 유효시간 — 1~2프레임이 정상(60fps 16ms). 0.4초 이상 된 값은 절대 쓰지 않는다. */
    public static final long CAPTURE_TTL_NS = 400_000_000L;
    /** 팁이 소유자 눈에서 이보다 멀면 다른 카메라 좌표계(그림자 패스 등)로 판정 → 버림. */
    public static final double MAX_TIP_DIST = 3.5;
    /** 1P 뷰 공간 팁 sanity 한계(블록) — 카메라 앞(−z) 0.05~2.0 · 좌우/상하 ±1.5. */
    public static final float VIEW_TIP_MAX_XY = 1.5F, VIEW_TIP_MIN_Z = -2.0F, VIEW_TIP_MAX_Z = -0.05F;

    /** 플레이어 한 명의 캡처(1P 뷰 공간 · 3P 소유자 렌더 위치 기준 상대 벡터). */
    public static final class TipRecord {
        public volatile boolean has1p;
        public volatile float fx, fy, fz;
        public volatile long t1p;
        /** 1P: 캡처 프레임의 손 상태 — sway X/Y(도) 와 attackAnim. 조회 프레임 값으로 1프레임 지연을 보정한다. */
        public volatile boolean has1pState;
        public volatile float swayX1p, swayY1p, atk1p;
        /** 1P: 캡처 프레임 손 패스의 투영행렬 m00·m11 — 손(70° 고정) 화면 픽셀을 월드 투영에서 재현하는 데 쓴다. 0 = 미기록. */
        public volatile float proj00_1p, proj11_1p;
        /** 1P: 캡처 프레임의 bobHurt·bobView 행렬(월드 투영에도 같은 B 가 곱해진다). null = 미기록. */
        public volatile Matrix4f bob1p;
        /** 3P: 팁 − 소유자 렌더 위치(lerpPos) 상대 벡터(월드 축). 카메라가 돌아도 불변. */
        public volatile boolean has3p;
        public volatile float tx, ty, tz;
        public volatile long t3p;
    }

    private static final ConcurrentHashMap<UUID, TipRecord> CAPTURES = new ConcurrentHashMap<>();

    private static TipRecord recordOf(Player p) {
        return recordFor(p.getUUID());
    }

    private static TipRecord recordFor(UUID uuid) {
        TipRecord r = CAPTURES.get(uuid);
        if (r == null) {
            TipRecord nr = new TipRecord();
            TipRecord ex = CAPTURES.putIfAbsent(uuid, nr);
            r = ex != null ? ex : nr;
        }
        return r;
    }

    /** 테스트용 — 캡처 맵 초기화 */
    public static void clearCaptures() {
        CAPTURES.clear();
        RenderEntityTracker.clear();
    }

    /** 테스트용 — UUID 레코드 읽기 */
    public static TipRecord recordForTest(UUID uuid) {
        return CAPTURES.get(uuid);
    }

    /** 테스트용 — 1P 슬롯 직접 기록 */
    public static TipRecord putFirstForTest(UUID uuid, float x, float y, float z, long timeNs) {
        TipRecord r = recordFor(uuid);
        r.fx = x; r.fy = y; r.fz = z; r.t1p = timeNs; r.has1p = true;
        return r;
    }

    /** 테스트용 — 1P 슬롯 + 손 상태(sway X/Y, attackAnim) 기록 */
    public static TipRecord putFirstForTest(UUID uuid, float x, float y, float z, long timeNs,
                                           float swayX, float swayY, float atk) {
        TipRecord r = putFirstForTest(uuid, x, y, z, timeNs);
        r.swayX1p = swayX; r.swayY1p = swayY; r.atk1p = atk; r.has1pState = true;
        return r;
    }

    /** 테스트용 — 3P 슬롯(소유자 렌더 위치 기준 상대 벡터) 직접 기록 */
    public static TipRecord putThirdForTest(UUID uuid, float x, float y, float z, long timeNs) {
        TipRecord r = recordFor(uuid);
        r.tx = x; r.ty = y; r.tz = z; r.t3p = timeNs; r.has3p = true;
        return r;
    }

    // ════════════════════════════════════════════════════════════════
    //  캡처 (ItemRendererMixin → captureRenderPose)
    // ════════════════════════════════════════════════════════════════
    /**
     * ItemRenderer.renderStatic(HEAD) 에서 호출. 그 프레임에 낚싯대를 그리려는 poseStack 을 받는다.
     *   · RenderEntityTracker.current() == player 일 때만 저장(모르면 버림).
     *   · FIRST_PERSON_* : 로컬 + 1P 카메라에서만 → 뷰 공간으로 바꿔 1P 슬롯에.
     *   · THIRD_PERSON_* : 1P 카메라 중 로컬의 3P(그림자 패스)는 거부. 메인 카메라 기준 월드 검증(pose 이동열 + 눈 거리) 통과 시 3P 슬롯에.
     */
    public static void captureRenderPose(Player player, ItemStack stack, ItemDisplayContext ctx, boolean leftHand, Matrix4f poseBefore) {
        if (player == null || stack == null || ctx == null || poseBefore == null) return;
        try {
            Player tracked = RenderEntityTracker.current();
            if (tracked == null || tracked != player) return;          // 누구 것인지 모르면 저장하지 않는다
            int idx = baseIndex(pathOf(stack));
            if (idx < 0) return;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.player == null) return;
            Camera cam = mainCamera();
            if (cam == null) return;
            Vec3 cp = cam.getPosition();
            if (cp == null) return;
            boolean local = player == mc.player;
            boolean fpCam = isFirstPersonCamera(mc);
            boolean cast = isCast(player, stack);
            float[] tip = TIP_PX[idx][cast ? 1 : 0];
            long now = System.nanoTime();
            switch (ctx) {
                case FIRST_PERSON_RIGHT_HAND:
                case FIRST_PERSON_LEFT_HAND: {
                    if (!local || !fpCam) return;
                    // 2026-12-29 3차: 실제 GPU 모델뷰 × poseStack 으로 뷰 공간 팁을 구한다.
                    //   바닐라(renderItemInHand): MV = R_cam⁻¹, pose = R_cam·B·H → MV·pose = B·H(뷰 공간).
                    //   Iris 셰이더 HandRenderer: pose = Identity(H) 뷰 공간, MV = B → MV·pose = B·H(동일).
                    //   (예전엔 pose 가 항상 R_cam·H 라 가정하고 conj(camRot) 를 곱해 셰이더에서 이중 회전됐다.)
                    Vector3f v = null;
                    try { v = captureFirstPersonViewFromRender(new Matrix4f(RenderSystem.getModelViewMatrix()).mul(poseBefore), leftHand, tip); }
                    catch (Throwable ignored) {}
                    if (v == null) v = captureFirstPersonView(poseBefore, leftHand, tip, cam.rotation()); // 바닐라 가정 폴백
                    if (v == null) return;
                    TipRecord rec = recordOf(player);
                    rec.fx = v.x; rec.fy = v.y; rec.fz = v.z; rec.t1p = now; rec.has1p = true;
                    try { rec.bob1p = localBobMatrix(player, capturePartialTicks(mc)); } catch (Throwable ignored) {}
                    try {
                        Matrix4f hp = RenderSystem.getProjectionMatrix();
                        if (hp != null && hp.m00() > 0.05F && hp.m11() > 0.05F && hp.m00() < 50F && hp.m11() < 50F) {
                            rec.proj00_1p = hp.m00(); rec.proj11_1p = hp.m11();
                        }
                    } catch (Throwable ignored) {}
                    // 같은 프레임 손 렌더의 sway·attackAnim 을 함께 저장 → 조회 프레임에서 이 둘만 갈아끼워 1프레임 지연 제거.
                    if (mc.player instanceof LocalPlayer lp) {
                        float[] st = firstPersonHandState(lp, capturePartialTicks(mc));
                        if (st != null) {
                            rec.swayX1p = st[0]; rec.swayY1p = st[1]; rec.atk1p = st[2]; rec.has1pState = true;
                        }
                    }
                    break;
                }
                case THIRD_PERSON_RIGHT_HAND:
                case THIRD_PERSON_LEFT_HAND: {
                    if (local && fpCam) return;                        // 1P 카메라의 로컬 3P 그리기 = 그림자 패스 → 거부
                    // poseStack 이동열과 정확히 같은 소유자 '렌더 위치'(lerpPos = getPosition(partial)) 기준으로 저장한다.
                    float partial = RenderEntityTracker.currentPartial();
                    double px, py, pz;
                    Vec3 eye;
                    if (Float.isFinite(partial)) {
                        Vec3 op = player.getPosition(partial);
                        px = op.x; py = op.y; pz = op.z;
                        eye = player.getEyePosition(partial);
                    } else {
                        px = player.getX(); py = player.getY(); pz = player.getZ();
                        eye = player.getEyePosition(0.0F);
                    }
                    Vector3f rel = captureThirdPersonOwnerRel(poseBefore, leftHand, tip, px, py, pz, cp, eye);
                    if (rel == null) return;
                    TipRecord rec = recordOf(player);
                    rec.tx = rel.x; rec.ty = rel.y; rec.tz = rel.z; rec.t3p = now; rec.has3p = true;
                    break;
                }
                default:
                    return;
            }
        } catch (Throwable ignored) {}
    }

    /**
     * 1인칭 캡처: poseBefore = R_cam · 손 체인 → rodTipFromPose 결과는 메인 카메라 기준 월드.
     * conj(camRot) 를 곱해 뷰 공간으로 저장(조회 때 현재 프레임 카메라 회전을 다시 곱한다).
     * 다른 패스/이상 포즈로 만든 값이면 null.
     */
    public static Vector3f captureFirstPersonView(Matrix4f poseBefore, boolean leftHand, float[] tipPx, Quaternionf camRot) {
        if (poseBefore == null || tipPx == null || camRot == null) return null;
        Vector3f v = rodTipFromPose(poseBefore, true, leftHand, tipPx);
        if (v == null) return null;
        v.rotate(new Quaternionf(camRot).conjugate());
        return isSaneViewTip(v.x, v.y, v.z) ? v : null;
    }

    /** 1인칭 캡처(실제 렌더 경로): MV(모델뷰) × poseStack → 뷰 공간 팁. 바닐라·Iris HandRenderer 모두 정확. */
    public static Vector3f captureFirstPersonViewFromRender(Matrix4f mvTimesPose, boolean leftHand, float[] tipPx) {
        if (mvTimesPose == null || tipPx == null) return null;
        Vector3f v = rodTipFromPose(mvTimesPose, true, leftHand, tipPx);
        if (v == null) return null;
        return isSaneViewTip(v.x, v.y, v.z) ? v : null;
    }

    /** 원근 투영행렬인가(그림자 패스 직교행렬·비정상치 거부). */
    public static boolean isPerspectiveProjection(Matrix4f p) {
        if (p == null) return false;
        try {
            return Math.abs(p.m33()) < 0.1F && Math.abs(p.m23() + 1.0F) < 0.25F
                    && p.m00() > 0.05F && p.m11() > 0.05F && p.m00() < 50F && p.m11() < 50F;
        } catch (Throwable t) { return false; }
    }

    /** 지금 엔티티(월드) 패스의 RenderSystem 투영행렬(원근일 때만). */
    public static Matrix4f activeWorldProjectionOrNull() {
        try {
            Matrix4f p = RenderSystem.getProjectionMatrix();
            if (p == null) return null;
            Matrix4f c = new Matrix4f(p);
            return isPerspectiveProjection(c) ? c : null;
        } catch (Throwable t) { return null; }
    }

    /**
     * 1인칭 손 화면 픽셀 보정 — 손 패스는 FOV=70 고정(+Iris z 스케일) 투영으로 그려지고, 낚싯줄은
     * 월드 투영(options.fov·줌·bob 등)으로 그려진다. 손 패스에서 팁이 찍히는 NDC(nx,ny)=P_h·(x,y)/(−z) 를
     * 현재 월드 투영 P_w 에서 같은 NDC 로 보이는 뷰 벡터로 바꾼다: (x·P00_h/P00_w, y·P11_h/P11_w, z).
     *   ★ 원근 투영이 아니면(그림자 패스 등) 원래 벡터 그대로.
     */
    public static Vector3f compensateViewForWorldProjection(Vector3f viewHand, float p00h, float p11h, Matrix4f worldProj) {
        if (viewHand == null) return null;
        if (!(p00h > 0.05F && p11h > 0.05F && p00h < 50F && p11h < 50F) || !isPerspectiveProjection(worldProj)) return viewHand;
        float kx = p00h / worldProj.m00();
        float ky = p11h / worldProj.m11();
        if (!(kx > 0.05F && kx < 20F && ky > 0.05F && ky < 20F)) return viewHand;
        return new Vector3f(viewHand.x * kx, viewHand.y * ky, viewHand.z);
    }

    /**
     * 1P 최종 배치 — 손 체인 뷰 벡터 vNoBob(=M_now·D·l)을 '이번 프레임 손 패스가 그리는 화면 픽셀'에
     * 정확히 오도록 현재 월드 투영 P_act 에 맞는 뷰 벡터로 바꾼다.
     *   · 손 패스가 그리는 화면 NDC = P_h · (B_now·vNoBob) 의 x,y / (−z)   (손 FOV 70·Iris z 스케일 → m00/m11 동일)
     *   · 월드 패스 clip = P_act · v_out (P_act = P_world·B_now — bob 포함). 같은 NDC·같은 깊이가 되도록
     *     clip = (nx·w, ny·w, cz, w) 를 P_act⁻¹ 로 되돌려 v_out 을 구한다(깊이 보존).
     *   · 원근 투영이 아니면(그림자 패스) 또는 비정상치면 B_now·vNoBob 그대로.
     */
    public static Vector3f placeAtHandNdc(Vector3f vNoBob, Matrix4f bNow, float p00h, float p11h, Matrix4f pAct) {
        if (vNoBob == null) return null;
        Vector3f u = (bNow == null) ? new Vector3f(vNoBob) : bNow.transformPosition(new Vector3f(vNoBob));
        if (!isPerspectiveProjection(pAct)) return u;
        if (!(p00h > 0.05F && p11h > 0.05F && p00h < 50F && p11h < 50F)) return u;
        float d = -u.z;
        if (!(d > 0.02F)) return u;
        float nx = p00h * u.x / d, ny = p11h * u.y / d;
        if (!(Float.isFinite(nx) && Float.isFinite(ny)) || Math.abs(nx) > 20.0F || Math.abs(ny) > 20.0F) return u;
        try {
            Vector4f c = pAct.transform(new Vector4f(vNoBob.x, vNoBob.y, vNoBob.z, 1.0F));
            float w = c.w;
            if (!(w > 0.02F)) return u;
            Matrix4f inv = new Matrix4f(pAct).invert();
            Vector4f vh = inv.transform(new Vector4f(nx * w, ny * w, c.z, w));
            if (Math.abs(vh.w) < 1.0E-4F) return u;
            Vector3f out = new Vector3f(vh.x / vh.w, vh.y / vh.w, vh.z / vh.w);
            return (Float.isFinite(out.x) && Float.isFinite(out.y) && Float.isFinite(out.z)) ? out : u;
        } catch (Throwable t) {
            return u;
        }
    }

    /**
     * GameRenderer.bobHurt + bobView 와 같은 행렬(B) — 손 패스(Iris MV / 바닐라 poseStack)와 월드 투영 양쪽에 같은 B 가 곱해진다.
     *   B = bobHurt(상처·사망) · bobView(걷기 흔들림, options.bobView).
     */
    public static Matrix4f localBobMatrix(Player p, float partial) {
        Matrix4f m = new Matrix4f();
        if (p == null) return m;
        try {
            float hurt = (float) p.hurtTime - partial;
            if (hurt > 0.0F) {
                float f = hurt / (float) p.hurtDuration;
                f = Mth.sin(f * f * f * f * (float) Math.PI);
                float dir = (float) p.getHurtDir();
                m.rotate(new Quaternionf().rotationY(-dir * DEG));
                float tilt = -f * 14.0F;
                try {
                    Minecraft mc = Minecraft.getInstance();
                    if (mc != null && mc.options != null) tilt *= mc.options.damageTiltStrength().get().floatValue();
                } catch (Throwable ignored) {}
                m.rotate(new Quaternionf().rotationZ(tilt * DEG));
                m.rotate(new Quaternionf().rotationY(dir * DEG));
            }
            if (p.isDeadOrDying()) {
                float f2 = Math.min((float) p.deathTime + partial, 20.0F);
                m.rotate(new Quaternionf().rotationZ((40.0F - 8000.0F / (f2 + 200.0F)) * DEG));
            }
            boolean bobOn = true;
            try {
                Minecraft mc = Minecraft.getInstance();
                if (mc != null && mc.options != null) bobOn = mc.options.bobView().get().booleanValue();
            } catch (Throwable ignored) {}
            if (bobOn) {
                float f3 = p.walkDist - p.walkDistO;
                float f4 = -(p.walkDist + f3 * partial);
                float f5 = Mth.lerp(partial, p.oBob, p.bob);
                m.translate(Mth.sin(f4 * (float) Math.PI) * f5 * 0.5F, -Math.abs(Mth.cos(f4 * (float) Math.PI) * f5), 0.0F);
                m.rotate(new Quaternionf().rotationZ(Mth.sin(f4 * (float) Math.PI) * f5 * 3.0F * DEG));
                m.rotate(new Quaternionf().rotationX(Math.abs(Mth.cos(f4 * (float) Math.PI - 0.2F) * f5) * 5.0F * DEG));
            }
        } catch (Throwable ignored) {}
        return m;
    }

    /** 창 가로/세로 비(실패 시 16:9). */
    public static float windowAspect() {
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc != null && mc.getWindow() != null) {
                int w = mc.getWindow().getWidth();
                int h = mc.getWindow().getHeight();
                if (w > 0 && h > 0) return (float) w / (float) h;
            }
        } catch (Throwable ignored) {}
        return 16.0F / 9.0F;
    }

    /**
     * 3인칭 캡처: poseBefore 가 '메인 카메라 기준 월드' 일 때만 통과해 **소유자 렌더 위치 기준 상대 벡터**를 돌려준다.
     *   (a) poseBefore 이동열이 (소유자 렌더 위치 − 메인 카메라) 와 3.5블록 이내 — 그림자 전용 모델뷰(태양 시점)면 여기서 탈락.
     *   (b) 월드 팁(camPos + v) 이 소유자 눈에서 MAX_TIP_DIST(3.5) 이내.
     *   · 반환값 = tipWorld − (px, py, pz) (월드 축). 카메라가 돌아 camPos 가 바뀌어도 소유자 기준이라 불변.
     */
    public static Vector3f captureThirdPersonOwnerRel(Matrix4f poseBefore, boolean leftHand, float[] tipPx,
                                                      double px, double py, double pz, Vec3 camPos, Vec3 eye) {
        if (poseBefore == null || tipPx == null || camPos == null || eye == null) return null;
        if (!poseIsMainCameraRelative(poseBefore, px, py, pz, camPos)) return null;
        Vector3f v = rodTipFromPose(poseBefore, false, leftHand, tipPx);
        if (v == null) return null;
        if (!thirdTipInReach(v.x, v.y, v.z, camPos, eye)) return null;
        double wx = camPos.x + (double) v.x, wy = camPos.y + (double) v.y, wz = camPos.z + (double) v.z;
        return new Vector3f((float) (wx - px), (float) (wy - py), (float) (wz - pz));
    }

    /** 3인칭 poseBefore 이동열이 (플레이어 위치 − 메인 카메라) 와 일치하는가(메인 패스 검증). */
    public static boolean poseIsMainCameraRelative(Matrix4f poseBefore, double px, double py, double pz, Vec3 camPos) {
        if (poseBefore == null || camPos == null) return false;
        // JOML 필드 이름 mXY = X열 Y행 — 이동열은 (m30, m31, m32) (접근자 m30()/m31()/m32())
        double dx = poseBefore.m30() - (px - camPos.x);
        double dy = poseBefore.m31() - (py - camPos.y);
        double dz = poseBefore.m32() - (pz - camPos.z);
        return dx * dx + dy * dy + dz * dz <= MAX_TIP_DIST * MAX_TIP_DIST;
    }

    /** 3인칭 상대 벡터 v(메인 카메라 기준) → 월드 팁이 소유자 눈에서 MAX_TIP_DIST 안인가. */
    public static boolean thirdTipInReach(float rx, float ry, float rz, Vec3 camPos, Vec3 eye) {
        if (camPos == null || eye == null) return false;
        double dx = camPos.x + rx - eye.x;
        double dy = camPos.y + ry - eye.y;
        double dz = camPos.z + rz - eye.z;
        return dx * dx + dy * dy + dz * dz <= MAX_TIP_DIST * MAX_TIP_DIST;
    }

    /** 1인칭 뷰 공간 팁이 사람 손 위치로 말이 되는가(카메라 앞 0.05~2.0블록 · 좌우/상하 ±1.5). */
    public static boolean isSaneViewTip(float x, float y, float z) {
        if (!(Float.isFinite(x) && Float.isFinite(y) && Float.isFinite(z))) return false;
        if (z > VIEW_TIP_MAX_Z || z < VIEW_TIP_MIN_Z) return false;
        if (x < -VIEW_TIP_MAX_XY || x > VIEW_TIP_MAX_XY) return false;
        return y >= -VIEW_TIP_MAX_XY && y <= VIEW_TIP_MAX_XY;
    }

    // ════════════════════════════════════════════════════════════════
    //  조회
    // ════════════════════════════════════════════════════════════════
    /**
     * 캡처된 실제 렌더 팁의 월드 좌표. 검증(슬롯 분리 · TTL · sanity · 3.5블록 클램프)을 통과한 경우에만 non-null.
     *   · 로컬 + 1인칭 카메라  → 1P 슬롯만 읽는다(3P 슬롯 읽지 않음).
     *   · 로컬 F5(3인칭) · 다른 플레이어 → 3P 슬롯만 읽는다(1P 슬롯 읽지 않음).
     */
    public static Vec3 anchoredTipOrNull(Player owner, float partialTicks) {
        if (owner == null) return null;
        try {
            if (!holdsOurRod(owner)) return null;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.player == null) return null;
            Camera cam = mainCamera();
            if (cam == null) return null;
            Vec3 cp = cam.getPosition();
            if (cp == null) return null;
            UUID uuid = owner.getUUID();
            if (uuid == null) return null;
            TipRecord rec = CAPTURES.get(uuid);
            boolean local = owner == mc.player;
            boolean fpCam = isFirstPersonCamera(mc);
            Vec3 eye = owner.getEyePosition(partialTicks);
            Vec3 ownerPos = owner.getPosition(partialTicks);
            // 1P: 직전 프레임 캡처의 sway·스윙을 현재 프레임 값으로 갈아끼워 1프레임 지연(회전 시 줄이 로드 끝보다 늦게 따라옴) 제거.
            //     + 손 패스(FOV 70·Iris) 화면 픽셀을 현재 월드 투영에서 같은 픽셀로 보이게 보정.
            if (local && fpCam && rec != null && rec.has1p) {
                Matrix4f bCap = rec.bob1p;
                Vector3f cur = new Vector3f(rec.fx, rec.fy, rec.fz);
                // 캡처의 bob(B)을 벗겨 순수 손 체인(M_cap·D·l)으로 되돌린다 — 월드 투영에 이미 B_now 가 들어 있으므로.
                if (bCap != null) { try { cur = new Matrix4f(bCap).invert().transformPosition(cur); } catch (Throwable ignored) {} }
                if (rec.has1pState && mc.player instanceof LocalPlayer lp) {
                    float[] nowState = firstPersonHandState(lp, partialTicks);
                    if (nowState != null) {
                        Vector3f c = correctFirstPersonViewForNow(cur.x, cur.y, cur.z, firstPersonRightArm(owner),
                                rec.atk1p, rec.swayX1p, rec.swayY1p, nowState[2], nowState[0], nowState[1]);
                        if (c != null) cur = c;
                    }
                }
                float p00h = rec.proj00_1p, p11h = rec.proj11_1p;
                if (!(p00h > 0.05F && p11h > 0.05F)) { // 투영 미기록(옛 캡처·테스트) → 손 FOV 70 기본값
                    p11h = 1.0F / (float) Math.tan(35.0 * DEG);
                    p00h = p11h / windowAspect();
                }
                Matrix4f bNow = localBobMatrix(owner, partialTicks);
                Vector3f comp = placeAtHandNdc(cur, bNow, p00h, p11h, activeWorldProjectionOrNull());
                if (comp != null) {
                    TipRecord tmp = new TipRecord();
                    tmp.has1p = true; tmp.t1p = rec.t1p;
                    tmp.fx = comp.x; tmp.fy = comp.y; tmp.fz = comp.z;
                    rec = tmp;
                }
            }
            return resolveWorldFromSlots(local, fpCam, rec, System.nanoTime(), cam.rotation(), cp, eye, ownerPos);
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * 순수 조회 로직(단위 테스트 가능):
     *   local && firstPersonCamera → 1P 슬롯(뷰 공간) × camRot + camPos.
     *   그 외 → 3P 슬롯(소유자 렌더 위치 기준 상대) + ownerPos(현재 프레임 lerpPos). **camPos·camRot 를 쓰지 않는다.**
     * TTL 초과·비정상 값·눈에서 MAX_TIP_DIST 초과 → null(호출측이 수학 폴백).
     */
    public static Vec3 resolveWorldFromSlots(boolean local, boolean firstPersonCamera, TipRecord rec, long now,
                                             Quaternionf camRot, Vec3 camPos, Vec3 ownerEye, Vec3 ownerPos) {
        if (rec == null || camRot == null || camPos == null || ownerPos == null) return null;
        if (local && firstPersonCamera) {
            if (!rec.has1p) return null;
            long age = now - rec.t1p;
            if (age < 0 || age > CAPTURE_TTL_NS) return null;
            if (!isSaneViewTip(rec.fx, rec.fy, rec.fz)) return null;
            Vector3f p = new Vector3f(rec.fx, rec.fy, rec.fz);
            p.rotate(camRot);
            Vec3 out = new Vec3(camPos.x + p.x, camPos.y + p.y, camPos.z + p.z);
            return inReach(out, ownerEye) ? out : null;
        }
        if (!rec.has3p) return null;
        long age = now - rec.t3p;
        if (age < 0 || age > CAPTURE_TTL_NS) return null;
        Vec3 out = new Vec3(ownerPos.x + rec.tx, ownerPos.y + rec.ty, ownerPos.z + rec.tz);
        return inReach(out, ownerEye) ? out : null;
    }

    public static boolean inReach(Vec3 p, Vec3 eye) {
        if (p == null) return false;
        if (!(Double.isFinite(p.x) && Double.isFinite(p.y) && Double.isFinite(p.z))) return false;
        if (eye == null) return true;
        return p.distanceToSqr(eye) <= MAX_TIP_DIST * MAX_TIP_DIST;
    }

    /**
     * 낚싯줄 시작점 최종 해석: ① 검증된 캡처 → ② owner 기반 수학 폴백 → ③ 최종 클램프(눈에서 3.5블록) → ④ 눈 앞 0.35블록.
     * 우리 커스텀 낚싯대를 들지 않았으면 null(바닐라 유지).
     */
    public static Vec3 resolveTipOrNull(Player owner, float partialTicks) {
        if (owner == null) return null;
        if (!holdsOurRod(owner)) return null;
        Vec3 eye = null;
        try { eye = owner.getEyePosition(partialTicks); } catch (Throwable ignored) {}
        Vec3 tip = anchoredTipOrNull(owner, partialTicks);              // ① 검증된 캡처
        if (tip == null) tip = fallbackTipOrNull(owner, partialTicks);  // ② 수학 폴백(owner 기반)
        if (tip != null && inReach(tip, eye)) return tip;               // ③ 최종 안전 클램프
        return safeFallback(owner, partialTicks);                       // ④ 눈 앞 0.35
    }

    /** 수학 폴백: 로컬 1인칭이면 sway·swing 포함 정적식, 그 외에는 바닐라 3인칭 손 위치. */
    public static Vec3 fallbackTipOrNull(Player owner, float partialTicks) {
        if (owner == null) return null;
        Vec3 p = firstPersonTipOrNull(owner, partialTicks);
        if (p != null) return p;
        return thirdPersonHand(owner, partialTicks);
    }

    /** 최후 안전값 — 소유자 눈 앞 0.35블록(절대 하늘로 나가지 않는다). */
    public static Vec3 safeFallback(Player owner, float partialTicks) {
        try {
            Vec3 eye = owner.getEyePosition(partialTicks);
            Vec3 look = owner.getLookAngle();
            return new Vec3(eye.x + look.x * 0.35, eye.y + look.y * 0.35 - 0.15, eye.z + look.z * 0.35);
        } catch (Throwable t) {
            return owner != null ? owner.position() : Vec3.ZERO;
        }
    }

    /** 순수 계산(테스트용): renderStatic 직전 pose 행렬 × [ItemTransform.apply(leftHand) · translate(−0.5)] × 모델 팁(px). */
    public static Vector3f rodTipFromPose(Matrix4f poseBefore, boolean firstPerson, boolean leftHand, float[] tipPx) {
        if (poseBefore == null || tipPx == null) return null;
        Matrix4f m = new Matrix4f(poseBefore);
        applyRodDisplay(m, firstPerson, leftHand);
        return m.transformPosition(new Vector3f(tipPx[0] / 16.0F - 0.5F, tipPx[1] / 16.0F - 0.5F, tipPx[2] / 16.0F - 0.5F));
    }

    /** ItemTransform.apply(leftHand, poseStack) + ItemRenderer.render 의 translate(-0.5,-0.5,-0.5). */
    public static void applyRodDisplay(Matrix4f m, boolean firstPerson, boolean leftHand) {
        float rx = firstPerson ? FP_ROT_X : TP_ROT_X;
        float ry = firstPerson ? FP_ROT_Y : TP_ROT_Y;
        float rz = firstPerson ? FP_ROT_Z : TP_ROT_Z;
        float tx = (firstPerson ? FP_TRANS_X : TP_TRANS_X) * 0.0625F;
        float ty = (firstPerson ? FP_TRANS_Y : TP_TRANS_Y) * 0.0625F;
        float tz = (firstPerson ? FP_TRANS_Z : TP_TRANS_Z) * 0.0625F;
        float sc = firstPerson ? FP_SCALE : TP_SCALE;
        m.translate(tx, ty, tz);
        m.rotate(new Quaternionf().rotationXYZ(rx * DEG, ry * DEG, rz * DEG));
        m.scale(sc, sc, sc);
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

    private static boolean isFirstPersonCamera(Minecraft mc) {
        try {
            return mc != null && mc.options != null && mc.options.getCameraType() != null
                    && mc.options.getCameraType().isFirstPerson();
        } catch (Throwable t) {
            return false;
        }
    }

    /** 캐스팅(모델 overrides cast) 판정. */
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

    public static boolean isOurRod(ItemStack st) {
        return baseIndex(pathOf(st)) >= 0;
    }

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
    public static Vec3 firstPersonTipOrNull(Player owner, float partialTicks) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || owner == null || mc.player == null || owner != mc.player) return null;
        if (!isFirstPersonCamera(mc)) return null;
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
        // 손 FOV 70 고정 → 현재 월드 투영(FOV/줌/bob) 화면 픽셀 보정
        float p11h = 1.0F / (float) Math.tan(35.0 * DEG);
        Vector3f placed = placeAtHandNdc(p, localBobMatrix(player, partialTicks), p11h / windowAspect(), p11h, activeWorldProjectionOrNull());
        if (placed != null) p = placed;
        try { p.rotate(cam.rotation()); } catch (Throwable t) { return null; }
        return new Vec3(cp.x + p.x, cp.y + p.y, cp.z + p.z);
    }

    public static float[] firstPersonViewTip(float[] tipPx, boolean rightArm) {
        return firstPersonViewTip(tipPx, rightArm, 0.0F, 0.0F, 0.0F);
    }

    /** 1인칭에서 낚싯대를 든 팔이 오른팔인가 — firstPersonTipOrNull 과 같은 규칙. */
    public static boolean firstPersonRightArm(Player owner) {
        try {
            boolean mainRight = owner.getMainArm() == HumanoidArm.RIGHT;
            if (owner.getMainHandItem().getItem() instanceof FishingRodItem) return mainRight;
            return !mainRight;
        } catch (Throwable t) {
            return true;
        }
    }

    /**
     * 손 렌더(renderHandsWithItems · renderArmWithItem)와 같은 식으로, 1인칭 손 체인의 **카메라·스윙 의존 값**을 구한다.
     *   [0] swayX(도) = (getViewXRot(partial) − lerp(xBobO,xBob)) · 0.1
     *   [1] swayY(도) = (getViewYRot(partial) − lerp(yBobO,yBob)) · 0.1
     *   [2] attackAnim = getAttackAnim(partial)
     */
    public static float[] firstPersonHandState(LocalPlayer lp, float partial) {
        if (lp == null) return null;
        try {
            float xb = Mth.lerp(partial, lp.xBobO, lp.xBob);
            float yb = Mth.lerp(partial, lp.yBobO, lp.yBob);
            float sx = (lp.getViewXRot(partial) - xb) * 0.1F;
            float sy = (lp.getViewYRot(partial) - yb) * 0.1F;
            float atk = lp.getAttackAnim(partial);
            return new float[] { sx, sy, atk };
        } catch (Throwable t) {
            return null;
        }
    }

    /**
     * 1인칭 손 체인의 '카메라·스윙 의존' 부분 행렬:
     *   M(t) = Rx(swayX)·Ry(swayY) · T_swing(atk) · T_arm · R_attack(atk)
     * renderHandsWithItems / renderArmWithItem(else 가지만 해당 — 낚싯대) / applyItemArmAttackTransform 순서 그대로.
     */
    public static Matrix4f firstPersonHandMatrix(boolean rightArm, float attackAnim, float swayX, float swayY) {
        int side = rightArm ? 1 : -1;
        Matrix4f m = new Matrix4f();
        if (swayX != 0.0F) m.rotate(new Quaternionf().rotationX(swayX * DEG));
        if (swayY != 0.0F) m.rotate(new Quaternionf().rotationY(swayY * DEG));
        if (!(attackAnim > 1.0E-4F)) attackAnim = 0.0F;
        float sw1 = 0.0F, sw2 = 0.0F, sw3 = 0.0F;
        if (attackAnim > 0.0F) {
            float root = (float) Math.sqrt(attackAnim);
            sw1 = Mth.sin(root * (float) Math.PI);
            sw2 = Mth.sin(root * (float) Math.PI * 2.0F);
            sw3 = Mth.sin(attackAnim * (float) Math.PI);
            m.translate(side * -0.4F * sw1, 0.2F * sw2, -0.2F * sw3);
        }
        m.translate(side * ARM_X, ARM_Y, ARM_Z);
        if (attackAnim > 0.0F) {
            float fs = Mth.sin(attackAnim * attackAnim * (float) Math.PI);
            m.rotate(new Quaternionf().rotationY(side * (45.0F + fs * -20.0F) * DEG));
            m.rotate(new Quaternionf().rotationZ(side * sw1 * -20.0F * DEG));
            m.rotate(new Quaternionf().rotationX(sw1 * -80.0F * DEG));
            m.rotate(new Quaternionf().rotationY(side * -45.0F * DEG));
        }
        return m;
    }

    /**
     * 1P 캡처(이전 프레임)의 뷰 공간 팁을 **현재 프레임의 sway·스윙**으로 회전 보정한다.
     *   결과 = M(now) · M(cap)⁻¹ · L_cap  (M = firstPersonHandMatrix).
     *   팔·디스플레이 변환과 bobView·bobHurt 는 캡처에 이미 들어 있고 프레임 간 변화가 미미하므로 그대로 둔다.
     */
    public static Vector3f correctFirstPersonViewForNow(float fx, float fy, float fz, boolean rightArm,
                                                        float capAtk, float capSwayX, float capSwayY,
                                                        float nowAtk, float nowSwayX, float nowSwayY) {
        if (!(Float.isFinite(fx) && Float.isFinite(fy) && Float.isFinite(fz))) return null;
        try {
            Matrix4f cap = firstPersonHandMatrix(rightArm, capAtk, capSwayX, capSwayY);
            Matrix4f delta = firstPersonHandMatrix(rightArm, nowAtk, nowSwayX, nowSwayY).mul(cap.invert());
            return delta.transformPosition(new Vector3f(fx, fy, fz));
        } catch (Throwable t) {
            return null;
        }
    }

    private static float capturePartialTicks(Minecraft mc) {
        try {
            if (mc != null && mc.getTimer() != null) {
                return mc.getTimer().getGameTimeDeltaPartialTick(true);
            }
        } catch (Throwable ignored) {}
        return 0.0F;
    }

    public static float[] firstPersonViewTip(float[] tipPx, boolean rightArm, float attackAnim, float swayX, float swayY) {
        int side = rightArm ? 1 : -1;
        Vector3f p = new Vector3f(tipPx[0] / 16.0F - 0.5F, tipPx[1] / 16.0F - 0.5F, tipPx[2] / 16.0F - 0.5F);
        p.mul(FP_SCALE);
        p.rotate(new Quaternionf().rotationXYZ(FP_ROT_X * DEG, FP_ROT_Y * DEG, FP_ROT_Z * DEG));
        p.add(FP_TRANS_X * 0.0625F, FP_TRANS_Y * 0.0625F, FP_TRANS_Z * 0.0625F);

        float sw1 = 0.0F, sw2 = 0.0F, sw3 = 0.0F;
        if (attackAnim > 1.0E-4F) {
            float root = (float) Math.sqrt(attackAnim);
            sw1 = Mth.sin(root * (float) Math.PI);
            sw2 = Mth.sin(root * (float) Math.PI * 2.0F);
            sw3 = Mth.sin(attackAnim * (float) Math.PI);
            float fs = Mth.sin(attackAnim * attackAnim * (float) Math.PI);
            p.rotate(new Quaternionf().rotationY(side * -45.0F * DEG));
            p.rotate(new Quaternionf().rotationX(sw1 * -80.0F * DEG));
            p.rotate(new Quaternionf().rotationZ(side * sw1 * -20.0F * DEG));
            p.rotate(new Quaternionf().rotationY(side * (45.0F + fs * -20.0F) * DEG));
        }
        p.add(side * ARM_X, ARM_Y, ARM_Z);
        if (attackAnim > 1.0E-4F) {
            p.add(side * -0.4F * sw1, 0.2F * sw2, -0.2F * sw3);
        }
        if (swayX != 0.0F || swayY != 0.0F) {
            p.rotate(new Quaternionf().rotationY(swayY * DEG));
            p.rotate(new Quaternionf().rotationX(swayX * DEG));
        }
        return new float[] { p.x, p.y, p.z };
    }

    public static float[] tipPxForTest(int baseIdx, boolean cast) {
        return TIP_PX[baseIdx][cast ? 1 : 0].clone();
    }

    public static String baseNameForTest(int baseIdx) {
        return BASES[baseIdx];
    }

    /** 3인칭 폴백 — 바닐라 FishingHookRenderer.getPlayerHandPos 3인칭 식(몸 기준 손 추정). */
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

    public static int lineColor(String lineBase) {
        if (lineBase == null) return 0xE8F0F0;
        if (lineBase.equals("line_mono")) return 0xEAFF3C;
        if (lineBase.equals("line_pe")) return 0x6ED65A;
        if (lineBase.equals("line_fluoro")) return 0xC6ECFA;
        if (lineBase.equals("line_titanium")) return 0xE8D48A;
        return 0xE8F0F0;
    }

    public static int rodLevel(ItemStack stack) {
        try { return RaksFishingRodItem.rodLevelOf(stack); } catch (Throwable t) { return 0; }
    }

    static void noop(PoseStack ps) {}
}
