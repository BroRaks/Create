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

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * raks_mobs 독자 3D 렌더러 — 회전 소용돌이 포탈 + 레이드 바닥 장판(바깥→안쪽으로 차오름) + 충격파.
 *
 *  · RenderLevelStageEvent.AFTER_PARTICLES 에서 world 공간(카메라 상대 좌표)에 직접 그린다.
 *  · 텍스처: assets/raks_mobs/textures/fx/*.png · RenderType.entityTranslucentEmissive(NO_CULL · FULL_BRIGHT).
 *  · 모든 도형은 사각형(QUADS) 버텍스로 만들며 setColor 틴트로 색을 입힌다(텍스처는 백색 + 알파 패턴).
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class RaksFxRenderer {
    private RaksFxRenderer() {}

    private static final ResourceLocation TEX_PORTAL = rl("portal_vortex.png");
    private static final ResourceLocation TEX_CIRCLE = rl("telegraph_circle.png");
    private static final ResourceLocation TEX_RING = rl("telegraph_ring.png");
    private static final ResourceLocation TEX_CONE = rl("telegraph_cone.png");
    private static final ResourceLocation TEX_LINE = rl("telegraph_line.png");
    private static final ResourceLocation TEX_SHOCK = rl("impact_shockwave.png");
    // ── RRPG 독자 전투모션 3D 참격 이미지 (고해상도 알파 · tools/generate_combat_fx.py) ──
    private static final ResourceLocation TEX_SLASH = rl("slash_arc.png");
    private static final ResourceLocation TEX_FLASH = rl("hit_flash.png");
    private static final ResourceLocation TEX_SHOCKRING = rl("shock_ring.png");
    private static final ResourceLocation TEX_CRITSPARK = rl("crit_spark.png");
    private static final ResourceLocation TEX_PARRY = rl("parry_ring.png");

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
        if (!havePortal && !haveFx) return;

        Vec3 cam = event.getCamera().getPosition();
        float cx = (float) cam.x, cy = (float) cam.y, cz = (float) cam.z;
        // 카메라 빌보드 기준(오른쪽 · 위) — 참격 플래시·충격파 링·패링 섬광이 카메라를 정면으로 본다
        Quaternionf camQ = event.getCamera().rotation();
        Vector3f camRight = new Vector3f(1.0F, 0.0F, 0.0F).rotate(camQ);
        Vector3f camUp = new Vector3f(0.0F, 1.0F, 0.0F).rotate(camQ);
        PoseStack pose = event.getPoseStack();
        ByteBufferBuilder bb = new ByteBufferBuilder(1 << 15);
        MultiBufferSource.BufferSource bs = MultiBufferSource.immediate(bb);
        pose.pushPose();
        try {
            Matrix4f m = pose.last().pose();
            // 1) 포탈 — 바닥 마법진(회전) + 세로 소용돌이 빌보드(역회전 코어)
            for (RaksFx.Portal p : portals) {
                if (dim == null || !dim.equals(p.dim)) continue;
                float px = (float) (p.x - cx), py = (float) (p.y - cy), pz = (float) (p.z - cz);
                float r = (float) p.radius, h = (float) p.height;
                double tt = now * 1e-9;
                float pulse = 0.88F + 0.12F * (float) Math.sin(tt * 3.1 + p.x * 0.7 + p.z * 0.3);
                VertexConsumer vp = bs.getBuffer(type(TEX_PORTAL));
                // 바닥 마법진 (시계방향 회전)
                discRot(vp, m, px, py + 0.05F, pz, r * 1.08F * pulse, (float) (tt * 0.7), 0xFFFFFF, (int) (235 * pulse));
                // 세로 소용돌이 — 카메라를 바라보는 원통형 빌보드
                float dxc = cx - (float) p.x, dzc = cz - (float) p.z;
                float len = (float) Math.sqrt(dxc * dxc + dzc * dzc);
                if (len < 1e-4F) { dxc = 0F; dzc = 1F; len = 1F; }
                float rx = -dzc / len, rz = dxc / len;   // 카메라 오른쪽 벡터
                float cyv = py + h * 0.5F;
                billboardRot(vp, m, px, cyv, pz, rx, rz, r * 0.98F, h * 0.5F, (float) (tt * 0.9), 0xFFFFFF, (int) (225 * pulse));
                billboardRot(vp, m, px, cyv, pz, rx, rz, r * 0.55F, h * 0.36F, (float) (-tt * 1.6), 0xFFFFFF, (int) (190 * pulse));
            }
            // 2) 장판 · 충격파 · 전투모션 3D 참격
            for (RaksFx.Fx f : effects) {
                if (dim == null || !dim.equals(f.dim) || !f.ready(now) || f.expired(now)) continue;
                drawFx(bs, m, f, now, cx, cy, cz, camRight, camUp);
            }
        } finally {
            pose.popPose();
        }
        bs.endBatch();
        bb.close();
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

    /** 바닥(수평) 원판 — rot 만큼 UV/형상 회전, 4정점. */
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

    /** 카메라를 향하는 세로 빌보드 — UV 를 rot 만큼 돌려 텍스처가 소용돌이친다. */
    private static void billboardRot(VertexConsumer vc, Matrix4f m, float cx, float cy, float cz,
                                     float rx, float rz, float halfW, float halfH, float rot, int color, int alpha) {
        if (halfW <= 0 || halfH <= 0 || alpha <= 0) return;
        float c = (float) Math.cos(rot), s = (float) Math.sin(rot);
        float[] ox = { -halfW, halfW, halfW, -halfW };
        float[] oy = { halfH, halfH, -halfH, -halfH };
        float[] uu = { 0F, 1F, 1F, 0F };
        float[] vv = { 0F, 0F, 1F, 1F };
        for (int i = 0; i < 4; i++) {
            float du = uu[i] - 0.5F, dv = vv[i] - 0.5F;
            float ru = 0.5F + du * c - dv * s;
            float rv = 0.5F + du * s + dv * c;
            float x = cx + rx * ox[i];
            float z = cz + rz * ox[i];
            float y = cy + oy[i];
            v(vc, m, x, y, z, ru, rv, color, alpha);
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
                VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
                float R = (float) f.r;
                float fadeIn = Math.min(1F, 0.35F + t * 4F);
                // 기본 원판 — 시간이 갈수록 진해진다
                discRot(vc, m, x, y + 0.05F, z, R, 0F, col, (int) ((0.26F + 0.42F * t) * 255F * fadeIn));
                // 바깥 → 안쪽으로 닫히는 밝은 링
                float rc = R * Math.max(0.05F, 1F - t);
                discRot(vc, m, x, y + 0.06F, z, rc, 0F, col, (int) (0.92F * 255F * Math.min(1F, 0.35F + t)));
                break;
            }
            case RaksFx.SHAPE_SAFE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
                float R = (float) f.r;
                float pulse = 0.72F + 0.28F * (float) Math.sin(t * Math.PI * 6.0);
                discRot(vc, m, x, y + 0.05F, z, R, 0F, col, (int) (0.62F * 255F * pulse));
                discRot(vc, m, x, y + 0.055F, z, R * 0.42F, 0F, col, (int) (0.45F * 255F * pulse));
                break;
            }
            case RaksFx.SHAPE_RING: {
                VertexConsumer vc = bs.getBuffer(type(TEX_RING));
                float rOut = (float) f.r, rIn = (float) Math.max(0.0, f.inner);
                ringBand(vc, m, x, y + 0.05F, z, rIn, rOut, 56, col, (int) ((0.24F + 0.22F * t) * 255F), 0F);
                float rCur = rOut - (rOut - rIn) * t;
                ringBand(vc, m, x, y + 0.06F, z, Math.max(rIn, rCur), rOut, 56, col, (int) (0.82F * 255F), 0F);
                break;
            }
            case RaksFx.SHAPE_CONE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CONE));
                float R = (float) f.r;
                fan(vc, m, x, y + 0.05F, z, R, R * 0.94F, (float) f.dirRad, (float) f.halfRad, col, (int) ((0.20F + 0.28F * t) * 255F));
                float rc = R * (1F - 0.94F * t);
                fan(vc, m, x, y + 0.06F, z, R, rc, (float) f.dirRad, (float) f.halfRad, col, (int) (0.86F * 255F));
                break;
            }
            case RaksFx.SHAPE_LINE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_LINE));
                float L = (float) f.r;
                float w = (float) (f.w > 0.0 ? f.w : 1.0);
                lineQuad(vc, m, x, y + 0.05F, z, (float) f.dirRad, 0F, L, w * 0.5F, col, (int) ((0.20F + 0.26F * t) * 255F), 0F, 1F);
                float d0 = L * (1F - 0.94F * t);
                lineQuad(vc, m, x, y + 0.06F, z, (float) f.dirRad, d0, L, w * 0.5F, col, (int) (0.86F * 255F), d0 / L, 1F);
                break;
            }
            case RaksFx.IMPACT_CIRCLE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_SHOCK));
                float R = (float) (f.r * (0.25F + 0.85F * t));
                int a = (int) (Math.pow(1F - t, 1.5) * 0.95F * 255F);
                discRot(vc, m, x, y + 0.07F, z, R, 0F, col, a);
                break;
            }
            case RaksFx.IMPACT_RING: {
                VertexConsumer vc = bs.getBuffer(type(TEX_SHOCK));
                float rOut = (float) f.r;
                float R = rOut * (0.55F + 0.62F * t);
                int a = (int) (Math.pow(1F - t, 1.4) * 0.92F * 255F);
                discRot(vc, m, x, y + 0.07F, z, R, 0F, col, a);
                break;
            }
            case RaksFx.IMPACT_CONE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CONE));
                float R = (float) (f.r * (0.35F + 0.68F * t));
                int a = (int) (Math.pow(1F - t, 1.5) * 0.9F * 255F);
                fan(vc, m, x, y + 0.07F, z, R, 0F, (float) f.dirRad, (float) f.halfRad, col, a);
                break;
            }
            case RaksFx.FX_SLASH: {
                drawSlash(bs, m, f, t, x, y, z);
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

    // ── 전투모션 3D 참격 그리기 ──────────────────────────────────────

    /** 카메라를 정면으로 보는 빌보드 쿼드 (rot = 화면 내 회전, 시계방향). */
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

    /**
     * 휘어지는 참격 아크 리본 — 플레이어 전방 원호를 사선으로 기울여 스윕한다.
     *  · 슬래시 텍스처(slash_arc.png): 가로 U = 아크를 따라(0→1), 세로 V = 바깥 날(0) → 안쪽 꼬리(1).
     *  · 스윕: 처음엔 시작 각도에서 조금씩 드러나고(이징), 끝까지 드러난 뒤 서서히 사라진다.
     */
    private static void drawSlash(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                  float x, float y, float z) {
        int alpha = (int) (Math.pow(Math.max(0.0, 1.0 - t), 1.15) * 255.0);
        if (alpha <= 2) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_SLASH));
        float yaw = (float) f.dirRad;
        float pitch = (float) f.pitch;
        float tilt = (float) f.tilt;
        float R = (float) f.r;
        float sweepHalf = (float) (f.sweep * 0.5);
        float dir = f.dir >= 0 ? 1F : -1F;
        float cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
        float fwx = (float) -Math.sin(yaw);
        float fwz = (float) Math.cos(yaw);
        // 플레이어 오른쪽(수평): (-fwz, fwx)
        float rx = -fwz, rz = fwx;
        float tiltTan = (float) Math.tan(tilt) * 0.55F;
        float prog = 1F - (1F - t) * (1F - t);           // easeOut
        if (prog < 0.06F) prog = 0.06F;
        float aStart = dir >= 0 ? -sweepHalf : sweepHalf;
        float aEnd = dir >= 0 ? sweepHalf : -sweepHalf;
        float aNow = aStart + (aEnd - aStart) * prog;
        float kIn = (float) Math.max(0.05F, Math.min(0.95F, f.inner));
        int n = 22;
        int col = f.color;
        float a0 = -sweepHalf, a1 = sweepHalf;
        for (int i = 0; i < n; i++) {
            float u0 = i / (float) n;
            float u1 = (i + 1) / (float) n;
            float th0 = aStart + (aEnd - aStart) * u0 * prog;
            float th1 = aStart + (aEnd - aStart) * u1 * prog;
            float s0 = th0 / sweepHalf, s1 = th1 / sweepHalf;
            float c0 = (float) Math.cos(th0), n0 = (float) Math.sin(th0);
            float c1 = (float) Math.cos(th1), n1 = (float) Math.sin(th1);
            // 텍스처 U: 아크 전체(시작→끝) 기준. dir=-1 이면 반전 매핑(스윕 방향과 텍스처 방향 일치)
            float tex0 = (th0 - a0) / (a1 - a0);
            float tex1 = (th1 - a0) / (a1 - a0);
            if (dir < 0) { tex0 = 1F - tex0; tex1 = 1F - tex1; }
            tex0 = Math.max(0F, Math.min(1F, tex0));
            tex1 = Math.max(0F, Math.min(1F, tex1));
            // 바깥날 점(반지름 R) · 안쪽 점(반지름 R*kIn)
            float ox0 = x + fwx * c0 * R + rx * n0 * R;
            float oz0 = z + fwz * c0 * R + rz * n0 * R;
            float oy0 = y - sp * c0 * R + tiltTan * s0 * R;
            float ox1 = x + fwx * c1 * R + rx * n1 * R;
            float oz1 = z + fwz * c1 * R + rz * n1 * R;
            float oy1 = y - sp * c1 * R + tiltTan * s1 * R;
            float ix0 = x + (fwx * c0 + rx * n0) * R * kIn;
            float iz0 = z + (fwz * c0 + rz * n0) * R * kIn;
            float iy0 = y - sp * c0 * R * kIn + tiltTan * s0 * R * kIn;
            float ix1 = x + (fwx * c1 + rx * n1) * R * kIn;
            float iz1 = z + (fwz * c1 + rz * n1) * R * kIn;
            float iy1 = y - sp * c1 * R * kIn + tiltTan * s1 * R * kIn;
            if (c0 < -0.35F && c1 < -0.35F) continue; // 등 뒤로 넘어가는 꼬리는 그리지 않음
            // 안쪽→바깥 순서로 쿼드 (텍스처 위 = 바깥날)
            v(vc, m, ix0, iy0, iz0, tex0, 0.97F, col, alpha);
            v(vc, m, ix1, iy1, iz1, tex1, 0.97F, col, alpha);
            v(vc, m, ox1, oy1, oz1, tex1, 0.03F, col, alpha);
            v(vc, m, ox0, oy0, oz0, tex0, 0.03F, col, alpha);
        }
    }
}
