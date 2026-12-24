package com.raks.mobs.client.fx;

import com.mojang.blaze3d.vertex.ByteBufferBuilder;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.raks.mobs.RaksMobs;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.phys.Vec3;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderLevelStageEvent;
import net.neoforged.neoforge.client.event.ViewportEvent;
import org.joml.Matrix4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * raks_mobs 독자 3D 렌더러 — 다층 패럴랙스 볼텍스 포탈 + 레이드 바닥 장판(바깥→안쪽으로 차오름) + 충격파
 * + RRPG 무기군별 3D 참격 아크.
 *
 *  · RenderLevelStageEvent.AFTER_PARTICLES 에서 world 공간(카메라 상대 좌표)에 직접 그린다.
 *  · 텍스처: assets/raks_mobs/textures/fx/*.png · RenderType.entityTranslucentEmissive(NO_CULL · FULL_BRIGHT).
 *  · 포탈(2026-12-24 대개편): 원형 알파 페이드 텍스처 5장을 카메라 정면 빌보드로 겹쳐 그린다.
 *      halo(뒤) → 심연 코어 나선 볼텍스 → 역회전 안쪽 볼텍스 → 중심 특이점 → 역회전 룬 링 → 부유 포자 입자.
 *      레이어마다 카메라 방향으로 깊이 오프셋(패럴랙스)을 줘 입체감을 내고,
 *      볼텍스 하단은 소울 등불 기둥(y+2) 위로 띄워 기둥 관통을 없앴다(바닥 마법진↔볼텍스는 상승 빛기둥으로 연결).
 *  · 참격(2026-12-24 대개편): 아크를 시선(카메라)에 수직인 평면(오른쪽·위 축)에 세워
 *      1인칭에서 크로스헤어 바로 앞을 가로지르는 초승달 리본으로 보이게 했다.
 *      무기군(wk)별로 색·두께·부가 요소(파편·교차 X·찌르기 스파이크·충격파·별빛)가 다르다.
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class RaksFxRenderer {
    private RaksFxRenderer() {}

    private static final ResourceLocation TEX_PORTAL = rl("portal_vortex.png");
    private static final ResourceLocation TEX_PORTAL_RUNES = rl("portal_ring_runes.png");
    private static final ResourceLocation TEX_PORTAL_HALO = rl("portal_halo.png");
    private static final ResourceLocation TEX_PORTAL_COLUMN = rl("portal_column.png");
    private static final ResourceLocation TEX_PORTAL_MOTE = rl("portal_mote.png");
    private static final ResourceLocation TEX_CIRCLE = rl("telegraph_circle.png");
    private static final ResourceLocation TEX_RING = rl("telegraph_ring.png");
    private static final ResourceLocation TEX_CONE = rl("telegraph_cone.png");
    private static final ResourceLocation TEX_LINE = rl("telegraph_line.png");
    private static final ResourceLocation TEX_SHOCK = rl("impact_shockwave.png");
    // ── RRPG 독자 전투모션 3D 참격 이미지 (고해상도 알파 · tools/generate_combat_fx.py) ──
    private static final ResourceLocation TEX_SLASH = rl("slash_arc.png");
    private static final ResourceLocation TEX_THRUST = rl("thrust_spike.png");
    private static final ResourceLocation TEX_FLASH = rl("hit_flash.png");
    private static final ResourceLocation TEX_SHOCKRING = rl("shock_ring.png");
    private static final ResourceLocation TEX_CRITSPARK = rl("crit_spark.png");
    private static final ResourceLocation TEX_PARRY = rl("parry_ring.png");
    /** 실시간 검선 리본 트레일 — 칼끝 가장자리가 밝은 부드러운 스트리크. */
    private static final ResourceLocation TEX_TRAIL = rl("trail_streak.png");

    private static final Map<ResourceLocation, RenderType> RT = new ConcurrentHashMap<>();
    private static boolean errorLogged = false;

    private static ResourceLocation rl(String file) {
        return ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/fx/" + file);
    }

    private static RenderType type(ResourceLocation tex) {
        return RT.computeIfAbsent(tex, RenderType::entityTranslucentEmissive);
    }

    @SubscribeEvent
    public static void onRenderStage(RenderLevelStageEvent event) {
        if (event == null || event.getStage() != RenderLevelStageEvent.Stage.AFTER_PARTICLES) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.level == null) return;
        try {
            render(event, mc);
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                RaksMobs.LOGGER.error("[raks_mobs] RaksFx 렌더 오류", t);
            }
        }
    }

    /**
     * 미세 임팩트 카메라 흔들림 — RaksFx.shake() 가 켜져 있는 동안(최대 1.2초) 시선 yaw/pitch 에
     * 지수 감쇠 사인 오프셋을 더한다. 절대 마감 시각(nanoTime)만 보고 종료되므로 영구 흔들림 불가.
     */
    @SubscribeEvent
    public static void onCameraAngles(ViewportEvent.ComputeCameraAngles event) {
        if (event == null) return;
        try {
            long now = System.nanoTime();
            long start = RaksFx.shakeStartNs();
            long until = RaksFx.shakeUntilNs();
            if (now >= until || until <= start) return;
            double t = (now - start) / (double) (until - start);
            if (t < 0.0) t = 0.0;
            double env = (1.0 - t) * (1.0 - t);
            double p = RaksFx.shakePowerDeg() * env;
            double el = (now - start) * 1e-9;
            double yaw = Math.sin(el * 131.9) * p;          // ≈ 21Hz
            double pitch = Math.cos(el * 173.3) * p * 0.78;  // ≈ 27.6Hz
            if (Math.abs(yaw) < 0.0005 && Math.abs(pitch) < 0.0005) return;
            event.setYaw((float) (event.getYaw() + yaw));
            event.setPitch((float) (event.getPitch() + pitch));
        } catch (Throwable ignored) {}
    }

    private static void render(RenderLevelStageEvent event, Minecraft mc) {
        long now = System.nanoTime();
        RaksFx.prune(now);
        String dim = RaksFx.getDim();
        Collection<RaksFx.Portal> portals = RaksFx.portals();
        List<RaksFx.Fx> effects = RaksFx.snapshot();

        boolean havePortal = false;
        for (RaksFx.Portal p : portals) {
            if (dim != null && dim.equals(p.dim)) { havePortal = true; break; }
        }
        boolean haveFx = false;
        for (RaksFx.Fx f : effects) {
            if (dim != null && dim.equals(f.dim) && !f.expired(now)) { haveFx = true; break; }
        }
        WeaponTrail.prune(now);
        boolean haveTrail = WeaponTrail.activeTrailCount(now) > 0;
        if (!havePortal && !haveFx && !haveTrail) return;

        Vec3 cam = event.getCamera().getPosition();
        float cx = (float) cam.x, cy = (float) cam.y, cz = (float) cam.z;
        // 카메라 빌보드 기준(오른쪽 · 위) — 참격 플래시·충격파 링·패링 섬광·포탈 레이어가 카메라를 정면으로 본다
        Quaternionf camQ = event.getCamera().rotation();
        Vector3f camRight = new Vector3f(1.0F, 0.0F, 0.0F).rotate(camQ);
        Vector3f camUp = new Vector3f(0.0F, 1.0F, 0.0F).rotate(camQ);
        PoseStack pose = event.getPoseStack();
        ByteBufferBuilder bb = new ByteBufferBuilder(1 << 15);
        MultiBufferSource.BufferSource bs = MultiBufferSource.immediate(bb);
        pose.pushPose();
        try {
            Matrix4f m = pose.last().pose();
            // 1) 포탈 — 다층 패럴랙스 볼텍스 (카메라 정면 빌보드 + 깊이 오프셋 + 부유 포자)
            double tt = now * 1e-9;
            for (RaksFx.Portal p : portals) {
                if (dim == null || !dim.equals(p.dim)) continue;
                float px = (float) (p.x - cx), py = (float) (p.y - cy), pz = (float) (p.z - cz);
                drawPortal(bs, m, p, px, py, pz, camRight, camUp, tt);
            }
            // 2) 장판 · 충격파 · 전투모션 3D 참격
            for (RaksFx.Fx f : effects) {
                if (dim == null || !dim.equals(f.dim) || !f.ready(now) || f.expired(now)) continue;
                drawFx(bs, m, f, now, cx, cy, cz, camRight, camUp);
            }
            // 3) 실시간 칼날 궤적 「검선」 리본 트레일 — 칼날 바로 뒤를 따라온다
            if (haveTrail) {
                for (WeaponTrail.Trail tr : WeaponTrail.trails()) {
                    drawWeaponTrail(bs, m, tr, now, cx, cy, cz);
                }
            }
        } finally {
            pose.popPose();
        }
        bs.endBatch();
        bb.close();
    }

    // ════════════════════════════════════════════════════════════════
    //  포탈 — 다층 패럴랙스 볼텍스 (2026-12-24 대개편)
    // ════════════════════════════════════════════════════════════════
    /**
     * 기존의 1장짜리 사각 평면 소용돌이(UV 회전이 [0,1] 밖으로 넘어가 텍스처가 가장자리에서
     * 늘어나며 네모 모서리가 그대로 보이던 문제 + 소울 등불 기둥 관통)를 다음처럼 다시 그린다.
     *  · 모든 레이어는 원형 알파 페이드가 구워진 텍스처 → 모서리 잘림 0%.
     *  · 회전은 UV 가 아니라 정점(기하)을 돌린다 → 텍스처 clamp 번짐 없음.
     *  · 레이어를 카메라→포탈 방향(법선)으로 앞뒤 오프셋 → 시점을 움직이면 패럴랙스가 생긴다.
     *  · 볼텍스 하단을 y+2.35 로 띄워(y+2 소울 등불 기둥 위) 기둥과 겹치지 않게 하고
     *    바닥 마법진과 볼텍스 사이는 상승 빛기둥(portal_column)으로 잇는다.
     */
    private static void drawPortal(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Portal p,
                                   float px, float py, float pz, Vector3f cr, Vector3f cu, double tt) {
        float r = (float) p.radius;
        float h = (float) p.height;
        float pulse = 0.88F + 0.12F * (float) Math.sin(tt * 3.1 + p.x * 0.7 + p.z * 0.3);
        float halfW = r * 0.88F;
        float vHalf = Math.max(0.85F, h * 0.5F - 0.15F);
        // 입구 포탈(boss_pad)만 소울 등불 기둥(발 y+1 · y+2) 위로 띄워 관통 0 — 퇴장 포탈은 바닥에 붙입니다.
        boolean pillarPad = "boss_pad".equals(p.id);
        float lift = pillarPad ? 2.35F : 0.35F;
        float bottom = py + lift;
        float cy = bottom + vHalf;

        // 카메라 → 포탈 중심 단위 방향 (레이어 깊이 오프셋용)
        float fx0 = px, fy0 = cy, fz0 = pz;
        float fl = (float) Math.sqrt(fx0 * fx0 + fy0 * fy0 + fz0 * fz0);
        if (fl < 1e-4F) { fx0 = 0F; fy0 = 0F; fz0 = -1F; fl = 1F; }
        fx0 /= fl; fy0 /= fl; fz0 /= fl;

        // 0) 바닥 마법진 — 빛무리 + 역회전 룬 링 + 안쪽 소용돌이 (전부 원판, 모서리 없음)
        VertexConsumer ghalo = bs.getBuffer(type(TEX_PORTAL_HALO));
        discRot(ghalo, m, px, py + 0.05F, pz, r * 1.02F * pulse, (float) (-tt * 0.16), 0xFFFFFF, (int) (118 * pulse));
        VertexConsumer grune = bs.getBuffer(type(TEX_PORTAL_RUNES));
        discRot(grune, m, px, py + 0.06F, pz, r * 0.98F, (float) (tt * 0.32), 0xFFFFFF, (int) (232 * pulse));
        VertexConsumer gswirl = bs.getBuffer(type(TEX_PORTAL));
        discRot(gswirl, m, px, py + 0.07F, pz, r * 0.52F, (float) (-tt * 0.95), 0xFFE6FF, (int) (165 * pulse));

        // 1) 바닥 → 볼텍스 하단 상승 빛기둥 (세로 빌보드 — 원통형이라 옆에서도 보인다)
        float dxc = -px, dzc = -pz;
        float len = (float) Math.sqrt(dxc * dxc + dzc * dzc);
        if (len < 1e-4F) { dxc = 0F; dzc = 1F; len = 1F; }
        float brx = -dzc / len, brz = dxc / len;
        VertexConsumer col = bs.getBuffer(type(TEX_PORTAL_COLUMN));
        float colH = Math.max(0.2F, bottom - py);
        billboardRot(col, m, px, py + colH * 0.5F, pz, brx, brz, halfW * 0.58F, colH * 0.62F, 0F, 0xFFFFFF, (int) ((118 + 42 * pulse) * 1.0F));

        // 2) 뒤 : 가장자리 빛무리 (살짝 뒤 + 큰 스케일)
        VertexConsumer halo = bs.getBuffer(type(TEX_PORTAL_HALO));
        camQuad(halo, m, px + fx0 * 0.30F, cy + fy0 * 0.30F, pz + fz0 * 0.30F, cr, cu,
                halfW * 1.20F, vHalf * 1.16F, (float) (tt * 0.12), 0xFFFFFF,
                (int) ((148 + 42 * (float) Math.sin(tt * 2.3)) * pulse));

        // 3) 기본 볼텍스 — 심연 코어 + 나선 균사체 팔 (정회전)
        VertexConsumer core = bs.getBuffer(type(TEX_PORTAL));
        camQuad(core, m, px + fx0 * 0.10F, cy + fy0 * 0.10F, pz + fz0 * 0.10F, cr, cu,
                halfW, vHalf, (float) (tt * 0.55), 0xFFFFFF, (int) (242 * pulse));

        // 4) 안쪽 역회전 볼텍스 — 앞으로 살짝 당겨 패럴랙스·깊이감
        camQuad(core, m, px - fx0 * 0.12F, cy - fy0 * 0.12F, pz - fz0 * 0.12F, cr, cu,
                halfW * 0.56F, vHalf * 0.56F, (float) (-tt * 1.15), 0xFFE0FF, (int) (198 * pulse));

        // 5) 중심 특이점 — 작은 백자색 심장 (맥박)
        VertexConsumer mote = bs.getBuffer(type(TEX_PORTAL_MOTE));
        float coreSz = halfW * 0.30F * (0.86F + 0.14F * (float) Math.sin(tt * 4.2));
        camQuad(mote, m, px - fx0 * 0.16F, cy - fy0 * 0.16F, pz - fz0 * 0.16F, cr, cu,
                coreSz, coreSz * 0.92F, 0F, 0xFFEFFF, (int) (205 * pulse));

        // 6) 앞 : 역회전 룬/균사체 링 (가운데 비어 있어 코어가 그대로 보인다)
        VertexConsumer runes = bs.getBuffer(type(TEX_PORTAL_RUNES));
        camQuad(runes, m, px - fx0 * 0.24F, cy - fy0 * 0.24F, pz - fz0 * 0.24F, cr, cu,
                halfW * 1.05F, vHalf * 1.07F, (float) (-tt * 0.36), 0xFFFFFF, (int) (226 * pulse));

        // 7) 부유 포자 입자 — 볼텍스 앞을 돌며 위로 천천히 떠오른다
        int n = 22;
        for (int i = 0; i < n; i++) {
            float h1 = frac((float) Math.sin((i + 1) * 12.9898F) * 43758.5453F);
            float h2 = frac((float) Math.sin((i + 1) * 78.233F) * 12345.678F);
            float h3 = frac((float) Math.sin((i + 1) * 39.425F) * 54321.123F);
            float spin = 0.30F + 0.55F * h2;
            if ((i & 1) == 0) spin = -spin;
            float ang = h1 * 6.283185F + (float) tt * spin;
            float rise = frac((float) tt * (0.10F + 0.14F * h1) + h3);
            float rad = halfW * (0.30F + 0.86F * h2);
            float off = -0.30F - 0.42F * h1;
            float lx = (float) Math.cos(ang) * rad;
            float ly = (float) Math.sin(ang) * rad * 0.94F + (rise - 0.5F) * vHalf * 0.55F;
            float mx = px + fx0 * off + cr.x * lx + cu.x * ly;
            float my = cy + fy0 * off + cr.y * lx + cu.y * ly;
            float mz = pz + fz0 * off + cr.z * lx + cu.z * ly;
            float sz = halfW * (0.030F + 0.055F * h3);
            float tw = (0.55F + 0.45F * (float) Math.sin(tt * (2.4 + 2.2 * h1) + i * 2.3)) * (float) Math.sin(Math.PI * rise);
            int mc = (i % 3 == 0) ? 0x9FF2FF : ((i % 3 == 1) ? 0xFF9BEA : 0xFFFFFF);
            camQuad(mote, m, mx, my, mz, cr, cu, sz, sz, 0F, mc, (int) (220 * tw * pulse));
            if ((i & 3) == 0) {
                camQuad(mote, m, mx, my, mz, cr, cu, sz * 2.4F, sz * 2.4F, 0F, mc, (int) (70 * tw * pulse));
            }
        }
    }

    // ── 공통 버텍스 ────────────────────────────────────────────────
    private static void v(VertexConsumer vc, Matrix4f m, float x, float y, float z, float u, float vv, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        vc.addVertex(m, x, y, z)
                .setColor((color >> 16) & 0xFF, (color >> 8) & 0xFF, color & 0xFF, a)
                .setUv(u, vv)
                .setOverlay(OverlayTexture.NO_OVERLAY)
                .setLight(LightTexture.FULL_BRIGHT)
                .setNormal(0.0F, 1.0F, 0.0F);
    }

    private static float frac(float v) {
        return v - (float) Math.floor(v);
    }

    private static float sstep(float e0, float e1, float x) {
        float k = Math.max(0F, Math.min(1F, (x - e0) / (e1 - e0)));
        return k * k * (3F - 2F * k);
    }

    /** 바닥(수평) 원판 — 기하를 rot 만큼 회전(UV 는 0..1 고정 → 텍스처 clamp 번짐 없음), 4정점. */
    private static void discRot(VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float r, float rot, int color, int alpha) {
        if (r <= 0.001F || alpha <= 0) return;
        float c = (float) Math.cos(rot), s = (float) Math.sin(rot);
        float[] ox = { -r, r, r, -r };
        float[] oz = { r, r, -r, -r };
        float[] uu = { 0F, 1F, 1F, 0F };
        float[] vv = { 1F, 1F, 0F, 0F };
        for (int i = 0; i < 4; i++) {
            float x = cx + (ox[i] * c - oz[i] * s);
            float z = cz + (ox[i] * s + oz[i] * c);
            v(vc, m, x, y, z, uu[i], vv[i], color, alpha);
        }
    }

    /** 카메라를 향하는 세로 빌보드 — 기하를 rot 만큼 제자리 회전(UV 0..1 고정). */
    private static void billboardRot(VertexConsumer vc, Matrix4f m, float cx, float cy, float cz,
                                     float rx, float rz, float halfW, float halfH, float rot, int color, int alpha) {
        if (halfW <= 0 || halfH <= 0 || alpha <= 0) return;
        float c = (float) Math.cos(rot), s = (float) Math.sin(rot);
        float[] ox = { -halfW, halfW, halfW, -halfW };
        float[] oy = { halfH, halfH, -halfH, -halfH };
        float[] uu = { 0F, 1F, 1F, 0F };
        float[] vv = { 0F, 0F, 1F, 1F };
        for (int i = 0; i < 4; i++) {
            float lu = ox[i] * c - oy[i] * s;
            float lv = ox[i] * s + oy[i] * c;
            float x = cx + rx * lu;
            float z = cz + rz * lu;
            float y = cy + lv;
            v(vc, m, x, y, z, uu[i], vv[i], color, alpha);
        }
    }

    /** 원형 띠 (도넛) — inner..outer 반지름, TEX_RING 매핑 (u = 둘레, v=0 바깥 / v=1 안쪽). */
    private static void ringBand(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                 float rIn, float rOut, int segs, int color, int alpha, float phase) {
        if (!(rOut > 0.001F) || !(rOut > rIn) || alpha <= 0) return;
        if (rIn < 0F) rIn = 0F;
        int n = Math.max(12, segs);
        for (int i = 0; i < n; i++) {
            float a0 = (float) (Math.PI * 2.0 * i / n) + phase;
            float a1 = (float) (Math.PI * 2.0 * (i + 1) / n) + phase;
            float c0 = (float) Math.cos(a0), s0 = (float) Math.sin(a0);
            float c1 = (float) Math.cos(a1), s1 = (float) Math.sin(a1);
            float u0 = i / (float) n, u1 = (i + 1) / (float) n;
            // 바깥 두 점 (v=0.03) → 안쪽 두 점 (v=0.95)
            v(vc, m, cx + c0 * rOut, y, cz + s0 * rOut, u0, 0.03F, color, alpha);
            v(vc, m, cx + c1 * rOut, y, cz + s1 * rOut, u1, 0.03F, color, alpha);
            v(vc, m, cx + c1 * rIn, y, cz + s1 * rIn, u1, 0.95F, color, alpha);
            v(vc, m, cx + c0 * rIn, y, cz + s0 * rIn, u0, 0.95F, color, alpha);
        }
    }

    /** 부채꼴 고리 — 중심각 dirRad ± halfRad, 반지름 rc..R. UV = 시트(정사각) 위 방사형 매핑. */
    private static void fan(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                            float R, float rc, float dirRad, float halfRad, int color, int alpha) {
        if (R <= 0.001F || alpha <= 0) return;
        if (rc < 0F) rc = 0F;
        if (rc > R - 0.001F) rc = Math.max(0F, R - 0.001F);
        int n = Math.max(3, (int) Math.ceil(halfRad * 2.0 / 0.11));
        for (int i = 0; i < n; i++) {
            float t0 = -halfRad + (2F * halfRad) * i / n;
            float t1 = -halfRad + (2F * halfRad) * (i + 1) / n;
            float c0 = (float) Math.cos(dirRad + t0), s0 = (float) Math.sin(dirRad + t0);
            float c1 = (float) Math.cos(dirRad + t1), s1 = (float) Math.sin(dirRad + t1);
            // UV: 로컬(방향 = dirRad) 기준 정사각 시트에 매핑
            float lx0 = (float) Math.cos(t0) * R, ly0 = (float) Math.sin(t0) * R;
            float lx1 = (float) Math.cos(t1) * R, ly1 = (float) Math.sin(t1) * R;
            float ux0 = 0.5F + 0.5F * lx0 / R, uy0 = 0.5F + 0.5F * ly0 / R;
            float ux1 = 0.5F + 0.5F * lx1 / R, uy1 = 0.5F + 0.5F * ly1 / R;
            // 안쪽 두 점 (rc, 시트 반지름 rc/R)
            float k = rc / R;
            float ix0 = 0.5F + 0.5F * (float) Math.cos(t0) * k, iy0 = 0.5F + 0.5F * (float) Math.sin(t0) * k;
            float ix1 = 0.5F + 0.5F * (float) Math.cos(t1) * k, iy1 = 0.5F + 0.5F * (float) Math.sin(t1) * k;
            // 바깥 호 → 안쪽 호
            v(vc, m, cx + c0 * R, y, cz + s0 * R, ux0, uy0, color, alpha);
            v(vc, m, cx + c1 * R, y, cz + s1 * R, ux1, uy1, color, alpha);
            v(vc, m, cx + c1 * rc, y, cz + s1 * rc, ix1, iy1, color, alpha);
            v(vc, m, cx + c0 * rc, y, cz + s0 * rc, ix0, iy0, color, alpha);
        }
    }

    /** 직선 장판 — 시전자(x,z)에서 dirRad 방향 d0..d1 구간, 폭 2*halfW. */
    private static void lineQuad(VertexConsumer vc, Matrix4f m, float x, float y, float z,
                                 float dirRad, float d0, float d1, float halfW, int color, int alpha,
                                 float uStart, float uEnd) {
        if (!(d1 > d0) || halfW <= 0 || alpha <= 0) return;
        float dx = (float) Math.cos(dirRad), dz = (float) Math.sin(dirRad);
        float px = -dz, pz = dx;
        float ax = x + dx * d0, az = z + dz * d0;
        float bx = x + dx * d1, bz = z + dz * d1;
        float l0x = ax + px * halfW, l0z = az + pz * halfW;
        float r0x = ax - px * halfW, r0z = az - pz * halfW;
        float l1x = bx + px * halfW, l1z = bz + pz * halfW;
        float r1x = bx - px * halfW, r1z = bz - pz * halfW;
        v(vc, m, l0x, y, l0z, uStart, 0.04F, color, alpha);
        v(vc, m, l1x, y, l1z, uEnd, 0.04F, color, alpha);
        v(vc, m, r1x, y, r1z, uEnd, 0.96F, color, alpha);
        v(vc, m, r0x, y, r0z, uStart, 0.96F, color, alpha);
    }

    // ── 고대비 채워지는 장판 헬퍼 (2026-12-24) ─────────────────────
    private static int lighten(int rgb, float f) {
        int r = (rgb >> 16) & 0xFF, g = (rgb >> 8) & 0xFF, b = rgb & 0xFF;
        r = Math.min(255, (int) (r + (255 - r) * f));
        g = Math.min(255, (int) (g + (255 - g) * f));
        b = Math.min(255, (int) (b + (255 - b) * f));
        return (r << 16) | (g << 8) | b;
    }

    private static int rimSegs(float R) {
        return Math.max(40, Math.min(96, (int) (R * 14F)));
    }

    /**
     * 고대비 원형 바닥 장판 — 어두운 대비 밴드 + 또렷한 외곽 테두리(고채도·고휘도) +
     * 안쪽에서 바깥으로 차오르는 타이머 게이지 + 진행 선단 밝은 링.
     * 모든 레이어는 y+0.10~0.20 로 띄워 z-fighting 을 피한다.
     *  aim=true 이면 조준 포격 — 황금 이중 링(착탄 0.7초 전 locked 면 맥박)을 겹친다.
     */
    private static void drawCircleTile(MultiBufferSource.BufferSource bs, Matrix4f m,
                                       float x, float y, float z, float R, int col, float t,
                                       boolean aim, boolean locked) {
        if (R <= 0.01F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
        VertexConsumer vr = bs.getBuffer(type(TEX_RING));
        int accent = aim ? 0xFFE07A : lighten(col, 0.58F);
        int fillBright = aim ? lighten(col, 0.30F) : accent;
        int segs = rimSegs(R);
        float rim = Math.max(0.10F, Math.min(0.42F, R * 0.045F));
        // 1) 위험 영역 바탕 — 안쪽 전체가 위험임을 처음부터 보여 준다
        discRot(vc, m, x, y + 0.10F, z, R, 0F, col, (int) ((0.32F + 0.20F * t) * 255F));
        // 2) 어두운 대비 밴드 — 밝은 테두리가 어두운 아레나 바닥에서 확 뜨게
        ringBand(vr, m, x, y + 0.12F, z, Math.max(0.05F, R * 0.84F), R * 1.08F, segs, 0x120812, 150, 0F);
        // 3) 또렷한 외곽 테두리 (고채도 · 고휘도) — t=0 부터 항상 꽉 차게
        ringBand(vr, m, x, y + 0.14F, z, Math.max(0.02F, R - rim * 2.0F), R, segs, accent, (int) (205F + 50F * t), 0F);
        // 4) 안쪽에서 바깥으로 차오르는 타이머 게이지
        float fillR = R * Math.max(0.04F, Math.min(1F, t));
        discRot(vc, m, x, y + 0.16F, z, fillR, 0F, fillBright, (int) ((0.48F + 0.40F * t) * 255F));
        discRot(vc, m, x, y + 0.17F, z, fillR * 0.96F, 0F, col, (int) ((0.24F + 0.24F * t) * 255F));
        // 5) 진행 선단 링 — 차오르는 경계를 하얗게 강조
        ringBand(vr, m, x, y + 0.18F, z, Math.max(0.0F, fillR - Math.max(0.10F, R * 0.055F)), fillR, segs, 0xFFF6E8, (int) (145F + 100F * t), 0F);
        if (aim) {
            // 6) 조준 포격 — 황금 이중 링 + 고정(locked) 맥박
            float lockPulse = locked ? (0.62F + 0.38F * (float) Math.sin(t * 30F)) : (0.42F + 0.30F * t);
            ringBand(vr, m, x, y + 0.19F, z, R * 0.60F, R * 0.70F, segs, 0xFFE07A, (int) (245F * Math.max(0.25F, lockPulse)), 0F);
            ringBand(vr, m, x, y + 0.20F, z, Math.max(0.02F, R * 0.95F), R * 1.02F, segs, 0xFFE9A8, 240, 0F);
        }
    }

    /**
     * 연속 포자 포격 샷 1발 — 하늘 궤적(점선 + 낙하 발광 구체) + 바닥 고대비 장판.
     *  · f.r = 장판 반경 · f.inner = 하늘 높이 · f.w = 사선 가로 오프셋 · f.dirRad = 타일 중심 → 하늘 방향
     *  · 진행도 t: 0 에서 하늘 꼭대기 → 1 에서 타일 중심에 정확히 도달(착탄).
     *  · 점선은 처음부터 전체가 희미하게 보이고, 구체가 지나간 구간은 밝게 켜진다.
     */
    private static void drawVolley(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                   float x, float y, float z, Vector3f cr, Vector3f cu) {
        boolean aim = (f.shape == RaksFx.SHAPE_VOLLEY_AIM);
        int col = f.color;
        int accent = aim ? 0xFFE07A : lighten(col, 0.62F);
        float R = (float) f.r;
        float skyH = (float) Math.max(6.0, f.inner);
        float tilt = (float) Math.max(0.0, f.w);
        float dir = (float) f.dirRad;
        float ox = x + (float) Math.cos(dir) * tilt;
        float oz = z + (float) Math.sin(dir) * tilt;
        float oy = y + skyH;
        float gy = y + 0.30F;                  // 궤적이 바닥 장판 위로 내려앉는 높이
        // 낙하 이징 — 천천히 시작해 마지막에 가속(중력 느낌)
        float e = (float) Math.pow(Math.max(0F, Math.min(1F, t)), 1.45);
        VertexConsumer mote = bs.getBuffer(type(TEX_PORTAL_MOTE));
        int trailCol = aim ? 0xFFEBB0 : lighten(col, 0.72F);
        int N = 16;
        int i;
        float s, px, py, pz, fade, sz;
        for (i = 1; i <= N; i++) {
            s = i / (float) N;
            px = x + (ox - x) * s;
            py = gy + (oy - gy) * s;
            pz = z + (oz - z) * s;
            boolean passed = s <= e;
            fade = 1F - 0.30F * s;
            sz = passed ? (0.10F + 0.075F * s) : (0.070F + 0.035F * s);
            camQuad(mote, m, px, py, pz, cr, cu, sz, sz, 0F, trailCol, passed ? (int) (225F * fade) : (int) (78F * fade));
            if (passed && (i % 4) == 0) {
                camQuad(mote, m, px, py, pz, cr, cu, sz * 2.9F, sz * 2.9F, 0F, trailCol, 82);
            }
        }
        // 낙하하는 발광 구체 (코어 화이트 + 진홍/보라 + 후광)
        px = x + (ox - x) * e;
        py = gy + (oy - gy) * e;
        pz = z + (oz - z) * e;
        float pulse = 0.86F + 0.14F * (float) Math.sin(t * 34F + f.x);
        float orb = (0.34F + 0.22F * t) * pulse;
        camQuad(mote, m, px, py, pz, cr, cu, orb * 2.6F, orb * 2.6F, 0F, accent, 92);
        camQuad(mote, m, px, py, pz, cr, cu, orb * 1.35F, orb * 1.35F, 0F, col, 205);
        camQuad(mote, m, px, py, pz, cr, cu, orb * 0.55F, orb * 0.55F, 0F, 0xFFFFFF, 248);
        // 바닥 고대비 장판 (조준은 황금 링 + 고정 맥박)
        drawCircleTile(bs, m, x, y, z, R, col, t, aim, f.locked);
    }

    // ── 장판 종류별 그리기 ─────────────────────────────────────────
    private static void drawFx(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, long now,
                               float camX, float camY, float camZ, Vector3f cr, Vector3f cu) {
        float t = f.progress(now);
        float x = (float) (f.x - camX);
        float y = (float) (f.y - camY);
        float z = (float) (f.z - camZ);
        int col = f.color;
        switch (f.shape) {
            case RaksFx.SHAPE_CIRCLE: {
                drawCircleTile(bs, m, x, y, z, (float) f.r, col, t, false, false);
                break;
            }
            case RaksFx.SHAPE_SAFE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
                VertexConsumer vr = bs.getBuffer(type(TEX_RING));
                float R = (float) f.r;
                float pulse = 0.72F + 0.28F * (float) Math.sin(t * Math.PI * 6.0);
                int acc = lighten(col, 0.65F);
                // 어두운 대비 밴드 → 밝은 청록 테두리 → 바닥 채움 (y 오프셋 0.10~0.15)
                ringBand(vr, m, x, y + 0.10F, z, R * 0.84F, R * 1.08F, rimSegs(R), 0x061418, 150, 0F);
                discRot(vc, m, x, y + 0.12F, z, R, 0F, col, (int) (0.50F * 255F * pulse));
                ringBand(vr, m, x, y + 0.14F, z, R * 0.90F, R * 1.00F, rimSegs(R), acc, (int) (245F * pulse), 0F);
                discRot(vc, m, x, y + 0.145F, z, R * 0.42F, 0F, acc, (int) (0.42F * 255F * pulse));
                break;
            }
            case RaksFx.SHAPE_RING: {
                VertexConsumer vc = bs.getBuffer(type(TEX_RING));
                float rOut = (float) f.r, rIn = (float) Math.max(0.0, f.inner);
                float rim = Math.max(0.12F, Math.min(0.5F, rOut * 0.035F));
                int acc = lighten(col, 0.58F);
                // 바탕 밴드
                ringBand(vc, m, x, y + 0.10F, z, rIn, rOut, 56, col, (int) ((0.26F + 0.18F * t) * 255F), 0F);
                // 어두운 대비 + 고채도 안팎 테두리
                ringBand(vc, m, x, y + 0.12F, z, Math.max(0.0F, rIn - rim), Math.min(rOut, rIn + rim), 56, 0x140A18, 140, 0F);
                ringBand(vc, m, x, y + 0.13F, z, rIn, Math.min(rOut, rIn + rim), 56, acc, 235, 0F);
                ringBand(vc, m, x, y + 0.13F, z, Math.max(rIn, rOut - rim), rOut, 56, acc, 235, 0F);
                // 안쪽 경계 → 바깥쪽 경계로 차오르는 타이머
                float rCur = rIn + (rOut - rIn) * Math.max(0.03F, t);
                ringBand(vc, m, x, y + 0.15F, z, rIn, Math.max(rIn + 0.001F, rCur), 56, acc, (int) ((0.46F + 0.34F * t) * 255F), 0F);
                break;
            }
            case RaksFx.SHAPE_CONE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CONE));
                VertexConsumer vl = bs.getBuffer(type(TEX_LINE));
                float R = (float) f.r;
                float dir = (float) f.dirRad, half = (float) f.halfRad;
                int acc = lighten(col, 0.58F);
                // 바탕 부채꼴
                fan(vc, m, x, y + 0.10F, z, R, 0F, dir, half, col, (int) ((0.26F + 0.18F * t) * 255F));
                // 고대비 외곽 호 테두리 + 두 변
                fan(vc, m, x, y + 0.12F, z, R, R * 0.92F, dir, half, acc, (int) (205F + 50F * t));
                float edgeW = Math.max(0.08F, R * 0.016F);
                lineQuad(vl, m, x, y + 0.13F, z, dir - half, 0F, R, edgeW, acc, 230, 0F, 1F);
                lineQuad(vl, m, x, y + 0.13F, z, dir + half, 0F, R, edgeW, acc, 230, 0F, 1F);
                // 안쪽 → 바깥으로 차오르는 게이지 (같은 텍스처를 진행 반경만큼 키워 그린다)
                float fillR = R * Math.max(0.04F, t);
                fan(vc, m, x, y + 0.15F, z, fillR, 0F, dir, half, acc, (int) ((0.46F + 0.36F * t) * 255F));
                fan(vc, m, x, y + 0.16F, z, fillR * 0.94F, 0F, dir, half, col, (int) ((0.26F + 0.26F * t) * 255F));
                break;
            }
            case RaksFx.SHAPE_LINE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_LINE));
                float L = (float) f.r;
                float w = (float) (f.w > 0.0 ? f.w : 1.0);
                int acc = lighten(col, 0.58F);
                // 바탕 차선
                lineQuad(vc, m, x, y + 0.10F, z, (float) f.dirRad, 0F, L, w * 0.5F, col, (int) ((0.28F + 0.18F * t) * 255F), 0F, 1F);
                // 고대비 테두리 차선 (텍스처 가장자리가 밝다)
                lineQuad(vc, m, x, y + 0.13F, z, (float) f.dirRad, 0F, L, w * 0.5F, acc, (int) (185F + 45F * t), 0F, 1F);
                // 안쪽(시전자) → 바깥으로 차오르는 진행도
                float d1 = L * Math.max(0.03F, t);
                lineQuad(vc, m, x, y + 0.16F, z, (float) f.dirRad, 0F, d1, w * 0.5F, 0xFFF3E0, (int) (150F + 95F * t), 0F, d1 / L);
                break;
            }
            case RaksFx.SHAPE_VOLLEY_AIM:
            case RaksFx.SHAPE_VOLLEY_AREA: {
                drawVolley(bs, m, f, t, x, y, z, cr, cu);
                break;
            }
            case RaksFx.IMPACT_CIRCLE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_SHOCK));
                float R = (float) (f.r * (0.25F + 0.85F * t));
                int a = (int) (Math.pow(1F - t, 1.5) * 0.95F * 255F);
                discRot(vc, m, x, y + 0.10F, z, R, 0F, col, a);
                break;
            }
            case RaksFx.IMPACT_RING: {
                VertexConsumer vc = bs.getBuffer(type(TEX_SHOCK));
                float rOut = (float) f.r;
                float R = rOut * (0.55F + 0.62F * t);
                int a = (int) (Math.pow(1F - t, 1.4) * 0.92F * 255F);
                discRot(vc, m, x, y + 0.10F, z, R, 0F, col, a);
                break;
            }
            case RaksFx.IMPACT_CONE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CONE));
                float R = (float) (f.r * (0.35F + 0.68F * t));
                int a = (int) (Math.pow(1F - t, 1.5) * 0.9F * 255F);
                fan(vc, m, x, y + 0.10F, z, R, 0F, (float) f.dirRad, (float) f.halfRad, col, a);
                break;
            }
            case RaksFx.FX_SLASH: {
                drawSlash(bs, m, f, t, x, y, z, cr, cu);
                break;
            }
            case RaksFx.FX_HITFLASH: {
                VertexConsumer vc = bs.getBuffer(type(TEX_FLASH));
                float sz = (float) (f.r * (0.55F + 0.85F * (1F - (1F - t) * (1F - t))));
                int a = (int) (Math.pow(1F - t, 1.5) * 0.95F * 255F);
                camQuad(vc, m, x, y, z, cr, cu, sz, sz, 0.35F + t * 0.5F, col, a);
                camQuad(vc, m, x, y, z, cr, cu, sz * 0.55F, sz * 0.55F, -0.6F - t * 0.7F, 0xFFFFFF, (int) (a * 0.8F));
                break;
            }
            case RaksFx.FX_SHOCKRING: {
                VertexConsumer vc = bs.getBuffer(type(TEX_SHOCKRING));
                float sz = (float) (f.r * (0.35F + 0.95F * (1F - (1F - t) * (1F - t))));
                int a = (int) (Math.pow(1F - t, 1.45) * 0.9F * 255F);
                camQuad(vc, m, x, y, z, cr, cu, sz, sz, 0.0F, col, a);
                break;
            }
            case RaksFx.FX_CRITSPARK: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CRITSPARK));
                float sz = (float) (f.r * (1.0F - 0.25F * t));
                int a = (int) (Math.pow(1F - t, 1.15) * 255F);
                camQuad(vc, m, x, y, z, cr, cu, sz, sz, 0.5F + t * 1.1F, col, a);
                camQuad(vc, m, x, y, z, cr, cu, sz * 0.6F, sz * 0.6F, -0.35F - t * 0.8F, 0xFFFFFF, (int) (a * 0.85F));
                break;
            }
            case RaksFx.FX_PARRY: {
                float eo = 1F - (1F - t) * (1F - t);
                // 1) 금빛 이중 링
                VertexConsumer ring = bs.getBuffer(type(TEX_PARRY));
                float sz1 = (float) (f.r * (0.55F + 1.05F * eo));
                int a1 = (int) (Math.pow(1F - t, 1.15) * 255F);
                camQuad(ring, m, x, y, z, cr, cu, sz1, sz1, 0.25F * t, col, a1);
                float sz2 = (float) (f.r * (0.25F + 0.78F * eo));
                int a2 = (int) (Math.pow(1F - t, 1.7) * 0.85F * 255F);
                camQuad(ring, m, x, y, z, cr, cu, sz2, sz2, -0.7F * t, 0xFFE9A0, a2);
                // 2) 십자 광선 (두 대각 빔)
                VertexConsumer beam = bs.getBuffer(type(TEX_FLASH));
                float bw = (float) (f.r * (1.35F + 0.55F * eo));
                float bh = (float) (f.r * 0.085F * (1F - 0.4F * t));
                int ab = (int) (Math.pow(1F - t, 1.4) * 0.95F * 255F);
                camQuad(beam, m, x, y, z, cr, cu, bw, bh, 0.62F, 0xFFE08A, ab);
                camQuad(beam, m, x, y, z, cr, cu, bw, bh, -0.62F, 0xFFF1C0, ab);
                // 3) 중심 화이트-골드 코어 플래시
                VertexConsumer core = bs.getBuffer(type(TEX_FLASH));
                float cs = (float) (f.r * (0.30F + 0.58F * t));
                int ac = (int) (Math.pow(1F - t, 2.2) * 255F);
                camQuad(core, m, x, y, z, cr, cu, cs, cs, 0.4F + t * 0.9F, 0xFFF6D0, ac);
                break;
            }
            default:
                break;
        }
    }

    // ── 실시간 칼날 궤적 「검선」 리본 트레일 ────────────────────────
    /**
     * 스윙 매 프레임 샘플링된 칼밑동~칼끝 두 점을 이어, 칼날 바로 뒤에 얇고 날카롭게 쫓아오는
     * 리본을 그린다. 무기군(wk)별 색상 · 샘플 나이에 따른 페이드 · 칼끝 쪽이 밝은 코어.
     *  · 텍스처(trail_streak.png): V=0(칼끝) 밝은 코어 → V=1(칼밑동) 투명.
     *  · 몸통 리본(대표색) + 칼끝 코어 리본(밝은 색) 2겹.
     */
    private static void drawWeaponTrail(MultiBufferSource.BufferSource bs, Matrix4f m, WeaponTrail.Trail tr,
                                        long now, float camX, float camY, float camZ) {
        List<WeaponTrail.Sample> ss;
        synchronized (tr.samples) {
            ss = new ArrayList<>(tr.samples);
        }
        if (ss.size() < 2) return;
        int bodyCol, coreCol;
        switch (tr.wk) {
            case RaksFx.WC_GREATSWORD: bodyCol = 0xFF9A2E; coreCol = 0xFFFBE8; break;
            case RaksFx.WC_DAGGER:     bodyCol = 0xA45CFF; coreCol = 0xF8F0FF; break;
            case RaksFx.WC_SPEAR:      bodyCol = 0xFFD27A; coreCol = 0xFFFFFF; break;
            case RaksFx.WC_MACE:       bodyCol = 0xFFA43A; coreCol = 0xFFF4D6; break;
            case RaksFx.WC_STAFF:      bodyCol = 0x3FE8D8; coreCol = 0xFFFFFF; break;
            default:                   bodyCol = 0x5FC2FF; coreCol = 0xFFFFFF; break;
        }
        VertexConsumer vc = bs.getBuffer(type(TEX_TRAIL));
        int n = ss.size();
        for (int i = 1; i < n; i++) {
            WeaponTrail.Sample a = ss.get(i - 1), b = ss.get(i);
            long ageA = now - a.ns, ageB = now - b.ns;
            if (ageA > WeaponTrail.LIFE_NS && ageB > WeaponTrail.LIFE_NS) continue;
            float fa = clamp01(1F - (float) ageA / (float) WeaponTrail.LIFE_NS);
            float fb = clamp01(1F - (float) ageB / (float) WeaponTrail.LIFE_NS);
            fa = (float) Math.pow(fa, 1.35); fb = (float) Math.pow(fb, 1.35);
            if (fa <= 0.01F && fb <= 0.01F) continue;
            float u0 = (i - 1) / (float) (n - 1), u1 = i / (float) (n - 1);
            float ax = a.bx - camX, ay = a.by - camY, az = a.bz - camZ;
            float bx = b.bx - camX, by = b.by - camY, bz = b.bz - camZ;
            float atx = a.tx - camX, aty = a.ty - camY, atz = a.tz - camZ;
            float btx = b.tx - camX, bty = b.ty - camY, btz = b.tz - camZ;
            int ab = (int) (fa * 0.82F * 255F), bb = (int) (fb * 0.82F * 255F);
            // ① 몸통 리본 — 밝은 가장자리(V=0, 칼끝) → 투명 꼬리(V=0.95, 칼밑동)
            v(vc, m, ax, ay, az, u0, 0.95F, bodyCol, ab);
            v(vc, m, bx, by, bz, u1, 0.95F, bodyCol, bb);
            v(vc, m, btx, bty, btz, u1, 0.0F, bodyCol, bb);
            v(vc, m, atx, aty, atz, u0, 0.0F, bodyCol, ab);
            // ② 칼끝 코어 — 칼끝 22% 구간만 백색-핫
            float ai0 = a.bx + (a.tx - a.bx) * 0.78F - camX, ai0y = a.by + (a.ty - a.by) * 0.78F - camY, ai0z = a.bz + (a.tz - a.bz) * 0.78F - camZ;
            float bi0 = b.bx + (b.tx - b.bx) * 0.78F - camX, bi0y = b.by + (b.ty - b.by) * 0.78F - camY, bi0z = b.bz + (b.tz - b.bz) * 0.78F - camZ;
            int ac = (int) (fa * 0.92F * 255F), bc = (int) (fb * 0.92F * 255F);
            v(vc, m, ai0, ai0y, ai0z, u0, 0.55F, coreCol, ac);
            v(vc, m, bi0, bi0y, bi0z, u1, 0.55F, coreCol, bc);
            v(vc, m, btx, bty, btz, u1, 0.0F, coreCol, bc);
            v(vc, m, atx, aty, atz, u0, 0.0F, coreCol, ac);
        }
    }

    private static float clamp01(float v) {
        return v < 0F ? 0F : (v > 1F ? 1F : v);
    }

    // ── 전투모션 3D 참격 그리기 ──────────────────────────────────────

    /** 카메라를 정면으로 보는 빌보드 쿼드 (rot = 화면 내 회전, 시계방향 · 기하 회전 · UV 0..1). */
    private static void camQuad(VertexConsumer vc, Matrix4f m, float x, float y, float z,
                                Vector3f cr, Vector3f cu, float halfW, float halfH, float rot,
                                int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (halfW <= 0.0005F || halfH <= 0.0005F || a <= 2) return;
        float c = (float) Math.cos(rot), s = (float) Math.sin(rot);
        float rx = cr.x * c + cu.x * s, ry = cr.y * c + cu.y * s, rz = cr.z * c + cu.z * s;
        float ux = cu.x * c - cr.x * s, uy = cu.y * c - cr.y * s, uz = cu.z * c - cr.z * s;
        float hw = halfW, hh = halfH;
        v(vc, m, x - rx * hw - ux * hh, y - ry * hw - uy * hh, z - rz * hw - uz * hh, 0F, 1F, color, a);
        v(vc, m, x + rx * hw - ux * hh, y + ry * hw - uy * hh, z + rz * hw - uz * hh, 1F, 1F, color, a);
        v(vc, m, x + rx * hw + ux * hh, y + ry * hw + uy * hh, z + rz * hw + uz * hh, 1F, 0F, color, a);
        v(vc, m, x - rx * hw + ux * hh, y - ry * hw + uy * hh, z - rz * hw + uz * hh, 0F, 0F, color, a);
    }

    /** 평면 사각형 — 단위 축 A·B 가 이루는 평면에 놓인 quad. UV (u0,v0)-(u1,v1), rot 은 평면 내 회전. */
    private static void planeQuad(VertexConsumer vc, Matrix4f m, float cx, float cy, float cz,
                                  float ax, float ay, float az, float bx, float by, float bz,
                                  float halfA, float halfB, float rot, int color, int alpha,
                                  float u0, float v0, float u1, float v1) {
        int a = Math.max(0, Math.min(255, alpha));
        if (halfA <= 0.0005F || halfB <= 0.0005F || a <= 2) return;
        float c = (float) Math.cos(rot), s = (float) Math.sin(rot);
        float Ax = ax * c + bx * s, Ay = ay * c + by * s, Az = az * c + bz * s;
        float Bx = bx * c - ax * s, By = by * c - ay * s, Bz = bz * c - az * s;
        v(vc, m, cx - Ax * halfA - Bx * halfB, cy - Ay * halfA - By * halfB, cz - Az * halfA - Bz * halfB, u0, v1, color, a);
        v(vc, m, cx + Ax * halfA - Bx * halfB, cy + Ay * halfA - By * halfB, cz + Az * halfA - Bz * halfB, u1, v1, color, a);
        v(vc, m, cx + Ax * halfA + Bx * halfB, cy + Ay * halfA + By * halfB, cz + Az * halfA + Bz * halfB, u1, v0, color, a);
        v(vc, m, cx - Ax * halfA + Bx * halfB, cy - Ay * halfA + By * halfB, cz - Az * halfA + Bz * halfB, u0, v0, color, a);
    }

    /**
     * 휘어지는 참격 리본 — 아크 평면(up'·right') 위 원호를 스윕한다.
     *  · 텍스처(slash_arc.png): U = 아크 진행(0→1), V = 바깥 날(0.03) → 안쪽 꼬리(0.97).
     *  · prog(0..1) 까지 아크가 드러나고(리딩 엣지), 꼬리(u→0)는 흐려진다.
     *  · bowAmp 만큼 양 끝이 앞으로 말리고, fwdBias 만큼 바깥날이 앞으로 나와 3D 리본이 된다.
     */
    private static void slashRibbon(VertexConsumer vc, Matrix4f m,
                                    float cx, float cy, float cz,
                                    float fx, float fy, float fz,
                                    float upx, float upy, float upz,
                                    float rgx, float rgy, float rgz,
                                    float R, float kIn, float sweepHalf, float dir,
                                    float prog, float alphaMul, float bowAmp, float fwdBias,
                                    int color, float fade, float tailMin) {
        if (prog <= 0.004F || alphaMul <= 0.004F || fade <= 0.004F) return;
        int n = 40;
        float aStart = dir >= 0 ? -sweepHalf : sweepHalf;
        float aEnd = dir >= 0 ? sweepHalf : -sweepHalf;
        float span = aEnd - aStart;
        kIn = Math.max(0.03F, Math.min(0.96F, kIn));
        float rIn = R * kIn;
        for (int i = 0; i < n; i++) {
            float u0 = i / (float) n, u1 = (i + 1) / (float) n;
            float th0 = aStart + span * u0 * prog;
            float th1 = aStart + span * u1 * prog;
            float c0 = (float) Math.cos(th0), s0 = (float) Math.sin(th0);
            float c1 = (float) Math.cos(th1), s1 = (float) Math.sin(th1);
            // 텍스처 U — 아크 전체에서의 위치(0..1). dir=-1 이면 반전 매핑.
            float tu0 = (th0 + sweepHalf) / (2F * sweepHalf);
            float tu1 = (th1 + sweepHalf) / (2F * sweepHalf);
            if (dir < 0) { float tmp = tu0; tu0 = 1F - tu1; tu1 = 1F - tmp; }
            tu0 = Math.max(0F, Math.min(1F, tu0));
            tu1 = Math.max(0F, Math.min(1F, tu1));
            // 꼬리(u→0) 페이드 · 리딩 엣지(u→1) 가산, 끝단은 칼끝처럼 부드럽게 감쇠
            float w0 = (tailMin + (1F - tailMin) * u0) * (1F - 0.55F * sstep(0.88F, 1.0F, u0));
            float w1 = (tailMin + (1F - tailMin) * u1) * (1F - 0.55F * sstep(0.88F, 1.0F, u1));
            int a0 = (int) (fade * alphaMul * w0 * 255F);
            int a1 = (int) (fade * alphaMul * w1 * 255F);
            // 평면 내 방향 (위' = up 축, 오른쪽' = right 축)
            float d0x = upx * c0 + rgx * s0, d0y = upy * c0 + rgy * s0, d0z = upz * c0 + rgz * s0;
            float d1x = upx * c1 + rgx * s1, d1y = upy * c1 + rgy * s1, d1z = upz * c1 + rgz * s1;
            // 3D 휘어짐 — 양 끝이 앞으로 말리고 바깥날이 앞으로 나온다
            float bow0 = bowAmp * R * (1F - c0);
            float bow1 = bowAmp * R * (1F - c1);
            float fo0 = fwdBias * R - bow0, fo1 = fwdBias * R - bow1;
            float fi0 = -bow0, fi1 = -bow1;
            float ox0 = cx + d0x * R + fx * fo0, oy0 = cy + d0y * R + fy * fo0, oz0 = cz + d0z * R + fz * fo0;
            float ox1 = cx + d1x * R + fx * fo1, oy1 = cy + d1y * R + fy * fo1, oz1 = cz + d1z * R + fz * fo1;
            float ix0 = cx + d0x * rIn + fx * fi0, iy0 = cy + d0y * rIn + fy * fi0, iz0 = cz + d0z * rIn + fz * fi0;
            float ix1 = cx + d1x * rIn + fx * fi1, iy1 = cy + d1y * rIn + fy * fi1, iz1 = cz + d1z * rIn + fz * fi1;
            // 안쪽 꼬리(V=0.97) → 바깥날(V=0.03)
            v(vc, m, ix0, iy0, iz0, tu0, 0.97F, color, a0);
            v(vc, m, ix1, iy1, iz1, tu1, 0.97F, color, a1);
            v(vc, m, ox1, oy1, oz1, tu1, 0.03F, color, a1);
            v(vc, m, ox0, oy0, oz0, tu0, 0.03F, color, a0);
        }
    }

    /** 조준선 정중앙(A)을 관통하도록 원호 중심을 up' 반대쪽으로 rMid 만큼 옮긴 리본. */
    private static void slashBand(VertexConsumer vc, Matrix4f m,
                                  float ax, float ay, float az,
                                  float fx, float fy, float fz,
                                  float upx, float upy, float upz,
                                  float rgx, float rgy, float rgz,
                                  float R, float kIn, float sweepHalf, float dir,
                                  float prog, float alphaMul, float bowAmp, float fwdBias,
                                  int color, float fade, float tailMin, float layerFwd) {
        kIn = Math.max(0.03F, Math.min(0.94F, kIn));
        // 백색-핫 코어(텍스처 V≈0.16)가 조준점(A)을 정확히 지나도록 기준 반지름을 잡는다.
        float rMid = R * (1F - 0.14F * (1F - kIn));
        float cx = ax - upx * rMid + fx * layerFwd;
        float cy = ay - upy * rMid + fy * layerFwd;
        float cz = az - upz * rMid + fz * layerFwd;
        slashRibbon(vc, m, cx, cy, cz, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                R, kIn, sweepHalf, dir, prog, alphaMul, bowAmp, fwdBias, color, fade, tailMin);
    }

    /** 참격 원호의 중심(P) — 조준선 정중앙 A 와 같은 공식(조각·스파이크용). */
    private static void slashPivot(float[] out, float ax, float ay, float az,
                                   float fx, float fy, float fz,
                                   float upx, float upy, float upz, float R, float kIn, float layerFwd) {
        float rMid = R * (1F - 0.14F * (1F - kIn));
        out[0] = ax - upx * rMid + fx * layerFwd;
        out[1] = ay - upy * rMid + fy * layerFwd;
        out[2] = az - upz * rMid + fz * layerFwd;
    }

    /**
     * 무기군별 3D 참격 대개편 (2026-12-24 2차).
     *  · 아크를 '조준선 정중앙(A = 눈높이 · 시선 방향 · 크로스헤어)' 을 관통하도록 배치한다.
     *    (예전에는 원호 중심이 조준선 위에 있어 원호가 반지름 R 만큼 위로 떠 하늘에 얇은 선으로 보였음)
     *  · 깊이 d = 1.70 + R*0.32 → 화면 각반지름 30~40°, 화면 중앙을 크게 가로지른다.
     *  · 3겹 레이어: 어두운 고대비 테두리(halo) → 무기군 대표색 본체 → 백색 발광 코어.
     *  · 무기군별 색·두께·요소: 한손검 은청 · 대검 황금/진홍 · 단검 보라/청록 X · 창 금빛 스파이크 · 둔기 황토 충격파 · 지팡이 청록/보라 마법.
     */
    private static void drawSlash(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                  float x, float y, float z, Vector3f cr, Vector3f cu) {
        float fade = (float) Math.pow(Math.max(0.0, 1.0 - t), 0.90);
        if (fade <= 0.012F) return;
        float yaw = (float) f.dirRad;
        float pitch = (float) f.pitch;
        float tilt = (float) f.tilt;
        float R = (float) f.r;
        float sweepHalf = (float) (f.sweep * 0.5);
        float dir = f.dir >= 0 ? 1F : -1F;
        int wk = f.wk;

        // 기저: 시선 앞(fwd) · 오른쪽(right) · 위(up = right × fwd)
        float cyw = (float) Math.cos(yaw), syw = (float) Math.sin(yaw);
        float cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
        float fx = -syw * cp, fy = -sp, fz = cyw * cp;
        float rx = -cyw, ry = 0F, rz = -syw;
        float ux = syw * sp, uy = cp, uz = -cyw * sp;
        // 서버가 보낸 y = 눈높이(eyeY) → 카메라(눈) 기준 y=0 이 조준점 높이.
        float ox = x, oy = y, oz = z;
        // 아크 평면 깊이 — 화면 각반지름 30~40°
        float d = 1.70F + R * 0.32F;
        // 시선 정중앙(조준점 방향)의 점 A
        float ax = ox + fx * d, ay = oy + fy * d, az = oz + fz * d;
        // 평면 내 기울기(tilt): 위 축을 오른쪽으로 회전
        float ct = (float) Math.cos(tilt), st = (float) Math.sin(tilt);
        float upx = ux * ct + rx * st, upy = uy * ct + ry * st, upz = uz * ct + rz * st;
        float rgx = rx * ct - ux * st, rgy = ry * ct - uy * st, rgz = rz * ct - uz * st;
        // 스윕 진행 이징 (빠르게 드러나고 천천히 멈춤)
        float prog = 1F - (float) Math.pow(1F - t, 2.2);
        if (prog < 0.02F) prog = 0.02F;

        float base = (float) f.inner;
        if (!(base >= 0.10F) || base > 0.90F) base = 0.42F;
        int borderCol, bodyCol, coreCol, accentCol;
        switch (wk) {
            case RaksFx.WC_GREATSWORD: borderCol = 0x3A0D06; bodyCol = 0xFF9A2E; coreCol = 0xFFFBE8; accentCol = 0xFFD24A; break;
            case RaksFx.WC_DAGGER:     borderCol = 0x1A0636; bodyCol = 0xA45CFF; coreCol = 0xF8F0FF; accentCol = 0x3CE8D0; break;
            case RaksFx.WC_SPEAR:      borderCol = 0x2E2408; bodyCol = 0xFFD27A; coreCol = 0xFFFFFF; accentCol = 0x8FE4FF; break;
            case RaksFx.WC_MACE:       borderCol = 0x341504; bodyCol = 0xFFA43A; coreCol = 0xFFF4D6; accentCol = 0xFFD98A; break;
            case RaksFx.WC_STAFF:      borderCol = 0x062B2E; bodyCol = 0x3FE8D8; coreCol = 0xFFFFFF; accentCol = 0xB58BFF; break;
            default:                   borderCol = 0x0B2748; bodyCol = 0x5FC2FF; coreCol = 0xFFFFFF; accentCol = 0xCFE8FF; break;
        }

        boolean stab = sweepHalf < 0.42F;
        if (stab) {
            drawThrust(bs, m, ax, ay, az, cr, cu, R, t, prog, fade, bodyCol, coreCol, borderCol);
            return;
        }

        VertexConsumer vc = bs.getBuffer(type(TEX_SLASH));
        // ① 어두운 고대비 테두리(halo) — 밝은 하늘에서도 윤곽이 또렷하게
        slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                R * 1.04F, Math.max(0.06F, base - 0.16F), sweepHalf, dir, prog * 0.95F, 1.0F, 0.24F, 0.03F,
                borderCol, fade, 0.64F, -0.05F * R);
        // ② 본체 — 무기군 대표색
        slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                R, base, sweepHalf, dir, prog, 1.0F, 0.22F, 0.10F, bodyCol, fade, 0.74F, 0F);
        // ③ 백색 발광 코어 — 바깥 날 쪽에 두꺼운 화이트-핫 라인
        slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                R, Math.min(0.90F, base + 0.24F), sweepHalf, dir, prog, 1.0F, 0.22F, 0.12F,
                coreCol, fade, 0.80F, 0.035F * R);

        float[] pv = new float[3];
        switch (wk) {
            case RaksFx.WC_GREATSWORD: {
                // 진홍 안쪽 잔상 + 금빛 파편
                slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                        R * 0.97F, Math.min(0.88F, base + 0.10F), sweepHalf, dir, prog * 0.98F, 0.78F, 0.24F, 0.08F,
                        0xE03A32, fade, 0.58F, -0.02F * R);
                slashPivot(pv, ax, ay, az, fx, fy, fz, upx, upy, upz, R, base, 0F);
                VertexConsumer vcs = bs.getBuffer(type(TEX_CRITSPARK));
                float aStart = dir >= 0 ? -sweepHalf : sweepHalf;
                float span = (dir >= 0 ? 1F : -1F) * sweepHalf * 2F;
                int nf = 11;
                for (int k = 0; k < nf; k++) {
                    float h = frac((float) Math.sin((k + 3) * 24.713F) * 9137.31F);
                    if (h > prog) continue;
                    float th = aStart + span * h;
                    float c0 = (float) Math.cos(th), s0 = (float) Math.sin(th);
                    float dx = upx * c0 + rgx * s0, dy = upy * c0 + rgy * s0, dz = upz * c0 + rgz * s0;
                    float tx = -upx * s0 + rgx * c0, ty = -upy * s0 + rgy * c0, tz = -upz * s0 + rgz * c0;
                    float out = R * (1.03F + (0.10F + 0.34F * h) * t);
                    float px = pv[0] + dx * out + tx * (h - 0.5F) * R * 0.08F;
                    float py = pv[1] + dy * out + ty * (h - 0.5F) * R * 0.08F;
                    float pz = pv[2] + dz * out + tz * (h - 0.5F) * R * 0.08F;
                    float sz = R * (0.06F + 0.085F * h) * (1F - 0.30F * t);
                    int ca = (int) (fade * 0.95F * 255F * (1F - 0.30F * t));
                    planeQuad(vcs, m, px, py, pz, tx, ty, tz, dx, dy, dz, sz, sz * 0.55F, k * 0.7F + t, accentCol, ca, 0F, 0F, 1F, 1F);
                }
                break;
            }
            case RaksFx.WC_DAGGER: {
                // 반대 대각 청록 참격 — 교차 X 쌍선
                float t2 = Math.max(0F, (t - 0.08F) / 0.92F);
                float prog2 = 1F - (float) Math.pow(1F - t2, 2.2F);
                float fade2 = (float) Math.pow(Math.max(0.0, 1.0 - t), 1.10);
                float ct2 = (float) Math.cos(-tilt), st2 = (float) Math.sin(-tilt);
                float up2x = ux * ct2 + rx * st2, up2y = uy * ct2 + ry * st2, up2z = uz * ct2 + rz * st2;
                float rg2x = rx * ct2 - ux * st2, rg2y = ry * ct2 - uy * st2, rg2z = rz * ct2 - uz * st2;
                slashBand(vc, m, ax, ay, az, fx, fy, fz, up2x, up2y, up2z, rg2x, rg2y, rg2z,
                        R * 1.02F, Math.max(0.06F, base - 0.12F), sweepHalf, -dir, prog2 * 0.95F, 1.0F, 0.24F, 0.03F,
                        borderCol, fade2, 0.62F, -0.05F * R);
                slashBand(vc, m, ax, ay, az, fx, fy, fz, up2x, up2y, up2z, rg2x, rg2y, rg2z,
                        R * 0.98F, base, sweepHalf, -dir, prog2, 1.0F, 0.18F, 0.10F, accentCol, fade2, 0.74F, 0F);
                slashBand(vc, m, ax, ay, az, fx, fy, fz, up2x, up2y, up2z, rg2x, rg2y, rg2z,
                        R * 0.94F, Math.min(0.90F, base + 0.24F), sweepHalf, -dir, prog2, 0.95F, 0.18F, 0.12F,
                        0xFFFFFF, fade2, 0.78F, 0.03F * R);
                break;
            }
            case RaksFx.WC_SPEAR: {
                float aStart = dir >= 0 ? -sweepHalf : sweepHalf;
                float span = (dir >= 0 ? 1F : -1F) * sweepHalf * 2F;
                slashPivot(pv, ax, ay, az, fx, fy, fz, upx, upy, upz, R, base, 0F);
                VertexConsumer vcs = bs.getBuffer(type(TEX_THRUST));
                int nk = 7;
                for (int k = 0; k < nk; k++) {
                    float h = (k + 0.6F) / nk;
                    if (h > prog) continue;
                    float th = aStart + span * h;
                    float c0 = (float) Math.cos(th), s0 = (float) Math.sin(th);
                    float dx = upx * c0 + rgx * s0, dy = upy * c0 + rgy * s0, dz = upz * c0 + rgz * s0;
                    float tx = -upx * s0 + rgx * c0, ty = -upy * s0 + rgy * c0, tz = -upz * s0 + rgz * c0;
                    float out = R * (1.06F + 0.16F * t);
                    planeQuad(vcs, m, pv[0] + dx * out, pv[1] + dy * out, pv[2] + dz * out, dx, dy, dz, tx, ty, tz,
                            R * (0.16F + 0.12F * h) * (0.5F + 0.7F * t), R * 0.055F, 0F, accentCol,
                            (int) (fade * 0.95F * 255F), 0F, 0F, 1F, 1F);
                }
                break;
            }
            case RaksFx.WC_MACE: {
                // 원형 충격파 — 조준점 정중앙 둘레로 확산
                VertexConsumer sr = bs.getBuffer(type(TEX_SHOCKRING));
                float ringR = R * (0.50F + 0.78F * prog);
                planeQuad(sr, m, ax, ay, az, upx, upy, upz, rgx, rgy, rgz, ringR, ringR, 0.30F * t, accentCol,
                        (int) (fade * 0.92F * 255F), 0F, 0F, 1F, 1F);
                if (t > 0.10F) {
                    float rp = Math.max(0F, (t - 0.10F) / 0.90F);
                    float ringR2 = R * (0.34F + 0.95F * (1F - (1F - rp) * (1F - rp)));
                    planeQuad(sr, m, ax, ay, az, upx, upy, upz, rgx, rgy, rgz, ringR2, ringR2, -0.22F * t, borderCol,
                            (int) (fade * 0.78F * 220F), 0F, 0F, 1F, 1F);
                }
                break;
            }
            case RaksFx.WC_STAFF: {
                float t2 = Math.max(0F, (t - 0.07F) / 0.93F);
                float prog2 = 1F - (float) Math.pow(1F - t2, 2.2F);
                float fade2 = (float) Math.pow(Math.max(0.0, 1.0 - t), 1.10);
                slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                        R * 0.96F, Math.min(0.88F, base + 0.04F), sweepHalf, -dir, prog2, 0.85F, 0.26F, 0.06F,
                        accentCol, fade2, 0.66F, -0.04F * R);
                slashPivot(pv, ax, ay, az, fx, fy, fz, upx, upy, upz, R, base, 0F);
                VertexConsumer vcs = bs.getBuffer(type(TEX_CRITSPARK));
                float aStart = dir >= 0 ? -sweepHalf : sweepHalf;
                float span = (dir >= 0 ? 1F : -1F) * sweepHalf * 2F;
                int ns = 12;
                for (int k = 0; k < ns; k++) {
                    float h = frac((float) Math.sin((k + 5) * 17.317F) * 7331.91F);
                    if (h > prog) continue;
                    float th = aStart + span * h;
                    float c0 = (float) Math.cos(th), s0 = (float) Math.sin(th);
                    float dx = upx * c0 + rgx * s0, dy = upy * c0 + rgy * s0, dz = upz * c0 + rgz * s0;
                    float tx = -upx * s0 + rgx * c0, ty = -upy * s0 + rgy * c0, tz = -upz * s0 + rgz * c0;
                    float rr = R * (0.76F + 0.34F * h) + R * 0.10F * t;
                    float tw = 0.45F + 0.55F * (float) Math.abs(Math.sin(t * 9.0 + k * 1.7));
                    float sz = R * (0.06F + 0.085F * h) * (1F - 0.3F * t);
                    int col2 = (k % 3 == 0) ? 0xFFF6C8 : ((k % 3 == 1) ? accentCol : 0x7FF6E4);
                    planeQuad(vcs, m, pv[0] + dx * rr, pv[1] + dy * rr, pv[2] + dz * rr, tx, ty, tz, dx, dy, dz,
                            sz, sz, k * 0.9F + t * 2.0F, col2, (int) (fade * 0.95F * 255F * tw), 0F, 0F, 1F, 1F);
                }
                break;
            }
            default: {
                // 한손검 — 청백 잔상 + 백색 코어에 가까운 은빛 에지
                slashBand(vc, m, ax, ay, az, fx, fy, fz, upx, upy, upz, rgx, rgy, rgz,
                        R * 0.98F, Math.min(0.88F, base + 0.06F), sweepHalf, dir, prog * 0.97F, 0.78F, 0.22F, 0.07F,
                        accentCol, fade, 0.62F, -0.025F * R);
                break;
            }
        }
    }

    /**
     * 찌르기 스파이크 — 화면을 정면으로 보는 빌보드(카메라 right·up)로 조준점 중앙을 뚫고 뻗는다.
     *  · 예전에는 시선(fwd) 축에 평면을 눕혀 1인칭에서 1px 선으로 보였음.
     *  · 어두운 테두리 → 무기군 색 스파이크 → 백색 코어 + 별빛 + 확산 링.
     */
    private static void drawThrust(MultiBufferSource.BufferSource bs, Matrix4f m,
                                   float ax, float ay, float az,
                                   Vector3f cr, Vector3f cu,
                                   float R, float t, float prog, float fade,
                                   int colPrimary, int colCore, int colBorder) {
        VertexConsumer vc = bs.getBuffer(type(TEX_THRUST));
        float len = R * (0.55F + 0.85F * prog);
        float wid = R * 0.17F * (1F - 0.30F * t);
        camQuad(vc, m, ax, ay, az, cr, cu, len * 1.04F, wid * 1.5F, -0.58F, colBorder, (int) (fade * 0.95F * 255F));
        camQuad(vc, m, ax, ay, az, cr, cu, len, wid, -0.58F, colPrimary, (int) (fade * 255F));
        camQuad(vc, m, ax, ay, az, cr, cu, len * 0.78F, wid * 0.42F, -0.58F, colCore, (int) (fade * 250F));
        // 끝점 별빛 + 확산 충격 링
        VertexConsumer sp = bs.getBuffer(type(TEX_CRITSPARK));
        float ss = R * (0.16F + 0.32F * prog);
        camQuad(sp, m, ax, ay, az, cr, cu, ss, ss, 0.6F + t * 2.4F, colCore, (int) (fade * 245F));
        VertexConsumer sr = bs.getBuffer(type(TEX_SHOCKRING));
        float rr = R * (0.20F + 0.50F * prog);
        camQuad(sr, m, ax, ay, az, cr, cu, rr, rr, 0F, colPrimary, (int) (fade * 220F));
    }
}
