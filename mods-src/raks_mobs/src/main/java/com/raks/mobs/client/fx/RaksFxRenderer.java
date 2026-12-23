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
import org.joml.Matrix4f;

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
            // 2) 장판 · 충격파
            for (RaksFx.Fx f : effects) {
                if (dim == null || !dim.equals(f.dim) || !f.ready(now) || f.expired(now)) continue;
                drawFx(bs, m, f, now, cx, cy, cz);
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
                               float camX, float camY, float camZ) {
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
            default:
                break;
        }
    }
}
