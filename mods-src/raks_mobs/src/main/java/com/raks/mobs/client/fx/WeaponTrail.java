package com.raks.mobs.client.fx;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.ItemRenderer;
import net.minecraft.client.resources.model.BakedModel;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 실시간 칼날 궤적 「검선」 리본 트레일 (2026-12-24 신규).
 *
 *  · 스윙이 진행되는 매 렌더 프레임마다 현재 1인칭/3인칭 손에 든 무기의
 *    칼밑동(base)~칼끝(tip) 두 점을 월드 좌표로 샘플링해 버퍼에 쌓는다.
 *  · RaksFxRenderer 가 그 샘플들을 이어 붙여 칼날 바로 뒤를 따라오는 얇고 날카로운 리본을 그린다.
 *    (기존에는 스윙이 끝난 뒤 서버 패킷이 늦게 도착해 허공에 동떨어진 호가 뜨는 문제가 있었다.)
 *  · 샘플 좌표:
 *      - 1인칭(RenderHandEvent)은 뷰 공간 → 카메라 회전·위치로 월드 변환
 *      - 3인칭(ItemInHandLayer)은 이미 카메라 상대 월드 좌표 → 카메라 위치만 더한다
 *  · 엔티티(손)별로 Trail 을 따로 둔다(쌍도 좌우 손 교차).
 *  · 수명 LIFE_NS(≈130ms) 가 지난 샘플은 자연 소멸 — 스윙이 끝나면 잔상만 남기고 사라진다.
 */
public final class WeaponTrail {
    private WeaponTrail() {}

    /** 샘플 생존 시간 — 마지막 130ms 의 궤적만 리본으로 보인다. */
    public static final long LIFE_NS = 130_000_000L;
    /** 새 스윙 판정 갭 — 이 시간 이상 샘플이 없으면 다른 스윙으로 보고 버퍼를 비운다. */
    private static final long SWING_GAP_NS = 95_000_000L;
    private static final int MAX_SAMPLES = 24;

    /** (폴백) 무기군(wk)별 칼밑동·칼끝 높이 (모델 px — 16px = 1블록, 아이템 중앙 8,8,8). */
    private static final float[][] BLADE = {
            {2.0F, 16.5F},   // 0 한손검
            {4.0F, 16.5F},   // 1 대검
            {3.0F, 14.0F},   // 2 단검·쌍도
            {1.0F, 18.0F},   // 3 창·도끼창
            {4.0F, 15.0F},   // 4 둔기·망치
            {1.0F, 17.0F}    // 5 지팡이·마도서
    };

    /** 커스텀 3D 무기 실제 메쉬 기준 칼밑동(가드 직후)~칼끝 (모델 px). */
    private static final float[] NOVICE_SPAN = {8.0F, 4.03F, 8.0F, 7.90F, 16.68F, 8.0F};
    private static final float[] WARRIOR_SPAN = {8.16F, 7.84F, 8.0F, 23.0F, 22.5F, 8.0F};
    private static final float[] ROGUE_SPAN = {9.86F, 8.71F, 8.0F, 22.5F, 22.5F, 8.0F};
    private static final float[] CRESCENT_SPAN = {8.50F, 6.10F, 8.0F, 6.00F, 15.70F, 8.0F};
    private static final float[] STAFF_SPAN = {3.80F, 3.20F, 8.0F, 21.0F, 22.0F, 8.0F};

    /** 아이템 id 별 실제 칼날 span(px). 없으면 null → BLADE[wk] 폴백. */
    private static float[] bladeSpanOf(String id) {
        if (id == null) return null;
        String s = id.toLowerCase();
        if (s.endsWith("novice_wooden_sword")) return NOVICE_SPAN;
        if (s.endsWith("warrior_sword")) return WARRIOR_SPAN;
        if (s.endsWith("rogue_dagger")) return ROGUE_SPAN;
        if (s.endsWith("crescent_twin_daggers")) return CRESCENT_SPAN;
        if (s.endsWith("mage_staff")) return STAFF_SPAN;
        return null;
    }

    /** 비정상 점프(순간이동·시점 전환) 스파이크 컷 거리(블록). */
    private static final double MAX_JUMP = 2.0D;
    private static final float MAX_JUMP2 = (float) (MAX_JUMP * MAX_JUMP);

    public static final class Sample {
        public final float bx, by, bz;   // 칼밑동 (월드)
        public final float tx, ty, tz;   // 칼끝 (월드)
        public final long ns;
        public final float hand;         // 0 오른손 · 1 왼손

        Sample(float bx, float by, float bz, float tx, float ty, float tz, long ns, float hand) {
            this.bx = bx; this.by = by; this.bz = bz;
            this.tx = tx; this.ty = ty; this.tz = tz;
            this.ns = ns; this.hand = hand;
        }
    }

    public static final class Trail {
        public final int entityId;
        public volatile int wk;
        /** true = 1인칭(화면/view 공간) 샘플 — 카메라 회전과 무관하게 화면에 붙어 그려진다. */
        public volatile boolean viewSpace;
        public final List<Sample> samples = new ArrayList<>();
        volatile long lastNs;

        Trail(int entityId, int wk) {
            this.entityId = entityId;
            this.wk = wk;
        }
    }

    private static final Map<Integer, Trail> TRAILS = new ConcurrentHashMap<>();
    private static volatile long lastSampleNs = 0L;
    private static volatile long frameStampNs = 0L;

    private static int clampWk(double wk) {
        int w = (int) Math.floor(wk);
        if (w < 0) return 0;
        if (w > 5) return 5;
        return w;
    }

    /** 이 프레임에서 한 번만 호출 — 프레임 스탬프 갱신(중복 샘플 방지용). */
    public static void beginFrame(long nowNs) {
        frameStampNs = nowNs;
    }

    public static long frameStamp() {
        return frameStampNs;
    }

    public static void push(int entityId, int wk, double bx, double by, double bz,
                            double tx, double ty, double tz, float hand, long nowNs) {
        push(entityId, wk, bx, by, bz, tx, ty, tz, hand, nowNs, false);
    }

    /**
     * @param viewSpace true 면 좌표가 화면(view) 공간(카메라 상대, +x 오른쪽 · +y 위 · −z 전방).
     *                  1인칭 손은 화면에 고정돼 보이므로, 월드가 아니라 view 공간으로 쌓아야
     *                  시점을 돌려도 검선 리본이 칼날에 그대로 붙어 있다.
     */
    public static void push(int entityId, int wk, double bx, double by, double bz,
                            double tx, double ty, double tz, float hand, long nowNs, boolean viewSpace) {
        try {
            Trail t = TRAILS.computeIfAbsent(entityId, k -> new Trail(k, wk));
            t.wk = clampWk(wk);
            t.viewSpace = viewSpace;
            synchronized (t.samples) {
                if (nowNs - t.lastNs > SWING_GAP_NS) t.samples.clear();
                if (!t.samples.isEmpty()) {
                    // 직전 프레임과 2블록 넘게 튀면(텔레포트·시점 전환) 이전 궤적을 끊고 새로 시작
                    Sample last = t.samples.get(t.samples.size() - 1);
                    float dx = (float) bx - last.bx, dy = (float) by - last.by, dz = (float) bz - last.bz;
                    float d2 = dx * dx + dy * dy + dz * dz;
                    float ex = (float) tx - last.tx, ey = (float) ty - last.ty, ez = (float) tz - last.tz;
                    float e2 = ex * ex + ey * ey + ez * ez;
                    if (d2 > MAX_JUMP2 || e2 > MAX_JUMP2) t.samples.clear();
                }
                t.samples.add(new Sample((float) bx, (float) by, (float) bz, (float) tx, (float) ty, (float) tz, nowNs, hand));
                while (t.samples.size() > MAX_SAMPLES) t.samples.remove(0);
            }
            t.lastNs = nowNs;
            lastSampleNs = nowNs;
        } catch (Throwable ignored) {}
    }

    public static void prune(long nowNs) {
        try {
            for (Trail t : TRAILS.values()) {
                synchronized (t.samples) {
                    while (!t.samples.isEmpty() && nowNs - t.samples.get(0).ns > LIFE_NS) t.samples.remove(0);
                }
            }
            TRAILS.entrySet().removeIf(e -> {
                Trail t = e.getValue();
                boolean empty;
                synchronized (t.samples) { empty = t.samples.isEmpty(); }
                return empty && nowNs - t.lastNs > 400_000_000L;
            });
        } catch (Throwable ignored) {}
    }

    /** 최근에 샘플이 들어왔는가 — 기존 정적 참격 아크(FX_SLASH)를 대체할지 판단. */
    public static boolean isActive(long nowNs) {
        return lastSampleNs > 0L && nowNs - lastSampleNs < LIFE_NS + 40_000_000L;
    }

    public static Collection<Trail> trails() {
        return new ArrayList<>(TRAILS.values());
    }

    public static int activeTrailCount(long nowNs) {
        int n = 0;
        for (Trail t : TRAILS.values()) {
            synchronized (t.samples) {
                if (t.samples.size() >= 2 && nowNs - t.lastNs < LIFE_NS + 40_000_000L) n++;
            }
        }
        return n;
    }

    public static void clear() {
        TRAILS.clear();
        lastSampleNs = 0L;
    }

    /** 한 엔티티(손)의 트레일만 즉시 비운다 — 새 스윙 시작 시 호출. */
    public static void clearEntity(int entityId) {
        try {
            Trail t = TRAILS.get(entityId);
            if (t != null) {
                synchronized (t.samples) { t.samples.clear(); }
                t.lastNs = 0L;
            }
        } catch (Throwable ignored) {}
    }

    /**
     * 현재 손에 든 아이템의 포즈(PoseStack)에서 칼밑동·칼끝을 월드 좌표로 뽑아 샘플로 쌓는다.
     *
     * @param pose    무기를 그리기 직전의 PoseStack (1인칭: 뷰 공간 / 3인칭: 카메라 상대 월드)
     * @param ctx     무기 표시 컨텍스트(1인칭/3인칭 · 좌/우)
     * @param left    왼손 여부
     * @param wk      무기군 (RaksFx.WC_*)
     * @param entityId 트레일 주인 엔티티 id
     */
    public static void sampleFromPose(Minecraft mc, PoseStack pose, ItemStack stack, ItemDisplayContext ctx,
                                      boolean left, int wk, int entityId) {
        sampleFromPose(mc, pose, stack, ctx, left, wk, entityId, false);
    }

    /**
     * @param viewSpace true = 1인칭(RenderHandEvent) — view 좌표를 그대로 쌓는다(카메라 위치·회전 미적용).
     */
    public static void sampleFromPose(Minecraft mc, PoseStack pose, ItemStack stack, ItemDisplayContext ctx,
                                      boolean left, int wk, int entityId, boolean viewSpace) {
        try {
            if (mc == null || mc.level == null || pose == null || stack == null || stack.isEmpty()) return;
            long now = System.nanoTime();
            // 한 프레임에 같은 엔티티·손이 두 번 불려도 샘플은 하나만(1프레임 1샘플)
            Vector3f base, tip;
            PoseStack tmp = new PoseStack();
            tmp.last().pose().set(pose.last().pose());
            ItemRenderer ir = mc.getItemRenderer();
            BakedModel model = ir.getModel(stack, mc.level, mc.player, 0);
            if (model != null) {
                // 2026-12-25: neoforge:separate_transforms 모델(초승달 쌍단검 — 손별 R/L 모델)은
                //   NeoForge 가 BakedModel 에 추가한 applyTransform 이 표시 컨텍스트별 모델의 변환을 적용한다.
                //   (컴파일 클래스패스는 바닐라 MC jar 라 패치된 메서드가 직접 보이지 않아 리플렉션으로 부른다.
                //    일반 모델에서는 getTransforms().getTransform(ctx).apply 와 같은 결과.)
                boolean applied = false;
                try {
                    java.lang.reflect.Method am = BakedModel.class.getMethod("applyTransform",
                            ItemDisplayContext.class, PoseStack.class, boolean.class);
                    am.invoke(model, ctx, tmp, left);
                    applied = true;
                } catch (Throwable ignored) {}
                if (!applied && model.getTransforms() != null) {
                    model.getTransforms().getTransform(ctx).apply(left, tmp);
                }
            }
            Matrix4f m = tmp.last().pose();
            int w = clampWk(wk);
            // ── 2026-12-25 좌표 수정 ──
            //   실제 렌더 경로: pose · displayTransform · Trans(-0.5 블록 = 아이템 중앙 8px) · (모델 px / 16).
            //   기존 코드는 (0, baseY, 0) px 를 그대로 transformPosition 에 넣어 블록 단위로 해석 → 16배 폭주(수 블록~10블록 굵은 광선).
            String itemId = "";
            try { itemId = com.raks.mobs.client.combat.CombatRenderHelper.itemIdOf(stack); } catch (Throwable ignored) {}
            float[] span = bladeSpanOf(itemId);
            float bxp, byp, bzp, txp, typ, tzp;
            if (span != null) {
                bxp = span[0]; byp = span[1]; bzp = span[2];
                txp = span[3]; typ = span[4]; tzp = span[5];
            } else {
                bxp = 8.0F; byp = BLADE[w][0]; bzp = 8.0F;
                txp = 8.0F; typ = BLADE[w][1]; tzp = 8.0F;
            }
            base = m.transformPosition(new Vector3f((bxp - 8.0F) / 16.0F, (byp - 8.0F) / 16.0F, (bzp - 8.0F) / 16.0F));
            tip = m.transformPosition(new Vector3f((txp - 8.0F) / 16.0F, (typ - 8.0F) / 16.0F, (tzp - 8.0F) / 16.0F));
            Camera cam = mc.gameRenderer == null ? null : mc.gameRenderer.getMainCamera();
            if (cam == null) return;
            Vec3 camPos = cam.getPosition();
            boolean firstPerson = (ctx == ItemDisplayContext.FIRST_PERSON_LEFT_HAND || ctx == ItemDisplayContext.FIRST_PERSON_RIGHT_HAND);
            double bx, by, bz, tx, ty, tz;
            if (firstPerson && viewSpace) {
                // 1인칭 — 화면(view) 공간 그대로. RaksFxRenderer 가 그릴 때 현재 카메라 회전만 곱한다.
                bx = base.x; by = base.y; bz = base.z;
                tx = tip.x; ty = tip.y; tz = tip.z;
            } else if (firstPerson) {
                Quaternionf q = cam.rotation();
                Vector3f wb = new Vector3f(base).rotate(q);
                Vector3f wt = new Vector3f(tip).rotate(q);
                bx = camPos.x + wb.x; by = camPos.y + wb.y; bz = camPos.z + wb.z;
                tx = camPos.x + wt.x; ty = camPos.y + wt.y; tz = camPos.z + wt.z;
            } else {
                bx = camPos.x + base.x; by = camPos.y + base.y; bz = camPos.z + base.z;
                tx = camPos.x + tip.x; ty = camPos.y + tip.y; tz = camPos.z + tip.z;
            }
            push(entityId, w, bx, by, bz, tx, ty, tz, left ? 1F : 0F, now, firstPerson && viewSpace);
        } catch (Throwable ignored) {}
    }
}
