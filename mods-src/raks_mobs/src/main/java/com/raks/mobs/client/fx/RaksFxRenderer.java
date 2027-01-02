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
import net.minecraft.world.entity.Entity;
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
    // ── 포탈 스킨 P2「아케인 볼텍스」(보스 포탈) · T2「사이언 하이퍼드라이브」(마을↔1섬 관문 포탈) — 2026-12-29 (CC0 1.0) ──
    //    기본 5장(portal_*)은 그대로 두고, 포탈별 style('p2' / 't2')에 따라 다른 5장 세트를 고른다.
    private static final ResourceLocation TEX_P2_VORTEX = rl("portal_p2_vortex.png");
    private static final ResourceLocation TEX_P2_RUNES = rl("portal_p2_ring.png");
    private static final ResourceLocation TEX_P2_HALO = rl("portal_p2_halo.png");
    private static final ResourceLocation TEX_P2_COLUMN = rl("portal_p2_column.png");
    private static final ResourceLocation TEX_P2_MOTE = rl("portal_p2_mote.png");
    private static final ResourceLocation TEX_T2_VORTEX = rl("portal_t2_vortex.png");
    private static final ResourceLocation TEX_T2_RUNES = rl("portal_t2_ring.png");
    private static final ResourceLocation TEX_T2_HALO = rl("portal_t2_halo.png");
    private static final ResourceLocation TEX_T2_COLUMN = rl("portal_t2_column.png");
    private static final ResourceLocation TEX_T2_MOTE = rl("portal_t2_mote.png");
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
    // ── RRPG 4직업 Lv.5 스킬 전용 3D 이펙트 텍스처 9종 (2026-12-25 · tools/generate_lv5_fx.py) ──
    private static final ResourceLocation TEX_LV5_SNOWFLAKE = rl("lv5_snowflake.png");
    private static final ResourceLocation TEX_LV5_CRYSTAL = rl("lv5_crystal.png");
    private static final ResourceLocation TEX_LV5_PILLAR = rl("lv5_pillar.png");
    private static final ResourceLocation TEX_LV5_RING = rl("lv5_slash_ring.png");
    private static final ResourceLocation TEX_LV5_RUNE = rl("lv5_rune_circle.png");
    private static final ResourceLocation TEX_LV5_TALISMAN = rl("lv5_talisman.png");
    private static final ResourceLocation TEX_LV5_FISSURE = rl("lv5_fissure.png");
    private static final ResourceLocation TEX_LV5_RIBBON = rl("lv5_ribbon.png");
    private static final ResourceLocation TEX_LV5_ARROW = rl("lv5_arrow.png");
    // ── 보스 사각형 격자 예고 장판 · 수직 빛기둥 · 도적 연막 (2026-12-25 · tools/generate_square_fx.py) ──
    private static final ResourceLocation TEX_SQ_FRAME = rl("fx_square_frame.png");
    private static final ResourceLocation TEX_SQ_FILL = rl("fx_square_fill.png");
    private static final ResourceLocation TEX_BEAM = rl("fx_beam.png");
    private static final ResourceLocation TEX_SMOKE = rl("fx_smoke.png");
    // ── 보스 내려찍기 3D 궤적 리본 · 블록 파편 (2026-12-25 · tools/generate_slam_fx.py) ──
    private static final ResourceLocation TEX_SLAM_RIBBON = rl("fx_slam_ribbon.png");
    private static final ResourceLocation TEX_DEBRIS = rl("fx_debris_block.png");
    // ── 공허의 꽃(Void Blossom) S2-C「코어 플라즈마 버스트」 사각 바닥 장판 · 충격파 4종 + plate (2026-12-29 · CC0 1.0) ──
    //    /workspace/void_vfx_s2v3_work/textures_square_v3/S2C_coreplasma/ 4장을 그대로 넣고, v3 시뮬의 make_plate(64, 0.10) 만 vb_plate.png 로 동봉.
    //    흰색 RGB + 알파 마스크 — 버텍스 틴트가 색을 정한다. (기존 원형 telegraph_* 4장은 다른 보스용으로 그대로 보존)
    private static final ResourceLocation TEX_VB_ZONE = rl("vb_telegraph_zone.png");
    private static final ResourceLocation TEX_VB_RING = rl("vb_telegraph_ring.png");
    private static final ResourceLocation TEX_VB_WAVE = rl("vb_impact_wave.png");
    private static final ResourceLocation TEX_VB_LINE = rl("vb_telegraph_line.png");
    private static final ResourceLocation TEX_VB_PLATE = rl("vb_plate.png");
    // ── 2026-12-30 포자탄 SP-B「독성 균사 격자 타일」 4장 + 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 궤적 1장 ──
    //    SP-B: /workspace/void_spb_blb_work/textures/SPB_mycelium/ (v2 독 리터칭) · BL-B: /workspace/blade_vfx_work/textures_blade/BLB_crystalblade/
    //    (vb_telegraph_line.png 는 BL-B telegraph_line 으로 교체 · vb_blade_trail.png 신규)
    private static final ResourceLocation TEX_VB_SP_ZONE = rl("vb_spore_zone.png");
    private static final ResourceLocation TEX_VB_SP_FRAME = rl("vb_spore_frame.png");
    private static final ResourceLocation TEX_VB_SP_POOL = rl("vb_spore_pool.png");
    private static final ResourceLocation TEX_VB_SP_IMPACT = rl("vb_spore_impact.png");
    private static final ResourceLocation TEX_VB_BLADE_TRAIL = rl("vb_blade_trail.png");
    // ── 2026-12-30 공허의 꽃 2페 즉사기 「공허의 개화」 WP-A 사각 격자 리비전 5장 ──
    //    vb_wipe(1024² · r=32 판정 원 밖 알파 0 으로 잘린 66×66 1·4·8블록 격자) · vb_wipe_zone(1024² · r=32 판정 원 채움)
    //    vb_safe(512² · 정확히 6×6 경계의 에메랄드 성소 바닥 룬) · vb_safe_wall(512×128 · 사각 보호벽) · vb_solid(16² · 단색 채움)
    private static final ResourceLocation TEX_VB_WIPE = rl("vb_wipe.png");
    private static final ResourceLocation TEX_VB_WIPE_ZONE = rl("vb_wipe_zone.png");
    private static final ResourceLocation TEX_VB_SAFE = rl("vb_safe.png");
    private static final ResourceLocation TEX_VB_SAFE_WALL = rl("vb_safe_wall.png");
    private static final ResourceLocation TEX_VB_SOLID = rl("vb_solid.png");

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
        // 2026-12-31 같은 패턴 통짜 묶음 — 디바운스 창이 지난 원작 인디케이터/착탄 패킷 군집을 통짜 1장으로 합쳐 띄운다.
        try { VoidBlossomFxHook.flushPending(now); } catch (Throwable ignored) {}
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
        boolean haveTrail = WroughtnautTrail.hasActive(now);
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
            // 2) 보스 장판 · 충격파 · 스킬(Lv.5) 3D 이펙트
            for (RaksFx.Fx f : effects) {
                if (dim == null || !dim.equals(f.dim) || !f.ready(now) || f.expired(now)) continue;
                drawFx(bs, m, f, now, cx, cy, cz, camRight, camUp);
            }
            // 3) 강철 기사 전용 모션 무기 궤적 리본 (KN-1 돌진 · KN-2 도약 · KN-3 회전 2겹 · KN-4 횡베기 2장 — 바닥 장판 0 의 유일한 시각)
            if (haveTrail) drawWroughtnautTrails(bs, m, cx, cy, cz, now);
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

        // 포탈 스킨 — p.style ('p2' 보스 포탈 · 't2' 마을↔1섬 관문 포탈 · 그 밖은 기존 기본 세트)
        String st = p.style == null ? "" : p.style;
        boolean p2 = "p2".equals(st);
        boolean t2 = !p2 && "t2".equals(st);
        ResourceLocation texHalo = t2 ? TEX_T2_HALO : (p2 ? TEX_P2_HALO : TEX_PORTAL_HALO);
        ResourceLocation texRunes = t2 ? TEX_T2_RUNES : (p2 ? TEX_P2_RUNES : TEX_PORTAL_RUNES);
        ResourceLocation texVortex = t2 ? TEX_T2_VORTEX : (p2 ? TEX_P2_VORTEX : TEX_PORTAL);
        ResourceLocation texColumn = t2 ? TEX_T2_COLUMN : (p2 ? TEX_P2_COLUMN : TEX_PORTAL_COLUMN);
        ResourceLocation texMote = t2 ? TEX_T2_MOTE : (p2 ? TEX_P2_MOTE : TEX_PORTAL_MOTE);
        // 0) 바닥 마법진 — 빛무리 + 역회전 룬 링 + 안쪽 소용돌이 (전부 원판, 모서리 없음)
        VertexConsumer ghalo = bs.getBuffer(type(texHalo));
        discRot(ghalo, m, px, py + 0.05F, pz, r * 1.02F * pulse, (float) (-tt * 0.16), 0xFFFFFF, (int) (118 * pulse));
        VertexConsumer grune = bs.getBuffer(type(texRunes));
        discRot(grune, m, px, py + 0.06F, pz, r * 0.98F, (float) (tt * 0.32), 0xFFFFFF, (int) (232 * pulse));
        VertexConsumer gswirl = bs.getBuffer(type(texVortex));
        discRot(gswirl, m, px, py + 0.07F, pz, r * 0.52F, (float) (-tt * 0.95), 0xFFE6FF, (int) (165 * pulse));

        // 1) 바닥 → 볼텍스 하단 상승 빛기둥 (세로 빌보드 — 원통형이라 옆에서도 보인다)
        float dxc = -px, dzc = -pz;
        float len = (float) Math.sqrt(dxc * dxc + dzc * dzc);
        if (len < 1e-4F) { dxc = 0F; dzc = 1F; len = 1F; }
        float brx = -dzc / len, brz = dxc / len;
        VertexConsumer col = bs.getBuffer(type(texColumn));
        float colH = Math.max(0.2F, bottom - py);
        billboardRot(col, m, px, py + colH * 0.5F, pz, brx, brz, halfW * 0.58F, colH * 0.62F, 0F, 0xFFFFFF, (int) ((118 + 42 * pulse) * 1.0F));

        // 2) 뒤 : 가장자리 빛무리 (살짝 뒤 + 큰 스케일)
        VertexConsumer halo = bs.getBuffer(type(texHalo));
        camQuad(halo, m, px + fx0 * 0.30F, cy + fy0 * 0.30F, pz + fz0 * 0.30F, cr, cu,
                halfW * 1.20F, vHalf * 1.16F, (float) (tt * 0.12), 0xFFFFFF,
                (int) ((148 + 42 * (float) Math.sin(tt * 2.3)) * pulse));

        // 3) 기본 볼텍스 — 심연 코어 + 나선 균사체 팔 (정회전)
        VertexConsumer core = bs.getBuffer(type(texVortex));
        camQuad(core, m, px + fx0 * 0.10F, cy + fy0 * 0.10F, pz + fz0 * 0.10F, cr, cu,
                halfW, vHalf, (float) (tt * 0.55), 0xFFFFFF, (int) (242 * pulse));

        // 4) 안쪽 역회전 볼텍스 — 앞으로 살짝 당겨 패럴랙스·깊이감
        camQuad(core, m, px - fx0 * 0.12F, cy - fy0 * 0.12F, pz - fz0 * 0.12F, cr, cu,
                halfW * 0.56F, vHalf * 0.56F, (float) (-tt * 1.15), 0xFFE0FF, (int) (198 * pulse));

        // 5) 중심 특이점 — 작은 백자색 심장 (맥박)
        VertexConsumer mote = bs.getBuffer(type(texMote));
        float coreSz = halfW * 0.30F * (0.86F + 0.14F * (float) Math.sin(tt * 4.2));
        camQuad(mote, m, px - fx0 * 0.16F, cy - fy0 * 0.16F, pz - fz0 * 0.16F, cr, cu,
                coreSz, coreSz * 0.92F, 0F, 0xFFEFFF, (int) (205 * pulse));

        // 6) 앞 : 역회전 룬/균사체 링 (가운데 비어 있어 코어가 그대로 보인다)
        VertexConsumer runes = bs.getBuffer(type(texRunes));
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
                                       boolean aim, boolean locked, int wc) {
        if (R <= 0.01F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
        VertexConsumer vr = bs.getBuffer(type(TEX_RING));
        // ③ 차징형 — 전체 원 테두리 먼저 · 안쪽→바깥 차오름 · 차오른 양(진행도)에 따라 주황 → 빨강
        int accent = mixCol(wc, 0xFFFFFF, 0.38F);
        int fillBright = mixCol(wc, 0xFFFFFF, 0.22F);
        int segs = rimSegs(R);
        float rim = Math.max(0.10F, Math.min(0.42F, R * 0.045F));
        // 1) 위험 영역 바탕 — 안쪽 전체가 위험임을 처음부터 보여 준다
        discRot(vc, m, x, y + 0.10F, z, R, 0F, wc, (int) ((0.32F + 0.20F * t) * 255F));
        // 2) 어두운 대비 밴드 — 밝은 테두리가 어두운 아레나 바닥에서 확 뜨게
        ringBand(vr, m, x, y + 0.12F, z, Math.max(0.05F, R * 0.84F), R * 1.08F, segs, 0x120812, 150, 0F);
        // 3) 또렷한 외곽 테두리 (고채도 · 고휘도) — t=0 부터 항상 꽉 차게
        ringBand(vr, m, x, y + 0.14F, z, Math.max(0.02F, R - rim * 2.0F), R, segs, accent, (int) (205F + 50F * t), 0F);
        // 4) 안쪽에서 바깥으로 차오르는 타이머 게이지
        float fillR = R * Math.max(0.04F, Math.min(1F, t));
        discRot(vc, m, x, y + 0.16F, z, fillR, 0F, fillBright, (int) ((0.48F + 0.40F * t) * 255F));
        discRot(vc, m, x, y + 0.17F, z, fillR * 0.96F, 0F, wc, (int) ((0.24F + 0.24F * t) * 255F));
        // 5) 진행 선단 링 — 차오르는 경계를 밝게 강조
        ringBand(vr, m, x, y + 0.18F, z, Math.max(0.0F, fillR - Math.max(0.10F, R * 0.055F)), fillR, segs, mixCol(wc, 0xFFFFFF, 0.72F), (int) (145F + 100F * t), 0F);
        if (aim) {
            // 6) 조준 포격 — 이중 링 + 고정(locked) 맥박
            float lockPulse = locked ? (0.62F + 0.38F * (float) Math.sin(t * 30F)) : (0.42F + 0.30F * t);
            ringBand(vr, m, x, y + 0.19F, z, R * 0.60F, R * 0.70F, segs, mixCol(wc, 0xFFFFFF, 0.55F), (int) (245F * Math.max(0.25F, lockPulse)), 0F);
            ringBand(vr, m, x, y + 0.20F, z, Math.max(0.02F, R * 0.95F), R * 1.02F, segs, mixCol(wc, 0xFFFFFF, 0.65F), 240, 0F);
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
        // 바닥 고대비 장판 (조준은 이중 링 + 고정 맥박 · 색은 3규칙 경고 램프)
        drawCircleTile(bs, m, x, y, z, R, col, t, aim, f.locked, warnColor(f, t));
    }

    // ── 2026-12-25 사각형 격자 예고 장판 · 수직 빛기둥 헬퍼 ───────────────
    /** 수평 사각 쿼드 — TEX_SQ_FILL UV 0..1 전체 매핑 (반폭 S). */
    private static void flatQuad(VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S, float S2, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (S <= 0.01F || S2 <= 0.01F || a <= 2) return;
        v(vc, m, cx - S, y, cz - S2, 0F, 0F, color, a);
        v(vc, m, cx + S, y, cz - S2, 1F, 0F, color, a);
        v(vc, m, cx + S, y, cz + S2, 1F, 1F, color, a);
        v(vc, m, cx - S, y, cz + S2, 0F, 1F, color, a);
    }

    /** 수평 사각 테두리 프레임 — TEX_SQ_FRAME UV 0..1 전체 매핑 (반폭 S). */
    private static void frameQuad(VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S, int color, int alpha) {
        flatQuad(vc, m, cx, y, cz, S, S, color, alpha);
    }

    /** 수직 빛기둥 쿼드 — alongX=true 면 X-Y 평면(±Z 를 향함), false 면 Z-Y 평면(±X). UV: U 폭 0..1 · V 0(위) → 1(아래). */
    private static void beamQuad(VertexConsumer vc, Matrix4f m, float cx, float y0, float y1, float cz,
                                 boolean alongX, float halfW, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (halfW <= 0.005F || y1 <= y0 + 0.05F || a <= 2) return;
        if (alongX) {
            v(vc, m, cx - halfW, y1, cz, 0F, 0F, color, a);
            v(vc, m, cx + halfW, y1, cz, 1F, 0F, color, a);
            v(vc, m, cx + halfW, y0, cz, 1F, 1F, color, a);
            v(vc, m, cx - halfW, y0, cz, 0F, 1F, color, a);
        } else {
            v(vc, m, cx, y1, cz - halfW, 0F, 0F, color, a);
            v(vc, m, cx, y1, cz + halfW, 1F, 0F, color, a);
            v(vc, m, cx, y0, cz + halfW, 1F, 1F, color, a);
            v(vc, m, cx, y0, cz - halfW, 0F, 1F, color, a);
        }
    }

    /**
     * 정사각 격자 예고 타일 — 2027-01-02 형락님 3규칙:
     *  · mode 2 = 안전(청록 고정 — 공격 장판이 아님)
     *  · mode 0/1(위험·조준) = ③ 차징형: 전체 판정 테두리(S)를 먼저 보여 주고,
     *    안쪽→바깥으로 차오르며(wc = 진행도에 따른 주황 → 빨강) 선단 밝은 프레임으로 경계를 표시.
     *    즉시 공격(≤300ms)은 호출부가 넘긴 wc 가 처음부터 빨강.
     *  · 모두 y+0.10~0.20 로 띄워 z-fighting 없음.
     */
    private static void drawSquareTile(MultiBufferSource.BufferSource bs, Matrix4f m,
                                       float x, float y, float z, float S, int col, int accent, float t, int mode, int wc) {
        if (S <= 0.05F) return;
        VertexConsumer vf = bs.getBuffer(type(TEX_SQ_FILL));
        VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
        boolean aim = (mode == 1);
        boolean safe = (mode == 2);
        float pulse = 1F;
        if (aim && t > 0.72F) pulse = 0.68F + 0.32F * (float) Math.sin(t * 46F);
        // 1) 어두운 대비 밴드 (타일 전체 + 약간 외곽) — 밝은 테두리가 어두운 바닥에서 확 뜨게
        flatQuad(vf, m, x, y + 0.10F, z, S + 0.10F, S + 0.10F, 0x0B0610, 165);
        if (safe) {
            // 안전 구역 — 청록 고정 (기존 그대로 · 공격 장판 아님)
            int line = accent != 0 ? accent : 0x9BFFF4;
            flatQuad(vf, m, x, y + 0.12F, z, S, S, col, (int) (0.30F * 255F));
            frameQuad(vr, m, x, y + 0.15F, z, S, line, 230);
            frameQuad(vr, m, x, y + 0.16F, z, S * 0.90F, lighten(line, 0.32F), 120);
            flatQuad(vf, m, x, y + 0.17F, z, S * 0.88F, S * 0.88F, col, (int) (0.34F * 255F));
            frameQuad(vr, m, x, y + 0.19F, z, S * 0.88F, 0xEFFFFC, 200);
            frameQuad(vr, m, x, y + 0.20F, z, Math.max(0.16F, S * 0.10F), 0xB8FFFA, 235);
            return;
        }
        int line = mixCol(wc, 0xFFFFFF, 0.30F + 0.30F * t);
        // 2) 전체 판정 테두리 — 처음부터 정확히 S (차징형: 테두리를 먼저 정확히 보여 준다)
        frameQuad(vr, m, x, y + 0.15F, z, S, line, (int) ((230F + 25F * t) * pulse));
        frameQuad(vr, m, x, y + 0.16F, z, S * 0.90F, mixCol(wc, 0xFFFFFF, 0.55F), (int) (120F * pulse));
        // 3) 안쪽 → 바깥으로 차오르는 채움 (진행도 t · 색은 차오른 양에 따라 주황 → 빨강)
        float tt = 1F - (1F - clamp01(t)) * (1F - clamp01(t));
        float g = S * 0.88F * Math.max(0.05F, tt);
        flatQuad(vf, m, x, y + 0.17F, z, g, g, wc, (int) ((0.30F + 0.36F * t) * 255F * pulse));
        flatQuad(vf, m, x, y + 0.175F, z, g * 0.60F, g * 0.60F, mixCol(wc, 0xFFFFFF, 0.22F), (int) ((0.20F + 0.22F * t) * 255F * pulse));
        frameQuad(vr, m, x, y + 0.18F, z, g, wc, (int) (245F * pulse));
        // 진행 선단 밝은 사각 링
        frameQuad(vr, m, x, y + 0.19F, z, g * 0.94F, mixCol(wc, 0xFFFFFF, 0.55F), (int) (130F + 110F * t * pulse));
        // 4) 중심 십자 표식
        frameQuad(vr, m, x, y + 0.20F, z, Math.max(0.16F, S * 0.10F), mixCol(wc, 0xFFFFFF, 0.65F), 235);
    }

    /** 수직 빛기둥 낙하 — 하늘에서 타일 중앙으로 굵고 선명한 빛기둥이 꽂힌다 + 바닥 사각 섬광. */
    private static void drawBeam(MultiBufferSource.BufferSource bs, Matrix4f m,
                                 float x, float y, float z, float halfW, float height, int col, int core, float t) {
        float aIn = clamp01(t / 0.10F);
        float aOut = 1F - sstep(0.42F, 1.0F, t);
        float alpha = aIn * aOut;
        if (alpha <= 0.012F) return;
        int coreCol = core != 0 ? core : 0xFFF4D6;
        float flick = 0.86F + 0.14F * (float) Math.sin(t * 55F + x * 3.1F + z * 1.7F);
        VertexConsumer vb = bs.getBuffer(type(TEX_BEAM));
        float hw = halfW * (1.0F + 0.35F * t);
        float top = y + height;
        // 바깥 색 광휘 — 넓게 2장 교차
        beamQuad(vb, m, x, y, top, z, true, hw * 2.6F, col, (int) (alpha * 150F * flick));
        beamQuad(vb, m, x, y, top, z, false, hw * 2.6F, col, (int) (alpha * 150F * flick));
        // 메인 색 기둥 — 중간 폭
        beamQuad(vb, m, x, y, top, z, true, hw * 1.35F, lighten(col, 0.35F), (int) (alpha * 215F * flick));
        beamQuad(vb, m, x, y, top, z, false, hw * 1.35F, lighten(col, 0.35F), (int) (alpha * 215F * flick));
        // 백열 코어 — 가장 좁고 밝게
        beamQuad(vb, m, x, y, top, z, true, hw * 0.55F, coreCol, (int) (alpha * 252F));
        beamQuad(vb, m, x, y, top, z, false, hw * 0.55F, coreCol, (int) (alpha * 252F));
        // 바닥 착탄 섬광 — 타일 모양 사각 확산 + 화이트 코어
        VertexConsumer vf = bs.getBuffer(type(TEX_SQ_FILL));
        VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
        float eo = 1F - (1F - t) * (1F - t);
        float fs = hw * (3.0F + 3.2F * eo);
        flatQuad(vf, m, x, y + 0.22F, z, fs, fs, coreCol, (int) (alpha * 210F));
        flatQuad(vf, m, x, y + 0.23F, z, fs * 0.55F, fs * 0.55F, 0xFFFFFF, (int) (alpha * 190F));
        frameQuad(vr, m, x, y + 0.24F, z, fs * 1.15F, coreCol, (int) (alpha * 235F));
    }

    // ── 2026-12-25 보스 내려찍기 3D 이펙트 — 궤적 곡선 리본 · 착탄 사각 충격파/블록 파편 ─────────
    private static int mixCol(int a, int b, float f) {
        float k = Math.max(0F, Math.min(1F, f));
        int r = Math.min(255, (int) (((a >> 16) & 0xFF) * (1F - k) + ((b >> 16) & 0xFF) * k));
        int g = Math.min(255, (int) (((a >> 8) & 0xFF) * (1F - k) + ((b >> 8) & 0xFF) * k));
        int bl = Math.min(255, (int) ((a & 0xFF) * (1F - k) + (b & 0xFF) * k));
        return (r << 16) | (g << 8) | bl;
    }

    private static int shadeCol(int rgb, float f) {
        int r = Math.min(255, (int) (((rgb >> 16) & 0xFF) * f));
        int g = Math.min(255, (int) (((rgb >> 8) & 0xFF) * f));
        int b = Math.min(255, (int) ((rgb & 0xFF) * f));
        return (r << 16) | (g << 8) | b;
    }

    /** 내려찍기 궤적 리본 — 지속시간의 앞 80% 동안 위→지면으로 휘어 내려오고, 남은 20% 는 잔상 페이드. */
    private static void drawSlamTrail(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                      float x, float y, float z, Vector3f cr, Vector3f cu) {
        final float reachT = 0.80F;
        float fade = 1F - sstep(reachT, 1.0F, t);
        if (fade <= 0.012F) return;
        float p = clamp01(t / reachT);
        float u = 1F - p;
        float prog = 1F - u * u * u;                    // 아래로 갈수록 가속해 내려꽂힌다
        float half = (float) f.r;
        float H = (float) f.inner;
        int main = f.color, accent = f.color2;
        boolean dragon = f.kind >= 1;
        float yaw = (float) f.dirRad;
        float fwx = -(float) Math.sin(yaw), fwz = (float) Math.cos(yaw);
        float rgx = (float) Math.cos(yaw), rgz = (float) Math.sin(yaw);
        if (dragon) {
            // 삼두 흑요석 드래곤 — 양 날개가 쓸고 내려온 큰 곡선 리본 2장 (딥 퍼플 몸통 + 청백 날)
            drawSlamWing(bs, m, x, y, z, rgx, rgz, fwx, fwz, half, H, -1F, prog, fade, main, accent, 0.0F, cr, cu);
            drawSlamWing(bs, m, x, y, z, rgx, rgz, fwx, fwz, half, H,  1F, prog, fade, main, accent, 0.0F, cr, cu);
        } else {
            // 균사체 포자 군주 — 양옆 독빛 청록 파동 리본 2장 + 중앙 진홍 보라 대검 궤적
            drawSlamWing(bs, m, x, y, z, rgx, rgz, fwx, fwz, half, H * 0.88F, -1F, prog, fade, main, accent, 1.0F, cr, cu);
            drawSlamWing(bs, m, x, y, z, rgx, rgz, fwx, fwz, half, H * 0.88F,  1F, prog, fade, main, accent, 1.0F, cr, cu);
            drawSlamBlade(bs, m, x, y, z, rgx, rgz, fwx, fwz, half, H, prog, fade, main, accent, cr, cu);
        }
    }

    /** 날개 리본 한 장의 점 — 어깨 회전축(pivot)에서 타원 반지름 (Rx·rk, Ry·rk), 각도 phi 방향. s·rk 만큼 앞쪽으로 휘여 3D 곡면. */
    private static void wingPoint(float[] out, float cx, float cy, float cz, float sx, float sz, float fx, float fz,
                                  float pivotLat, float pivotH, float Rx, float Ry, float bow, float sideSign,
                                  float s, float cosA, float sinA, float rk) {
        float lat = pivotLat + cosA * Rx * rk;
        float up = pivotH + sinA * Ry * rk;
        float fw = bow * ((float) Math.sin(Math.PI * s) * (0.34F + 0.66F * rk) - 0.06F);
        out[0] = cx + sx * sideSign * lat + fx * fw;
        out[1] = cy + up;
        out[2] = cz + sz * sideSign * lat + fz * fw;
    }

    /**
     * 보스 내려찍기 곡선 날개 리본 한 장.
     *  · 어깨 회전축(pivot)을 중심으로 날개가 φStart(위) → φEnd(지면) 로 쓸고 내려온 자리를
     *    3열(안쪽→바깥날) 곡면 팬으로 그린다 — 앞쪽으로 휘어 3D 곡면이 된다.
     *  · fx_slam_ribbon.png: U = 쓸고 온 진행(꼬리 0 → 리딩 1) · V = 바깥날(0 밝음)→안쪽(1 투명).
     *  · slim > 0.5 = 균사체 포자 군주의 가느다란 양옆 파동 (폭이 좁고 안쪽에서 시작).
     */
    private static void drawSlamWing(MultiBufferSource.BufferSource bs, Matrix4f m,
                                     float cx, float cy, float cz, float sx, float sz, float fx, float fz,
                                     float half, float H, float sideSign, float prog, float fade,
                                     int main, int accent, float slim, Vector3f cr, Vector3f cu) {
        if (prog <= 0.012F || fade <= 0.008F) return;
        // 타원 궤적 — 옆(Rx)으로는 착탄 사각형 경계까지, 위(Ry)로는 착탄 폭의 약 2.2배 — 크게 휘여 내려오는 리본
        float pivotLat = (0.10F - 0.04F * slim) * half;
        float pivotH = (0.20F + 0.02F * slim) * half;
        float Rx = (1.06F - 0.16F * slim) * half;
        float Ry = (1.12F - 0.28F * slim) * H;
        float rInK = 0.48F + 0.36F * slim;
        float phiStart = 1.66F;
        float phiEnd = -(float) Math.asin(clamp01(pivotH / Ry)) - 0.02F;
        float phiCur = phiStart + (phiEnd - phiStart) * prog;
        float bow = (0.42F - 0.16F * slim) * half;
        int n = 30;
        float bodyA = (slim > 0.5F ? 0.60F : 0.84F);
        int bodyCol = lighten(main, 0.06F);
        VertexConsumer vc = bs.getBuffer(type(TEX_SLAM_RIBBON));
        float[] a0p = new float[3], a1p = new float[3], b1p = new float[3], b0p = new float[3];
        for (int i = 0; i < n; i++) {
            float s0 = i / (float) n, s1 = (i + 1) / (float) n;
            float an0 = phiStart + (phiCur - phiStart) * s0;
            float an1 = phiStart + (phiCur - phiStart) * s1;
            float c0 = (float) Math.cos(an0), sn0 = (float) Math.sin(an0);
            float c1 = (float) Math.cos(an1), sn1 = (float) Math.sin(an1);
            // 위(꼬리)에서 얼게 시작해 지면(리딩)으로 갈수록 선명 — 잔상 느낌
            float w0 = 0.30F + 0.70F * s0 * s0;
            float w1 = 0.30F + 0.70F * s1 * s1;
            int al0 = (int) (fade * bodyA * w0 * 255F);
            int al1 = (int) (fade * bodyA * w1 * 255F);
            for (int k = 0; k < 2; k++) {
                float kA = k / 2F, kB = (k + 1) / 2F;
                // 날개 끝(꼬리, s→0)은 얇은 돌기로 시작해 지면(리딩, s→1)에서 가장 두껍다 — 상어지느러미 모양
                float in0 = 1F - (1F - rInK) * (0.22F + 0.78F * s0);
                float in1 = 1F - (1F - rInK) * (0.22F + 0.78F * s1);
                float rkA0 = in0 + (1F - in0) * kA, rkB0 = in0 + (1F - in0) * kB;
                float rkA1 = in1 + (1F - in1) * kA, rkB1 = in1 + (1F - in1) * kB;
                float fA = 0.16F + 0.84F * kA, fB = 0.16F + 0.84F * kB;
                wingPoint(a0p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s0, c0, sn0, rkA0);
                wingPoint(a1p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s1, c1, sn1, rkA1);
                wingPoint(b1p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s1, c1, sn1, rkB1);
                wingPoint(b0p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s0, c0, sn0, rkB0);
                v(vc, m, a0p[0], a0p[1], a0p[2], s0, 1F - rkA0, bodyCol, (int) (al0 * fA));
                v(vc, m, a1p[0], a1p[1], a1p[2], s1, 1F - rkA1, bodyCol, (int) (al1 * fA));
                v(vc, m, b1p[0], b1p[1], b1p[2], s1, 1F - rkB1, bodyCol, (int) (al1 * fB));
                v(vc, m, b0p[0], b0p[1], b0p[2], s0, 1F - rkB0, bodyCol, (int) (al0 * fB));
            }
        }
        // 바깥날 밝은 코어 리본 — accent(바깥 광휘) + 횜색 횟 코어
        VertexConsumer ve = bs.getBuffer(type(TEX_LV5_RIBBON));
        for (int layer = 0; layer < 2; layer++) {
            float ew = Math.max(0.05F, H * (slim > 0.5F ? 0.015F : 0.024F) * (layer == 0 ? 1.0F : 0.42F));
            int colr = layer == 0 ? accent : 0xFFFFFF;
            float aMul = layer == 0 ? 0.92F : 0.80F;
            for (int i = 0; i < n; i++) {
                float s0 = i / (float) n, s1 = (i + 1) / (float) n;
                float an0 = phiStart + (phiCur - phiStart) * s0;
                float an1 = phiStart + (phiCur - phiStart) * s1;
                float c0 = (float) Math.cos(an0), sn0 = (float) Math.sin(an0);
                float c1 = (float) Math.cos(an1), sn1 = (float) Math.sin(an1);
                float w0 = 0.20F + 0.80F * s0 * s0, w1 = 0.20F + 0.80F * s1 * s1;
                int ae0 = (int) (fade * aMul * w0 * 255F), ae1 = (int) (fade * aMul * w1 * 255F);
                float rkIn = 1F - ew / Ry, rkOut = 1F + ew / Ry;
                wingPoint(a0p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s0, c0, sn0, rkOut);
                wingPoint(a1p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s1, c1, sn1, rkOut);
                wingPoint(b1p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s1, c1, sn1, rkIn);
                wingPoint(b0p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, s0, c0, sn0, rkIn);
                v(ve, m, a0p[0], a0p[1], a0p[2], s0, 0.04F, colr, ae0);
                v(ve, m, a1p[0], a1p[1], a1p[2], s1, 0.04F, colr, ae1);
                v(ve, m, b1p[0], b1p[1], b1p[2], s1, 0.96F, colr, ae1);
                v(ve, m, b0p[0], b0p[1], b0p[2], s0, 0.96F, colr, ae0);
            }
        }
        // 리딩 엣지(날 끝) 섬광
        wingPoint(a0p, cx, cy, cz, sx, sz, fx, fz, pivotLat, pivotH, Rx, Ry, bow, sideSign, prog, (float) Math.cos(phiCur), (float) Math.sin(phiCur), 1F);
        VertexConsumer vfl = bs.getBuffer(type(TEX_FLASH));
        float fs = H * 0.15F;
        camQuad(vfl, m, a0p[0], a0p[1], a0p[2], cr, cu, fs, fs, 0F, accent, (int) (fade * 215F));
        camQuad(vfl, m, a0p[0], a0p[1], a0p[2], cr, cu, fs * 0.5F, fs * 0.5F, 0F, 0xFFFFFF, (int) (fade * 235F));
    }

    /** 균사체 포자 군주의 중앙 대검 궤적 — 위에서 지면으로 내려꽂히는 굵은 3D 블레이드 리본 (3겹). */
    private static void drawSlamBlade(MultiBufferSource.BufferSource bs, Matrix4f m,
                                      float cx, float cy, float cz, float sx, float sz, float fx, float fz,
                                      float half, float H, float prog, float fade, int main, int accent,
                                      Vector3f cr, Vector3f cu) {
        if (prog <= 0.012F || fade <= 0.008F) return;
        float yTop = cy + H + half * 0.35F;
        float yBot = cy + 0.05F;
        int n = 30;
        VertexConsumer vb = bs.getBuffer(type(TEX_LV5_RIBBON));
        for (int layer = 0; layer < 3; layer++) {
            float wMul = layer == 0 ? 1.0F : (layer == 1 ? 0.70F : 0.28F);
            float aMul = layer == 0 ? 0.55F : (layer == 1 ? 0.90F : 0.92F);
            int colr = layer == 0 ? main : (layer == 1 ? accent : 0xFFF2FF);
            for (int i = 0; i < n; i++) {
                float s0 = (i / (float) n) * prog, s1 = ((i + 1) / (float) n) * prog;
                float y0 = yTop + (yBot - yTop) * s0, y1 = yTop + (yBot - yTop) * s1;
                float lat0 = half * (0.16F * (float) Math.sin(Math.PI * s0) + 0.05F * (float) Math.sin(Math.PI * 1.8F * s0));
                float lat1 = half * (0.16F * (float) Math.sin(Math.PI * s1) + 0.05F * (float) Math.sin(Math.PI * 1.8F * s1));
                float fw0 = half * (0.62F * (float) Math.sin(Math.PI * Math.min(1F, s0 * 0.96F)) - 0.10F * s0);
                float fw1 = half * (0.62F * (float) Math.sin(Math.PI * Math.min(1F, s1 * 0.96F)) - 0.10F * s1);
                float hw0 = half * (0.07F + 0.30F * (float) Math.pow(Math.sin(Math.PI * Math.min(1F, s0 * 0.90F + 0.04F)), 0.8F)) * wMul;
                float hw1 = half * (0.07F + 0.30F * (float) Math.pow(Math.sin(Math.PI * Math.min(1F, s1 * 0.90F + 0.04F)), 0.8F)) * wMul;
                float b0x = cx + sx * lat0 + fx * fw0, b0z = cz + sz * lat0 + fz * fw0;
                float b1x = cx + sx * lat1 + fx * fw1, b1z = cz + sz * lat1 + fz * fw1;
                // 꼬리(위)는 옅고 지면 쪽 리딩 엣지가 밝다
                int al0 = (int) (fade * aMul * (0.28F + 0.72F * s0) * 255F);
                int al1 = (int) (fade * aMul * (0.28F + 0.72F * s1) * 255F);
                v(vb, m, b0x - sx * hw0, y0, b0z - sz * hw0, s0, 0.04F, colr, al0);
                v(vb, m, b1x - sx * hw1, y1, b1z - sz * hw1, s1, 0.04F, colr, al1);
                v(vb, m, b1x + sx * hw1, y1, b1z + sz * hw1, s1, 0.96F, colr, al1);
                v(vb, m, b0x + sx * hw0, y0, b0z + sz * hw0, s0, 0.96F, colr, al0);
            }
        }
        // 대검 끝(리딩 엣지) 섬광
        float sy1 = yTop + (yBot - yTop) * prog;
        float slat = half * (0.16F * (float) Math.sin(Math.PI * prog) + 0.05F * (float) Math.sin(Math.PI * 1.8F * prog));
        float sfw = half * (0.62F * (float) Math.sin(Math.PI * Math.min(1F, prog * 0.96F)) - 0.10F * prog);
        VertexConsumer vfl = bs.getBuffer(type(TEX_FLASH));
        float fs = half * 0.55F;
        camQuad(vfl, m, cx + sx * slat + fx * sfw, sy1, cz + sz * slat + fz * sfw, cr, cu, fs, fs, 0.3F, accent, (int) (fade * 225F));
        camQuad(vfl, m, cx + sx * slat + fx * sfw, sy1, cz + sz * slat + fz * sfw, cr, cu, fs * 0.45F, fs * 0.45F, 0F, 0xFFFFFF, (int) (fade * 240F));
    }

    /**
     * 보스 내려찍기 착탄 — 발광 사각 테두리 충격파 확산 + 계단형 바위 균열 덩어리 + 솟구치는 3D 블록 파편.
     *  · 프레임은 블록 격자 경계(반폭 half)에 딱 맞춘다 (중심은 서버·RaksFx.slamImpact 가 이미 스냅).
     *  · 파편은 시각 전용 — 월드 블록은 절대 부수지 않는다.
     */
    private static void drawSlamImpact(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                       float x, float y, float z) {
        float half = (float) f.r;
        int main = f.color, accent = f.color2;
        float seed = (float) f.aux * 1000F;
        float frameFade = 1F - sstep(0.50F, 1.0F, t);
        if (frameFade <= 0.01F) return;
        VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
        VertexConsumer vf = bs.getBuffer(type(TEX_SQ_FILL));
        // 1) 발광 사각 테두리 충격파 — 중심에서 블록 격자 경계까지 빠르게 확산 (t=0.16 에 이미 경계 도달)
        float eo = easeOutC(clamp01(t / 0.16F));
        float S = half * (0.20F + 0.80F * eo);
        int aW = (int) (frameFade * 255F);
        frameQuad(vr, m, x, y + 0.16F, z, S * 1.035F, accent, (int) (aW * 0.92F));
        frameQuad(vr, m, x, y + 0.17F, z, S, 0xFFFFFF, aW);
        frameQuad(vr, m, x, y + 0.16F, z, S * 0.90F, main, (int) (aW * 0.72F));
        // 2) 중심에서 밀려나가는 추적 프레임 2겹 (잔상)
        float t2 = clamp01((t - 0.06F) / 0.44F);
        if (t2 > 0.01F && t2 < 0.999F) {
            float S2 = half * (0.10F + 0.66F * easeOutC(t2));
            int a2 = (int) (aW * (1F - t2) * 0.85F);
            frameQuad(vr, m, x, y + 0.15F, z, S2, accent, a2);
            frameQuad(vr, m, x, y + 0.145F, z, S2 * 0.84F, main, (int) (a2 * 0.70F));
        }
        float t3 = clamp01((t - 0.14F) / 0.52F);
        if (t3 > 0.01F && t3 < 0.999F) {
            float S3 = half * (0.06F + 0.46F * easeOutC(t3));
            frameQuad(vr, m, x, y + 0.14F, z, S3, lighten(main, 0.30F), (int) (aW * (1F - t3) * 0.60F));
        }
        // 3) 착탄 섬광 — 첫 순간 중심 흰 섬광
        float fl = 1F - clamp01(t / 0.20F);
        if (fl > 0.01F) {
            float fs1 = half * (0.35F + 0.65F * eo), fs2 = half * (0.60F + 0.40F * eo);
            flatQuad(vf, m, x, y + 0.19F, z, fs1, fs1, 0xFFFFFF, (int) (fl * fl * 235F));
            flatQuad(vf, m, x, y + 0.185F, z, fs2, fs2, accent, (int) (fl * 150F));
        }
        // 4) 계단형 바위 균열 덩어리 + 솟구치는 3D 블록 파편 (시각 전용)
        drawSlamSlabs(bs, m, x, y, z, half, t, main, accent, seed);
        drawSlamCubes(bs, m, x, y, z, half, t, main, accent, seed);
    }

    /** 축 정렬 박스 윗면 + 4 옆면 — TEX_DEBRIS UV 0..1, 면마다 명암 틴트. */
    private static void drawSlamBox(VertexConsumer vc, Matrix4f m, float cx, float y0, float cz, float hs, float h,
                                    int tint, int accent, int alpha, int seedIdx) {
        float y1 = y0 + h;
        float x0 = cx - hs, x1 = cx + hs, z0 = cz - hs, z1 = cz + hs;
        float var = 0.88F + 0.24F * h01(seedIdx * 3 + 1);
        int top = shadeCol(lighten(tint, 0.16F), var);
        int sxP = shadeCol(mixCol(tint, accent, 0.14F), 0.86F * var);
        int sxN = shadeCol(tint, 0.66F * var);
        int szP = shadeCol(mixCol(tint, accent, 0.10F), 0.78F * var);
        int szN = shadeCol(tint, 0.58F * var);
        v(vc, m, x0, y1, z0, 0F, 0F, top, alpha);
        v(vc, m, x1, y1, z0, 1F, 0F, top, alpha);
        v(vc, m, x1, y1, z1, 1F, 1F, top, alpha);
        v(vc, m, x0, y1, z1, 0F, 1F, top, alpha);
        v(vc, m, x1, y0, z0, 0F, 1F, sxP, alpha);
        v(vc, m, x1, y0, z1, 1F, 1F, sxP, alpha);
        v(vc, m, x1, y1, z1, 1F, 0F, sxP, alpha);
        v(vc, m, x1, y1, z0, 0F, 0F, sxP, alpha);
        v(vc, m, x0, y0, z1, 0F, 1F, sxN, alpha);
        v(vc, m, x0, y0, z0, 1F, 1F, sxN, alpha);
        v(vc, m, x0, y1, z0, 1F, 0F, sxN, alpha);
        v(vc, m, x0, y1, z1, 0F, 0F, sxN, alpha);
        v(vc, m, x0, y0, z1, 0F, 1F, szP, alpha);
        v(vc, m, x1, y0, z1, 1F, 1F, szP, alpha);
        v(vc, m, x1, y1, z1, 1F, 0F, szP, alpha);
        v(vc, m, x0, y1, z1, 0F, 0F, szP, alpha);
        v(vc, m, x1, y0, z0, 0F, 1F, szN, alpha);
        v(vc, m, x0, y0, z0, 1F, 1F, szN, alpha);
        v(vc, m, x0, y1, z0, 1F, 0F, szN, alpha);
        v(vc, m, x1, y1, z0, 0F, 0F, szN, alpha);
    }

    /** 사각형 안쪽에서 솟아오르는 계단형 바위 균열 덩어리 — 블록 타일들이 위로 솟았다 가라앉는다(시각 전용). */
    private static void drawSlamSlabs(MultiBufferSource.BufferSource bs, Matrix4f m,
                                      float x, float y, float z, float half, float t,
                                      int main, int accent, float seed) {
        float fadeA = 1F - sstep(0.70F, 1.0F, t);
        if (fadeA <= 0.02F) return;
        int nCells = Math.max(3, Math.round(half * 2F / Math.max(1F, Math.round(half / 2.5F))));
        //   spore half=5 → n=5 (셀 2블록 · 5×5) · dragon half=11 → n=6 (셀 3.67블록 · 6×6)
        //   바깥 테두리 프레임(0.845~1.0 half)은 가리지 않도록 계단 바위는 0.86 half 안쪽에만 깐다.
        float ext = 0.86F * half;
        float cell = ext * 2F / nCells;
        int rockBase = mixCol(0x33303E, main, 0.16F);
        VertexConsumer vc = bs.getBuffer(type(TEX_DEBRIS));
        VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
        int idx = 0;
        for (int ix = 0; ix < nCells; ix++) {
            for (int iz = 0; iz < nCells; iz++) {
                idx++;
                float tx = x - ext + (ix + 0.5F) * cell;
                float tz = z - ext + (iz + 0.5F) * cell;
                float d = Math.max(Math.abs(tx - x), Math.abs(tz - z)) / half;
                float hTier = d <= 0.26F ? half * 0.30F : (d <= 0.62F ? half * 0.21F : half * 0.12F);
                float upP = clamp01((t - 0.05F - 0.07F * d) / 0.16F);
                float rise = 1F - (float) Math.pow(1F - upP, 3F)
                        + 0.16F * (float) Math.sin(Math.PI * clamp01(upP * 1.15F)) * (1F - upP);
                float sink = sstep(0.44F + 0.10F * d, 0.94F, t);
                float h = hTier * rise * (1F - sink);
                if (h <= 0.02F) continue;
                float hs = cell * 0.5F - 0.02F;
                int alpha = (int) (fadeA * (1F - 0.35F * sink) * 255F);
                int tint = mixCol(rockBase, lighten(rockBase, 0.35F), h01(idx * 7 + (int) seed));
                drawSlamBox(vc, m, tx, y, tz, hs, h, tint, accent, alpha, idx);
                // 윗면 가장자리 발광 테두리 (충격파 빛을 받은 듯)
                frameQuad(vr, m, tx, y + h + 0.02F, tz, hs * 1.02F, lighten(accent, 0.15F), (int) (alpha * 0.42F));
                frameQuad(vr, m, tx, y + h + 0.025F, tz, hs * 0.62F, main, (int) (alpha * 0.22F));
            }
        }
    }

    private static void face4(VertexConsumer vc, Matrix4f m, float[] px, float[] py, float[] pz,
                              int a, int b, int c, int d, int color, int alpha) {
        v(vc, m, px[a], py[a], pz[a], 0F, 1F, color, alpha);
        v(vc, m, px[b], py[b], pz[b], 1F, 1F, color, alpha);
        v(vc, m, px[c], py[c], pz[c], 1F, 0F, color, alpha);
        v(vc, m, px[d], py[d], pz[d], 0F, 0F, color, alpha);
    }

    /** 회전한 3D 큐브(윗면 + 4 옆면) — yaw(Y)·tilt(X) 회전, 면마다 명암 틴트. */
    private static void drawSlamCube(VertexConsumer vc, Matrix4f m, float cx, float cy, float cz, float half,
                                     float yaw, float tilt, int tint, int accent, int alpha, int idx) {
        if (alpha <= 3 || half <= 0.01F) return;
        float cy1 = (float) Math.cos(yaw), sy1 = (float) Math.sin(yaw);
        float ct = (float) Math.cos(tilt), st = (float) Math.sin(tilt);
        float Xx = cy1, Xy = 0F, Xz = -sy1;
        float Yx = sy1 * st, Yy = ct, Yz = cy1 * st;
        float Zx = sy1 * ct, Zy = -st, Zz = cy1 * ct;
        float[] px = new float[8], py = new float[8], pz = new float[8];
        for (int i = 0; i < 8; i++) {
            float sx = (i & 1) == 0 ? -1F : 1F;
            float sy = (i & 2) == 0 ? -1F : 1F;
            float sz = (i & 4) == 0 ? -1F : 1F;
            px[i] = cx + (Xx * sx + Yx * sy + Zx * sz) * half;
            py[i] = cy + (Xy * sx + Yy * sy + Zy * sz) * half;
            pz[i] = cz + (Xz * sx + Yz * sy + Zz * sz) * half;
        }
        float var = 0.86F + 0.28F * h01(idx * 5 + 3);
        int top = shadeCol(lighten(tint, 0.24F), var);
        int cxp = shadeCol(mixCol(tint, accent, 0.18F), 0.88F * var);
        int cxn = shadeCol(tint, 0.62F * var);
        int czp = shadeCol(mixCol(tint, accent, 0.12F), 0.78F * var);
        int czn = shadeCol(tint, 0.56F * var);
        face4(vc, m, px, py, pz, 2, 3, 7, 6, top, alpha);     // +Y 윗면
        face4(vc, m, px, py, pz, 1, 5, 7, 3, cxp, alpha);     // +X
        face4(vc, m, px, py, pz, 0, 2, 6, 4, cxn, alpha);     // -X
        face4(vc, m, px, py, pz, 4, 6, 7, 5, czp, alpha);     // +Z
        face4(vc, m, px, py, pz, 0, 1, 3, 2, czn, alpha);     // -Z
    }

    /** 솟구쳤다 가라앉는 3D 블록 파편 큐브 — 포물선 상승→하강, 살짝 회전, 시각 전용 (월드 블록 파괴 0). */
    private static void drawSlamCubes(MultiBufferSource.BufferSource bs, Matrix4f m,
                                      float x, float y, float z, float half, float t,
                                      int main, int accent, float seed) {
        int count = Math.max(10, Math.min(30, Math.round(half * 2.2F)));
        float baseA = 1F - sstep(0.66F, 1.0F, t);
        if (baseA <= 0.02F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_DEBRIS));
        int rockBase = mixCol(0x3A3548, main, 0.20F);
        int sd = (int) seed;
        for (int i = 0; i < count; i++) {
            float h1 = h01(i * 7 + 3 + sd);
            float h2 = h01(i * 13 + 11 + sd * 3);
            float h3 = h01(i * 19 + 5 + sd * 5);
            float h4 = h01(i * 29 + 17 + sd * 7);
            float h5 = h01(i * 37 + 13 + sd * 11);
            float h6 = h01(i * 43 + 7 + sd * 13);
            float bx = x + (h1 * 2F - 1F) * half * 0.88F;
            float bz = z + (h2 * 2F - 1F) * half * 0.88F;
            float delay = 0.02F + 0.16F * h3;
            float life = 0.52F + 0.34F * h4;
            float lt = clamp01((t - delay) / life);
            if (lt <= 0.001F || lt >= 0.999F) continue;
            float size = half * (0.055F + 0.075F * h5);
            float peak = half * (0.22F + 0.36F * h6);
            float hop = peak * 4F * lt * (1F - lt);
            float cy = y + 0.05F + hop + size;
            float yaw = (h5 - 0.5F) * 5.0F + lt * (h3 - 0.5F) * 7.0F;
            float tilt = (h6 - 0.5F) * 1.8F * lt;
            float a = Math.min(1F, lt * 9F) * (1F - sstep(0.72F, 1.0F, lt));
            int alpha = (int) (baseA * a * 255F);
            int tint = mixCol(rockBase, lighten(rockBase, 0.30F), h4);
            drawSlamCube(vc, m, bx, cy, bz, size, yaw, tilt, tint, accent, alpha, i);
        }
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
                drawCircleTile(bs, m, x, y, z, (float) f.r, col, t, false, false, warnColor(f, t));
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
                int wc = warnColor(f, t);
                int acc = mixCol(wc, 0xFFFFFF, 0.38F);
                // 바탕 밴드
                ringBand(vc, m, x, y + 0.10F, z, rIn, rOut, 56, wc, (int) ((0.26F + 0.18F * t) * 255F), 0F);
                // 어두운 대비 + 고채도 안팎 테두리
                ringBand(vc, m, x, y + 0.12F, z, Math.max(0.0F, rIn - rim), Math.min(rOut, rIn + rim), 56, 0x140A18, 140, 0F);
                ringBand(vc, m, x, y + 0.13F, z, rIn, Math.min(rOut, rIn + rim), 56, acc, 235, 0F);
                ringBand(vc, m, x, y + 0.13F, z, Math.max(rIn, rOut - rim), rOut, 56, acc, 235, 0F);
                // 안쪽 경계 → 바깥쪽 경계로 차오르는 타이머
                float rCur = rIn + (rOut - rIn) * Math.max(0.03F, t);
                ringBand(vc, m, x, y + 0.15F, z, rIn, Math.max(rIn + 0.001F, rCur), 56, mixCol(wc, 0xFFFFFF, 0.22F), (int) ((0.46F + 0.34F * t) * 255F), 0F);
                break;
            }
            case RaksFx.SHAPE_CONE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_CONE));
                VertexConsumer vl = bs.getBuffer(type(TEX_LINE));
                float R = (float) f.r;
                float dir = (float) f.dirRad, half = (float) f.halfRad;
                int wc = warnColor(f, t);
                int acc = mixCol(wc, 0xFFFFFF, 0.38F);
                // 바탕 부채꼴
                fan(vc, m, x, y + 0.10F, z, R, 0F, dir, half, wc, (int) ((0.26F + 0.18F * t) * 255F));
                // 고대비 외곽 호 테두리 + 두 변
                fan(vc, m, x, y + 0.12F, z, R, R * 0.92F, dir, half, acc, (int) (205F + 50F * t));
                float edgeW = Math.max(0.08F, R * 0.016F);
                lineQuad(vl, m, x, y + 0.13F, z, dir - half, 0F, R, edgeW, acc, 230, 0F, 1F);
                lineQuad(vl, m, x, y + 0.13F, z, dir + half, 0F, R, edgeW, acc, 230, 0F, 1F);
                // 안쪽 → 바깥으로 차오르는 게이지 (같은 텍스처를 진행 반경만큼 키워 그린다)
                float fillR = R * Math.max(0.04F, t);
                fan(vc, m, x, y + 0.15F, z, fillR, 0F, dir, half, mixCol(wc, 0xFFFFFF, 0.22F), (int) ((0.46F + 0.36F * t) * 255F));
                fan(vc, m, x, y + 0.16F, z, fillR * 0.94F, 0F, dir, half, wc, (int) ((0.26F + 0.26F * t) * 255F));
                break;
            }
            case RaksFx.SHAPE_LINE: {
                VertexConsumer vc = bs.getBuffer(type(TEX_LINE));
                float L = (float) f.r;
                float w = (float) (f.w > 0.0 ? f.w : 1.0);
                int wc = warnColor(f, t);
                int acc = mixCol(wc, 0xFFFFFF, 0.38F);
                // 바탕 차선
                lineQuad(vc, m, x, y + 0.10F, z, (float) f.dirRad, 0F, L, w * 0.5F, wc, (int) ((0.28F + 0.18F * t) * 255F), 0F, 1F);
                // 고대비 테두리 차선 (텍스처 가장자리가 밝다)
                lineQuad(vc, m, x, y + 0.13F, z, (float) f.dirRad, 0F, L, w * 0.5F, acc, (int) (185F + 45F * t), 0F, 1F);
                // 안쪽(시전자) → 바깥으로 차오르는 진행도
                float d1 = L * Math.max(0.03F, t);
                lineQuad(vc, m, x, y + 0.16F, z, (float) f.dirRad, 0F, d1, w * 0.5F, mixCol(wc, 0xFFFFFF, 0.30F), (int) (150F + 95F * t), 0F, d1 / L);
                break;
            }
            case RaksFx.SHAPE_VOLLEY_AIM:
            case RaksFx.SHAPE_VOLLEY_AREA: {
                drawVolley(bs, m, f, t, x, y, z, cr, cu);
                break;
            }
            case RaksFx.SHAPE_SQUARE: {
                drawSquareTile(bs, m, x, y, z, (float) f.r, col, f.color2, t, f.kind, warnColor(f, t));
                break;
            }
            case RaksFx.SHAPE_BEAM: {
                drawBeam(bs, m, x, y, z, (float) f.r, (float) Math.max(8.0, f.inner), col, f.color2, t);
                break;
            }
            case RaksFx.IMPACT_SQUARE: {
                float eo = 1F - (1F - t) * (1F - t);
                float S = (float) f.r * (0.45F + 0.72F * eo);
                int a = (int) (Math.pow(1F - t, 1.4F) * 235F);
                VertexConsumer vf = bs.getBuffer(type(TEX_SQ_FILL));
                VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
                flatQuad(vf, m, x, y + 0.14F, z, S, S, col, a);
                frameQuad(vr, m, x, y + 0.18F, z, S, f.color2, a);
                frameQuad(vr, m, x, y + 0.19F, z, S * 0.72F, lighten(col, 0.55F), (int) (a * 0.8F));
                break;
            }
            case RaksFx.SHAPE_SLAM_TRAIL: {
                drawSlamTrail(bs, m, f, t, x, y, z, cr, cu);
                break;
            }
            case RaksFx.IMPACT_SLAM: {
                drawSlamImpact(bs, m, f, t, x, y, z);
                break;
            }
            case RaksFx.SHAPE_VB_CIRCLE: {
                drawVbCircle(bs, m, x, y, z, (float) f.r, t);
                break;
            }
            case RaksFx.SHAPE_VB_RECT: {
                drawVbRect(bs, m, f, x, y, z, (float) f.r, (float) f.w, t);
                break;
            }
            case RaksFx.IMPACT_VB_RECT: {
                drawVbRectImpact(bs, m, x, y, z, (float) f.r, (float) f.w, t);
                break;
            }
            case RaksFx.SHAPE_VB_MERGED: {
                drawVbCluster(bs, m, f, t, x, y, z, false);
                break;
            }
            case RaksFx.IMPACT_VB_MERGED: {
                drawVbCluster(bs, m, f, t, x, y, z, true);
                break;
            }
            case RaksFx.SHAPE_VB_LINE: {
                drawVbLine(bs, m, f, x, y, z, (float) f.r, (float) Math.max(1.0, f.inner), (float) f.dirRad, t);
                break;
            }
            case RaksFx.SHAPE_VB_BEAM: {
                drawVbBeam(bs, m, x, y, z, (float) f.r, (float) Math.max(12.0, f.inner), t);
                break;
            }
            case RaksFx.SHAPE_VB_IMPACT: {
                drawVbImpact(bs, m, x, y, z, (float) f.r, t);
                break;
            }
            case RaksFx.SHAPE_VB_SPORE: {
                drawVbSpore(bs, m, f, x, y, z, (float) f.r, t);
                break;
            }
            case RaksFx.IMPACT_VB_SPORE: {
                drawVbSporeImpact(bs, m, x, y, z, (float) f.r, t);
                break;
            }
            case RaksFx.SHAPE_VB_TRAIL: {
                drawVbTrail(bs, m, x, y, z, (float) f.r, (float) Math.max(1.0, f.inner), (float) f.dirRad, t, cr, cu);
                break;
            }
            case RaksFx.SHAPE_VB_WIPE: {
                drawVbWipe(bs, m, x, y, z, (float) f.r, t);
                break;
            }
            case RaksFx.SHAPE_VB_SAFE: {
                drawVbSafe(bs, m, x, y, z, (float) f.r, t, cr, cu);
                break;
            }
            case RaksFx.IMPACT_VB_WIPE: {
                drawVbWipeBlast(bs, m, x, y, z, (float) f.r, (float) f.safeDx, (float) f.safeDz, (float) f.safeHalf, t);
                break;
            }
            case RaksFx.SHAPE_EXACT_TELE: {
                drawExactTile(bs, m, f, t, x, y, z, false);
                break;
            }
            case RaksFx.SHAPE_EXACT_IMPACT: {
                drawExactTile(bs, m, f, t, x, y, z, true);
                break;
            }
            case RaksFx.SHAPE_KNIGHT_FX: {
                drawKnightFx(bs, m, f, t, x, y, z);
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
            case RaksFx.FX_LV5: {
                drawLv5(bs, m, f, t, x, y, z, cr, cu);
                break;
            }
            default:
                break;
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-28 공허의 꽃(Void Blossom) — 고대비 예고 타일 · 굵은 수직 빔
    //  2026-12-29 S2-C「코어 플라즈마 버스트」 — 원형 극좌표 장판을 전면 사각 장판으로 교체
    //    · 텍스처 4종(vb_telegraph_zone / vb_telegraph_ring / vb_impact_wave / vb_telegraph_line) + plate(vb_plate)
    //    · 합성 공식 = /workspace/void_vfx_s2v3_work (v3 시뮬 draw_vb_sqzone_v3 · draw_vb_sqimpact_v3 · draw_vb_sqline_v3)
    //    · 커스텀 연속 포격(2중 사각 텔레그래프 vb_square · 연속 빔 낙하)은 삭제 — 원본 BOMD 패턴 예고 전용
    // ════════════════════════════════════════════════════════════════
    private static final int VB_GOLD = 0xFFE9A0;
    private static final int VB_GOLD_HI = 0xFFF8D2;
    private static final int VB_VIOLET = 0xB36BFF;
    private static final int VB_VIOLET_HI = 0xE4C6FF;
    // ── 2026-12-30 SP-B「독성 균사 격자 타일」 · BL-B「크리스탈 블레이드 라인」 색 ──
    private static final int SPB_NEON = 0x7DFF9E;       // 균사 프레임 (네온 그린 고정)
    private static final int SPB_VIOLET = 0x9B52FF;     // 중심 농축 독 웅덩이 (보라 — 초록 위에서 이중 톤)
    private static final int SPB_TOXIC = 0x7AFF3C;      // 착탄 파면 본체 (독 그린)
    private static final int SPB_LIME = 0x9CFF3A;       // 착탄 두 번째 파면 · 사각 블록 파편
    private static final int SPB_LIME_HI = 0xC4FF3C;    // 사각 블록 파편 밝은 면
    private static final int SPB_CORE = 0xEAC8FF;       // 백열 보라 코어
    private static final int SPB_VIOLET_HI = 0xE4C6FF;  // 밝은 보라 (충격 프레임·물결 링·파편)
    private static final int BLB_CRYSTAL = 0xD9C8FF;    // BL-B 크리스탈 검신
    private static final int BLB_VIOLET = 0xB98CFF;     // BL-B 바이올렛 궤적
    private static final int BLB_HALO = 0x8C5BFF;       // BL-B 광휘

    // ════════════════════════════════════════════════════════════════
    //  2027-01-02 형락님 확정 — 보스 패턴 바닥 장판 3규칙 (색은 주황=주의 경고 → 빨강=곧 공격)
    //   ① 즉시 공격 (예고 0 또는 극단적으로 짧은 ≤300ms) : 처음부터 빨강
    //   ② 즉발형 (전체 판정 영역이 한 번에 깔림)          : 전체 영역 색이 진행도에 따라 주황 → 빨강
    //   ③ 차징형 (안쪽→바깥 차오름)                        : 테두리 먼저 · 차오른 양(진행도)에 따라 주황 → 빨강
    // ════════════════════════════════════════════════════════════════
    private static final int WARN_ORANGE = 0xFF9A2E;    // 주의 경고 단계 — 주황
    private static final int WARN_ORANGE_D = 0xFF7A1E;  // 주황(깊어지는 중)
    private static final int WARN_ORANGE_R = 0xFF4A1E;  // 주황-빨강 경계
    private static final int WARN_RED = 0xFF2420;       // 곧 공격 — 빨강
    private static final int IMMEDIATE_RED = 0xFF2A22;  // 즉시 공격 — 처음부터 빨강
    private static final float IMMEDIATE_MS = 300F;     // 이 이하 예고는 '즉시 공격'으로 본다

    /** ②③ 공용 경고 램프 — 0.0 주황(주의/경고) → 1.0 빨강(공격 직전). 구간 사이 점프 없는 연속 보간. */
    private static int rampWarn(float t) {
        float tc = clamp01(t);
        if (tc < 0.55F) return mixCol(WARN_ORANGE, WARN_ORANGE_D, tc / 0.55F);
        if (tc < 0.85F) return mixCol(WARN_ORANGE_D, WARN_ORANGE_R, (tc - 0.55F) / 0.30F);
        return mixCol(WARN_ORANGE_R, WARN_RED, (tc - 0.85F) / 0.15F);
    }

    /** ① 예고가 0 또는 극단적으로 짧은(≤300ms) 즉시 공격 장판인가. (강철 기사는 aux 진행도 사용 — 별도 처리) */
    private static boolean isImmediateFx(RaksFx.Fx f) {
        return f != null && f.durNanos <= (long) (IMMEDIATE_MS * 1_000_000.0);
    }

    /** 장판 진행도 t → 경고색 — 즉시 공격은 처음부터 빨강, 그 외 주황 → 빨강. */
    private static int warnColor(RaksFx.Fx f, float t) {
        return isImmediateFx(f) ? IMMEDIATE_RED : rampWarn(t);
    }

    /** 위험도 진행 색 — 3규칙 공용 램프(주황 → 빨강) 별칭. */
    private static int rampRisk(float t) { return rampWarn(t); }

    /**
     * 공허의 꽃 사각 장판(S2-C 코어 플라즈마 버스트) — v3 draw_vb_sqzone_v3.
     *  어두운 대비 판 → 고정 황금 크리스탈 프레임(ring, S) → 가운데서 바깥으로 차오르는 zone(fr)
     *  → 진행 선단 ring(흰 55% 혼합, 225) → 중심 표식. (기존 0.93배 ring 덧칠·원형 ringBand 제거)
     *  S = 반폭(블록) — 호출부(RaksFx.vbCircle)가 블록 격자에 스냅해 보낸다.
     */
    private static void drawVbCircle(MultiBufferSource.BufferSource bs, Matrix4f m,
                                     float x, float y, float z, float S, float t) {
        if (S <= 0.1F) return;
        float tc = clamp01(t);
        int rc = rampRisk(tc);
        float pulse = (tc > 0.78F) ? (0.74F + 0.26F * (float) Math.sin(tc * 60F)) : 1F;
        VertexConsumer vzone = bs.getBuffer(type(TEX_VB_ZONE));
        VertexConsumer vring = bs.getBuffer(type(TEX_VB_RING));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        // 1) 어두운 대비 사각 판 (판정 히트박스)
        flatQuad(vplate, m, x, y + 0.10F, z, S * 1.06F, S * 1.06F, 0x07040C, 195);
        // 2) 고정 크리스탈 프레임 (ring 텍스처 — 챔퍼 프레임 + 패싯 밴드 + 코너 핀) — 경고 램프 색
        flatQuad(vring, m, x, y + 0.15F, z, S, S, mixCol(rc, 0xFFFFFF, 0.35F), 252);
        // 3) 가운데→바깥 위험도 게이지 — zone 텍스처(자체 크리스탈 프레임 포함)가 커지며 찬다
        float e = 1F - (1F - tc) * (1F - tc);
        float fr = S * 0.90F * Math.max(0.06F, e);
        flatQuad(vzone, m, x, y + 0.17F, z, fr, fr, rc, (int) ((0.68F + 0.28F * tc) * 255F * pulse));
        // 4) 진행 선단 밝은 링 (zone 프레임과 같은 기하 → 프레임만 고휘도로 덧칠)
        flatQuad(vring, m, x, y + 0.18F, z, fr, fr, mixCol(rc, 0xFFFFFF, 0.55F), (int) (225F * pulse));
        // 5) 중심 표식
        float cw = Math.max(0.18F, S * 0.07F);
        flatQuad(vplate, m, x, y + 0.20F, z, cw, cw, tc > 0.86F ? 0xFFFFFF : mixCol(rc, 0xFFFFFF, 0.55F), 235);
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-31 같은 패턴 통짜 묶음 — 1×1 타일 N장 → 같은 패턴 통짜 1장
    //   형락님 "식물꺼 바닥장판보면 마크블럭 한칸한칸 다 네모로 되어있던데" → "같은 패턴이면 묶어서 하나로나오고"
    //   · SHAPE_VB_RECT(29)  — 공허의 꽃 통짜 사각 장판 (VB-2 3×5 · VB-3 3×3)
    //   · IMPACT_VB_RECT(31) — 같은 사각 착탄 충격파
    //   · SHAPE_VB_MERGED(32) / IMPACT_VB_MERGED(33) — 원작 인디케이터 군집(가시 13칸 · 파도 고리 · 포자 폴백)
    //   · 내부 1×1 격자선/체커보드 0 · 매끈한 그라데이션 채움 + 1:1 바깥 테두리 + 차징 진행 연출
    // ════════════════════════════════════════════════════════════════

    /** 단색 사각 채움 — [x0,x1]×[z0,z1] (카메라 상대 · TEX_VB_SOLID 흰색 텍스처 + 버텍스 틴트). */
    private static void solidRect(VertexConsumer vc, Matrix4f m, float y, float x0, float z0, float x1, float z1, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (x1 - x0 <= 0.004F || z1 - z0 <= 0.004F || a <= 2) return;
        v(vc, m, x0, y, z0, 0F, 0F, color, a);
        v(vc, m, x1, y, z0, 1F, 0F, color, a);
        v(vc, m, x1, y, z1, 1F, 1F, color, a);
        v(vc, m, x0, y, z1, 0F, 1F, color, a);
    }

    /** 사각 테두리 띠 — 바깥 경계가 정확히 [cx±hw, cz±hd] · 안쪽으로 thickness 만큼 (4쿼드). */
    private static void rectFrameSolid(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                       float hw, float hd, float thickness, int color, int alpha) {
        if (hw <= 0.01F || hd <= 0.01F || alpha <= 2) return;
        float t = Math.min(thickness, Math.min(hw, hd) * 0.96F);
        if (t <= 0.004F) return;
        solidRect(vc, m, y, cx - hw, cz - hd, cx + hw, cz - hd + t, color, alpha);
        solidRect(vc, m, y, cx - hw, cz + hd - t, cx + hw, cz + hd, color, alpha);
        solidRect(vc, m, y, cx - hw, cz - hd + t, cx - hw + t, cz + hd - t, color, alpha);
        solidRect(vc, m, y, cx + hw - t, cz - hd + t, cx + hw, cz + hd - t, color, alpha);
    }

    /** 사각 모서리 핀 — 정확히 [cx±hw, cz±hd] 모서리에 size×size 사각 4개. */
    private static void rectCornerPins(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                       float hw, float hd, float size, int color, int alpha) {
        if (size <= 0.01F || alpha <= 2) return;
        float s = Math.min(size, Math.min(hw, hd) * 1.4F);
        solidRect(vc, m, y, cx - hw, cz - hd, cx - hw + s, cz - hd + s, color, alpha);
        solidRect(vc, m, y, cx + hw - s, cz - hd, cx + hw, cz - hd + s, color, alpha);
        solidRect(vc, m, y, cx - hw, cz + hd - s, cx - hw + s, cz + hd, color, alpha);
        solidRect(vc, m, y, cx + hw - s, cz + hd - s, cx + hw, cz + hd, color, alpha);
    }

    /** 4모서리 색을 중심 거리(0..1)로 보간한 쿼드 1장 — 위치가 연속 함수라 이음매가 보이지 않는다. */
    private static void gradQuad(VertexConsumer vc, Matrix4f m, float y,
                                 float x0, float z0, float x1, float z1,
                                 float cx, float cz, float invR,
                                 int colIn, int colOut, int aIn, int aOut) {
        float[] px = { x0, x1, x1, x0 };
        float[] pz = { z0, z0, z1, z1 };
        int[] cols = new int[4];
        int[] als = new int[4];
        for (int k = 0; k < 4; k++) {
            float dx = px[k] - cx, dz = pz[k] - cz;
            float d = (float) Math.sqrt(dx * dx + dz * dz) * invR;
            if (d > 1F) d = 1F;
            float wt = 1F - d;
            cols[k] = mixCol(colOut, colIn, wt);
            als[k] = (int) (aOut + (aIn - aOut) * wt);
        }
        int a0 = Math.max(0, Math.min(255, als[0])), a1 = Math.max(0, Math.min(255, als[1]));
        int a2 = Math.max(0, Math.min(255, als[2])), a3 = Math.max(0, Math.min(255, als[3]));
        if ((a0 | a1 | a2 | a3) <= 2) return;
        v(vc, m, px[0], y, pz[0], 0F, 0F, cols[0], a0);
        v(vc, m, px[1], y, pz[1], 1F, 0F, cols[1], a1);
        v(vc, m, px[2], y, pz[2], 1F, 1F, cols[2], a2);
        v(vc, m, px[3], y, pz[3], 0F, 1F, cols[3], a3);
    }

    /** 사각 영역을 작은 쿼드로 나눠 중심→바깥으로 매끈한 방사형 그라데이션 채움 (내부 격자선 없음 — 색만 연속). */
    private static void fillRadial(VertexConsumer vc, Matrix4f m, float y,
                                   float x0, float z0, float x1, float z1,
                                   float cx, float cz, float maxR,
                                   int colIn, int colOut, int aIn, int aOut) {
        float w = x1 - x0, h = z1 - z0;
        if (w <= 0.004F || h <= 0.004F) return;
        int nx = Math.max(1, Math.min(8, (int) Math.ceil(w / 1.5F)));
        int nz = Math.max(1, Math.min(8, (int) Math.ceil(h / 1.5F)));
        float inv = 1F / Math.max(0.001F, maxR);
        for (int ix = 0; ix < nx; ix++) {
            float ax = x0 + w * ix / nx, bx = x0 + w * (ix + 1) / nx;
            for (int iz = 0; iz < nz; iz++) {
                float az = z0 + h * iz / nz, bz = z0 + h * (iz + 1) / nz;
                gradQuad(vc, m, y, ax, az, bx, bz, cx, cz, inv, colIn, colOut, aIn, aOut);
            }
        }
    }

    /** 회전 로컬 좌표(또는 앵커 기준 lxC,lzC) → 월드 중심. c=cos(ang) · s=sin(ang) — 로컬 lz 축 = 방향. */
    private static void rotRectSolid(VertexConsumer vc, Matrix4f m, float ax, float az, float y,
                                     float lxC, float lzC, float hw, float hl, float c, float s, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (hw <= 0.004F || hl <= 0.004F || a <= 2) return;
        float cx = ax + lxC * c - lzC * s;
        float cz = az + lxC * s + lzC * c;
        float x0 = cx - hw * c - hl * s, z0 = cz - hw * s + hl * c;
        float x1 = cx + hw * c - hl * s, z1 = cz + hw * s + hl * c;
        float x2 = cx + hw * c + hl * s, z2 = cz + hw * s - hl * c;
        float x3 = cx - hw * c + hl * s, z3 = cz - hw * s - hl * c;
        v(vc, m, x0, y, z0, 0F, 0F, color, a);
        v(vc, m, x1, y, z1, 1F, 0F, color, a);
        v(vc, m, x2, y, z2, 1F, 1F, color, a);
        v(vc, m, x3, y, z3, 0F, 1F, color, a);
    }

    /** 진행 방향(lz0→lz1)으로 꼬리 색 → 선단 색 그라데이션 회전 사각 1장 (앵커 기준 · 폭 ±hw). */
    private static void rotRectGrad(VertexConsumer vc, Matrix4f m, float ax, float az, float y,
                                    float lz0, float lz1, float hw, float c, float s,
                                    int col0, int a0, int col1, int a1) {
        if (lz1 <= lz0 + 0.004F || hw <= 0.004F) return;
        int aa0 = Math.max(0, Math.min(255, a0)), aa1 = Math.max(0, Math.min(255, a1));
        if ((aa0 | aa1) <= 2) return;
        float x0 = ax - hw * c - lz0 * s, z0 = az - hw * s + lz0 * c;
        float x1 = ax + hw * c - lz0 * s, z1 = az + hw * s + lz0 * c;
        float x2 = ax + hw * c - lz1 * s, z2 = az + hw * s + lz1 * c;
        float x3 = ax - hw * c - lz1 * s, z3 = az - hw * s + lz1 * c;
        v(vc, m, x0, y, z0, 0F, 0F, col0, aa0);
        v(vc, m, x1, y, z1, 1F, 0F, col0, aa0);
        v(vc, m, x2, y, z2, 1F, 1F, col1, aa1);
        v(vc, m, x3, y, z3, 0F, 1F, col1, aa1);
    }

    /**
     * 공허의 꽃 통짜 사각 장판 — VB-2 3×5 · VB-3 3×3 (1×1 타일 15/36장 → 통짜 1장).
     *  S2-C「코어 플라즈마」 팔레트 그대로: 어두운 판 → 황금 프레임(정확히 판정 경계) → 가운데→바깥 위험도 그라데이션
     *  → 진행 선단 밝은 프레임 → 중심 표식. 내부 1×1 격자/체커보드 0.
     */
    private static void drawVbRect(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f,
                                   float x, float y, float z, float halfW, float halfD, float t) {
        if (halfW <= 0.05F || halfD <= 0.05F) return;
        float tc = clamp01(t);
        // ③ 차징형 — 전체 테두리 먼저 · 안쪽→바깥 차오름 · 차오른 양(진행도)에 따라 주황 → 빨강
        int rc = warnColor(f, tc);
        int edge = mixCol(rc, 0xFFFFFF, 0.35F);
        float pulse = (tc > 0.78F) ? (0.74F + 0.26F * (float) Math.sin(tc * 60F)) : 1F;
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        float bw = Math.max(0.07F, Math.min(0.22F, Math.min(halfW, halfD) * 0.10F));
        // 1) 어두운 대비 판 (정확히 판정 히트박스)
        flatQuad(vplate, m, x, y + 0.10F, z, halfW, halfD, 0x07040C, 195);
        // 2) 전체 판정 테두리 프레임 (바깥 경계 = 판정 경계 1:1) + 안쪽 얇은 선 + 모서리 핀
        rectFrameSolid(vs, m, x, y + 0.15F, z, halfW, halfD, bw, edge, 252);
        rectFrameSolid(vs, m, x, y + 0.155F, z, halfW - bw * 1.55F, halfD - bw * 1.55F, bw * 0.32F, mixCol(rc, 0xFFFFFF, 0.55F), 170);
        rectCornerPins(vs, m, x, y + 0.16F, z, halfW, halfD, bw * 1.6F, mixCol(rc, 0xFFFFFF, 0.60F), 255);
        // 3) 가운데→바깥 차오름 게이지 (매끈한 그라데이션 채움 — 격자 0 · 색 = 차오른 양에 따른 주황→빨강)
        float e = 1F - (1F - tc) * (1F - tc);
        float fr = Math.max(0.06F, e);
        float fw = halfW * 0.90F * fr, fd = halfD * 0.90F * fr;
        float mr = (float) Math.sqrt(fw * fw + fd * fd);
        fillRadial(vs, m, y + 0.17F, x - fw, z - fd, x + fw, z + fd, x, z, mr,
                mixCol(rc, 0xFFFFFF, 0.26F), rc,
                (int) ((0.80F + 0.18F * tc) * 255F * pulse), (int) ((0.52F + 0.24F * tc) * 255F * pulse));
        // 4) 진행 선단 밝은 프레임
        rectFrameSolid(vs, m, x, y + 0.18F, z, fw, fd, Math.max(0.05F, bw * 0.45F), mixCol(rc, 0xFFFFFF, 0.55F), (int) (225F * pulse));
        // 5) 중심 표식
        float cm = Math.max(0.12F, Math.min(halfW, halfD) * 0.11F);
        flatQuad(vs, m, x, y + 0.20F, z, cm, cm, tc > 0.86F ? 0xFFFFFF : mixCol(rc, 0xFFFFFF, 0.55F), 235);
    }

    /** 공허의 꽃 통짜 사각 착탄 충격파 — 판정 사각형 안에서만 번지고(바깥 경계 1:1) 페이드아웃. */
    private static void drawVbRectImpact(MultiBufferSource.BufferSource bs, Matrix4f m,
                                         float x, float y, float z, float halfW, float halfD, float t) {
        if (halfW <= 0.05F || halfD <= 0.05F) return;
        float tc = clamp01(t);
        float eo = 1F - (1F - tc) * (1F - tc);
        int a = (int) (Math.pow(1F - tc, 1.35F) * 240F);
        if (a <= 3) return;
        float rw = halfW * (0.42F + 0.58F * eo), rd = halfD * (0.42F + 0.58F * eo);
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        VertexConsumer vwave = bs.getBuffer(type(TEX_VB_WAVE));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        flatQuad(vwave, m, x, y + 0.12F, z, rw, rd, VB_VIOLET, (int) (a * 0.95F));
        rectFrameSolid(vs, m, x, y + 0.16F, z, rw * 0.97F, rd * 0.97F, Math.max(0.07F, Math.min(rw, rd) * 0.09F), 0xFFF0C8, Math.min(255, (int) (a * 1.15F)));
        float core = Math.max(0.2F, Math.min(rw, rd) * 0.14F);
        flatQuad(vplate, m, x, y + 0.18F, z, core, core, 0xFFF3C4, (int) (a * 0.85F));
    }

    /** 통짜 묶음 캐시 — 셀 합집합을 1회만 병합 (Fx.mergedRects / mergedRuns). */
    private static int[] mergedRectsOf(RaksFx.Fx f) {
        int[] r = f.mergedRects;
        if (r == null) { r = ExactTileGrid.mergeRects(f.exactCells); f.mergedRects = r; }
        return r;
    }

    private static int[] mergedRunsOf(RaksFx.Fx f) {
        int[] r = f.mergedRuns;
        if (r == null) { r = ExactTileGrid.boundaryRuns(f.exactCells); f.mergedRuns = r; }
        return r;
    }

    /** 셀 합집합 바깥 경계선 구간(runs)을 얇은 단색 띠로 — 합집합 외곽만 · 내부 격자 0. */
    private static void drawEdgeRuns(VertexConsumer vc, Matrix4f m, float ox, float oz, float y,
                                     int[] runs, float th, int color, int alpha) {
        if (runs == null || alpha <= 2) return;
        for (int i = 0; i + 4 < runs.length; i += 5) {
            float x0 = runs[i] + ox, z0 = runs[i + 1] + oz, x1 = runs[i + 2] + ox, z1 = runs[i + 3] + oz;
            int side = runs[i + 4];
            switch (side) {
                case 0: solidRect(vc, m, y, x0, z0, x1, z0 + th, color, alpha); break;          // 북 (안쪽 +z)
                case 1: solidRect(vc, m, y, x0, z1 - th, x1, z1, color, alpha); break;         // 남 (안쪽 −z)
                case 2: solidRect(vc, m, y, x0, z0, x0 + th, z1, color, alpha); break;         // 서 (안쪽 +x)
                default: solidRect(vc, m, y, x1 - th, z0, x1, z1, color, alpha); break;       // 동 (안쪽 −x)
            }
        }
    }

    /**
     * 공허의 꽃 원작 인디케이터 군집 통짜 1장 — 가시 13칸(5×5 − 모서리 4 = 팔각) · 가시 파도 고리(149/464/760칸) · 포자 폴백.
     *  셀 합집합(1블록=1셀 경계 그대로)을 병합 사각형으로 매끈하게 채우고 바깥 경계선만 선명하게 그린다.
     */
    private static void drawVbCluster(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                      float x, float y, float z, boolean impact) {
        long[] cells = f.exactCells;
        if (cells == null || cells.length == 0) return;
        int[] rects = mergedRectsOf(f);
        int[] runs = mergedRunsOf(f);
        float ox = x - (float) f.x, oz = z - (float) f.z;
        float tc = clamp01(t);
        float maxR = Math.max(0.5F, (float) f.r);
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        if (!impact) {
            // ② 즉발형 — 전체 판정 영역(통짜 군집)이 한 번에 깔리고 시간 진행도에 따라 주황 → 빨강
            int rc = warnColor(f, tc);
            float pulse = (tc > 0.78F) ? (0.76F + 0.24F * (float) Math.sin(tc * 56F)) : 1F;
            int colIn = mixCol(rc, 0xFFFFFF, 0.26F + 0.10F * tc);
            int aIn = (int) ((0.70F + 0.24F * tc) * 255F * pulse);
            int aOut = (int) ((0.40F + 0.20F * tc) * 255F * pulse);
            // 1) 어두운 대비 판 (병합 사각형)
            for (int i = 0; i + 3 < rects.length; i += 4) {
                solidRect(vs, m, y + 0.10F, rects[i] + ox, rects[i + 1] + oz, rects[i + 2] + 1F + ox, rects[i + 3] + 1F + oz, 0x07040C, 195);
            }
            // 2) 매끈한 위험도 채움 — 군집 중심 밝음 → 가장자리 위험색 (격자 0)
            for (int i = 0; i + 3 < rects.length; i += 4) {
                fillRadial(vs, m, y + 0.16F, rects[i] + ox, rects[i + 1] + oz, rects[i + 2] + 1F + ox, rects[i + 3] + 1F + oz,
                        x, z, maxR, colIn, rc, aIn, aOut);
            }
            // 3) 1:1 바깥 경계선 (경고 램프색 → 임박 시 백열)
            int edgeCol = mixCol(rc, 0xFFFFFF, 0.15F + 0.50F * sstep(0.55F, 1F, tc));
            drawEdgeRuns(vs, m, ox, oz, y + 0.18F, runs, 0.08F, edgeCol, (int) (248F * pulse));
        } else {
            float fade = (float) Math.pow(1F - tc, 1.35F);
            int a = (int) (240F * fade);
            if (a <= 3) return;
            int fillCol = mixCol(VB_VIOLET, 0xFFFFFF, 0.30F + 0.45F * (1F - tc));
            for (int i = 0; i + 3 < rects.length; i += 4) {
                solidRect(vs, m, y + 0.12F, rects[i] + ox, rects[i + 1] + oz, rects[i + 2] + 1F + ox, rects[i + 3] + 1F + oz, fillCol, (int) (a * 0.72F));
            }
            drawEdgeRuns(vs, m, ox, oz, y + 0.16F, runs, 0.09F, 0xFFF0C8, Math.min(255, (int) (a * 1.10F)));
        }
    }

    /** 회전 사각 쿼드 (로컬 ±hw, ±hl, ang 회전) — UV 0..1 매핑. */
    private static void rectQuad(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                 float hw, float hl, float ang, int color, int alpha) {
        rectQuad(vc, m, cx, y, cz, hw, hl, ang, color, alpha, false);
    }

    /** 회전 사각 쿼드 — uvSwap=true 면 u=길이(hl)·v=폭(hw) (telegraph_line 512×96 전용 매핑). */
    private static void rectQuad(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                 float hw, float hl, float ang, int color, int alpha, boolean uvSwap) {
        int a = Math.max(0, Math.min(255, alpha));
        if (hw <= 0.005F || hl <= 0.005F || a <= 2) return;
        float c = (float) Math.cos(ang), s = (float) Math.sin(ang);
        float[] lx = { -hw, hw, hw, -hw };
        float[] lz = { hl, hl, -hl, -hl };
        float[] uu = uvSwap ? new float[] { 0F, 0F, 1F, 1F } : new float[] { 0F, 1F, 1F, 0F };
        float[] vv = uvSwap ? new float[] { 0F, 1F, 1F, 0F } : new float[] { 0F, 0F, 1F, 1F };
        for (int i = 0; i < 4; i++) {
            float dx = lx[i] * c - lz[i] * s;
            float dz = lx[i] * s + lz[i] * c;
            v(vc, m, cx + dx, y, cz + dz, uu[i], vv[i], color, a);
        }
    }

    /**
     * 공허의 꽃 꽃잎 칼날 직선 밴드 — 2026-12-30 BL-B「크리스탈 블레이드 라인」 개정.
     *  중심 기준 hl 길이 · hw 반폭 · ang 방향 (rectQuad uvSwap — telegraph_line 512×96 = 16×3블록 · 32px/블록).
     *  예고(plate → line 골드 → 연금 → 가운데→양끝 게이지) → 차징하며 양옆으로 조여듬(폭 3.0 → 1.3블록 · hw×(1−0.56·shr))
     *  → 백열 코어 채널(가운데가 가장 뜨겁다 · 0.52/0.17/0.06 halfW) — sim /workspace/blade_vfx_work draw_telegraph → draw_charge.
     */
    private static void drawVbLine(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f,
                                   float x, float y, float z, float halfW, float halfLen, float ang, float t) {
        if (halfW <= 0.05F || halfLen <= 0.1F) return;
        float tc = clamp01(t);
        // ③ 차징형 — 전체 밴드 테두리 먼저 · 가운데→양끝 차오름 · 진행도에 따라 주황 → 빨강 (≤300ms 즉시 공격은 처음부터 빨강)
        int rc = warnColor(f, tc);
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        VertexConsumer vline = bs.getBuffer(type(TEX_VB_LINE));
        // 0) 수축·차징 진행도 (0.45 이후 급격히 조여든다) — 폭 3.0 → 1.3블록
        float ch = sstep(0.45F, 1.0F, tc);
        float shr = ch * (float) Math.pow(tc, 1.8);
        float hw2 = halfW * (1F - 0.56F * shr);
        float ln = halfLen * (1F - 0.06F * shr);
        float pulse = (ch > 0.05F) ? (0.80F + 0.20F * (float) Math.sin(tc * 64F)) : 1F;
        // 1) 어두운 대비 판 + 원래 폭 외곽 가이드 레일 (차징하며 잔상으로 옅어진다)
        rectQuad(vplate, m, x, y + 0.10F, z, halfW + 0.18F, halfLen + 0.18F, ang, 0x07040C, 190, false);
        rectQuad(vline, m, x, y + 0.15F, z, halfW, halfLen, ang, mixCol(rc, 0xFFFFFF, 0.35F), (int) (252F - 150F * ch), true);
        rectQuad(vline, m, x, y + 0.16F, z, halfW * 0.88F, halfLen * 0.965F, ang, mixCol(rc, 0xFFFFFF, 0.55F), (int) (125F - 70F * ch), true);
        // 2) 가운데→양끝으로 차오르는 위험 게이지
        float e = 1F - (1F - tc) * (1F - tc);
        float lfill = ln * Math.max(0.12F, e);
        rectQuad(vplate, m, x, y + 0.17F, z, hw2 * 0.87F, lfill, ang, rc, (int) ((0.14F + 0.22F * tc) * 255F), false);
        rectQuad(vline, m, x, y + 0.18F, z, hw2 * 0.87F, lfill, ang, rc, (int) ((0.48F + 0.44F * tc) * 255F), true);
        // 3) 조여든 본체 (수축 폭) 또는 예고 초반의 연금 게이지
        if (ch > 0.02F) {
            rectQuad(vplate, m, x, y + 0.19F, z, hw2 + 0.20F, ln + 0.20F, ang, 0x07040C, (int) (215F * ch), false);
            rectQuad(vline, m, x, y + 0.20F, z, hw2, ln, ang, rc, (int) (255F * ch), true);
            rectQuad(vline, m, x, y + 0.21F, z, hw2 * 0.86F, ln * 0.97F, ang, mixCol(rc, 0xFFFFFF, 0.55F), (int) (215F * pulse * ch), true);
        } else {
            rectQuad(vline, m, x, y + 0.19F, z, halfW * 0.80F, lfill * 0.95F, ang, mixCol(rc, 0xFFFFFF, 0.45F), (int) (115F + 70F * tc), true);
        }
        // 4) 백열 코어 채널 — 가운데가 가장 뜨겁다 (수축이 진행될수록 강해진다)
        if (ch > 0.06F) {
            rectQuad(vplate, m, x, y + 0.22F, z, hw2 * 0.52F, ln * 0.94F, ang, mixCol(rc, 0xFFFFFF, 0.30F), (int) (170F * pulse * ch), false);
            rectQuad(vline, m, x, y + 0.23F, z, hw2 * 0.52F, ln * 0.94F, ang, 0xFFFFFF, (int) (120F * pulse * ch), true);
            rectQuad(vplate, m, x, y + 0.24F, z, hw2 * 0.17F, ln * 0.88F, ang, 0xFFFFFF, (int) (215F * pulse * ch), false);
            rectQuad(vplate, m, x, y + 0.25F, z, hw2 * 0.06F, ln * 0.80F, ang, 0xFFFFFF, (int) (255F * ch), false);
        }
    }

    /** 공허의 꽃 굵은 수직 빛기둥 — 보라 광휘 + 황금 기둥 + 백열 코어 + 바닥 섬광. */
    private static void drawVbBeam(MultiBufferSource.BufferSource bs, Matrix4f m,
                                   float x, float y, float z, float halfW, float height, float t) {
        float aIn = clamp01(t / 0.07F);
        float aOut = 1F - sstep(0.62F, 1.0F, t);
        float alpha = aIn * aOut;
        if (alpha <= 0.012F) return;
        float flick = 0.92F + 0.08F * (float) Math.sin(t * 62F + x * 3.1F + z * 1.7F);
        VertexConsumer vb = bs.getBuffer(type(TEX_BEAM));
        float hw = halfW * (1.0F + 0.18F * t);
        float top = y + height;
        // 1) 바깥 보라 광휘 — 넓게 2장 교차
        beamQuad(vb, m, x, y, top, z, true, hw * 2.5F, VB_VIOLET, (int) (alpha * 165F * flick));
        beamQuad(vb, m, x, y, top, z, false, hw * 2.5F, VB_VIOLET, (int) (alpha * 165F * flick));
        // 2) 두 번째 광휘 — 연보라
        beamQuad(vb, m, x, y, top, z, true, hw * 1.75F, VB_VIOLET_HI, (int) (alpha * 150F * flick));
        beamQuad(vb, m, x, y, top, z, false, hw * 1.75F, VB_VIOLET_HI, (int) (alpha * 150F * flick));
        // 3) 메인 황금 기둥 — 굵고 선명하게
        beamQuad(vb, m, x, y, top, z, true, hw * 1.12F, 0xFFD45A, (int) (alpha * 242F * flick));
        beamQuad(vb, m, x, y, top, z, false, hw * 1.12F, 0xFFD45A, (int) (alpha * 242F * flick));
        // 4) 백열 코어
        beamQuad(vb, m, x, y, top, z, true, hw * 0.58F, 0xFFF3C4, (int) (alpha * 255F));
        beamQuad(vb, m, x, y, top, z, false, hw * 0.58F, 0xFFF3C4, (int) (alpha * 255F));
        beamQuad(vb, m, x, y, top, z, true, hw * 0.30F, 0xFFFFFF, (int) (alpha * 255F));
        beamQuad(vb, m, x, y, top, z, false, hw * 0.30F, 0xFFFFFF, (int) (alpha * 255F));
        // 5) 바닥 착탄 섬광 — 사각 확산 + 화이트 코어
        VertexConsumer vf = bs.getBuffer(type(TEX_SQ_FILL));
        VertexConsumer vr = bs.getBuffer(type(TEX_SQ_FRAME));
        float eo = 1F - (1F - t) * (1F - t);
        float fs = hw * (2.6F + 3.4F * eo);
        flatQuad(vf, m, x, y + 0.22F, z, fs, fs, 0xFFE08A, (int) (alpha * 215F));
        flatQuad(vf, m, x, y + 0.23F, z, fs * 0.55F, fs * 0.55F, 0xFFFFFF, (int) (alpha * 200F));
        frameQuad(vr, m, x, y + 0.24F, z, fs * 1.12F, 0xFFF8D8, (int) (alpha * 240F));
    }

    /**
     * 공허의 꽃 착탄 충격파(S2-C) — v3 draw_vb_sqimpact_v3.
     *  impact_square_wave 1회(진보라 VB_VIOLET, a×0.95) + ring 0.97배(황금-백열 0xFFF0C8, a×1.15)
     *  + 코어 plate(0xFFF3C4, a×0.85). 어두운 대비 판 제거 — 바닥이 비쳐 파편이 떠 보인다.
     */
    private static void drawVbImpact(MultiBufferSource.BufferSource bs, Matrix4f m,
                                     float x, float y, float z, float R, float t) {
        float tc = clamp01(t);
        float eo = 1F - (1F - tc) * (1F - tc);
        int a = (int) (Math.pow(1F - tc, 1.35F) * 240F);
        if (a <= 3) return;
        float rr = R * (0.42F + 0.78F * eo);
        VertexConsumer vwave = bs.getBuffer(type(TEX_VB_WAVE));
        VertexConsumer vring = bs.getBuffer(type(TEX_VB_RING));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        flatQuad(vwave, m, x, y + 0.12F, z, rr, rr, VB_VIOLET, (int) (a * 0.95F));
        flatQuad(vring, m, x, y + 0.16F, z, rr * 0.97F, rr * 0.97F, 0xFFF0C8, Math.min(255, (int) (a * 1.15F)));
        float core = Math.max(0.2F, rr * 0.14F);
        flatQuad(vplate, m, x, y + 0.18F, z, core, core, 0xFFF3C4, (int) (a * 0.85F));
    }

    // ── 2026-12-30 공허의 꽃 포자탄 SP-B「독성 균사 격자 타일」 — sim /workspace/void_spore_s2c_work draw_sp_b · draw_sp_impact ──
    /**
     * SP-B 예고 장판 — 네온 그린 균사 프레임 + 가운데→바깥으로 차오르는 독 웅덩이 격자 + 보라 농축 독 해골 코어.
     *  · S = 반폭(블록 · 7.5 = 15×15) · fr = 0.90S·(1−(1−t)²) (S2-C 채움 공식 그대로) · 채움 색은 독 램프(초록 형광 유지).
     *  · 3중 구조: zone(독 웅덩이 격자) / frame(균사 프레임) / pool(보라 해골 독 웅덩이) + 선단 하이라이트 프레임.
     */
    private static void drawVbSpore(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f,
                                    float x, float y, float z, float S, float t) {
        if (S <= 0.1F) return;
        float tc = clamp01(t);
        // ③ 차징형 — 전체 15×15 테두리 먼저 · 가운데→바깥 차오름 · 차오른 양(진행도)에 따라 주황 → 빨강
        int rc = warnColor(f, tc);
        int frameCol = mixCol(rc, 0xFFFFFF, 0.22F);
        float pulse = (tc > 0.78F) ? (0.74F + 0.26F * (float) Math.sin(tc * 60F)) : 1F;
        VertexConsumer vzone = bs.getBuffer(type(TEX_VB_SP_ZONE));
        VertexConsumer vframe = bs.getBuffer(type(TEX_VB_SP_FRAME));
        VertexConsumer vpool = bs.getBuffer(type(TEX_VB_SP_POOL));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        // 1) 어두운 대비 사각 판 (15×15 판정 히트박스)
        flatQuad(vplate, m, x, y + 0.10F, z, S * 1.06F, S * 1.06F, 0x07040C, 195);
        // 2) 전체 판정 테두리 — 균사 프레임(모서리 포자 주머니 · 변 중앙 꼬투리)을 경고 램프색으로 (처음부터 꼭 차 있음)
        flatQuad(vframe, m, x, y + 0.15F, z, S, S, frameCol, 245);
        // 3) 가운데→바깥으로 차오르는 독 웅덩이 격자 — 주황 → 빨강
        float e = 1F - (1F - tc) * (1F - tc);
        float fr = S * 0.90F * Math.max(0.06F, e);
        flatQuad(vzone, m, x, y + 0.17F, z, fr, fr, rc, (int) ((0.70F + 0.26F * tc) * 255F * pulse));
        // 4) 중심 농축 독 웅덩이 (독 해골&교차뼈) — 독 고유의 보라 기운을 은은하게 섞는다
        flatQuad(vpool, m, x, y + 0.18F, z, fr * 0.52F, fr * 0.52F, mixCol(rc, SPB_VIOLET, 0.42F), (int) ((0.62F + 0.30F * tc) * 255F * pulse));
        // 5) 진행 선단 밝은 프레임 (same geometry — 고휘도 덧칠)
        flatQuad(vframe, m, x, y + 0.19F, z, fr, fr, mixCol(rc, 0xFFFFFF, 0.40F), (int) (225F * pulse));
    }

    /**
     * SP-B 착탄 — 독 폭발: 요철 사각 파면 2겹 + 물결 링 + 사각 블록 파편 26개 + 독 방울/포자 구름(impact 텍스처) + 백열 코어.
     *  R = 반폭(블록 · 7.5) · rr = R·(0.42+0.78·(1−(1−t)²)) · a = (1−t)^1.35·240 — S2-C drawVbImpact 와 같은 3겹 구조에 독 모티프.
     */
    private static void drawVbSporeImpact(MultiBufferSource.BufferSource bs, Matrix4f m,
                                           float x, float y, float z, float R, float t) {
        float tc = clamp01(t);
        float eo = 1F - (1F - tc) * (1F - tc);
        int a = (int) (Math.pow(1F - tc, 1.35F) * 240F);
        if (a <= 3) return;
        float rr = R * (0.42F + 0.78F * eo);
        VertexConsumer vimp = bs.getBuffer(type(TEX_VB_SP_IMPACT));
        VertexConsumer vframe = bs.getBuffer(type(TEX_VB_SP_FRAME));
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        // 1) 바깥 요철 사각 파면 (독 그린 · 독 방울 16 · 포자 구름 12 · 사각 파편 26 베이크)
        flatQuad(vimp, m, x, y + 0.12F, z, rr, rr, SPB_TOXIC, (int) (a * 0.95F));
        // 2) 안쪽 요철 사각 파면 (한 박자 늦게 따라오는 연두 파면 — 2겹)
        flatQuad(vimp, m, x, y + 0.135F, z, rr * 0.78F, rr * 0.78F, SPB_LIME, (int) (a * 0.52F));
        // 3) 크리스탈 보라 충격 프레임 (프레임 텍스처 0.97배)
        flatQuad(vframe, m, x, y + 0.16F, z, rr * 0.97F, rr * 0.97F, SPB_VIOLET_HI, Math.min(255, (int) (a * 1.15F)));
        // 4) 퍼지는 물결 링 (터지는 독 웅덩이 파동)
        float ringR = rr * (0.52F + 0.34F * eo);
        float ringW = Math.max(0.16F, R * 0.05F);
        ringBand(bs.getBuffer(type(TEX_RING)), m, x, y + 0.17F, z,
                Math.max(0.0F, ringR - ringW), ringR, rimSegs(ringR), SPB_VIOLET_HI, (int) (a * 0.85F), tc * 1.5F);
        // 5) 백열 보라 코어
        float core = Math.max(0.2F, rr * 0.14F);
        flatQuad(vplate, m, x, y + 0.18F, z, core, core, SPB_CORE, (int) (a * 0.90F));
        // 6) 사각 블록 파편 26개 — 중심에서 바깥으로 튀어 오르며 회전 (3D 큐브 · 순수 시각)
        drawVbSporeShards(bs, m, x, y, z, R, tc);
    }

    /** SP-B 착탄 사각 블록 파편 26개 — 독 라임/보라 교차 3D 큐브, 포물선으로 튀어 올랐다 가라앉는다 (월드 블록 파괴 0). */
    private static void drawVbSporeShards(MultiBufferSource.BufferSource bs, Matrix4f m,
                                          float x, float y, float z, float R, float tc) {
        float fade = 0.55F + 0.45F * (1F - sstep(0.55F, 1.0F, tc));
        if (fade <= 0.02F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_SQ_FILL));
        float unit = R / 7.5F;
        float grow = (float) Math.pow(tc, 0.62F);
        for (int i = 0; i < 26; i++) {
            float h1 = h01(i * 7 + 3), h2 = h01(i * 13 + 11), h3 = h01(i * 19 + 5), h4 = h01(i * 29 + 17);
            float ang = (float) (Math.PI * 2.0 * i / 26.0) + (h1 - 0.5F) * 0.42F;
            float dist = R * (0.10F + 0.80F * grow) * (0.72F + 0.28F * h2);
            float size = (0.085F + 0.105F * h3) * unit * (1F - 0.35F * tc);
            float peak = (0.55F + 0.95F * h4) * unit;
            float lt = clamp01(tc / 0.86F);
            float hop = peak * 4F * lt * (1F - lt);
            float bx = x + (float) Math.cos(ang) * dist;
            float bz = z + (float) Math.sin(ang) * dist;
            float cy = y + 0.16F + hop + size + 0.05F;
            float yaw = ang + tc * (h3 - 0.5F) * 7.0F;
            float tilt = (h4 - 0.5F) * 2.2F * tc;
            int alpha = (int) (fade * 235F);
            int tint = (i % 3 == 0) ? SPB_VIOLET_HI : ((i % 3 == 1) ? SPB_LIME : SPB_LIME_HI);
            drawSlamCube(vc, m, bx, cy, bz, size, yaw, tilt, tint, 0xFFFFFF, alpha, i + 11);
        }
    }

    // ── 2026-12-30 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 — 관통 궤적(SHAPE_VB_TRAIL) · 투사체 칼날 렌더 ──
    /**
     * BL-B 관통 궤적 — blade_trail 텍스처(512×96 · 16×3블록)가 밴드를 가로지르며 퍼지는 백열 궤적
     *  + 가로 크리스탈 파편 30개(밴드를 따라 위·옆으로 튀어 오르는 크리스탈 조각). sim draw_trail + draw_air_fx(BLB).
     */
    private static void drawVbTrail(MultiBufferSource.BufferSource bs, Matrix4f m,
                                    float x, float y, float z, float halfW, float halfLen, float ang, float t,
                                    Vector3f cr, Vector3f cu) {
        if (halfW <= 0.05F || halfLen <= 0.1F) return;
        float tc = clamp01(t);
        float eo = 1F - (1F - tc) * (1F - tc);
        int a = (int) (Math.pow(1F - tc, 0.85F) * 255F);
        if (a <= 4) return;
        VertexConsumer vplate = bs.getBuffer(type(TEX_VB_PLATE));
        VertexConsumer vline = bs.getBuffer(type(TEX_VB_LINE));
        VertexConsumer vtrail = bs.getBuffer(type(TEX_VB_BLADE_TRAIL));
        // 1) 잔상 늘어난 밴드 — 어두운 판 + 가이드 라인 + 크리스탈 블레이드 궤적
        float ln = halfLen * (1F + 0.04F * eo);
        float hw2 = halfW * (1F + 0.06F * eo);
        rectQuad(vplate, m, x, y + 0.12F, z, hw2 + 0.16F, ln + 0.16F, ang, 0x07040C, (int) (a * 0.62F), false);
        rectQuad(vline, m, x, y + 0.15F, z, hw2, ln, ang, BLB_CRYSTAL, (int) (a * 0.62F), true);
        rectQuad(vtrail, m, x, y + 0.17F, z, hw2, ln, ang, BLB_VIOLET, (int) (a * 0.95F), true);
        rectQuad(vtrail, m, x, y + 0.18F, z, hw2 * 0.66F, ln * 0.94F, ang, BLB_CRYSTAL, (int) (a * 0.55F), true);
        // 2) 백열 코어 궤적
        rectQuad(vplate, m, x, y + 0.19F, z, Math.max(0.10F, hw2 * 0.14F), ln * 0.90F, ang, 0xFFFFFF, (int) (a * 0.80F), false);
        rectQuad(vplate, m, x, y + 0.20F, z, Math.max(0.05F, hw2 * 0.06F), ln * 0.78F, ang, 0xFFFFFF, (int) (a * 0.90F), false);
        // 3) 가로 크리스탈 파편 30개 — 밴드 길이를 따라 위·옆으로 튀어 오르는 크리스탈 조각
        VertexConsumer vcr = bs.getBuffer(type(TEX_LV5_CRYSTAL));
        float c = (float) Math.cos(ang), s = (float) Math.sin(ang);
        float dx = -s, dz = c;          // 밴드 길이 방향 (rectQuad 로컬 lz 축)
        float wx = c, wz = s;           // 밴드 폭 방향 (로컬 lx 축)
        float unit = halfLen / 8.0F;
        float fade = 1F - sstep(0.68F, 1.0F, tc);
        float rise = (float) Math.sin(Math.PI * Math.min(1F, tc * 1.2F));
        for (int i = 0; i < 30; i++) {
            float h1 = h01(i * 11 + 3), h2 = h01(i * 17 + 7), h3 = h01(i * 23 + 5), h4 = h01(i * 29 + 13);
            float u = (h1 * 2F - 1F) * (halfLen * 0.86F);
            float side = (i & 1) == 0 ? 1F : -1F;
            float lat = side * (0.10F + 0.42F * h2) * halfW;
            float L = (0.50F + 0.85F * h3) * unit;
            float hgt = rise * L * (0.55F + 0.45F * h4);
            float px = x + dx * u + wx * lat;
            float pz = z + dz * u + wz * lat;
            float py = y + 0.24F + hgt * 0.6F + L * 0.32F;
            float rot = side * (h4 - 0.5F) * 1.4F + side * 0.25F;
            int col = (i % 3 == 0) ? 0xFFFFFF : ((i % 3 == 1) ? BLB_CRYSTAL : 0xE4C6FF);
            float al = fade * (0.55F + 0.45F * h2) * (a / 255F);
            float sz = L * 0.62F;
            camQuad(vcr, m, px, py, pz, cr, cu, sz * 0.55F, sz * 1.05F, rot, col, (int) (al * 235F));
            camQuad(vcr, m, px, py, pz, cr, cu, sz * 0.26F, sz * 0.72F, rot, 0xFFFFFF, (int) (al * 190F));
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-30 공허의 꽃 2페 즉사기 「공허의 개화」 WP-A 사각 격자 리비전
    //    · 판정 경계 = 아레나 전투 반경 r=32 — 66×66 캔버스에 그린 뒤 텍스처 자체가 r=32 원 밖을 알파 0 으로 자른다.
    //    · 안전 성소 = 정확히 6×6블록(반폭 3.0) — 바닥 룬 가장자리가 곧 판정 경계, 4모서리 크리스탈 오벨리스크 + 사각 보호벽.
    //    · 폭발은 성소 사각형을 '구멍'으로 뺀 사각 쿼드 조각으로만 그린다 (스텐실 없음 · 안쪽 무도색).
    //    · 과한 장식 테두리 0 — 밖으로 뻗는 사각 프레임 없이 '때리는 칸' 경계에 1:1 로만 맞춘다.
    // ════════════════════════════════════════════════════════════════
    private static final int WPA_EMER = 0x2EF2A0;
    private static final int WPA_EMER_HI = 0xB8FFE2;
    private static final int WPA_EMER_D = 0x0E7A52;
    private static final int WPA_GOLD = 0xFFE9A0;
    private static final int WPA_GOLD_HI = 0xFFF8D2;
    private static final int WPA_VIOLET = 0xB36BFF;
    private static final int WPA_VIOLET_HI = 0xE4C6FF;
    private static final float VB_SAFE_BLAST_AT = 6000F / 6900F;

    /** 「공허의 개화」 사각 격자 텍스처(66×66 캔버스 · 반폭 S)의 일부 사각형 — 아레나 중심 기준 블록 좌표로 UV 를 그대로 사상. */
    private static void wpaRegion(VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S,
                                  float x0, float z0, float x1, float z1, int color, int alpha) {
        if (x1 - x0 <= 0.0005F || z1 - z0 <= 0.0005F) return;
        int a = Math.max(0, Math.min(255, alpha));
        if (a <= 2) return;
        float u0 = 0.5F + x0 / (2F * S), u1 = 0.5F + x1 / (2F * S);
        float v0 = 0.5F + z0 / (2F * S), v1 = 0.5F + z1 / (2F * S);
        v(vc, m, cx + x0, y, cz + z0, u0, v0, color, a);
        v(vc, m, cx + x1, y, cz + z0, u1, v0, color, a);
        v(vc, m, cx + x1, y, cz + z1, u1, v1, color, a);
        v(vc, m, cx + x0, y, cz + z1, u0, v1, color, a);
    }

    /** 단색 사각 채움 (vb_solid · UV 0..1) — 지정 블록 영역 [x0,x1]×[z0,z1]. */
    private static void wpaFill(VertexConsumer vc, Matrix4f m, float cx, float y, float cz,
                                float x0, float z0, float x1, float z1, int color, int alpha) {
        if (x1 - x0 <= 0.0005F || z1 - z0 <= 0.0005F) return;
        int a = Math.max(0, Math.min(255, alpha));
        if (a <= 2) return;
        v(vc, m, cx + x0, y, cz + z0, 0F, 0F, color, a);
        v(vc, m, cx + x1, y, cz + z0, 1F, 0F, color, a);
        v(vc, m, cx + x1, y, cz + z1, 1F, 1F, color, a);
        v(vc, m, cx + x0, y, cz + z1, 0F, 1F, color, a);
    }

    private static void wpaRect(boolean tex, VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S,
                                float x0, float z0, float x1, float z1, int color, int alpha) {
        if (tex) wpaRegion(vc, m, cx, y, cz, S, x0, z0, x1, z1, color, alpha);
        else wpaFill(vc, m, cx, y, cz, x0, z0, x1, z1, color, alpha);
    }

    /** 사각형 [x0,x1]×[z0,z1] 에서 성소 구멍 [hx0,hx1]×[hz0,hz1] 을 뺀 조각들을 그린다 (스텐실 없이 안쪽 마스킹). */
    private static void wpaRectHole(boolean tex, VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S,
                                    float x0, float z0, float x1, float z1,
                                    float hx0, float hz0, float hx1, float hz1, int color, int alpha) {
        if (x1 <= x0 || z1 <= z0) return;
        if (hx1 <= x0 || hx0 >= x1 || hz1 <= z0 || hz0 >= z1) {
            wpaRect(tex, vc, m, cx, y, cz, S, x0, z0, x1, z1, color, alpha);
            return;
        }
        if (hz0 > z0) wpaRect(tex, vc, m, cx, y, cz, S, x0, z0, x1, Math.min(hz0, z1), color, alpha);
        if (hz1 < z1) wpaRect(tex, vc, m, cx, y, cz, S, x0, Math.max(hz1, z0), x1, z1, color, alpha);
        float zz0 = Math.max(z0, hz0), zz1 = Math.min(z1, hz1);
        if (zz1 > zz0) {
            if (hx0 > x0) wpaRect(tex, vc, m, cx, y, cz, S, x0, zz0, Math.min(hx0, x1), zz1, color, alpha);
            if (hx1 < x1) wpaRect(tex, vc, m, cx, y, cz, S, Math.max(hx1, x0), zz0, x1, zz1, color, alpha);
        }
    }

    /** 정사각 고리 [r0..r1]² (위/아래/좌/우 4띠) — tex=true 면 격자 마스크(r=32 클립 내장) · false 면 단색. */
    private static void wpaSqRing(boolean tex, VertexConsumer vc, Matrix4f m, float cx, float y, float cz, float S,
                                  float r0, float r1,
                                  float hx0, float hz0, float hx1, float hz1, int color, int alpha) {
        if (r1 <= r0 + 0.0005F) return;
        wpaRectHole(tex, vc, m, cx, y, cz, S, -r1, -r1, r1, -r0, hx0, hz0, hx1, hz1, color, alpha);
        wpaRectHole(tex, vc, m, cx, y, cz, S, -r1, r0, r1, r1, hx0, hz0, hx1, hz1, color, alpha);
        if (r0 > 0.0005F) {
            wpaRectHole(tex, vc, m, cx, y, cz, S, -r1, -r0, -r0, r0, hx0, hz0, hx1, hz1, color, alpha);
            wpaRectHole(tex, vc, m, cx, y, cz, S, r0, -r0, r1, r0, hx0, hz0, hx1, hz1, color, alpha);
        }
    }

    /** 축 정렬 수직 평면 쿼드 — alongX=true: z=z0 평면(x0..x1) · false: x=x0 평면(z0..z1). UV: u 0..1 가로 · v 0(위)→1(아래). */
    private static void wpaVPlane(VertexConsumer vc, Matrix4f m, float x0, float x1, float y0, float y1, float z0, float z1,
                                  boolean alongX, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (a <= 2) return;
        if (alongX) {
            v(vc, m, x0, y1, z0, 0F, 0F, color, a);
            v(vc, m, x1, y1, z0, 1F, 0F, color, a);
            v(vc, m, x1, y0, z0, 1F, 1F, color, a);
            v(vc, m, x0, y0, z0, 0F, 1F, color, a);
        } else {
            v(vc, m, x0, y1, z0, 0F, 0F, color, a);
            v(vc, m, x0, y1, z1, 1F, 0F, color, a);
            v(vc, m, x0, y0, z1, 1F, 1F, color, a);
            v(vc, m, x0, y0, z0, 0F, 1F, color, a);
        }
    }

    /** 아래가 넓고 위가 좁은 사각 기둥 면 (오벨리스크) — alongX=true: z=cz 평면 · false: x=cx 평면. */
    private static void wpaTaper(VertexConsumer vc, Matrix4f m, float cx, float cz, float y0, float y1,
                                 float wB, float wT, boolean alongX, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (a <= 2 || wB <= 0.001F || wT <= 0.001F) return;
        if (alongX) {
            v(vc, m, cx - wT, y1, cz, 0F, 0F, color, a);
            v(vc, m, cx + wT, y1, cz, 1F, 0F, color, a);
            v(vc, m, cx + wB, y0, cz, 1F, 1F, color, a);
            v(vc, m, cx - wB, y0, cz, 0F, 1F, color, a);
        } else {
            v(vc, m, cx, y1, cz - wT, 0F, 0F, color, a);
            v(vc, m, cx, y1, cz + wT, 1F, 0F, color, a);
            v(vc, m, cx, y0, cz + wB, 1F, 1F, color, a);
            v(vc, m, cx, y0, cz - wB, 0F, 1F, color, a);
        }
    }

    /** 폭발 램프 — 중심 백열 → 밝은 분홍 → 마젠타 → 보라 → 짙은 보라 (u = 아레나 반경 대비 0..1). */
    private static int wpaRampBlast(float u) {
        float x = clamp01(u);
        if (x < 0.10F) return mixCol(0xFFFFFF, 0xFFD8FF, x / 0.10F);
        if (x < 0.26F) return mixCol(0xFFD8FF, 0xFF5AD8, (x - 0.10F) / 0.16F);
        if (x < 0.48F) return mixCol(0xFF5AD8, 0xB13BFF, (x - 0.26F) / 0.22F);
        if (x < 0.74F) return mixCol(0xB13BFF, 0x6A25D8, (x - 0.48F) / 0.26F);
        return mixCol(0x6A25D8, 0x3A1480, (x - 0.74F) / 0.26F);
    }

    /**
     * 공허의 개화 — 예고 6초(120틱) 사각 격자 장판.
     *  2027-01-02 ③ 차징형 규칙: 전체 판정 테두리(옅은 주황 격자)를 먼저 보여 주고,
     *  중심→바깥 '사각' 확장(√t 면적 선형 · Chebyshev 반경)으로 차오르며,
     *  차오른 양(진행도 t)에 따라 색이 주황(주의 경고) → 빨강(공격 직전)으로 변한다.
     *  모든 레이어가 vb_wipe(격자)/vb_wipe_zone(r=32 원) 텍스처 알파로 잘려 판정 경계와 1:1.
     */
    private static void drawVbWipe(MultiBufferSource.BufferSource bs, Matrix4f m,
                                   float x, float y, float z, float S, float t) {
        if (S <= 0.5F) return;
        float tc = clamp01(t);
        int wc = rampWarn(tc);                         // 차오른 양에 따른 주황 → 빨강
        VertexConsumer vwipe = bs.getBuffer(type(TEX_VB_WIPE));
        VertexConsumer vzone = bs.getBuffer(type(TEX_VB_WIPE_ZONE));
        VertexConsumer vsolid = bs.getBuffer(type(TEX_VB_SOLID));
        float k = sstep(0.30F, 0.82F, tc);
        float pulse = (tc > 0.78F) ? (0.74F + 0.26F * (float) Math.sin(tc * 60F)) : 1F;
        // 1) 판정 영역 바탕 (r=32 원 · 어두운 바탕) — 바깥 테두리 없음
        wpaRegion(vzone, m, x, y + 0.10F, z, S, -S, -S, S, S, 0x160A08, (int) (150F * (0.60F + 0.25F * tc)));
        // 2) 전체 격자 — 아직 차오르지 않은 영역까지 옅은 주황 격자 (전체 판정 테두리 먼저 · r=32 원 안에만)
        wpaRegion(vwipe, m, x, y + 0.13F, z, S, -S, -S, S, S, mixCol(WARN_ORANGE, 0xFFFFFF, 0.22F), (int) (118F * pulse));
        // 3) 중심→바깥 사각 확장 충전 — 반폭 rc = S·√t (면적 선형 · 컷1 1.5s 에 정확히 절반 폭)
        float g = (float) Math.sqrt(tc);
        float rc = S * Math.max(0.02F, g);
        if (rc > 0.3F) {
            int K = 6;
            for (int i = 0; i < K; i++) {
                float r0 = rc * i / K, r1 = rc * (i + 1) / K;
                float um = (i + 0.5F) / K;                     // 충전 반경 대비 비율
                int col = mixCol(wc, 0xFFFFFF, 0.12F * (1F - um));   // 안쪽이 아주 약간 밝게 (색은 진행도 램프)
                int cFill = mixCol(0x2A1206, col, 0.55F * k);
                wpaSqRing(false, vsolid, m, x, y + 0.155F, z, S, r0, r1, 0F, 0F, 0F, 0F, cFill, (int) ((0.42F + 0.16F * tc) * 255F));
                wpaSqRing(true, vwipe, m, x, y + 0.175F, z, S, r0, r1, 0F, 0F, 0F, 0F, col, (int) ((0.86F + 0.10F * tc) * 255F * pulse));
            }
            // 임박 — 중심 백열 격자선 (충전 안쪽 45%)
            if (k > 0.02F) {
                float cr = rc * 0.45F;
                wpaRegion(vwipe, m, x, y + 0.185F, z, S, -cr, -cr, cr, cr, mixCol(wc, 0xFFFFFF, 0.75F), (int) (95F * k * pulse));
            }
            // 4) 선단 사각 프론트 라인 — 지금 차오르는 경계 (판정 경계와 같은 격자 위 · r=32 원 클립)
            float fw = Math.max(0.32F, S * 0.018F);
            float fw2 = fw * 2.6F;
            int frontCol = mixCol(wc, 0xFFFFFF, 0.35F + 0.35F * k);
            wpaSqRing(true, vzone, m, x, y + 0.20F, z, S, Math.max(0F, rc - fw2), rc + fw2, 0F, 0F, 0F, 0F, frontCol, (int) (62F * pulse));
            wpaSqRing(true, vzone, m, x, y + 0.21F, z, S, Math.max(0F, rc - fw), rc + fw, 0F, 0F, 0F, 0F, frontCol, (int) (248F * pulse));
        }
    }

    /**
     * 공허의 개화 — 폭발 900ms. 판정 영역(r=32 원)에서 성소 6×6 사각형을 '구멍'으로 뺀 사각 조각으로만 그린다 (스텐실 없음 · 안쪽 무도색).
     *  어두운 보이드 바탕 → 동심 사각 플라즈마 밴드(백열→마젠타→보라) + 격자 → 확산 사각 충격파 링 2겹 → 백열 코어 → 경계 섬광.
     */
    private static void drawVbWipeBlast(MultiBufferSource.BufferSource bs, Matrix4f m,
                                        float x, float y, float z, float S,
                                        float safeDx, float safeDz, float safeHalf, float t) {
        if (S <= 0.5F) return;
        float tc = clamp01(t);
        float eo = 1F - (1F - tc) * (1F - tc);
        float fade = (float) Math.pow(1F - tc, 0.9F);
        int aBase = (int) (fade * 255F);
        if (aBase <= 3) return;
        VertexConsumer vwipe = bs.getBuffer(type(TEX_VB_WIPE));
        VertexConsumer vzone = bs.getBuffer(type(TEX_VB_WIPE_ZONE));
        float hx0 = safeDx - safeHalf, hx1 = safeDx + safeHalf;
        float hz0 = safeDz - safeHalf, hz1 = safeDz + safeHalf;
        // 1) 어두운 보이드 바탕 (성소 바깥 · r=32 원 클립 — vb_wipe_zone 텍스처가 원 밖을 알파 0 으로 자른다)
        wpaRectHole(true, vzone, m, x, y + 0.10F, z, S, -S, -S, S, S, hx0, hz0, hx1, hz1, 0x1A0838, (int) (aBase * 0.86F));
        // 2) 동심 사각 플라즈마 밴드 K=7 — 중심 백열 → 마젠타 → 보라 → 가장자리 짙은 보라 (r=32 원 클립)
        int K = 7;
        for (int i = 0; i < K; i++) {
            float r0 = S * i / K, r1 = S * (i + 1) / K;
            float um = (i + 0.5F) / K;
            int col = wpaRampBlast(um);
            float pulse = 0.82F + 0.18F * (float) Math.sin(tc * 22F + i * 1.3F);
            wpaSqRing(true, vzone, m, x, y + 0.12F, z, S, r0, r1, hx0, hz0, hx1, hz1, col, (int) (aBase * (0.52F + 0.10F * pulse)));
            wpaSqRing(true, vwipe, m, x, y + 0.14F, z, S, r0, r1, hx0, hz0, hx1, hz1, mixCol(col, 0xFFFFFF, 0.18F), Math.min(255, (int) (aBase * (0.95F + 0.05F * pulse))));
        }
        // 3) 확산 사각 충격파 링 2겹 (r=32 원 클립)
        float w1 = Math.max(0.5F, S * 0.035F);
        float h1 = S * (0.22F + 0.72F * eo);
        wpaSqRing(true, vzone, m, x, y + 0.16F, z, S, Math.max(0F, h1 - w1), h1 + w1, hx0, hz0, hx1, hz1, 0xFFFFFF, (int) (aBase * 0.85F));
        float w2 = Math.max(0.35F, S * 0.022F);
        float h2 = S * (0.10F + 0.50F * eo);
        wpaSqRing(true, vzone, m, x, y + 0.165F, z, S, Math.max(0F, h2 - w2), h2 + w2, hx0, hz0, hx1, hz1, 0xFF9AEA, (int) (aBase * 0.62F));
        // 4) 중심 백열 코어
        float core = S * 0.20F;
        wpaRectHole(true, vzone, m, x, y + 0.17F, z, S, -core, -core, core, core, hx0, hz0, hx1, hz1, 0xFFFFFF, (int) (aBase * 0.90F));
        // 5) 판정 경계(r=32 원) 테두리 섬광 — 위험 영역 끝을 한 번 더 박아 준다
        wpaSqRing(true, vzone, m, x, y + 0.18F, z, S, S * 0.955F, S * 0.992F, hx0, hz0, hx1, hz1, 0xFFFFFF, (int) (aBase * 0.80F));
    }

    /**
     * 에메랄드 성소 — 정확히 6×6블록(반폭 S=3.0) 사각 안전 구역.
     *  · 바닥 룬(vb_safe): 텍스처 가장자리 = 판정 경계(|dx|<=3, |dz|<=3) — 굵은 에메랄드 테두리가 그 자리에 선다.
     *  · 4모서리 크리스탈 오벨리스크(판정 모서리 정확히 그 자리) + 4면 사각 반투명 보호벽(vb_safe_wall · 높이 4.2블록) + 상단 레일.
     *  · 폭발 구간(6000/6900 이후)엔 보호막이 백열 섬광 → 성소에 막혔다는 충돌 테두리.
     */
    private static void drawVbSafe(MultiBufferSource.BufferSource bs, Matrix4f m,
                                   float x, float y, float z, float S, float t, Vector3f cr, Vector3f cu) {
        if (S <= 0.2F) return;
        float tc = clamp01(t);
        boolean blast = tc >= VB_SAFE_BLAST_AT;
        float bt = blast ? clamp01((tc - VB_SAFE_BLAST_AT) / (1F - VB_SAFE_BLAST_AT)) : 0F;
        float appear = sstep(0.0F, 0.05F, tc);
        float pulse = 0.82F + 0.18F * (float) Math.sin(tc * (float) Math.PI * 2F * 6F);
        if (blast) pulse = 1F;
        float alphaK = appear * (blast ? (1F - 0.45F * bt) : (0.80F + 0.20F * pulse));
        float H = 4.2F + (blast ? 0.55F * (1F - sstep(0.0F, 0.30F, bt)) : 0.12F * sstep(0.78F, VB_SAFE_BLAST_AT, tc));
        VertexConsumer vsolid = bs.getBuffer(type(TEX_VB_SOLID));
        VertexConsumer vsafe = bs.getBuffer(type(TEX_VB_SAFE));
        VertexConsumer vwall = bs.getBuffer(type(TEX_VB_SAFE_WALL));
        VertexConsumer vcrys = bs.getBuffer(type(TEX_LV5_CRYSTAL));
        VertexConsumer vflash = bs.getBuffer(type(TEX_FLASH));
        // 1) 바닥 — 정확히 6×6 사각 (판정 경계 그 자리)
        wpaFill(vsolid, m, x, y + 0.11F, z, -S, -S, S, S, 0x0B4A36, (int) (170F * alphaK));
        flatQuad(vsafe, m, x, y + 0.14F, z, S, S, WPA_EMER, (int) (250F * alphaK));
        flatQuad(vsafe, m, x, y + 0.15F, z, S, S, WPA_EMER_HI, (int) (60F * alphaK));
        if (blast) wpaFill(vsolid, m, x, y + 0.16F, z, -S, -S, S, S, 0xD8FFF0, (int) (150F * (1F - bt)));
        // 2) 사각 보호벽 4면 (6블록 × H) — 반투명 결계막 + 경계 기둥
        float wallA = alphaK * (blast ? (1.0F - 0.35F * bt) : (0.70F + 0.25F * pulse));
        int wCol = blast ? mixCol(WPA_EMER_HI, 0xFFFFFF, 0.45F * (1F - bt)) : WPA_EMER_HI;
        float y1 = y + H;
        wpaVPlane(vsolid, m, x - S, x + S, y, y1, z - S, z - S, true, 0x0C5C44, (int) (46F * wallA));
        wpaVPlane(vwall, m, x - S, x + S, y, y1, z - S, z - S, true, wCol, (int) (235F * wallA));
        wpaVPlane(vsolid, m, x - S, x + S, y, y1, z + S, z + S, true, 0x0C5C44, (int) (46F * wallA));
        wpaVPlane(vwall, m, x - S, x + S, y, y1, z + S, z + S, true, wCol, (int) (235F * wallA));
        wpaVPlane(vsolid, m, x - S, x - S, y, y1, z - S, z + S, false, 0x0C5C44, (int) (46F * wallA));
        wpaVPlane(vwall, m, x - S, x - S, y, y1, z - S, z + S, false, wCol, (int) (235F * wallA));
        wpaVPlane(vsolid, m, x + S, x + S, y, y1, z - S, z + S, false, 0x0C5C44, (int) (46F * wallA));
        wpaVPlane(vwall, m, x + S, x + S, y, y1, z - S, z + S, false, wCol, (int) (235F * wallA));
        // 3) 상단 사각 레일 (y+H) — 가는 본선 + 옅은 광휘
        float rt = 0.07F, rg = 0.26F;
        int railA = (int) (225F * alphaK);
        wpaFill(vsolid, m, x, y1 - rg, z, -S - rg, -S - rg, S + rg, -S + rg, WPA_EMER, (int) (46F * alphaK));
        wpaFill(vsolid, m, x, y1 - rg, z, -S - rg, S - rg, S + rg, S + rg, WPA_EMER, (int) (46F * alphaK));
        wpaFill(vsolid, m, x, y1 - rg, z, -S - rg, -S + rg, -S + rg, S - rg, WPA_EMER, (int) (46F * alphaK));
        wpaFill(vsolid, m, x, y1 - rg, z, S - rg, -S + rg, S + rg, S - rg, WPA_EMER, (int) (46F * alphaK));
        wpaFill(vsolid, m, x, y1, z, -S - rt, -S - rt, S + rt, -S + rt, wCol, railA);
        wpaFill(vsolid, m, x, y1, z, -S - rt, S - rt, S + rt, S + rt, wCol, railA);
        wpaFill(vsolid, m, x, y1, z, -S - rt, -S + rt, -S + rt, S - rt, wCol, railA);
        wpaFill(vsolid, m, x, y1, z, S - rt, -S + rt, S + rt, S - rt, wCol, railA);
        // 4) 4모서리 크리스탈 오벨리스크 — 정확히 판정 모서리 (±S, ±S)
        float glowBoost = blast ? (0.45F + 0.55F * (1F - bt)) : 1F;
        for (int ci = 0; ci < 4; ci++) {
            float ox = (ci == 0 || ci == 3) ? -S : S;
            float oz = (ci < 2) ? -S : S;
            float px = x + ox, pz = z + oz;
            wpaTaper(vsolid, m, px, pz, y, y1 + 0.25F, 0.42F, 0.24F, true, WPA_EMER_D, (int) (235F * alphaK));
            wpaTaper(vsolid, m, px, pz, y, y1 + 0.25F, 0.42F, 0.24F, false, WPA_EMER_D, (int) (235F * alphaK));
            wpaTaper(vsolid, m, px, pz, y, y1 + 0.25F, 0.24F, 0.14F, true, WPA_EMER, (int) (210F * alphaK));
            wpaTaper(vsolid, m, px, pz, y, y1 + 0.25F, 0.24F, 0.14F, false, WPA_EMER, (int) (210F * alphaK));
            wpaTaper(vsolid, m, px, pz, y, y1 + 0.25F, 0.09F, 0.05F, true, 0xF4FFFA, (int) (230F * alphaK));
            float cy = y1 + 0.25F + 0.62F;
            camQuad(vflash, m, px, cy, pz, cr, cu, 1.25F, 1.25F, 0F, WPA_EMER, (int) (105F * alphaK * glowBoost));
            camQuad(vcrys, m, px, cy, pz, cr, cu, 0.44F, 0.86F, 0F, WPA_EMER_HI, (int) (245F * alphaK));
            camQuad(vcrys, m, px, cy, pz, cr, cu, 0.20F, 0.56F, 0F, 0xFFFFFF, (int) (225F * alphaK));
        }
        // 5) 폭발 충돌 — 성소 경계 바깥쪽에 백열 사각 충돌 프레임 (한 박자 번쩍)
        if (blast) {
            float b = 1F - bt;
            float fw = 0.20F;
            wpaSqRing(false, vsolid, m, x, y + 0.18F, z, S, S + 0.02F, S + fw, 0F, 0F, 0F, 0F, WPA_EMER_HI, (int) (240F * b));
            wpaSqRing(false, vsolid, m, x, y + 0.17F, z, S, S + 0.02F, S + fw * 3.0F, 0F, 0F, 0F, 0F, WPA_EMER, (int) (72F * b));
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-30 1:1 정확한 피격 칸 타일 (SHAPE_EXACT_TELE 26 · SHAPE_EXACT_IMPACT 27 · SHAPE_KNIGHT_FX 28)
    //    · 블록 1셀 = 1블록. ExactTileGrid.collect 가 고른 '실제 판정 칸' 목록만 그린다 — 바깥 장식 테두리 0.
    //    · 셀 채움(1블록 정확) + 지역 경계에 맞닿은 변에만 얇은 경계선(0.05블록) + 옅은 1×1 셀 격자.
    //    · 색은 페이로드의 보스 테마 color/color2 (Cataclysm 8종) 또는 강철 기사 C안 팔레트.
    // ════════════════════════════════════════════════════════════════
    private static final int KC_PLATINUM = 0xFFF3D0;
    private static final int KC_GOLD_HI = 0xFFF8E8;
    private static final int KC_GOLD = 0xFFE07A;
    private static final int KC_AMBER = 0xFFB14A;
    private static final int KC_EMBER = 0xFF7A2E;
    private static final int KC_WEAK_A = 0x4DFFB4;
    private static final int KC_WEAK_B = 0x7DF3FF;
    private static final int KC_WEAK_HI = 0xCFFBFF;
    private static final float EXACT_GRID_W = 0.022F;
    private static final float EXACT_EDGE_W = 0.05F;

    /** Fx 에서 ExactTileGrid 영역 코드. SHAPE_EXACT_* 는 kind 가 그대로 영역 코드, 강철 기사는 variant→영역. */
    private static int exactRegionOf(RaksFx.Fx f) {
        if (f.shape == RaksFx.SHAPE_KNIGHT_FX) return WroughtnautPatterns.regionOf(f.kind);
        return f.kind;
    }

    private static long[] exactCellsOf(RaksFx.Fx f, int region) {
        long[] c = f.exactCells;
        if (c != null) return c;
        c = ExactTileGrid.collect(region, f.x, f.z, f.r, f.inner, f.w, f.halfRad, f.dirRad);
        f.exactCells = c;
        return c;
    }

    /**
     * 정확한 피격 칸 목록을 그린다 — 2026-12-31 같은 패턴 통짜 묶음:
     *  병합 사각형(mergeRects)으로 한번에 채우고 · 합집합 바운 경계선(boundaryRuns)만 0.05블록 띄로 그린다.
     *   · 1×1 셀 내부 격자선/체커보드 0 · 셀 합집합 바운 경계는 그대로(1블록=1셀 1:1 유지 — 판정 영역 무변경).
     *  x,y,z = 카메라 상대 기준점 · worldX/worldZ = 셀 목록을 계산한 월드 기준점 (오프셋 = x − worldX).
     */
    private static void drawExactCells(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f,
                                       float x, float y, float z, float worldX, float worldZ, long[] cells,
                                       int fillCol, int fillA, int edgeCol, int edgeA) {
        if (cells == null || cells.length == 0) return;
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        float ox = x - worldX, oz = z - worldZ;
        if (fillA > 2) {
            int[] rects = mergedRectsOf(f);
            float fy = y + 0.10F;
            for (int i = 0; i + 3 < rects.length; i += 4) {
                solidRect(vs, m, fy, rects[i] + ox, rects[i + 1] + oz, rects[i + 2] + 1F + ox, rects[i + 3] + 1F + oz, fillCol, fillA);
            }
        }
        if (edgeA > 2) {
            int[] runs = mergedRunsOf(f);
            drawEdgeRuns(vs, m, ox, oz, y + 0.13F, runs, EXACT_EDGE_W, edgeCol, edgeA);
        }
    }

    /**
     * 범용 1:1 정확한 피격 칸 (Cataclysm 8종) — 예고(26) / 착탄 섬광(27).
     *  2027-01-02 3규칙: 예고는 전체 피격 칸이 한 번에 깔리는 ② 즉발형 —
     *  시간 진행도에 따라 주황(주의 경고) → 빨강(공격 직전). 예고 ≤300ms(즉시 공격)는 처음부터 빨강.
     *  착탄 섬광(impact)은 기존 보스 테마 색 그대로.
     */
    private static void drawExactTile(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                      float x, float y, float z, boolean impact) {
        int region = exactRegionOf(f);
        if (region < 0) return;
        long[] cells = exactCellsOf(f, region);
        if (cells == null || cells.length == 0) return;
        float tc = clamp01(t);
        int base = f.color, acc = f.color2;
        if (!impact) {
            float pulse = (tc > 0.78F) ? (0.80F + 0.20F * (float) Math.sin(tc * 56F)) : 1F;
            int wc = warnColor(f, tc);
            int fillCol = mixCol(wc, 0xFFFFFF, 0.05F + 0.08F * tc);
            int fillA = (int) ((0.30F + 0.34F * tc) * 255F * pulse);
            int edgeCol = mixCol(wc, 0xFFFFFF, 0.30F + 0.30F * tc);
            int edgeA = (int) ((0.78F + 0.22F * tc) * 255F * pulse);
            drawExactCells(bs, m, f, x, y, z, (float) f.x, (float) f.z, cells, fillCol, fillA, edgeCol, edgeA);
        } else {
            float fade = (float) Math.pow(1F - tc, 1.5F);
            int fillCol = mixCol(mixCol(base, acc, 0.45F), 0xFFFFFF, 0.45F + 0.30F * (1F - tc));
            int fillA = (int) (0.80F * 255F * fade);
            int edgeCol = mixCol(acc, 0xFFFFFF, 0.65F);
            int edgeA = (int) (245F * fade);
            drawExactCells(bs, m, f, x, y, z, (float) f.x, (float) f.z, cells, fillCol, fillA, edgeCol, edgeA);
        }
    }

    /** 강철 기사 장판 경고 램프 — 2027-01-02 3규칙: 주황(주의/경고) → 빨강(곧 공격) · 진행도 p. */
    private static int knightChargeRamp(float p) {
        return rampWarn(p);
    }

    /**
     * 강철 기사 1:1 피격 칸 장판 — 2026-12-31 같은 패턴 통짜 묶음 렌더 (variant 별 C안 팔레트 · 진행도 aux).
     *  · KN-1 강철 돌진 예고 1×12 → 통짜 회랑 1장 + 시작→끝 차징 스윕
     *  · KN-2 도약 예고 3×3 → 통짜 사각 1장 · KN-1/2 착탄 → 통짜 사각 섬광 1장
     *  · KN-3 회전 r5.2 → 부드러운 원형 단일 경계 1장 (서버 circlePlayers r5.2 와 1:1)
     *  · 그 외(정면 부채꼴 · 등 뒤 약점 · 발구르기 고리) → 피격 칸 합집합 통짜 채움 + 바운 경계선만 (내부 격자 0)
     *  · KN-4 횡베기 = 바닥 장판 0 (약점 V_WEAK 만) · 훅이 끊기면 TTL 따라 자연 페이드.
     */
    private static void drawKnightFx(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                     float x, float y, float z) {
        int region = exactRegionOf(f);
        if (region < 0) return;
        float keep = 1F - 0.65F * clamp01(t);
        float p = clamp01((float) f.aux);
        int v = f.kind;
        // ── KN-1 강철 돌진 예고 — 1×12 통짜 회랑 1장 + 시작→끝 차징 스윕 ──
        if (v == WroughtnautPatterns.V_RUSH_TELE) {
            drawKnightRushTele(bs, m, f, p, keep, x, y, z);
            return;
        }
        // ── KN-2 도약 내려찍기 예고 — 3×3 통짜 사각 1장 (중심→바깥 차징) ──
        if (v == WroughtnautPatterns.V_LEAP_TELE) {
            drawKnightRectTele(bs, m, x, y, z, (float) f.r, (float) f.r, p, keep);
            return;
        }
        // ── KN-1 착탄 1칸(1×1) · KN-2 착탄 3×3 — 통짜 사각 섬광 1장 ──
        if (v == WroughtnautPatterns.V_RUSH_IMPACT || v == WroughtnautPatterns.V_LEAP_IMPACT) {
            drawKnightRectImpact(bs, m, x, y, z, (float) f.r, (float) f.r, p, keep);
            return;
        }
        // ── KN-3 2연속 360° 회전(r5.2) · 원작 3연속 회전 베기(r5.2) — 부드러운 원형 단일 경계 1장 ──
        if (v == WroughtnautPatterns.V_CYCLONE_TELE || v == WroughtnautPatterns.V_SPIN_TELE) {
            drawKnightCircle(bs, m, x, y, z, (float) f.r, p, keep, false);
            return;
        }
        if (v == WroughtnautPatterns.V_CYCLONE_IMPACT || v == WroughtnautPatterns.V_SPIN_IMPACT) {
            drawKnightCircle(bs, m, x, y, z, (float) f.r, p, keep, true);
            return;
        }
        // ── 그 외(정면 부채꼴 · 등 뒤 약점 · 발구르기 고리) — 1:1 피격 칸 합집합 통짜 채움 + 바운 경계선만 ──
        long[] cells = exactCellsOf(f, region);
        if (cells == null || cells.length == 0) return;
        int fillCol, fillA, edgeCol, edgeA;
        if (v == WroughtnautPatterns.V_SLAM_TELE || v == WroughtnautPatterns.V_STOMP_TELE) {
            // ② 즉발형 — 전체 영역이 한 번에 깔리고 진행도 p 에 따라 주황 → 빨강
            float pulse = (p > 0.80F) ? (0.80F + 0.20F * (float) Math.sin(p * 40F)) : 1F;
            fillCol = knightChargeRamp(p);
            fillA = (int) ((0.24F + 0.36F * p) * 255F * pulse * keep);
            edgeCol = mixCol(fillCol, 0xFFFFFF, 0.30F + 0.40F * p);
            edgeA = (int) ((0.78F + 0.22F * p) * 255F * pulse * keep);
        } else if (v == WroughtnautPatterns.V_SLAM_IMPACT) {
            float fade = (float) Math.pow(1F - p, 1.4F) * keep;
            fillCol = mixCol(KC_GOLD_HI, 0xFFFFFF, 0.65F * (1F - p));
            fillA = (int) (0.86F * 255F * fade);
            edgeCol = 0xFFFFFF;
            edgeA = (int) (250F * fade);
        } else if (v == WroughtnautPatterns.V_WEAK) {
            float win = 1F;
            if (p < 0.06F) win = p / 0.06F;
            else if (p > 0.94F) win = Math.max(0F, (1F - p) / 0.06F);
            float pulse = 0.82F + 0.18F * (float) Math.sin(p * Math.PI * 2F * 8F);
            fillCol = mixCol(KC_WEAK_A, KC_WEAK_B, 0.38F);
            fillA = (int) ((0.26F + 0.10F * pulse) * 255F * win * keep);
            edgeCol = mixCol(KC_WEAK_B, KC_WEAK_HI, 0.50F);
            edgeA = (int) ((0.85F + 0.15F * pulse) * 255F * win * keep);
        } else if (v == WroughtnautPatterns.V_STOMP_RING) {
            float fade = (float) Math.pow(1F - p, 1.3F) * keep;
            fillCol = mixCol(KC_AMBER, KC_GOLD_HI, 0.55F * (1F - p));
            fillA = (int) (0.80F * 255F * fade);
            edgeCol = 0xFFF6DC;
            edgeA = (int) (248F * fade);
        } else {
            return;
        }
        drawExactCells(bs, m, f, x, y, z, (float) f.x, (float) f.z, cells, fillCol, fillA, edgeCol, edgeA);
    }

    // ── 2026-12-31 강철 기사 통짜 묶음 헬퍼 — 1×12 스윕 회랑 · 3×3 통짜 사각 · r5.2 부드러운 원형 ──────────
    /** KN-1 강철 돌진 예고 — 앙커(출발 칸 중심) + dirRad 방향 0.5..12.5 구간 · 폭 1블록 통짜 회랑 1장 + 차징 스윕. */
    private static void drawKnightRushTele(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f,
                                           float p, float keep, float x, float y, float z) {
        float dir = (float) f.dirRad;
        float ang = dir - (float) (Math.PI * 0.5);         // 로컬 lz 축 = 진행 방향
        float c = (float) Math.cos(ang), s = (float) Math.sin(ang);
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        float pulse = (p > 0.80F) ? (0.80F + 0.20F * (float) Math.sin(p * 40F)) : 1F;
        int fillCol = knightChargeRamp(p);
        int edgeCol = mixCol(fillCol, 0xFFFFFF, 0.30F + 0.40F * p);
        int edgeA = (int) ((0.78F + 0.22F * p) * 255F * pulse * keep);
        float colHw = 0.5F - 0.04F;     // 프레임 안쪽 채움 반폭
        float th = 0.09F;
        // 1) 어두운 대비 판 — 회랑 전체 12×1 (앙커 기준 lz 0.5..12.5 · 중심 6.5 · 반길이 6.0)
        rotRectSolid(vs, m, x, z, y + 0.10F, 0F, 6.5F, 0.5F, 6.0F, c, s, 0x120A06, (int) (150F * keep));
        // 2) 백금 외곽 프레임 (바운 경계 = 판정 회랑 1:1) — 양 옆 + 양 끝 4띄
        rotRectSolid(vs, m, x, z, y + 0.14F, -(0.5F - th * 0.5F), 6.5F, th * 0.5F, 6.0F, c, s, edgeCol, edgeA);
        rotRectSolid(vs, m, x, z, y + 0.14F, +(0.5F - th * 0.5F), 6.5F, th * 0.5F, 6.0F, c, s, edgeCol, edgeA);
        rotRectSolid(vs, m, x, z, y + 0.14F, 0F, 0.5F + th * 0.5F, 0.5F - th, th * 0.5F, c, s, edgeCol, edgeA);
        rotRectSolid(vs, m, x, z, y + 0.14F, 0F, 12.5F - th * 0.5F, 0.5F - th, th * 0.5F, c, s, edgeCol, edgeA);
        // 3) 차징 진행 스윕 — lz 0.5 → 12.5 로 찬다 (꼬리 어둡게 → 선단 백열)
        float e = 1F - (1F - p) * (1F - p);
        float lz1 = 0.5F + 12.0F * Math.max(0.02F, e);
        rotRectGrad(vs, m, x, z, y + 0.16F, 0.5F, lz1, colHw, c, s,
                knightChargeRamp(p * 0.55F), (int) ((0.30F + 0.22F * p) * 255F * pulse * keep),
                mixCol(fillCol, 0xFFFFFF, 0.35F), (int) ((0.62F + 0.30F * p) * 255F * pulse * keep));
        // 4) 진행 선단 밝은 바 + 출발 칸 표식 + 머리 화살표
        rotRectSolid(vs, m, x, z, y + 0.18F, 0F, lz1 - 0.06F, colHw * 0.92F, 0.07F, c, s,
                mixCol(fillCol, 0xFFFFFF, 0.65F), (int) (240F * pulse * keep));
        rotRectSolid(vs, m, x, z, y + 0.18F, 0F, 0.5F + 0.10F, 0.16F, 0.10F, c, s, mixCol(fillCol, 0xFFFFFF, 0.60F), (int) (225F * keep));
        rotRectSolid(vs, m, x, z, y + 0.17F, 0F, 12.5F - 0.26F, 0.26F, 0.05F, c, s, 0xFFFFFF, (int) (210F * pulse * keep));
    }

    /** KN-2 도약 예고 — 3×3 통짜 사각 1장 (어두운 판 → 백금 프레임 → 중심→바깥 차징 → 진행 선단 프레임). */
    private static void drawKnightRectTele(MultiBufferSource.BufferSource bs, Matrix4f m,
                                           float x, float y, float z, float hw, float hd, float p, float keep) {
        if (hw <= 0.05F || hd <= 0.05F) return;
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        float pulse = (p > 0.80F) ? (0.80F + 0.20F * (float) Math.sin(p * 40F)) : 1F;
        float bw = Math.max(0.08F, Math.min(0.24F, Math.min(hw, hd) * 0.10F));
        int fillCol = knightChargeRamp(p);
        int edgeCol = mixCol(fillCol, 0xFFFFFF, 0.30F + 0.40F * p);
        // 1) 어두운 대비 판 (정확히 판정 히트박스)
        solidRect(vs, m, y + 0.10F, x - hw, z - hd, x + hw, z + hd, 0x120A06, (int) (150F * keep));
        // 2) 전체 판정 테두리 프레임 (바운 경계 1:1 · 경고 램프색) + 모서리 핀
        rectFrameSolid(vs, m, x, y + 0.14F, z, hw, hd, bw, edgeCol, (int) ((0.78F + 0.22F * p) * 255F * pulse * keep));
        rectCornerPins(vs, m, x, y + 0.15F, z, hw, hd, bw * 1.5F, mixCol(fillCol, 0xFFFFFF, 0.65F), (int) (240F * pulse * keep));
        // 3) 중심→바깥 차징 게이지 (매끈한 그라데이션 — 격자 0)
        float e = 1F - (1F - p) * (1F - p);
        float fr = Math.max(0.08F, e);
        float fw = hw * 0.88F * fr, fd = hd * 0.88F * fr;
        float mr = (float) Math.sqrt(fw * fw + fd * fd);
        fillRadial(vs, m, y + 0.16F, x - fw, z - fd, x + fw, z + fd, x, z, mr,
                mixCol(fillCol, 0xFFFFFF, 0.28F), fillCol,
                (int) ((0.72F + 0.22F * p) * 255F * pulse * keep), (int) ((0.44F + 0.24F * p) * 255F * pulse * keep));
        // 4) 진행 선단 밝은 프레임 + 중심 표식
        rectFrameSolid(vs, m, x, y + 0.17F, z, fw, fd, Math.max(0.05F, bw * 0.45F), mixCol(fillCol, 0xFFFFFF, 0.55F), (int) (225F * pulse * keep));
        float cm = Math.max(0.12F, Math.min(hw, hd) * 0.12F);
        solidRect(vs, m, y + 0.18F, x - cm, z - cm, x + cm, z + cm, p > 0.86F ? 0xFFFFFF : mixCol(fillCol, 0xFFFFFF, 0.60F), (int) (235F * keep));
    }

    /** KN-1 착탄 1×1 · KN-2 착탄 3×3 — 판정 사각형 안에서만 번지는 통짜 사각 섬광 1장. */
    private static void drawKnightRectImpact(MultiBufferSource.BufferSource bs, Matrix4f m,
                                             float x, float y, float z, float hw, float hd, float p, float keep) {
        if (hw <= 0.05F || hd <= 0.05F) return;
        float fade = (float) Math.pow(1F - p, 1.4F) * keep;
        int a = (int) (250F * fade);
        if (a <= 3) return;
        VertexConsumer vs = bs.getBuffer(type(TEX_VB_SOLID));
        float eo = 1F - (1F - p) * (1F - p);
        float k = 0.45F + 0.55F * eo;
        float rw = hw * k, rd = hd * k;
        float mr = (float) Math.sqrt(rw * rw + rd * rd);
        int fillCol = mixCol(KC_GOLD_HI, 0xFFFFFF, 0.65F * (1F - p));
        fillRadial(vs, m, y + 0.12F, x - rw, z - rd, x + rw, z + rd, x, z, mr,
                mixCol(fillCol, 0xFFFFFF, 0.35F), fillCol, (int) (a * 0.92F), (int) (a * 0.62F));
        rectFrameSolid(vs, m, x, y + 0.16F, z, rw, rd, Math.max(0.07F, Math.min(rw, rd) * 0.09F), 0xFFFFFF, a);
        float core = Math.max(0.14F, Math.min(rw, rd) * 0.28F);
        solidRect(vs, m, y + 0.17F, x - core, z - core, x + core, z + core, 0xFFFFFF, a);
    }

    /** 강철 기사 원형(반지름 5.2) — 2π/32~64 구간이면 호 오차 < 0.02블록 (통짜 원형 1장 쿼드 수 절감). */
    private static int knightCircleSegs(float R) {
        return Math.max(32, Math.min(64, (int) (R * 10F)));
    }

    /** KN-3 2연속 회전(r5.2) — 정확히 r=R 원형 단일 경계 1장 (서버 circlePlayers r5.2 와 1:1 · 내부 격자 0). */
    private static void drawKnightCircle(MultiBufferSource.BufferSource bs, Matrix4f m,
                                         float x, float y, float z, float R, float p, float keep, boolean impact) {
        if (R <= 0.05F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_CIRCLE));
        VertexConsumer vr = bs.getBuffer(type(TEX_RING));
        if (!impact) {
            float pulse = (p > 0.80F) ? (0.80F + 0.20F * (float) Math.sin(p * 40F)) : 1F;
            int fillCol = knightChargeRamp(p);
            int edgeCol = mixCol(fillCol, 0xFFFFFF, 0.30F + 0.40F * p);
            float rim = Math.max(0.10F, Math.min(0.30F, R * 0.045F));
            // 1) 어두운 대비 원판
            discRot(vc, m, x, y + 0.10F, z, R, 0F, 0x120A06, (int) (150F * keep));
            // 2) 정확히 r=R 인 바운 테두리
            ringBand(vr, m, x, y + 0.13F, z, Math.max(0.02F, R - rim), R, knightCircleSegs(R), edgeCol, (int) ((0.80F + 0.20F * p) * 255F * pulse * keep), 0F);
            // 3) 중심→바깥 차징 게이지 (매끈한 원판 그라데이션)
            float e = 1F - (1F - p) * (1F - p);
            float fr = R * Math.max(0.06F, e);
            discRot(vc, m, x, y + 0.16F, z, fr, 0F, fillCol, (int) ((0.42F + 0.30F * p) * 255F * pulse * keep));
            discRot(vc, m, x, y + 0.17F, z, fr * 0.94F, 0F, mixCol(fillCol, 0xFFFFFF, 0.22F), (int) ((0.30F + 0.26F * p) * 255F * pulse * keep));
            // 4) 진행 선단 밝은 링
            ringBand(vr, m, x, y + 0.18F, z, Math.max(0.0F, fr - Math.max(0.10F, R * 0.055F)), fr, knightCircleSegs(fr), mixCol(fillCol, 0xFFFFFF, 0.60F), (int) (225F * pulse * keep), 0F);
            // 5) 중심 표식
            discRot(vc, m, x, y + 0.19F, z, Math.max(0.18F, R * 0.09F), 0F, p > 0.86F ? 0xFFFFFF : mixCol(fillCol, 0xFFFFFF, 0.60F), (int) (235F * keep));
        } else {
            float fade = (float) Math.pow(1F - p, 1.4F) * keep;
            int a = (int) (250F * fade);
            if (a <= 3) return;
            float eo = 1F - (1F - p) * (1F - p);
            float rr = R * (0.55F + 0.45F * eo);          // r5.2 밖으로 넘치지 않는다
            int fillCol = mixCol(KC_GOLD_HI, 0xFFFFFF, 0.65F * (1F - p));
            discRot(vc, m, x, y + 0.12F, z, rr, 0F, fillCol, (int) (a * 0.72F));
            ringBand(vr, m, x, y + 0.15F, z, Math.max(0F, rr - 0.20F), rr, knightCircleSegs(rr), 0xFFFFFF, a, 0F);
            discRot(vc, m, x, y + 0.17F, z, Math.max(0.22F, rr * 0.28F), 0F, 0xFFFFFF, a);
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-31 강철 기사 전용 모션 — 무기 궤적 리본 (WroughtnautTrail 표본 → 카메라 정면 빌보드 리본)
    //    · KN-1 돌진 베기 · KN-2 도약/수직 낙하 · KN-3 회전 2겹(백금→금 / 금→앰버) · KN-4 횡베기 2장.
    //    · 바닥 장판 0 인 횡베기(KN-4)의 유일한 시각 표현 — 판정은 서버 부채꼴 계산.
    // ════════════════════════════════════════════════════════════════
    private static final int KN_TRAIL_PT = 0xFFF3D0;
    private static final int KN_TRAIL_GOLD = 0xFFE07A;
    private static final int KN_TRAIL_AMBER = 0xFFB14A;

    private static int trailColor(int styleBit, float age) {
        float u = clamp01(age);
        if (styleBit == 1) return mixCol(KN_TRAIL_GOLD, KN_TRAIL_AMBER, u);
        return mixCol(KN_TRAIL_PT, KN_TRAIL_GOLD, u);
    }

    private static void trailQuad(VertexConsumer vc, Matrix4f m,
                                  float ax, float ay, float az, float bx, float by, float bz,
                                  float sx, float sy, float sz, float wa, float wb,
                                  int ca, int aa, int cb, int ab) {
        // a 끝 +s, a 끝 −s, b 끝 −s, b 끝 +s (양면 — 컬링 무관하게 보이도록 역순도 그린다)
        float p1x = ax + sx * wa, p1y = ay + sy * wa, p1z = az + sz * wa;
        float p2x = ax - sx * wa, p2y = ay - sy * wa, p2z = az - sz * wa;
        float p3x = bx - sx * wb, p3y = by - sy * wb, p3z = bz - sz * wb;
        float p4x = bx + sx * wb, p4y = by + sy * wb, p4z = bz + sz * wb;
        v(vc, m, p1x, p1y, p1z, 0F, 0F, ca, aa);
        v(vc, m, p2x, p2y, p2z, 1F, 0F, ca, aa);
        v(vc, m, p3x, p3y, p3z, 1F, 1F, cb, ab);
        v(vc, m, p1x, p1y, p1z, 0F, 0F, ca, aa);
        v(vc, m, p3x, p3y, p3z, 1F, 1F, cb, ab);
        v(vc, m, p4x, p4y, p4z, 0F, 1F, cb, ab);
        v(vc, m, p1x, p1y, p1z, 0F, 0F, ca, aa);
        v(vc, m, p3x, p3y, p3z, 1F, 1F, cb, ab);
        v(vc, m, p2x, p2y, p2z, 1F, 0F, ca, aa);
        v(vc, m, p1x, p1y, p1z, 0F, 0F, ca, aa);
        v(vc, m, p4x, p4y, p4z, 0F, 1F, cb, ab);
        v(vc, m, p3x, p3y, p3z, 1F, 1F, cb, ab);
    }

    private static void drawWroughtnautTrails(MultiBufferSource.BufferSource bs, Matrix4f m,
                                              float camX, float camY, float camZ, long now) {
        try {
            List<WroughtnautTrail.Trail> trails = WroughtnautTrail.snapshot(now);
            if (trails.isEmpty()) return;
            VertexConsumer vc = bs.getBuffer(type(TEX_VB_SOLID));
            for (int ti = 0; ti < trails.size(); ti++) {
                WroughtnautTrail.Trail tr = trails.get(ti);
                List<WroughtnautTrail.Sample> s = tr.samples;
                int n = s.size();
                for (int i = 0; i < n - 1; i++) {
                    WroughtnautTrail.Sample a = s.get(i), b = s.get(i + 1);
                    float ageA = (now - a.tNs) / (float) WroughtnautTrail.TTL_NS;
                    float ageB = (now - b.tNs) / (float) WroughtnautTrail.TTL_NS;
                    if (ageA >= 1F || ageB >= 1F) continue;
                    float ax = (float) (a.x - camX), ay = (float) (a.y - camY), az = (float) (a.z - camZ);
                    float bx = (float) (b.x - camX), by = (float) (b.y - camY), bz = (float) (b.z - camZ);
                    float dx = bx - ax, dy = by - ay, dz = bz - az;
                    float len = (float) Math.sqrt(dx * dx + dy * dy + dz * dz);
                    if (len < 1e-4F) continue;
                    float mx = (ax + bx) * 0.5F, my = (ay + by) * 0.5F, mz = (az + bz) * 0.5F;
                    float vl = (float) Math.sqrt(mx * mx + my * my + mz * mz);
                    if (vl < 1e-3F) continue;
                    float vx = -mx / vl, vy = -my / vl, vz = -mz / vl;
                    float sx = (dy * vz - dz * vy) / len, sy = (dz * vx - dx * vz) / len, sz = (dx * vy - dy * vx) / len;
                    float sl = (float) Math.sqrt(sx * sx + sy * sy + sz * sz);
                    if (sl < 1e-4F) continue;
                    sx /= sl; sy /= sl; sz /= sl;
                    float wa = 0.17F * (1.25F - 0.65F * ageA), wb = 0.17F * (1.25F - 0.65F * ageB);
                    int ca = trailColor(tr.styleBit, ageA), cb = trailColor(tr.styleBit, ageB);
                    int aa = (int) (255F * Math.pow(1F - ageA, 0.8F) * 0.86F);
                    int ab = (int) (255F * Math.pow(1F - ageB, 0.8F) * 0.86F);
                    trailQuad(vc, m, ax, ay, az, bx, by, bz, sx, sy, sz, wa, wb, ca, aa, cb, ab);
                    // 백열 코어 (반폭 0.35배 · 흰색)
                    int ca2 = mixCol(ca, 0xFFFFFF, 0.55F), cb2 = mixCol(cb, 0xFFFFFF, 0.55F);
                    trailQuad(vc, m, ax, ay, az, bx, by, bz, sx, sy, sz, wa * 0.36F, wb * 0.36F, ca2, aa, cb2, ab);
                }
            }
        } catch (Throwable ignored) {}
    }

    /**
     * BL-B 크리스탈 블레이드 — 꽃잎 칼날 투사체(PetalBladeProjectile) 렌더 교체용 (PetalBladeRenderer.render HEAD).
     *  poseStack.last().pose() 는 카메라 기준 투사체 위치로 이미 이동된 행렬(로컬 원점 = 투사체 중심).
     *  비행 방향을 카메라 평면에 투영한 각도로 칼날을 세우고 광휘(보라) → 크리스탈 검신 → 백열 코어 → 잔상 꼬리.
     *  반환 true = 그렸음(원본 렌더 취소) · false = 그리지 못함(원본 유지).
     */
    public static boolean drawPetalBlade(PoseStack poseStack, MultiBufferSource buffer, Entity entity, float partialTick) {
        try {
            if (poseStack == null || buffer == null || entity == null) return false;
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.gameRenderer == null) return false;
            Vec3 v = entity.getDeltaMovement();
            float dx = 0F, dy = 0F, dz = 1F;
            double len = v == null ? 0.0 : v.length();
            if (len > 0.02) { dx = (float) (v.x / len); dy = (float) (v.y / len); dz = (float) (v.z / len); }
            Quaternionf camQ = mc.gameRenderer.getMainCamera().rotation();
            Vector3f cr = new Vector3f(1.0F, 0.0F, 0.0F).rotate(camQ);
            Vector3f cu = new Vector3f(0.0F, 1.0F, 0.0F).rotate(camQ);
            // 비행 방향을 카메라 평면에 투영 — camQuad 의 up 축(-sin rot, cos rot) = (a, b)
            float a = dx * cr.x + dy * cr.y + dz * cr.z;
            float b = dx * cu.x + dy * cu.y + dz * cu.z;
            float al = (float) Math.sqrt(a * a + b * b);
            float rot;
            if (al > 0.05F) { a /= al; b /= al; rot = (float) Math.atan2(-a, b); } else { rot = 0F; }
            Matrix4f m = poseStack.last().pose();
            VertexConsumer vcr = buffer.getBuffer(type(TEX_LV5_CRYSTAL));
            float flick = 0.88F + 0.12F * (float) Math.sin((entity.tickCount + partialTick) * 0.9F);
            // 1) 잔상 꼬리 — 진행 반대 방향으로 늘어지는 보라·크리스탈 광휘
            float tx = -dx * 0.95F, ty = -dy * 0.95F, tz = -dz * 0.95F;
            camQuad(vcr, m, tx, ty, tz, cr, cu, 0.20F, 1.15F, rot, BLB_HALO, (int) (95F * flick));
            camQuad(vcr, m, tx * 0.60F, ty * 0.60F, tz * 0.60F, cr, cu, 0.12F, 0.95F, rot, BLB_VIOLET, (int) (130F * flick));
            camQuad(vcr, m, tx * 0.32F, ty * 0.32F, tz * 0.32F, cr, cu, 0.07F, 0.80F, rot, BLB_CRYSTAL, (int) (150F * flick));
            // 2) 크리스탈 검신 — 광휘(보라) → 크리스탈 → 백열 코어
            camQuad(vcr, m, 0F, 0F, 0F, cr, cu, 0.40F, 0.84F, rot, BLB_HALO, (int) (95F * flick));
            camQuad(vcr, m, 0F, 0F, 0F, cr, cu, 0.24F, 0.68F, rot, BLB_CRYSTAL, (int) (240F * flick));
            camQuad(vcr, m, 0F, 0F, 0F, cr, cu, 0.11F, 0.56F, rot, 0xFFFFFF, 245);
            return true;
        } catch (Throwable ignored) {
            return false;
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

    // ════════════════════════════════════════════════════════════════
    //  RRPG 4직업 Lv.5 스킬 전용 3D 이펙트 (2026-12-25 · FX_LV5 · RpgSkillLv5Fx_Client_v1.js)
    //   · 기존 가산(emissive translucent) 파이프라인 재사용: 참격 리본 · 빌보드 · 지면 판 · 충격파 링
    //   · 신규 헬퍼 3종: lv5Pillar(수직 빛기둥) · lv5Spiral(나선 리본) · lv5Ring(360° 회전 참격 링)
    //   · 모든 렌더러는 버텍스 수 고정(최대 ~120quad) · t 로만 구동되어 durNanos 에서 자동 종료된다.
    // ════════════════════════════════════════════════════════════════
    private static final float LV5_PI2 = (float) (Math.PI * 2.0);

    private static float h01(int i) {
        float x = (float) Math.sin(i * 12.9898F + 78.233F) * 43758.5453F;
        return x - (float) Math.floor(x);
    }

    private static float easeOutC(float t) {
        float u = 1F - clamp01(t);
        return 1F - u * u * u;
    }

    private static float easeInC(float t) {
        float c = clamp01(t);
        return c * c * c;
    }

    private static float fadeP(float t, float p) {
        return (float) Math.pow(Math.max(0F, 1F - clamp01(t)), p);
    }

    /** 수직 빛기둥 — 카메라를 향하는 수직 쿼드. y0(아래) 밝음 → y1(위) 소멸. */
    private static void lv5Pillar(VertexConsumer vc, Matrix4f m, float cx, float y0, float y1, float cz,
                                  Vector3f cr, float halfW, int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        if (y1 <= y0 + 0.01F || halfW <= 0.001F || a <= 2) return;
        float rx = cr.x, rz = cr.z;
        float l = (float) Math.sqrt(rx * rx + rz * rz);
        if (l < 0.001F) { rx = 1F; rz = 0F; } else { rx /= l; rz /= l; }
        v(vc, m, cx - rx * halfW, y0, cz - rz * halfW, 0F, 1F, color, a);
        v(vc, m, cx + rx * halfW, y0, cz + rz * halfW, 1F, 1F, color, a);
        v(vc, m, cx + rx * halfW, y1, cz + rz * halfW, 1F, 0F, color, a);
        v(vc, m, cx - rx * halfW, y1, cz - rz * halfW, 0F, 0F, color, a);
    }

    /**
     * 나선 리본 — 축(ax,ay,az 단위벡터) 주위를 돌며 뻗는 TEX_LV5_RIBBON 띠.
     *  · origin = 축 시작점 · length = 축 방향 길이 · r0→r1 = 반지름 · turns = 바퀴 수 · rot0 = 시작 각
     *  · prog(0..1) 까지만 뻗고, headFade 만큼 끝쪽 알파를 줄인다.
     */
    private static void lv5Spiral(VertexConsumer vc, Matrix4f m, float ox, float oy, float oz,
                                  float ax, float ay, float az, float length,
                                  float r0, float r1, float turns, float rot0, float halfW,
                                  float prog, int color, float alphaMul, float headFade) {
        if (prog <= 0.01F || alphaMul <= 0.004F || length <= 0.05F) return;
        int a = Math.max(0, Math.min(255, (int) (alphaMul * 255F)));
        if (a <= 2) return;
        float hx = Math.abs(ay) > 0.9F ? 1F : 0F;
        float hy = Math.abs(ay) > 0.9F ? 0F : 1F;
        float hz = 0F;
        // p = normalize(axis × h)
        float px = ay * hz - az * hy, py = az * hx - ax * hz, pz = ax * hy - ay * hx;
        float pl = (float) Math.sqrt(px * px + py * py + pz * pz);
        if (pl < 1e-4F) return;
        px /= pl; py /= pl; pz /= pl;
        // q = axis × p
        float qx = ay * pz - az * py, qy = az * px - ax * pz, qz = ax * py - ay * px;
        int n = 28;
        for (int i = 0; i < n; i++) {
            float s0 = (i / (float) n) * prog, s1 = ((i + 1) / (float) n) * prog;
            float an0 = rot0 + s0 * turns * LV5_PI2, an1 = rot0 + s1 * turns * LV5_PI2;
            float c0 = (float) Math.cos(an0), sn0 = (float) Math.sin(an0);
            float c1 = (float) Math.cos(an1), sn1 = (float) Math.sin(an1);
            float rr0 = r0 + (r1 - r0) * s0, rr1 = r0 + (r1 - r0) * s1;
            float dsx0 = px * c0 + qx * sn0, dsy0 = py * c0 + qy * sn0, dsz0 = pz * c0 + qz * sn0;
            float dsx1 = px * c1 + qx * sn1, dsy1 = py * c1 + qy * sn1, dsz1 = pz * c1 + qz * sn1;
            float cx0 = ox + ax * s0 * length + dsx0 * rr0, cy0 = oy + ay * s0 * length + dsy0 * rr0, cz0 = oz + az * s0 * length + dsz0 * rr0;
            float cx1 = ox + ax * s1 * length + dsx1 * rr1, cy1 = oy + ay * s1 * length + dsy1 * rr1, cz1 = oz + az * s1 * length + dsz1 * rr1;
            float w0 = halfW * (0.30F + 0.70F * (float) Math.sin(Math.PI * Math.min(1F, s0 * 1.12F)));
            float w1 = halfW * (0.30F + 0.70F * (float) Math.sin(Math.PI * Math.min(1F, s1 * 1.12F)));
            int a0 = (int) (a * (1F - headFade * s0));
            int a1 = (int) (a * (1F - headFade * s1));
            v(vc, m, cx0 - dsx0 * w0, cy0 - dsy0 * w0, cz0 - dsz0 * w0, s0, 0.5F, color, a0);
            v(vc, m, cx1 - dsx1 * w1, cy1 - dsy1 * w1, cz1 - dsz1 * w1, s1, 0.5F, color, a1);
            v(vc, m, cx1 + dsx1 * w1, cy1 + dsy1 * w1, cz1 + dsz1 * w1, s1, 0.0F, color, a1);
            v(vc, m, cx0 + dsx0 * w0, cy0 + dsy0 * w0, cz0 + dsz0 * w0, s0, 0.0F, color, a0);
        }
    }

    /** 360° 회전 참격 링 — TEX_LV5_RING(이음새 없는 둘레 U)을 회전시켜 그린다. tiltRad 만큼 한쪽이 들린다. */
    private static void lv5Ring(VertexConsumer vc, Matrix4f m, float cx, float cy, float cz,
                                float R, float kIn, float rot, int color, float alphaMul, float tiltRad) {
        int a = Math.max(0, Math.min(255, (int) (alphaMul * 255F)));
        if (R <= 0.02F || a <= 2) return;
        int n = 64;
        float rOut = R, rIn = R * Math.max(0.05F, Math.min(0.95F, kIn));
        float tS = (float) Math.sin(tiltRad);
        float rot01 = rot / LV5_PI2;
        for (int i = 0; i < n; i++) {
            float t0 = LV5_PI2 * i / n, t1 = LV5_PI2 * (i + 1) / n;
            float c0 = (float) Math.cos(t0), s0 = (float) Math.sin(t0);
            float c1 = (float) Math.cos(t1), s1 = (float) Math.sin(t1);
            float u0 = frac(i / (float) n + rot01), u1 = frac((i + 1) / (float) n + rot01);
            float yo0 = s0 * rOut * tS, yo1 = s1 * rOut * tS;
            float yi0 = s0 * rIn * tS, yi1 = s1 * rIn * tS;
            v(vc, m, cx + c0 * rOut, cy + yo0, cz + s0 * rOut, u0, 0.03F, color, a);
            v(vc, m, cx + c1 * rOut, cy + yo1, cz + s1 * rOut, u1, 0.03F, color, a);
            v(vc, m, cx + c1 * rIn, cy + yi1, cz + s1 * rIn, u1, 0.97F, color, a);
            v(vc, m, cx + c0 * rIn, cy + yi0, cz + s0 * rIn, u0, 0.97F, color, a);
        }
    }

    /** FX_LV5 라우터 — kind(0..15) 별 스킬 렌더러. yaw 기저(fwd/right)를 먼저 계산한다. */
    private static void drawLv5(MultiBufferSource.BufferSource bs, Matrix4f m, RaksFx.Fx f, float t,
                                float x, float y, float z, Vector3f cr, Vector3f cu) {
        float yaw = (float) f.dirRad;
        float R = (float) f.r;
        int c1 = f.color, c2 = f.color2;
        float aux = (float) f.aux;
        float fwx = -(float) Math.sin(yaw), fwz = (float) Math.cos(yaw);
        float rgx = -(float) Math.cos(yaw), rgz = -(float) Math.sin(yaw);
        switch (f.kind) {
            case RaksFx.LV5_W_SWEEP:    drawLv5WSweep(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_W_QUAKE:    drawLv5WQuake(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_W_GUARD:    drawLv5WGuard(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_W_ROAR:     drawLv5WRoar(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_POISON:   drawLv5RPoison(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_SHADOW:   drawLv5RShadow(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, aux, cr, cu); break;
            case RaksFx.LV5_R_DANCE:    drawLv5RDance(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_FOCUS:    drawLv5RFocus(bs, m, t, x, y, z, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_A_VOLLEY:   drawLv5AVolley(bs, m, t, x, y, z, yaw, aux, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_A_PIERCE:   drawLv5APierce(bs, m, t, x, y, z, yaw, aux, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_A_RAIN:     drawLv5ARain(bs, m, t, x, y, z, R, c1, c2, aux, cr, cu); break;
            case RaksFx.LV5_A_TRAP:     drawLv5ATrap(bs, m, t, x, y, z, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_M_FIRE:     drawLv5MFire(bs, m, t, x, y, z, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_M_ICE:      drawLv5MIce(bs, m, t, x, y, z, fwx, fwz, yaw, R, c1, c2, aux, cr, cu); break;
            case RaksFx.LV5_M_TALISMAN: drawLv5MTalisman(bs, m, t, x, y, z, yaw, R, c1, c2, aux, cr, cu); break;
            case RaksFx.LV5_M_WARD:     drawLv5MWard(bs, m, t, x, y, z, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_THRUST:   drawLv5RThrust(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_DASH:     drawLv5RDash(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, cr, cu); break;
            case RaksFx.LV5_R_AMBUSH:   drawLv5RAmbush(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, aux, cr, cu); break;
            case RaksFx.LV5_R_VEIL:     drawLv5RVeil(bs, m, t, x, y, z, fwx, fwz, rgx, rgz, R, c1, c2, aux, cr, cu); break;
            default: break;
        }
    }

    // ── 0) 전사 · 넓게 베기 — 청록/황금/진홍 360° 다층 회전 대참격 호 + 전방 부채꼴 + 나선 검기 ──
    private static void drawLv5WSweep(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                      float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                      float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.15F);
        if (fade <= 0.012F) return;
        float prog = 1F - (float) Math.pow(1F - t, 2.6F);
        float cy = y + 1.02F;
        float spin = 2.6F * t;
        VertexConsumer vr = bs.getBuffer(type(TEX_LV5_RING));
        // 360° 다층 회전 호 — 바깥 청록(역회전) · 금빛 본체 · 진홍 안쪽 · 백색 코어
        lv5Ring(vr, m, x, cy + 0.06F, z, R * 1.26F, 0.62F, -spin * 0.55F, c2, 0.70F * fade, 0.10F);
        lv5Ring(vr, m, x, cy + 0.12F, z, R * 1.15F, 0.46F, spin, c1, 1.00F * fade, 0.13F);
        lv5Ring(vr, m, x, cy - 0.04F, z, R * 1.03F, 0.40F, spin * 1.25F + 0.6F, 0xE03A32, 0.85F * fade, 0.06F);
        lv5Ring(vr, m, x, cy + 0.02F, z, R * 1.12F, 0.68F, spin * 1.05F, 0xFFF6E0, 0.95F * fade * prog, 0.11F);
        lv5Ring(vr, m, x, cy + 0.22F, z, R * 1.32F, 0.78F, -spin * 0.35F, c1, 0.42F * fade, 0.05F);
        // 전방 부채꼴 대참격 호 (기존 slashRibbon — 사선으로 기울인 큰 호)
        float tilt = 0.16F;
        float ct = (float) Math.cos(tilt), st = (float) Math.sin(tilt);
        float ax = fwx * ct, ay = st, az = fwz * ct;
        float aLen = (float) Math.sqrt(ax * ax + ay * ay + az * az);
        ax /= aLen; ay /= aLen; az /= aLen;
        float sweepHalf = 1.12F;
        float rad = R * 1.05F;
        VertexConsumer vs = bs.getBuffer(type(TEX_SLASH));
        slashRibbon(vs, m, x, y + 1.10F, z, 0F, 1F, 0F, ax, ay, az, rgx, 0F, rgz, rad * 1.03F, 0.36F, sweepHalf, 1F, prog * 0.96F, 0.9F, 0.04F, 0F, 0x3A1506, fade, 0.58F);
        slashRibbon(vs, m, x, y + 1.10F, z, 0F, 1F, 0F, ax, ay, az, rgx, 0F, rgz, rad, 0.42F, sweepHalf, 1F, prog, 1.0F, 0.04F, 0F, c1, fade, 0.70F);
        slashRibbon(vs, m, x, y + 1.10F, z, 0F, 1F, 0F, ax, ay, az, rgx, 0F, rgz, rad * 0.98F, 0.56F, sweepHalf, 1F, prog * 0.98F, 0.8F, 0.04F, 0F, 0xE03A32, fade, 0.62F);
        slashRibbon(vs, m, x, y + 1.10F, z, 0F, 1F, 0F, ax, ay, az, rgx, 0F, rgz, rad * 1.05F, 0.66F, sweepHalf, 1F, prog, 1.0F, 0.04F, 0F, 0xFFFBE8, fade, 0.78F);
        // 상승 나선 검기 2줄
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        lv5Spiral(vrb, m, x, y + 0.22F, z, 0F, 1F, 0F, 3.1F, R * 0.98F, R * 0.42F, 1.15F, spin * 1.6F, 0.28F, prog, c2, 0.88F * fade, 0.45F);
        lv5Spiral(vrb, m, x, y + 0.42F, z, 0F, 1F, 0F, 2.5F, R * 0.82F, R * 0.34F, 1.0F, -spin * 1.9F + 1.7F, 0.22F, prog, c1, 0.78F * fade, 0.45F);
        // 지면 충격 링
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float gr = R * (0.55F + 0.78F * easeOutC(t));
        discRot(vsh, m, x, y + 0.08F, z, gr, spin * 0.4F, c2, (int) (fade * 170F));
        discRot(vsh, m, x, y + 0.10F, z, gr * 0.66F, -spin * 0.6F, c1, (int) (fade * 130F));
        // 금빛 파편 스파크 10개
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 10; k++) {
            float h = h01(k + 3);
            float ang = (h - 0.5F) * 2.5F;
            float ca = (float) Math.cos(ang), sa = (float) Math.sin(ang);
            float dxk = fwx * ca + rgx * sa, dzk = fwz * ca + rgz * sa;
            float rr = R * (0.55F + 0.8F * h01(k + 11)) * (0.35F + 0.80F * prog);
            float sz = R * (0.055F + 0.085F * h) * (1F - 0.3F * t);
            camQuad(vsp, m, x + dxk * rr, y + 1.0F + 0.5F * (h - 0.4F) * t, z + dzk * rr, cr, cu, sz, sz, k * 0.7F + t * 4F, k % 3 == 0 ? 0xFFF6E0 : (k % 3 == 1 ? c1 : c2), (int) (fade * 235F));
        }
    }

    // ── 1) 전사 · 대지 가르기 — 하늘 낙하 거대 검광 기둥 + 대지 분쇄 충격파 링 · 균열 ──
    private static void drawLv5WQuake(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                      float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                      float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float drop = clamp01(t / 0.24F);
        if (drop < 1F) {
            float tipY = y + 15.0F * (1F - drop) * (1F - drop);
            VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
            lv5Pillar(vp, m, x, tipY, y + 22F, z, cr, R * 0.98F, c1, 235);
            lv5Pillar(vp, m, x, tipY, y + 22F, z, cr, R * 0.42F, 0xFFFBE8, 255);
            VertexConsumer vf0 = bs.getBuffer(type(TEX_FLASH));
            camQuad(vf0, m, x, tipY, z, cr, cu, R * 0.95F, R * 0.95F, t * 6F, 0xFFFBE8, 250);
        }
        float t2 = clamp01((t - 0.20F) / 0.80F);
        if (t <= 0.20F) return;
        float fade2 = fadeP(t2, 1.0F);
        if (fade2 <= 0.012F) return;
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        float fl = R * (1.0F + 2.0F * easeOutC(t2));
        camQuad(vf, m, x, y + 0.9F, z, cr, cu, fl, fl, t2 * 2F, 0xFFFBE8, (int) (fadeP(t2, 1.8F) * 245F));
        // 충격파 링 3중
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float e1 = easeOutC(t2);
        discRot(vsh, m, x, y + 0.10F, z, R * (0.50F + 1.85F * e1), t2 * 1.4F, c1, (int) (fadeP(t2, 1.3F) * 240F));
        float t2b = clamp01((t2 - 0.10F) / 0.90F);
        discRot(vsh, m, x, y + 0.12F, z, R * (0.42F + 1.45F * easeOutC(t2b)), -t2b * 1.2F, c2, (int) (fadeP(t2b, 1.4F) * 225F));
        float t2c = clamp01((t2 - 0.24F) / 0.76F);
        discRot(vsh, m, x, y + 0.14F, z, R * (0.34F + 1.05F * easeOutC(t2c)), t2c * 1.8F, 0xFFFBE8, (int) (fadeP(t2c, 1.5F) * 180F));
        // 방사형 대지 균열 9갈래
        VertexConsumer vfis = bs.getBuffer(type(TEX_LV5_FISSURE));
        for (int k = 0; k < 9; k++) {
            float ang = k * LV5_PI2 / 9F + (h01(k + 2) - 0.5F) * 0.45F;
            float dxk = (float) Math.cos(ang), dzk = (float) Math.sin(ang);
            float ln = R * (1.55F + 0.55F * h01(k + 12)) * easeOutC(t2);
            if (ln < 0.15F) continue;
            planeQuad(vfis, m, x + dxk * ln * 0.5F, y + 0.07F + 0.004F * k, z + dzk * ln * 0.5F,
                    dxk, 0F, dzk, -dzk, 0F, dxk, ln * 0.5F, R * 0.26F, 0F,
                    k % 2 == 0 ? c1 : 0xFFA43A, (int) (fadeP(t2, 0.75F) * 240F), 0F, 0F, 1F, 1F);
        }
        // 솟아오르는 대지 기둥 6개
        VertexConsumer vp2 = bs.getBuffer(type(TEX_LV5_PILLAR));
        for (int k = 0; k < 6; k++) {
            float ang = h01(k + 41) * LV5_PI2;
            float rad = R * (0.25F + 0.75F * h01(k + 51));
            float px = x + (float) Math.cos(ang) * rad, pz = z + (float) Math.sin(ang) * rad;
            float hh = R * (0.55F + 0.75F * h01(k + 61)) * easeOutC(t2);
            lv5Pillar(vp2, m, px, y + 0.08F, y + 0.10F + hh, pz, cr, 0.14F + 0.18F * h01(k + 71), k % 2 == 0 ? c1 : 0xFFA43A, (int) (fadeP(t2, 1.25F) * 210F));
        }
        // 잔불 스파크 8개
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 8; k++) {
            float ang = h01(k + 81) * LV5_PI2;
            float rad = R * (0.5F + 1.1F * h01(k + 91)) * easeOutC(t2);
            float sz = R * (0.08F + 0.09F * h01(k + 101)) * (1F - 0.4F * t2);
            camQuad(vsp, m, x + (float) Math.cos(ang) * rad, y + 0.35F + 1.4F * t2 * h01(k + 111), z + (float) Math.sin(ang) * rad, cr, cu, sz, sz, k + t2 * 5F, k % 2 == 0 ? c1 : 0xFFFBE8, (int) (fadeP(t2, 1.4F) * 235F));
        }
    }

    // ── 2) 전사 · 방패 태세 — 황금/청록 육각 결계 돔 + 회전 마법진 ──
    private static void drawLv5WGuard(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                      float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                      float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float env = sstep(0.02F, 0.12F, t) * (1F - sstep(0.80F, 1.0F, t));
        if (env <= 0.012F) return;
        float rot = t * 2.2F;
        float pulse = 0.82F + 0.18F * (float) Math.sin(t * 20F);
        VertexConsumer vr = bs.getBuffer(type(TEX_LV5_RUNE));
        discRot(vr, m, x, y + 0.07F, z, R * 0.95F, rot, c1, (int) (env * 225F));
        discRot(vr, m, x, y + 0.09F, z, R * 0.55F, -rot * 1.5F, c2, (int) (env * 170F));
        // 돔 위도 링 4겹
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float[] ele = { 22F, 42F, 62F, 78F };
        for (int i = 0; i < ele.length; i++) {
            float er = (float) Math.toRadians(ele[i]);
            float rr = R * (float) Math.cos(er);
            float yy = y + R * (float) Math.sin(er) * 0.92F;
            discRot(vsh, m, x, yy, z, rr, rot * (i % 2 == 0 ? 0.5F : -0.5F), i % 2 == 0 ? c1 : c2, (int) (env * pulse * (155 - i * 18)));
        }
        // 돔 경선 8줄
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        for (int a = 0; a < 8; a++) {
            float az = a * LV5_PI2 / 8F + rot * 0.35F;
            float ux = (float) Math.cos(az), uz = (float) Math.sin(az);
            int seg = 6;
            for (int si = 0; si < seg; si++) {
                float th0 = (si / (float) seg) * 1.5708F, th1 = ((si + 1) / (float) seg) * 1.5708F;
                float tm = (th0 + th1) * 0.5F;
                float px = x + ux * R * (float) Math.sin(tm);
                float py = y + R * (float) Math.cos(tm) * 0.92F;
                float pz = z + uz * R * (float) Math.sin(tm);
                float tx = ux * (float) Math.cos(tm), ty = -(float) Math.sin(tm) * 0.92F, tz = uz * (float) Math.cos(tm);
                float tl = (float) Math.sqrt(tx * tx + ty * ty + tz * tz);
                tx /= tl; ty /= tl; tz /= tl;
                float segLen = R * (th1 - th0) * 0.5F * 1.10F;
                planeQuad(vrb, m, px, py, pz, tx, ty, tz, ux, 0F, uz, segLen, 0.13F, 0F, a % 2 == 0 ? c1 : c2, (int) (env * 125F), 0F, 0F, 1F, 1F);
            }
        }
        // 중앙 방패 문장 (패링 링 + 별빛 코어)
        VertexConsumer vp = bs.getBuffer(type(TEX_PARRY));
        float crestY = y + 1.25F;
        camQuad(vp, m, x, crestY, z, cr, cu, R * 0.42F, R * 0.42F, (float) Math.sin(t * 5F) * 0.12F, c1, (int) (env * 235F));
        camQuad(vp, m, x, crestY, z, cr, cu, R * 0.24F, R * 0.24F, -t * 1.6F, c2, (int) (env * 200F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        camQuad(vsp, m, x, crestY, z, cr, cu, R * 0.26F, R * 0.26F, t * 2.2F, 0xFFFBE8, (int) (env * 240F));
        // 결계 펄스 링 2회
        float p1 = clamp01(t / 0.55F);
        discRot(vsh, m, x, y + 0.12F, z, R * (0.25F + 0.80F * easeOutC(p1)), t * 0.8F, c1, (int) (env * fadeP(p1, 1.4F) * 225F));
        float p2 = clamp01((t - 0.40F) / 0.60F);
        discRot(vsh, m, x, y + 0.14F, z, R * (0.25F + 0.78F * easeOutC(p2)), -t * 0.7F, c2, (int) (env * fadeP(p2, 1.4F) * 200F));
        // 떠오르는 황금 입자 12개
        VertexConsumer vm = bs.getBuffer(type(TEX_PORTAL_MOTE));
        for (int k = 0; k < 12; k++) {
            float a = h01(k + 201) * LV5_PI2 + t * 0.6F;
            float rad = R * 0.78F * (float) Math.sqrt(h01(k + 211));
            float ph = frac(t * 1.45F + h01(k + 221));
            float px = x + (float) Math.cos(a) * rad, pz = z + (float) Math.sin(a) * rad;
            float py = y + 0.15F + ph * R * 0.92F;
            float sz = 0.15F + 0.12F * h01(k + 231);
            camQuad(vm, m, px, py, pz, cr, cu, sz, sz, h01(k + 241) * 6F + t * 3F, k % 3 == 0 ? 0xFFFBE8 : (k % 3 == 1 ? c1 : c2), (int) (env * (float) Math.sin(Math.PI * ph) * 235F));
        }
    }

    // ── 3) 전사 · 전투의 함성 — 진홍/황금 3겹 확산 포효 링 + 화염 오라 기둥 ──
    private static void drawLv5WRoar(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                     float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.1F);
        if (fade <= 0.012F) return;
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float[] hgt = { 0.22F, 0.95F, 1.62F };
        for (int i = 0; i < 3; i++) {
            float lt = clamp01((t - i * 0.09F) / (1F - i * 0.09F));
            if (lt <= 0F) continue;
            float e = easeOutC(lt);
            float rr = R * (0.28F + 1.35F * e);
            discRot(vsh, m, x, y + hgt[i], z, rr, i * 0.6F + t * 0.5F, i == 1 ? c2 : c1, (int) (fadeP(lt, 1.4F) * 230F));
        }
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        lv5Pillar(vp, m, x, y + 0.05F, y + 3.6F, z, cr, R * 0.62F, c1, (int) (fade * 190F));
        lv5Pillar(vp, m, x, y + 0.05F, y + 4.0F, z, cr, R * 0.34F, c2, (int) (fade * 215F));
        float chestY = y + 1.15F;
        float rayLen = R * (0.55F + 0.85F * easeOutC(t));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        for (int k = 0; k < 12; k++) {
            float a = k * LV5_PI2 / 12F + 0.2F;
            float ca = (float) Math.cos(a), sa = (float) Math.sin(a);
            float dxk = fwx * ca + rgx * sa, dzk = fwz * ca + rgz * sa;
            float rot = (float) Math.atan2(dxk * cu.x + dzk * cu.z, dxk * cr.x + dzk * cr.z);
            camQuad(vf, m, x + dxk * rayLen * 0.55F, chestY + (k % 2 == 0 ? 0.15F : -0.1F), z + dzk * rayLen * 0.55F, cr, cu, rayLen * 0.5F, 0.055F, rot,
                    k % 2 == 0 ? c2 : 0xFFF1C0, (int) (fade * 215F));
        }
        VertexConsumer vb = bs.getBuffer(type(TEX_FLASH));
        float bs2 = R * (0.9F + 1.2F * easeOutC(t));
        camQuad(vb, m, x, chestY, z, cr, cu, bs2, bs2, t * 1.6F, c1, (int) (fadeP(t, 1.8F) * 230F));
        camQuad(vb, m, x, chestY, z, cr, cu, bs2 * 0.6F, bs2 * 0.6F, -t * 1.2F, c2, (int) (fadeP(t, 2.0F) * 220F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 10; k++) {
            float a = h01(k + 301) * LV5_PI2;
            float rad = R * (0.3F + 0.6F * h01(k + 311)) * (0.5F + 0.6F * easeOutC(t));
            float py = y + 0.4F + (1.5F + 1.6F * h01(k + 321)) * t;
            float sz = 0.16F + 0.22F * h01(k + 331);
            camQuad(vsp, m, x + (float) Math.cos(a) * rad, py, z + (float) Math.sin(a) * rad, cr, cu, sz, sz, k + t * 4F, k % 3 == 0 ? 0xFFFBE8 : (k % 3 == 1 ? c1 : c2), (int) (fade * 235F));
        }
    }

    // ── 4) 도적 · 독 칼날 — 맹독 찌르기 스파이크 + 독 장막 확산 링 ──
    private static void drawLv5RPoison(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                       float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.0F);
        if (fade <= 0.012F) return;
        float prog = easeOutC(Math.min(1F, t / 0.45F));
        float dx = fwx, dz = fwz;
        float px = -dz, pz = dx;
        float len = Math.max(1.0F, R);
        VertexConsumer vt = bs.getBuffer(type(TEX_THRUST));
        float cy = y;
        // 세로 평면 — 꼬리→대상 촉
        planeQuad(vt, m, x - dx * len * 0.5F, cy, z - dz * len * 0.5F, dx, 0F, dz, 0F, 1F, 0F, len * 0.52F, 0.55F, 0F, c2, (int) (fade * 150F), 0F, 0F, 1F, 1F);
        planeQuad(vt, m, x - dx * len * 0.5F, cy, z - dz * len * 0.5F, dx, 0F, dz, 0F, 1F, 0F, len * 0.52F * (0.55F + 0.45F * prog), 0.40F, 0F, c1, (int) (fade * 245F), 0F, 0F, 1F, 1F);
        planeQuad(vt, m, x - dx * len * 0.5F, cy, z - dz * len * 0.5F, dx, 0F, dz, 0F, 1F, 0F, len * 0.52F, 0.13F, 0F, 0xFFFBE8, (int) (fade * 230F), 0F, 0F, 1F, 1F);
        // 가로 평면 — 살짝 얇게
        planeQuad(vt, m, x - dx * len * 0.48F, cy, z - dz * len * 0.48F, dx, 0F, dz, px, 0F, pz, len * 0.48F, 0.30F, 0F, c1, (int) (fade * 210F), 0F, 0F, 1F, 1F);
        planeQuad(vt, m, x - dx * len * 0.48F, cy, z - dz * len * 0.48F, dx, 0F, dz, px, 0F, pz, len * 0.48F, 0.10F, 0F, 0xFFFBE8, (int) (fade * 210F), 0F, 0F, 1F, 1F);
        // 대상 타격 섬광
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        float fs = 1.2F * (0.6F + 0.8F * prog);
        camQuad(vf, m, x, y, z, cr, cu, fs, fs, t * 4F, c1, (int) (fade * 245F));
        camQuad(vf, m, x, y, z, cr, cu, fs * 0.55F, fs * 0.55F, -t * 3F, 0xFFFBE8, (int) (fadeP(t, 1.5F) * 240F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        camQuad(vsp, m, x, y, z, cr, cu, 0.85F, 0.85F, 0.4F + t * 3F, c2, (int) (fade * 225F));
        // 독 장막 확산 링 (대상 발밑 근사)
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        discRot(vsh, m, x, y - 0.95F, z, 0.5F + 2.1F * easeOutC(t), t * 1.5F, c1, (int) (fadeP(t, 1.2F) * 225F));
        discRot(vsh, m, x, y - 0.93F, z, 0.4F + 1.4F * easeOutC(t), -t * 1.2F, c2, (int) (fadeP(t, 1.4F) * 180F));
        // 독 방울 10개
        VertexConsumer vm = bs.getBuffer(type(TEX_PORTAL_MOTE));
        for (int k = 0; k < 10; k++) {
            float a = k * LV5_PI2 / 10F + h01(k + 5) * 0.4F;
            float rr = (0.4F + 0.7F * h01(k + 15)) * (0.4F + 0.9F * easeOutC(t));
            float pyv = y + 0.35F - 0.9F * t + 0.3F * h01(k + 25);
            float sz = 0.12F + 0.09F * h01(k + 35);
            camQuad(vm, m, x + (float) Math.cos(a) * rr, pyv, z + (float) Math.sin(a) * rr, cr, cu, sz, sz, 0F, k % 2 == 0 ? c1 : c2, (int) (fade * 235F));
        }
    }

    // ── 5) 도적 · 그림자 이동 — aux<0.5 출발(수축 암흑) · aux≥0.5 도착(다중 그림자 잔상 기둥) ──
    private static void drawLv5RShadow(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                       float R, int c1, int c2, float aux, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.3F);
        if (fade <= 0.012F) return;
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        if (aux < 0.5F) {
            float e = easeOutC(t);
            lv5Pillar(vp, m, x, y + 0.05F, y + 2.8F, z, cr, 0.55F, c1, (int) (fade * 215F));
            lv5Pillar(vp, m, x, y + 0.05F, y + 3.2F, z, cr, 0.24F, c2, (int) (fade * 200F));
            discRot(vsh, m, x, y + 0.08F, z, 2.0F - 1.7F * e, t * 5F, c2, (int) (fade * 220F));
            lv5Spiral(vrb, m, x, y + 0.10F, z, 0F, 1F, 0F, 2.4F, 1.0F, 0.2F, 1.4F, t * 7F, 0.20F, 1F, c2, 0.82F * fade, 0.3F);
            float fs = 0.9F * (0.6F + 0.6F * e);
            camQuad(vf, m, x, y + 1.1F, z, cr, cu, fs, fs, t * 3F, c1, (int) (fade * 230F));
        } else {
            for (int k = 0; k < 3; k++) {
                float ox = (h01(k + 7) - 0.5F) * 1.3F, oz = (h01(k + 17) - 0.5F) * 1.3F;
                float hh = 2.2F + 0.9F * easeOutC(t) + h01(k + 27) * 0.5F;
                lv5Pillar(vp, m, x + ox, y + 0.05F, y + hh, z + oz, cr, 0.30F + 0.12F * h01(k + 37), k == 0 ? c1 : c2, (int) (fade * (k == 0 ? 235 : 160)));
            }
            float pr = easeOutC(Math.min(1F, t / 0.6F));
            lv5Spiral(vrb, m, x, y + 0.15F, z, 0F, 1F, 0F, 2.9F, 0.85F, 0.25F, 1.25F, t * 6F, 0.22F, pr, c1, 0.90F * fade, 0.4F);
            lv5Spiral(vrb, m, x, y + 0.35F, z, 0F, 1F, 0F, 2.5F, 0.70F, 0.20F, 1.05F, -t * 7F + 2.1F, 0.18F, pr, c2, 0.80F * fade, 0.4F);
            discRot(vsh, m, x, y + 0.08F, z, 0.35F + 1.3F * easeOutC(t), -t * 4F, c1, (int) (fade * 220F));
            float fs = 1.2F * (1F - 0.3F * t);
            camQuad(vf, m, x, y + 1.1F, z, cr, cu, fs, fs, 0.4F + t * 1.5F, c1, (int) (fadeP(t, 1.6F) * 240F));
            VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
            camQuad(vsp, m, x, y + 1.1F, z, cr, cu, 0.8F, 0.8F, 0.3F + t * 2.2F, c2, (int) (fade * 220F));
        }
    }

    // ── 6) 도적 · 난도질 — 보라/청백 고속 3연 교차 참격 호 ──
    private static void drawLv5RDance(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                      float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                      float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float baseFade = fadeP(t, 0.9F);
        if (baseFade <= 0.012F) return;
        VertexConsumer vc = bs.getBuffer(type(TEX_SLASH));
        float cy = y + 0.75F;
        float dist = R * 0.50F;
        float px = x + fwx * dist, pz = z + fwz * dist;
        for (int k = 0; k < 3; k++) {
            float lt = clamp01((t - k * 0.20F) / 0.44F);
            if (lt <= 0.01F) continue;
            float pr = 1F - (float) Math.pow(1F - lt, 2.4F);
            float fd = fadeP(lt, 1.05F);
            if (fd <= 0.012F) continue;
            float tilt = (k == 0 ? 0.62F : (k == 1 ? -0.62F : 0.05F));
            float dir = (k == 1) ? -1F : 1F;
            float ct = (float) Math.cos(tilt), st = (float) Math.sin(tilt);
            float upx = rgx * st, upy = ct, upz = rgz * st;
            float rg2x = rgx * ct, rg2y = -st, rg2z = rgz * ct;
            float sweepHalf = 1.02F;
            float rad = R * (k == 2 ? 0.56F : 0.62F) * (0.92F + 0.08F * Math.min(1F, lt * 3F));
            slashRibbon(vc, m, px, cy, pz, fwx, 0F, fwz, upx, upy, upz, rg2x, rg2y, rg2z, rad * 1.04F, 0.40F, sweepHalf, dir, pr * 0.96F, 0.9F, 0.22F, 0.14F, 0x2A0E52, fd, 0.60F);
            slashRibbon(vc, m, px, cy, pz, fwx, 0F, fwz, upx, upy, upz, rg2x, rg2y, rg2z, rad, 0.48F, sweepHalf, dir, pr, 1.0F, 0.22F, 0.18F, c1, fd, 0.72F);
            slashRibbon(vc, m, px, cy, pz, fwx, 0F, fwz, upx, upy, upz, rg2x, rg2y, rg2z, rad * 1.04F, 0.66F, sweepHalf, dir, pr, 1.0F, 0.22F, 0.20F, 0xEAF6FF, fd, 0.80F);
            if (k == 1) slashRibbon(vc, m, px, cy, pz, fwx, 0F, fwz, upx, upy, upz, rg2x, rg2y, rg2z, rad * 0.94F, 0.62F, sweepHalf, dir, pr * 0.92F, 0.75F, 0.20F, 0.16F, c2, fd, 0.70F);
        }
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        discRot(vsh, m, x, y + 0.08F, z, R * (0.5F + 0.65F * easeOutC(t)), t * 2F, c1, (int) (baseFade * 150F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 9; k++) {
            float ang = (h01(k + 401) - 0.5F) * 2.0F;
            float ca = (float) Math.cos(ang), sa = (float) Math.sin(ang);
            float dxk = fwx * ca + rgx * sa, dzk = fwz * ca + rgz * sa;
            float rr = R * (0.35F + 0.45F * h01(k + 411)) * (0.4F + 0.7F * easeOutC(t));
            float sz = 0.22F + 0.26F * h01(k + 421);
            camQuad(vsp, m, px + dxk * rr, cy + (h01(k + 431) - 0.5F) * 1.5F, pz + dzk * rr, cr, cu, sz, sz, k + t * 5F, k % 3 == 0 ? c2 : 0xEAF6FF, (int) (baseFade * 225F));
        }
    }

    // ── 7) 도적 · 전투 집중 — 회전 단검 폭풍 링 + 집중 광선 ──
    private static void drawLv5RFocus(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                      float x, float y, float z, float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float env = sstep(0.0F, 0.10F, t) * (1F - sstep(0.82F, 1.0F, t));
        if (env <= 0.012F) return;
        float spin = t * 7.5F;
        float cy = y + 1.05F;
        VertexConsumer vt = bs.getBuffer(type(TEX_THRUST));
        for (int k = 0; k < 10; k++) {
            float a = k * LV5_PI2 / 10F + spin;
            float rr = R * (k % 2 == 0 ? 0.72F : 0.52F);
            float px = x + (float) Math.cos(a) * rr;
            float pz = z + (float) Math.sin(a) * rr;
            float py = cy + 0.22F * (float) Math.sin(a * 2F + t * 8F);
            float tx = -(float) Math.sin(a), tz = (float) Math.cos(a);
            float rot = (float) Math.atan2(tx * cu.x + tz * cu.z, tx * cr.x + tz * cr.z);
            int col = (k % 2 == 0) ? c1 : c2;
            camQuad(vt, m, px, py, pz, cr, cu, 0.85F, 0.22F, rot, col, (int) (env * 130F));
            camQuad(vt, m, px, py, pz, cr, cu, 0.78F, 0.12F, rot, k % 2 == 0 ? 0xEAF6FF : c1, (int) (env * 235F));
            camQuad(vt, m, px, py, pz, cr, cu, 0.60F, 0.05F, rot, 0xFFFFFF, (int) (env * 250F));
        }
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        for (int k = 0; k < 12; k++) {
            float a = k * LV5_PI2 / 12F + h01(k + 5) * 0.5F + t * 0.8F;
            float ph = frac(t * 2.2F + h01(k + 19));
            float rr = R * (1.05F - 0.60F * ph);
            float px = x + (float) Math.cos(a) * rr, pz = z + (float) Math.sin(a) * rr;
            float py = cy + (h01(k + 31) - 0.5F) * 1.6F;
            float dxk = -(float) Math.cos(a), dzk = -(float) Math.sin(a);
            float rot = (float) Math.atan2(dxk * cu.x + dzk * cu.z, dxk * cr.x + dzk * cr.z);
            camQuad(vf, m, px, py, pz, cr, cu, 0.9F * (1F - 0.4F * ph), 0.05F, rot, k % 2 == 0 ? c1 : 0xEAF6FF, (int) (env * (float) Math.sin(Math.PI * ph) * 220F));
        }
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float e1 = easeOutC(t);
        discRot(vsh, m, x, y + 0.08F, z, R * (0.35F + 0.75F * e1), spin * 0.5F, c1, (int) (env * 210F));
        discRot(vsh, m, x, y + 0.11F, z, R * (0.20F + 0.55F * e1), -spin * 0.7F, c2, (int) (env * 190F));
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        lv5Pillar(vp, m, x, y + 0.05F, y + 3.0F, z, cr, R * 0.38F, c1, (int) (env * 150F));
        lv5Pillar(vp, m, x, y + 0.05F, y + 3.4F, z, cr, R * 0.18F, 0xEAF6FF, (int) (env * 190F));
    }

    // ── 8) 궁수 · 연속 사격 — 에메랄드/금빛 화살 광탄 3연 발사 (y = 눈 높이 · aux = pitch 도) ──
    private static void drawLv5AVolley(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float ex, float ey, float ez, float yaw, float aux,
                                       float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float pitch = aux * (float) (Math.PI / 180.0);
        float cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
        float dx = -(float) Math.sin(yaw) * cp, dy = -sp, dz = (float) Math.cos(yaw) * cp;
        float px = -dz, pz = dx;
        float pl = (float) Math.sqrt(px * px + pz * pz);
        if (pl < 1e-4F) { px = 1F; pz = 0F; pl = 1F; }
        px /= pl; pz /= pl;
        // vertical perpendicular = cross(d, p)
        float vx = dy * pz, vy = dz * px - dx * pz, vz = -dy * px;
        float vl = (float) Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (vl < 1e-4F) { vx = 0F; vy = 1F; vz = 0F; } else { vx /= vl; vy /= vl; vz /= vl; }
        VertexConsumer va = bs.getBuffer(type(TEX_LV5_ARROW));
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        float len = Math.max(2.0F, R);
        for (int k = 0; k < 3; k++) {
            float lt = clamp01((t - k * 0.14F) / (1F - k * 0.14F));
            if (lt <= 0.001F) continue;
            float e = 1F - (float) Math.pow(1F - lt, 1.7F);
            float fd = 1F - sstep(0.80F, 1.0F, lt);
            if (fd <= 0.01F) continue;
            float travel = len * e;
            float hx = ex + dx * travel, hy = ey + dy * travel, hz = ez + dz * travel;
            float half = 1.35F;
            float cx = hx - dx * half, cy = hy - dy * half, cz = hz - dz * half;
            int a1 = (int) (fd * 245F);
            // 화살 — 수평·수직 교차 평면 (어느 각도에서도 보이게)
            planeQuad(va, m, cx, cy, cz, dx, dy, dz, px, 0F, pz, half, 0.30F, 0F, c1, a1, 0F, 0F, 1F, 1F);
            planeQuad(va, m, cx, cy, cz, dx, dy, dz, px, 0F, pz, half, 0.12F, 0F, 0xFFFBE8, a1, 0F, 0F, 1F, 1F);
            planeQuad(va, m, cx, cy, cz, dx, dy, dz, vx, vy, vz, half, 0.30F, 0F, c1, a1, 0F, 0F, 1F, 1F);
            planeQuad(va, m, cx, cy, cz, dx, dy, dz, vx, vy, vz, half, 0.12F, 0F, 0xFFFBE8, a1, 0F, 0F, 1F, 1F);
            // 궤적 리본
            float tl = Math.min(3.4F, travel);
            if (tl > 0.2F) {
                planeQuad(vrb, m, hx - dx * tl * 0.5F, hy - dy * tl * 0.5F, hz - dz * tl * 0.5F, dx, dy, dz, px, 0F, pz, tl * 0.5F, 0.20F, 0F, c2, (int) (fd * 150F), 0F, 0F, 1F, 1F);
                planeQuad(vrb, m, hx - dx * tl * 0.5F, hy - dy * tl * 0.5F, hz - dz * tl * 0.5F, dx, dy, dz, vx, vy, vz, tl * 0.5F, 0.20F, 0F, c1, (int) (fd * 150F), 0F, 0F, 1F, 1F);
            }
            // 촉 별빛
            camQuad(vf, m, hx, hy, hz, cr, cu, 0.42F, 0.42F, k + t * 5F, 0xFFFBE8, (int) (fd * 235F));
            // 발사 섬광 (첫 틱)
            float mf = 1F - sstep(0.0F, 0.22F, lt);
            if (mf > 0.01F) camQuad(vf, m, ex, ey, ez, cr, cu, 0.55F + 0.5F * (1F - mf), 0.55F + 0.5F * (1F - mf), t * 4F, c2, (int) (mf * 230F));
        }
    }

    // ── 9) 궁수 · 관통 사격 — 전방 관통 바람 나선 리본 (y = 눈 높이 · aux = pitch 도) ──
    private static void drawLv5APierce(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float ex, float ey, float ez, float yaw, float aux,
                                       float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float pitch = aux * (float) (Math.PI / 180.0);
        float cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
        float dx = -(float) Math.sin(yaw) * cp, dy = -sp, dz = (float) Math.cos(yaw) * cp;
        float px = -dz, pz = dx;
        float pl = (float) Math.sqrt(px * px + pz * pz);
        if (pl < 1e-4F) { px = 1F; pz = 0F; pl = 1F; }
        px /= pl; pz /= pl;
        float vx = dy * pz, vy = dz * px - dx * pz, vz = -dy * px;
        float vl = (float) Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (vl < 1e-4F) { vx = 0F; vy = 1F; vz = 0F; } else { vx /= vl; vy /= vl; vz /= vl; }
        float prog = 1F - (float) Math.pow(1F - t, 3.0F);
        float fade = fadeP(t, 0.8F);
        if (fade <= 0.012F) return;
        float len = Math.max(0.4F, R * (0.15F + 0.85F * prog));
        float mx = ex + dx * len * 0.5F, my = ey + dy * len * 0.5F, mz = ez + dz * len * 0.5F;
        VertexConsumer vb = bs.getBuffer(type(TEX_LV5_RIBBON));
        float hA = len * 0.5F;
        planeQuad(vb, m, mx, my, mz, dx, dy, dz, px, 0F, pz, hA, 0.34F, 0F, c1, (int) (fade * 190F), 0F, 0F, 1F, 1F);
        planeQuad(vb, m, mx, my, mz, dx, dy, dz, vx, vy, vz, hA, 0.34F, 0F, c1, (int) (fade * 170F), 0F, 0F, 1F, 1F);
        planeQuad(vb, m, mx, my, mz, dx, dy, dz, px, 0F, pz, hA, 0.10F, 0F, 0xFFFBE8, (int) (fade * 250F), 0F, 0F, 1F, 1F);
        planeQuad(vb, m, mx, my, mz, dx, dy, dz, vx, vy, vz, hA, 0.10F, 0F, 0xFFFBE8, (int) (fade * 250F), 0F, 0F, 1F, 1F);
        // 바람 나선 리본 2줄
        lv5Spiral(vb, m, ex + dx * 0.5F, ey + dy * 0.5F, ez + dz * 0.5F, dx, dy, dz, Math.max(0.2F, len - 0.5F), 0.12F, 0.62F, 6.0F, t * 8.0F, 0.20F, 1F, c1, 0.88F * fade, 0.15F);
        lv5Spiral(vb, m, ex + dx * 0.5F, ey + dy * 0.5F, ez + dz * 0.5F, dx, dy, dz, Math.max(0.2F, len - 0.5F), 0.12F, 0.62F, 6.0F, t * 8.0F + 3.1416F, 0.17F, 1F, c2, 0.82F * fade, 0.15F);
        // 촉 별빛
        float hx = ex + dx * len, hy = ey + dy * len, hz = ez + dz * len;
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        float fs = 1.25F * (0.65F + 0.5F * prog);
        camQuad(vf, m, hx, hy, hz, cr, cu, fs, fs, t * 5F, 0xFFFBE8, (int) (fade * 245F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        camQuad(vsp, m, hx, hy, hz, cr, cu, 1.0F, 1.0F, 0.4F + t * 3.5F, c1, (int) (fade * 235F));
        // 출발 충격 링 (시선 1.5칸 앞)
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        camQuad(vsh, m, ex + dx * 1.5F, ey + dy * 1.5F, ez + dz * 1.5F, cr, cu, 0.8F * (0.5F + prog), 0.8F * (0.5F + prog), 0F, c2, (int) (fade * 170F));
    }

    // ── 10) 궁수 · 화살비 — 하늘 다중 화살 기둥(파도) + 착탄 충격파 링 ──
    private static void drawLv5ARain(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float R, int c1, int c2, float aux,
                                     Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 0.9F);
        if (fade <= 0.012F) return;
        int waves = (int) Math.max(1F, Math.min(4F, (float) Math.round(aux > 0.5F ? aux : 2F)));
        float env = sstep(0.0F, 0.08F, t) * (1F - sstep(0.82F, 1.0F, t));
        VertexConsumer vr = bs.getBuffer(type(TEX_LV5_RUNE));
        discRot(vr, m, x, y + 0.07F, z, R * 0.98F, t * 2.4F, c1, (int) (env * 200F));
        VertexConsumer vp0 = bs.getBuffer(type(TEX_LV5_PILLAR));
        lv5Pillar(vp0, m, x, y + 0.1F, y + 13.0F, z, cr, R * 0.85F, c1, (int) (fade * 80F));
        VertexConsumer va = bs.getBuffer(type(TEX_LV5_ARROW));
        VertexConsumer vt = bs.getBuffer(type(TEX_LV5_PILLAR));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        int perWave = 8;
        for (int w = 0; w < waves; w++) {
            float wStart = w * (0.62F / waves);
            for (int k = 0; k < perWave; k++) {
                int id = w * 31 + k + 3;
                float ang = (k + h01(id)) * LV5_PI2 / perWave;
                float rad = R * 0.88F * (float) Math.sqrt(h01(id + 101));
                float px = x + (float) Math.cos(ang) * rad, pz = z + (float) Math.sin(ang) * rad;
                float jit = h01(id + 201) * 0.10F;
                float p = clamp01((t - wStart - jit) / 0.26F);
                if (p <= 0F) continue;
                if (p < 1F) {
                    float tipY = y + 11.0F * (1F - (float) Math.pow(p, 1.55F));
                    float half = 1.5F;
                    float ccy = tipY + half;
                    planeQuad(va, m, px, ccy, pz, 0F, -1F, 0F, 1F, 0F, 0F, half, 0.32F, 0F, c1, 235, 0F, 0F, 1F, 1F);
                    planeQuad(va, m, px, ccy, pz, 0F, -1F, 0F, 0F, 0F, 1F, half, 0.32F, 0F, c1, 235, 0F, 0F, 1F, 1F);
                    planeQuad(va, m, px, ccy, pz, 0F, -1F, 0F, 1F, 0F, 0F, half, 0.12F, 0F, 0xFFFBE8, 240, 0F, 0F, 1F, 1F);
                    planeQuad(va, m, px, ccy, pz, 0F, -1F, 0F, 0F, 0F, 1F, half, 0.12F, 0F, 0xFFFBE8, 240, 0F, 0F, 1F, 1F);
                    lv5Pillar(vt, m, px, tipY + 1.2F, tipY + 7.5F, pz, cr, 0.24F, c2, 170);
                }
                float imp = clamp01((t - wStart - jit - 0.255F) / 0.17F);
                if (imp > 0F && imp < 1F) {
                    float sz = R * (0.16F + 0.22F * imp);
                    camQuad(vf, m, px, y + 0.35F, pz, cr, cu, sz, sz, ang + t * 4F, 0xFFFBE8, (int) ((1F - imp) * 235F));
                }
            }
        }
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float e1 = easeOutC(clamp01(t / 0.85F));
        discRot(vsh, m, x, y + 0.09F, z, R * (0.35F + 1.10F * e1), t * 1.8F, c1, (int) (fadeP(t, 1.2F) * 235F));
        float t2 = clamp01((t - 0.25F) / 0.75F);
        discRot(vsh, m, x, y + 0.11F, z, R * (0.30F + 0.95F * easeOutC(t2)), -t * 1.4F, c2, (int) (fadeP(t2, 1.3F) * 220F));
        float t3 = clamp01((t - 0.50F) / 0.50F);
        discRot(vsh, m, x, y + 0.13F, z, R * (0.25F + 0.65F * easeOutC(t3)), t * 2.2F, 0xFFFBE8, (int) (fadeP(t3, 1.5F) * 170F));
    }

    // ── 11) 궁수 · 덩굴 덫 — 에메랄드 덩굴 나선 폭발 + 뿌리 균열 ──
    private static void drawLv5ATrap(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 0.95F);
        if (fade <= 0.012F) return;
        float prog = easeOutC(clamp01(t / 0.55F));
        VertexConsumer vfis = bs.getBuffer(type(TEX_LV5_FISSURE));
        for (int k = 0; k < 7; k++) {
            float ang = k * LV5_PI2 / 7F + (h01(k + 2) - 0.5F) * 0.5F;
            float dxk = (float) Math.cos(ang), dzk = (float) Math.sin(ang);
            float ln = R * (1.0F + 0.35F * h01(k + 12)) * prog;
            if (ln < 0.1F) continue;
            planeQuad(vfis, m, x + dxk * ln * 0.5F, y + 0.07F + 0.004F * k, z + dzk * ln * 0.5F,
                    dxk, 0F, dzk, -dzk, 0F, dxk, ln * 0.5F, R * 0.30F, 0F, k % 2 == 0 ? c1 : c2, (int) (fade * 235F), 0F, 0F, 1F, 1F);
        }
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        for (int k = 0; k < 6; k++) {
            float a0 = k * LV5_PI2 / 6F;
            float bx = x + (float) Math.cos(a0) * R * 0.45F, bz = z + (float) Math.sin(a0) * R * 0.45F;
            lv5Spiral(vrb, m, bx, y + 0.05F, bz, 0F, 1F, 0F, R * (1.05F + 0.15F * h01(k + 22)), R * 0.55F, R * 0.30F, 0.75F, a0 + t * 4.5F, 0.26F, prog, k % 2 == 0 ? c1 : c2, 0.92F * fade, 0.25F);
        }
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        discRot(vsh, m, x, y + 0.09F, z, R * (0.30F + 0.85F * easeOutC(t)), t * 2.2F, c1, (int) (fade * 230F));
        discRot(vsh, m, x, y + 0.11F, z, R * (0.18F + 0.60F * easeOutC(t)), -t * 1.6F, c2, (int) (fade * 190F));
        float bf = 1F - sstep(0.0F, 0.28F, t);
        if (bf > 0.01F) {
            VertexConsumer vfl = bs.getBuffer(type(TEX_FLASH));
            float sz = R * (0.6F + 0.8F * (1F - bf));
            camQuad(vfl, m, x, y + 1.0F, z, cr, cu, sz, sz, t * 3F, 0xEFFFE8, (int) (bf * 220F));
        }
        VertexConsumer vm = bs.getBuffer(type(TEX_PORTAL_MOTE));
        for (int k = 0; k < 14; k++) {
            float a = h01(k + 52) * LV5_PI2;
            float rad = R * 0.9F * (float) Math.sqrt(h01(k + 62));
            float ph = frac(t * 1.25F + h01(k + 72));
            float px = x + (float) Math.cos(a + ph * 1.6F) * rad * (0.7F + 0.3F * ph);
            float pz = z + (float) Math.sin(a + ph * 1.6F) * rad * (0.7F + 0.3F * ph);
            float py = y + 0.15F + ph * R * 1.1F;
            float sz = 0.14F + 0.12F * h01(k + 82);
            camQuad(vm, m, px, py, pz, cr, cu, sz, sz, h01(k + 92) * 6F + t * 3F, k % 3 == 0 ? 0xEFFFE0 : c2, (int) (fade * (float) Math.sin(Math.PI * ph) * 235F));
        }
    }

    // ── 12) 법사 · 화염 폭발 — 화염 구체/불기둥 + 회전 마법진 충격파 링 ──
    private static void drawLv5MFire(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.0F);
        if (fade <= 0.012F) return;
        float grow = easeOutC(clamp01(t / 0.32F));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        float s1 = R * (0.75F + 1.35F * grow);
        camQuad(vf, m, x, y, z, cr, cu, s1, s1, t * 2.2F, c2, (int) (fade * 235F));
        camQuad(vf, m, x, y, z, cr, cu, s1 * 0.80F, s1 * 0.80F, -t * 2.8F + 0.6F, c1, (int) (fade * 240F));
        camQuad(vf, m, x, y, z, cr, cu, s1 * 0.45F, s1 * 0.45F, t * 3.4F, 0xFFF4D0, (int) (fadeP(t, 1.9F) * 250F));
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        float topH = R * (1.0F + 1.25F * grow);
        lv5Pillar(vp, m, x, y - R * 0.45F, y + topH, z, cr, R * 0.62F, c1, (int) (fade * 205F));
        lv5Pillar(vp, m, x, y - R * 0.45F, y + topH * 1.08F, z, cr, R * 0.32F, 0xFFE9A8, (int) (fade * 215F));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        discRot(vsh, m, x, y + 0.10F, z, R * (0.40F + 1.35F * easeOutC(t)), t * 1.8F, c1, (int) (fade * 235F));
        float t2 = clamp01((t - 0.12F) / 0.88F);
        discRot(vsh, m, x, y + 0.12F, z, R * (0.30F + 1.05F * easeOutC(t2)), -t * 1.5F, c2, (int) (fadeP(t2, 1.3F) * 220F));
        VertexConsumer vr = bs.getBuffer(type(TEX_LV5_RUNE));
        discRot(vr, m, x, y + 0.07F, z, R * 1.10F, t * 3.0F, 0xFFC24A, (int) (fadeP(t, 1.4F) * 225F));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 14; k++) {
            float a = h01(k + 3) * LV5_PI2;
            float vr2 = (0.5F + 1.2F * h01(k + 13)) * R;
            float e = easeOutC(t);
            float px = x + (float) Math.cos(a) * vr2 * e;
            float pz = z + (float) Math.sin(a) * vr2 * e;
            float py = y + (0.3F + 1.8F * h01(k + 23)) * e + 0.6F * R * h01(k + 33);
            float sz = (0.20F + 0.28F * h01(k + 43)) * (1F - 0.4F * t);
            camQuad(vsp, m, px, py, pz, cr, cu, sz, sz, k + t * 5F, k % 3 == 0 ? 0xFFF4D0 : (k % 3 == 1 ? c1 : c2), (int) (fade * 235F));
        }
    }

    // ── 13) 법사 · 얼음 창 — 전방 얼음 결정 폭발 + 눈꽃 서리 파동 (aux = 콘 각도 도) ──
    private static void drawLv5MIce(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                    float x, float y, float z, float fwx, float fwz, float yaw,
                                    float R, int c1, int c2, float aux, Vector3f cr, Vector3f cu) {
        float coneDeg = aux > 5F ? aux : 70F;
        float half = (float) Math.toRadians(coneDeg) * 0.5F;
        float fade = fadeP(t, 0.9F);
        if (fade <= 0.012F) return;
        float prog = easeOutC(clamp01(t / 0.5F));
        float ey = y + 1.15F;
        float dirRad = (float) Math.atan2(fwz, fwx);
        VertexConsumer vcn = bs.getBuffer(type(TEX_CONE));
        fan(vcn, m, x, y + 0.07F, z, R * (0.35F + 0.75F * prog), 0F, dirRad, half, c1, (int) (fade * 130F));
        fan(vcn, m, x, y + 0.09F, z, R * (0.30F + 0.68F * prog), R * 0.62F * prog, dirRad, half, 0xEAF9FF, (int) (fade * 110F));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float wx = x + fwx * R * 0.35F, wz = z + fwz * R * 0.35F;
        discRot(vsh, m, wx, y + 0.10F, wz, R * (0.30F + 0.85F * easeOutC(t)), t * 1.5F, c1, (int) (fade * 220F));
        float t2 = clamp01((t - 0.15F) / 0.85F);
        discRot(vsh, m, wx, y + 0.12F, wz, R * (0.22F + 0.70F * easeOutC(t2)), -t * 1.2F, c2, (int) (fadeP(t2, 1.3F) * 200F));
        VertexConsumer vcr = bs.getBuffer(type(TEX_LV5_CRYSTAL));
        for (int k = 0; k < 16; k++) {
            int id = k + 11;
            float angOff = (h01(id) - 0.5F) * 2.0F * half * 0.95F;
            float cf = (float) Math.cos(angOff), sf = (float) Math.sin(angOff);
            float dxk = fwx * cf - fwz * sf, dzk = fwx * sf + fwz * cf;
            float dist = R * (0.18F + 0.85F * h01(id + 51)) * prog;
            float h2 = h01(id + 91), h3 = h01(id + 131);
            float px = x + dxk * dist, pz = z + dzk * dist;
            float py = ey + (h2 - 0.28F) * R * 0.55F * prog + 0.2F * prog;
            float sz = (0.55F + 0.95F * h3) * (0.55F + 0.65F * Math.min(1F, t * 4F));
            float al = fade * (0.75F + 0.25F * h2);
            float rot = (h2 - 0.5F) * 0.8F;
            int col = (k % 3 == 0) ? 0xEAF8FF : ((k % 3 == 1) ? c1 : c2);
            camQuad(vcr, m, px, py, pz, cr, cu, sz * 1.5F, sz * 1.9F, rot, col, (int) (al * 90F));
            camQuad(vcr, m, px, py, pz, cr, cu, sz * 0.72F, sz * 1.35F, rot, col, (int) (al * 240F));
            camQuad(vcr, m, px, py, pz, cr, cu, sz * 0.30F, sz * 0.95F, rot, 0xFFFFFF, (int) (al * 210F));
        }
        VertexConsumer vsn = bs.getBuffer(type(TEX_LV5_SNOWFLAKE));
        for (int k = 0; k < 12; k++) {
            int id = k + 211;
            float angOff = (h01(id) - 0.5F) * 2.4F * half;
            float cf = (float) Math.cos(angOff), sf = (float) Math.sin(angOff);
            float dxk = fwx * cf - fwz * sf, dzk = fwx * sf + fwz * cf;
            float dist = R * (0.25F + 0.90F * h01(id + 21)) * prog;
            float h2 = h01(id + 71);
            float px = x + dxk * dist, pz = z + dzk * dist;
            float py = ey + (h2 - 0.25F) * R * 0.75F + 0.35F * prog + 0.25F * t;
            float sz = (0.34F + 0.62F * h01(id + 121)) * (0.4F + 0.75F * Math.min(1F, t * 3.5F));
            float rot = (h01(id + 161) - 0.5F) * 2F + t * (1.2F + h01(id + 201) * 2.2F);
            int col = (k % 2 == 0) ? 0xEAF9FF : c1;
            camQuad(vsn, m, px, py, pz, cr, cu, sz, sz, rot, col, (int) (fade * 240F));
            if (k % 4 == 0) camQuad(vsn, m, px, py, pz, cr, cu, sz * 1.8F, sz * 1.8F, rot, c1, (int) (fade * 85F));
        }
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        camQuad(vf, m, wx, ey, wz, cr, cu, R * (0.45F + 0.55F * prog), R * (0.35F + 0.45F * prog), t * 2F, 0xEAF9FF, (int) (fadeP(t, 1.6F) * 230F));
        for (int k = 0; k < 6; k++) {
            float off = ((k / 5.0F) - 0.5F) * 2F * half * 0.82F;
            float cf = (float) Math.cos(off), sf = (float) Math.sin(off);
            float dxk = fwx * cf - fwz * sf, dzk = fwx * sf + fwz * cf;
            float dist = R * (0.70F + 0.18F * h01(k + 301));
            float px = x + dxk * dist, pz = z + dzk * dist;
            float hh = (0.7F + 0.8F * h01(k + 311)) * prog;
            float rot = (h01(k + 321) - 0.5F) * 0.7F;
            camQuad(vcr, m, px, y + 0.35F + hh * 0.8F, pz, cr, cu, 0.55F * hh, 1.15F * hh, rot, k % 2 == 0 ? c1 : 0xEAF9FF, (int) (fade * 240F));
            camQuad(vcr, m, px, y + 0.35F + hh * 0.8F, pz, cr, cu, 0.24F * hh, 0.72F * hh, rot, 0xFFFFFF, (int) (fade * 220F));
        }
    }

    // ── 14) 법사 · 빛의 부적 — 빛 부적 카드 3연사 + 정화 파동 (y = 눈 높이 · aux = pitch 도) ──
    private static void drawLv5MTalisman(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                         float ex, float ey, float ez, float yaw,
                                         float R, int c1, int c2, float aux, Vector3f cr, Vector3f cu) {
        float pitch = aux * (float) (Math.PI / 180.0);
        float cp = (float) Math.cos(pitch), sp = (float) Math.sin(pitch);
        float fade = fadeP(t, 0.95F);
        if (fade <= 0.012F) return;
        VertexConsumer vtl = bs.getBuffer(type(TEX_LV5_TALISMAN));
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float feetY = ey - 1.62F;
        float e0 = easeOutC(clamp01(t / 0.5F));
        discRot(vsh, m, ex, feetY + 0.08F, ez, 1.2F + 2.2F * e0, t * 2F, c1, (int) (fade * 215F));
        float t2 = clamp01((t - 0.12F) / 0.88F);
        discRot(vsh, m, ex, feetY + 0.10F, ez, 0.9F + 1.7F * easeOutC(t2), -t * 1.7F, c2, (int) (fadeP(t2, 1.3F) * 190F));
        float mf = 0.85F * (1F - 0.3F * t);
        camQuad(vf, m, ex, ey, ez, cr, cu, mf, mf, t * 2.5F, 0xFFF8E0, (int) (fadeP(t, 1.8F) * 230F));
        float spread = (float) Math.toRadians(14.0);
        float prog = 1F - (float) Math.pow(1F - t, 1.8F);
        for (int k = 0; k < 3; k++) {
            float off = (k - 1) * spread;
            float dx = -(float) Math.sin(yaw + off) * cp, dy = -sp, dz = (float) Math.cos(yaw + off) * cp;
            float dist = R * 0.92F * prog;
            if (dist < 0.3F) continue;
            float px = ex + dx * dist, py = ey + dy * dist, pz = ez + dz * dist;
            float bank = off * -0.6F + (float) Math.sin(t * 9F + k * 2F) * 0.12F;
            float trailLen = Math.min(3.2F, dist);
            planeQuad(vrb, m, px - dx * trailLen * 0.5F, py - dy * trailLen * 0.5F, pz - dz * trailLen * 0.5F,
                    dx, dy, dz, -dz * 0.9F, 0.4F, dx * 0.9F, trailLen * 0.5F, 0.16F, 0F, c1, (int) (fade * 150F), 0F, 0F, 1F, 1F);
            camQuad(vtl, m, px, py, pz, cr, cu, 0.62F, 0.90F, bank, c1, (int) (fade * 100F));
            camQuad(vtl, m, px, py, pz, cr, cu, 0.44F, 0.64F, bank, c1, (int) (fade * 245F));
            camQuad(vtl, m, px, py, pz, cr, cu, 0.26F, 0.42F, bank, 0xFFFBE8, (int) (fade * 190F));
            if (k == 1) camQuad(vtl, m, px, py, pz, cr, cu, 0.50F, 0.72F, bank + 0.25F, c2, (int) (fade * 120F));
        }
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        for (int k = 0; k < 8; k++) {
            float off = (h01(k + 501) - 0.5F) * spread * 4F;
            float dx = -(float) Math.sin(yaw + off) * cp, dy = -sp, dz = (float) Math.cos(yaw + off) * cp;
            float dist = R * 0.75F * prog * (0.45F + 0.55F * h01(k + 511));
            float sz = 0.16F + 0.18F * h01(k + 521);
            camQuad(vsp, m, ex + dx * dist + (h01(k + 531) - 0.5F) * 0.5F, ey + dy * dist + (h01(k + 541) - 0.5F) * 0.5F, ez + dz * dist + (h01(k + 551) - 0.5F) * 0.5F,
                    cr, cu, sz, sz, k + t * 4F, k % 2 == 0 ? c1 : (k % 3 == 0 ? c2 : 0xFFFBE8), (int) (fade * 230F));
        }
    }

    // ── 15) 법사 · 강화 결계 — 회전 마법진 + 수호 돔 ──
    private static void drawLv5MWard(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float env = sstep(0F, 0.07F, t) * (1F - sstep(0.84F, 1.0F, t));
        if (env <= 0.012F) return;
        float rot = t * 2.6F;
        float pulse = 0.82F + 0.18F * (float) Math.sin(t * 18F);
        VertexConsumer vr = bs.getBuffer(type(TEX_LV5_RUNE));
        discRot(vr, m, x, y + 0.07F, z, R * 0.98F, rot, c1, (int) (env * 230F * pulse));
        discRot(vr, m, x, y + 0.09F, z, R * 0.60F, -rot * 1.6F, c2, (int) (env * 175F));
        discRot(vr, m, x, y + 0.11F, z, R * 0.30F, rot * 2.2F, c1, (int) (env * 160F));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        float[] ele = { 16F, 33F, 50F, 66F, 80F };
        for (int i = 0; i < ele.length; i++) {
            float er = (float) Math.toRadians(ele[i]);
            float rr = R * (float) Math.cos(er);
            float yy = y + R * (float) Math.sin(er) * 0.95F;
            discRot(vsh, m, x, yy, z, rr, rot * (i % 2 == 0 ? 0.4F : -0.4F), i % 2 == 0 ? c1 : c2, (int) (env * pulse * (150 - i * 14)));
        }
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        int am = 10;
        for (int a = 0; a < am; a++) {
            float az = a * LV5_PI2 / am + rot * 0.25F;
            float ux = (float) Math.cos(az), uz = (float) Math.sin(az);
            int seg = 7;
            for (int si = 0; si < seg; si++) {
                float th0 = (si / (float) seg) * 1.5708F, th1 = ((si + 1) / (float) seg) * 1.5708F;
                float tm = (th0 + th1) * 0.5F;
                float px = x + ux * R * (float) Math.sin(tm);
                float py = y + R * (float) Math.cos(tm) * 0.95F;
                float pz = z + uz * R * (float) Math.sin(tm);
                float tx = ux * (float) Math.cos(tm), ty = -(float) Math.sin(tm) * 0.95F, tz = uz * (float) Math.cos(tm);
                float tl = (float) Math.sqrt(tx * tx + ty * ty + tz * tz);
                tx /= tl; ty /= tl; tz /= tl;
                float segLen = R * (th1 - th0) * 0.5F * 1.10F;
                planeQuad(vrb, m, px, py, pz, tx, ty, tz, ux, 0F, uz, segLen, 0.14F, 0F, a % 2 == 0 ? c1 : c2, (int) (env * 125F), 0F, 0F, 1F, 1F);
            }
        }
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        for (int k = 0; k < 6; k++) {
            float a = k * LV5_PI2 / 6F + rot * 0.3F;
            float px = x + (float) Math.cos(a) * R * 0.86F, pz = z + (float) Math.sin(a) * R * 0.86F;
            lv5Pillar(vp, m, px, y + 0.1F, y + R * 0.62F, pz, cr, 0.30F, k % 2 == 0 ? c1 : c2, (int) (env * 190F * pulse));
            lv5Pillar(vp, m, px, y + 0.1F, y + R * 0.70F, pz, cr, 0.12F, 0xFFFBE8, (int) (env * 200F));
        }
        discRot(vsh, m, x, y + 0.13F, z, R * 0.97F, 0F, c1, (int) (env * 130F * pulse));
        VertexConsumer vm = bs.getBuffer(type(TEX_PORTAL_MOTE));
        for (int k = 0; k < 16; k++) {
            float a = h01(k + 401) * LV5_PI2 + t * 1.2F;
            float rad = R * (0.15F + 0.78F * h01(k + 411));
            float ph = frac(t * 1.15F + h01(k + 421));
            float px = x + (float) Math.cos(a) * rad, pz = z + (float) Math.sin(a) * rad;
            float py = y + 0.2F + ph * R * 0.85F;
            float sz = 0.16F + 0.12F * h01(k + 431);
            camQuad(vm, m, px, py, pz, cr, cu, sz, sz, h01(k + 441) * 6F + t * 2F, k % 2 == 0 ? c1 : c2, (int) (env * (float) Math.sin(Math.PI * ph) * 230F));
        }
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-25 도적 1차 4스킬 리워크 전용 3D 이펙트 (kind 16~19)
    // ════════════════════════════════════════════════════════════════

    // ── 16) 도적 · 연속 찌르기 — 고속 2연타 보라/청백 교차 찌르기 스파이크 + 촉 섬광 ──
    private static void drawLv5RThrust(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                       float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float len = Math.max(2.0F, R);
        VertexConsumer vt = bs.getBuffer(type(TEX_THRUST));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        float px = -fwz, pz = fwx;
        float cy = y + 1.12F;
        for (int k = 0; k < 2; k++) {
            // 1번째 타격 : t 0.00~0.58 · 2번째 타격 : t 0.34~1.00 (빠른 2연타)
            float lt = clamp01((t - k * 0.34F) / 0.62F);
            if (lt <= 0.005F) continue;
            float fd = fadeP(lt, 1.15F);
            if (fd <= 0.012F) continue;
            float prog = easeOutC(Math.min(1F, lt / 0.38F));
            int col = (k == 0) ? c1 : c2;          // 보라 → 청백 교차
            int colB = (k == 0) ? c2 : c1;
            float lat = (k == 0 ? -0.22F : 0.22F);
            float cx = x + fwx * (len * 0.5F) + px * lat * 0.0F;
            float cz = z + fwz * (len * 0.5F) + pz * lat * 0.0F;
            float skew = (k == 0 ? 0.10F : -0.10F);
            float fxk = fwx + rgx * skew, fzk = fwz + rgz * skew;
            float fl = (float) Math.sqrt(fxk * fxk + fzk * fzk);
            fxk /= fl; fzk /= fl;
            // 세로 평면 — 꼬리 → 촉 (2열)
            planeQuad(vt, m, cx, cy + (k == 0 ? -0.06F : 0.06F), cz, fxk, 0F, fzk, 0F, 1F, 0F, len * 0.52F, 0.46F, 0F, colB, (int) (fd * 145F), 0F, 0F, 1F, 1F);
            planeQuad(vt, m, cx, cy + (k == 0 ? -0.06F : 0.06F), cz, fxk, 0F, fzk, 0F, 1F, 0F, len * 0.52F * (0.50F + 0.50F * prog), 0.34F, 0F, col, (int) (fd * 245F), 0F, 0F, 1F, 1F);
            planeQuad(vt, m, cx, cy + (k == 0 ? -0.06F : 0.06F), cz, fxk, 0F, fzk, 0F, 1F, 0F, len * 0.52F, 0.10F, 0F, 0xFFFBE8, (int) (fd * 235F), 0F, 0F, 1F, 1F);
            // 가로 평면 — 살짝 얇게 교차
            planeQuad(vt, m, cx, cy + (k == 0 ? -0.06F : 0.06F), cz, fxk, 0F, fzk, px, 0F, pz, len * 0.50F, 0.26F, 0F, col, (int) (fd * 215F), 0F, 0F, 1F, 1F);
            planeQuad(vt, m, cx, cy + (k == 0 ? -0.06F : 0.06F), cz, fxk, 0F, fzk, px, 0F, pz, len * 0.50F, 0.085F, 0F, 0xFFFBE8, (int) (fd * 215F), 0F, 0F, 1F, 1F);
            // 촉 섬광 — 찌르기 끝점
            float tipx = x + fxk * len + rgx * (k == 0 ? -0.14F : 0.14F);
            float tipz = z + fzk * len + rgz * (k == 0 ? -0.14F : 0.14F);
            float fs = 1.05F * (0.65F + 0.55F * prog);
            camQuad(vf, m, tipx, cy, tipz, cr, cu, fs * 0.55F, fs, 0F, col, (int) (fd * 245F));
            camQuad(vf, m, tipx, cy, tipz, cr, cu, fs * 0.28F, fs * 0.62F, 0F, 0xFFFBE8, (int) (fadeP2(lt) * 240F));
            camQuad(vsp, m, tipx, cy, tipz, cr, cu, 0.62F, 0.62F, 0.5F + lt * 3F, colB, (int) (fd * 220F));
        }
        // 발밑 잔류 링
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        discRot(vsh, m, x + fwx * 0.8F, y + 0.08F, z + fwz * 0.8F, 0.45F + 0.75F * easeOutC(t), t * 2F, c1, (int) (fadeP(t, 1.2F) * 130F));
    }

    private static float fadeP2(float t) { return fadeP(t, 1.7F); }

    // ── 17) 도적 · 그림자 이동 — 출발 잔상 수축 + 5칸 이동 경로 암자색 그림자 리본 (도착 호 제거) ──
    private static void drawLv5RDash(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                     float R, int c1, int c2, Vector3f cr, Vector3f cu) {
        float fadeAll = fadeP(t, 1.1F);
        if (fadeAll <= 0.012F) return;
        float len = Math.max(2.0F, R);
        float px = -fwz, pz = fwx;
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        // 1) 출발 잔상 수축 — 작아지는 암자색 링 + 기둥
        float e = easeOutC(t);
        discRot(vsh, m, x, y + 0.09F, z, 1.6F - 1.35F * e, t * 6F, c1, (int) (fadeAll * 230F));
        discRot(vsh, m, x, y + 0.10F, z, 0.9F - 0.75F * e, -t * 5F, c2, (int) (fadeAll * 190F));
        lv5Pillar(vp, m, x, y + 0.05F, y + 2.4F - 1.4F * e, z, cr, 0.42F, c1, (int) (fadeAll * 215F));
        lv5Pillar(vp, m, x, y + 0.05F, y + 2.0F - 1.2F * e, z, cr, 0.18F, c2, (int) (fadeAll * 185F));
        // 2) 5칸 이동 경로 — 암자색 그림자 리본 (바닥면 + 두 세로 벽면), 앞→뒤로 그려지는 prog
        float prog = easeOutC(Math.min(1F, t / 0.42F));
        float rl = len * prog;
        float midx = x + fwx * rl * 0.5F, midz = z + fwz * rl * 0.5F;
        float halfW0 = 0.28F + 0.16F * (float) Math.sin(Math.PI * Math.min(1F, t * 1.2F));
        int ribbonCol = 0x2A1048;
        planeQuad(vrb, m, midx, y + 0.07F, midz, fwx, 0F, fwz, px, 0F, pz, rl * 0.5F, halfW0 * 2.6F, 0F, ribbonCol, (int) (fadeAll * 210F), 0F, 0F, 1F, 1F);
        planeQuad(vrb, m, midx, y + 0.08F, midz, fwx, 0F, fwz, px, 0F, pz, rl * 0.5F, halfW0 * 1.4F, 0F, c1, (int) (fadeAll * 220F), 0F, 0F, 1F, 1F);
        planeQuad(vrb, m, midx, y + 0.09F, midz, fwx, 0F, fwz, px, 0F, pz, rl * 0.5F, halfW0 * 0.55F, 0F, c2, (int) (fadeAll * 235F), 0F, 0F, 1F, 1F);
        // 세로 커튼(그림자 잔상 벽면) — 경로를 따라 0.5~1.8 높이
        planeQuad(vrb, m, midx, y + 0.95F, midz, fwx, 0F, fwz, 0F, 1F, 0F, rl * 0.5F, 0.62F + 0.2F * (float) Math.sin(Math.PI * t), 0F, c1, (int) (fadeAll * 150F), 0F, 0F, 1F, 1F);
        planeQuad(vrb, m, midx, y + 0.70F, midz, fwx, 0F, fwz, 0F, 1F, 0F, rl * 0.5F, 0.30F, 0F, c2, (int) (fadeAll * 170F), 0F, 0F, 1F, 1F);
        // 경로 따라 남는 그림자 기둥 잔상 4개
        for (int k = 0; k < 4; k++) {
            float s = (k + 0.5F) / 4F * prog;
            if (s <= 0.02F) continue;
            float gx = x + fwx * len * s, gz = z + fwz * len * s;
            lv5Pillar(vp, m, gx, y + 0.05F, y + 1.2F + 0.5F * h01(k + 71), gz, cr, 0.26F, k % 2 == 0 ? c1 : ribbonCol, (int) (fadeAll * 190F));
            lv5Pillar(vp, m, gx, y + 0.05F, y + 1.0F, gz, cr, 0.12F, c2, (int) (fadeAll * 165F));
        }
        // 3) 2026-12-25 형락님 — 도착 지점(y+1.05)에 위로 붕 뜨던 옛 초승달 참격 호(slashRibbon)와 도착 섬광은
        //    완전히 제거했다. 이제 「출발 잔상 수축 + 5칸 그림자 리본 + 경로 그림자 기둥」만 남는다.
    }

    // ── 18) 도적 · 암습 — aux<0.5 출발지(그림자 링 수축) · aux≥0.5 적 등 뒤 도착(순간이동 기둥 + 붉은/보라 표식) ──
    private static void drawLv5RAmbush(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                       float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                       float R, int c1, int c2, float aux, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 1.25F);
        if (fade <= 0.012F) return;
        VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
        VertexConsumer vrb = bs.getBuffer(type(TEX_LV5_RIBBON));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        VertexConsumer vsp = bs.getBuffer(type(TEX_CRITSPARK));
        VertexConsumer vsq = bs.getBuffer(type(TEX_SQ_FRAME));
        VertexConsumer vsf = bs.getBuffer(type(TEX_SQ_FILL));
        if (aux < 0.5F) {
            // 출발지 — 암자색 그림자 링(안으로 수축) + 검기 수축 + 코어 플래시
            float e = easeOutC(t);
            discRot(vsh, m, x, y + 0.09F, z, 1.9F - 1.65F * e, t * 5F, c1, (int) (fade * 235F));
            discRot(vsh, m, x, y + 0.10F, z, 1.1F - 0.95F * e, -t * 4F, c2, (int) (fade * 195F));
            frameQuad(vsq, m, x, y + 0.11F, z, 1.3F - 1.05F * e, c2, (int) (fade * 220F));
            lv5Spiral(vrb, m, x, y + 0.10F, z, 0F, 1F, 0F, 2.3F, 1.15F, 0.18F, 1.35F, t * 8F, 0.19F, 1F, c1, 0.85F * fade, 0.3F);
            lv5Spiral(vrb, m, x, y + 0.20F, z, 0F, 1F, 0F, 1.9F, 0.95F, 0.15F, 1.1F, -t * 9F + 1.6F, 0.16F, 1F, c2, 0.80F * fade, 0.3F);
            float fs = 0.95F * (0.55F + 0.62F * e);
            camQuad(vf, m, x, y + 1.05F, z, cr, cu, fs, fs, t * 4F, c1, (int) (fade * 235F));
            camQuad(vsp, m, x, y + 1.05F, z, cr, cu, 0.62F, 0.62F, 0.4F + t * 2.6F, c2, (int) (fade * 220F));
        } else {
            // 적 등 뒤 도착 — 굵은 순간이동 기둥(암자→청백) + 붉은/보라 표식(사각 조준 프레임 + X자 섬광)
            float e = easeOutC(t);
            lv5Pillar(vp, m, x, y + 0.05F, y + 3.4F, z, cr, 0.62F, c1, (int) (fade * 225F));
            lv5Pillar(vp, m, x, y + 0.05F, y + 3.9F, z, cr, 0.30F, c2, (int) (fade * 215F));
            lv5Pillar(vp, m, x, y + 0.05F, y + 4.2F, z, cr, 0.12F, 0xFFF2F8, (int) (fade * 235F));
            // 붉은/보라 표식 — 바닥 사각 프레임(표적 표식) + 회전하는 이중 링
            int markRed = 0xFF2D4E;
            frameQuad(vsq, m, x, y + 0.12F, z, 1.25F, markRed, (int) (fade * 240F));
            frameQuad(vsq, m, x, y + 0.13F, z, 0.86F, c2, (int) (fade * 225F));
            flatQuad(vsf, m, x, y + 0.11F, z, 1.25F, 1.25F, markRed, (int) (fade * 120F));
            discRot(vsh, m, x, y + 0.10F, z, 0.5F + 1.5F * e, t * 5F, markRed, (int) (fade * 225F));
            discRot(vsh, m, x, y + 0.09F, z, 0.35F + 1.05F * e, -t * 4F, c2, (int) (fade * 190F));
            lv5Spiral(vrb, m, x, y + 0.12F, z, 0F, 1F, 0F, 2.8F, 0.95F, 0.22F, 1.3F, t * 7F, 0.21F, 1F, markRed, 0.86F * fade, 0.35F);
            lv5Spiral(vrb, m, x, y + 0.30F, z, 0F, 1F, 0F, 2.4F, 0.75F, 0.18F, 1.05F, -t * 8F + 2.0F, 0.17F, 1F, c2, 0.80F * fade, 0.35F);
            // X자 섬광(처형 표식)
            float fs = 1.45F * (0.62F + 0.48F * e);
            camQuad(vf, m, x, y + 1.15F, z, cr, cu, fs, fs * 0.14F, 0.72F + t * 0.6F, markRed, (int) (fade * 240F));
            camQuad(vf, m, x, y + 1.15F, z, cr, cu, fs, fs * 0.14F, -0.72F - t * 0.6F, c2, (int) (fade * 240F));
            camQuad(vf, m, x, y + 1.15F, z, cr, cu, fs * 0.52F, fs * 0.52F, t * 3F, markRed, (int) (fade * 220F));
            camQuad(vsp, m, x, y + 1.15F, z, cr, cu, 0.85F, 0.85F, 0.3F + t * 2.4F, c2, (int) (fade * 225F));
        }
    }

    // ── 19) 도적 · 연막 — aux<0.5 3D 볼륨 연막 구름 확산 + 은신 오라 · aux≥0.5 은신 타격 연기 폭발 ──
    private static void drawLv5RVeil(MultiBufferSource.BufferSource bs, Matrix4f m, float t,
                                     float x, float y, float z, float fwx, float fwz, float rgx, float rgz,
                                     float R, int c1, int c2, float aux, Vector3f cr, Vector3f cu) {
        float fade = fadeP(t, 0.95F);
        if (fade <= 0.012F) return;
        VertexConsumer vsm = bs.getBuffer(type(TEX_SMOKE));
        VertexConsumer vsh = bs.getBuffer(type(TEX_SHOCKRING));
        VertexConsumer vf = bs.getBuffer(type(TEX_FLASH));
        VertexConsumer vring = bs.getBuffer(type(TEX_LV5_RUNE));
        if (aux < 0.5F) {
            // 1) 바닥 연막 고리 — 회전하는 자주/회보라 마법진 + 퍼지는 연기 링
            float e = easeOutC(Math.min(1F, t / 0.55F));
            discRot(vring, m, x, y + 0.09F, z, R * (0.45F + 0.62F * e), t * 1.4F, c2, (int) (fade * 175F));
            discRot(vsh, m, x, y + 0.08F, z, R * (0.35F + 0.85F * e), -t * 2.2F, c1, (int) (fade * 170F));
            discRot(vsh, m, x, y + 0.07F, z, R * (0.20F + 0.55F * e), t * 2.6F, c2, (int) (fade * 140F));
            // 2) 3D 볼륨 연막 구름 — 22개 빌보드 덩어리가 바닥→위로 부풀며 확산
            int N = 22;
            for (int k = 0; k < N; k++) {
                float a = k * LV5_PI2 / N + h01(k + 11) * 0.55F + t * 0.55F;
                float rr = R * (0.12F + 0.95F * h01(k + 23)) * (0.30F + 0.85F * e);
                float hh = 0.25F + (0.35F + 1.55F * h01(k + 37)) * (0.35F + 0.75F * e) + 0.35F * t;
                float sz = (0.55F + 0.95F * h01(k + 47)) * (0.45F + 0.72F * e);
                float px = x + (float) Math.cos(a) * rr, pz = z + (float) Math.sin(a) * rr;
                int col = (k % 3 == 0) ? c2 : ((k % 3 == 1) ? 0x8E86A8 : 0x6B6385);
                float al = fade * (0.55F + 0.45F * h01(k + 59)) * 235F;
                camQuad(vsm, m, px, y + hh, pz, cr, cu, sz, sz, h01(k + 67) * 6F + t * 0.9F, col, (int) al);
                if ((k & 1) == 0) {
                    camQuad(vsm, m, px, y + hh + 0.1F, pz, cr, cu, sz * 0.62F, sz * 0.62F, -h01(k + 73) * 5F - t * 0.7F, 0xB9A8E6, (int) (al * 0.55F));
                }
            }
            // 3) 은신 버프 오라 — 발밑에서 피어오르는 얇은 자주빛 기둥 + 상승 입자
            VertexConsumer vp = bs.getBuffer(type(TEX_LV5_PILLAR));
            lv5Pillar(vp, m, x, y + 0.06F, y + 2.3F, z, cr, 0.55F, c1, (int) (fade * 150F));
            lv5Pillar(vp, m, x, y + 0.06F, y + 2.0F, z, cr, 0.24F, c2, (int) (fade * 140F));
            VertexConsumer vm = bs.getBuffer(type(TEX_PORTAL_MOTE));
            for (int k = 0; k < 14; k++) {
                float a = h01(k + 301) * LV5_PI2 + t * 1.8F;
                float rad = R * (0.25F + 0.6F * h01(k + 311));
                float ph = frac(t * 1.3F + h01(k + 321));
                float sz = 0.12F + 0.08F * h01(k + 331);
                camQuad(vm, m, x + (float) Math.cos(a) * rad, y + 0.15F + ph * 1.9F, z + (float) Math.sin(a) * rad, cr, cu, sz, sz, 0F, k % 2 == 0 ? c2 : c1, (int) (fade * (float) Math.sin(Math.PI * ph) * 225F));
            }
        } else {
            // 은신 타격 연기 폭발 — 중심에서 터지며 사방으로 퍼지는 연기 + 백자 플래시 + 충격 링
            float e = easeOutC(t);
            int N = 18;
            for (int k = 0; k < N; k++) {
                float a = k * LV5_PI2 / N + h01(k + 111) * 0.5F;
                float rr = (0.35F + 0.85F * h01(k + 123)) * (0.5F + 2.3F * e);
                float hh = 1.05F + (h01(k + 137) - 0.35F) * 0.9F + 0.65F * t;
                float sz = (0.42F + 0.55F * h01(k + 147)) * (0.55F + 0.75F * e);
                int col = (k % 3 == 0) ? c2 : ((k % 3 == 1) ? 0x9A92B4 : 0x746C90);
                camQuad(vsm, m, x + (float) Math.cos(a) * rr, y + hh, z + (float) Math.sin(a) * rr, cr, cu, sz, sz, h01(k + 157) * 6F + t * 1.6F, col, (int) (fade * 235F));
            }
            camQuad(vf, m, x, y + 1.05F, z, cr, cu, 1.6F * (1F - 0.25F * t), 1.6F * (1F - 0.25F * t), 0.3F + t * 1.4F, c2, (int) (fade * 235F));
            camQuad(vf, m, x, y + 1.05F, z, cr, cu, 0.85F, 0.85F, -t * 1.1F, 0xFFF4FF, (int) (fadeP(t, 1.6F) * 235F));
            discRot(vsh, m, x, y + 0.10F, z, 0.45F + 1.9F * e, t * 4F, c1, (int) (fade * 225F));
            discRot(vsh, m, x, y + 0.11F, z, 0.35F + 1.2F * e, -t * 3F, c2, (int) (fade * 190F));
        }
    }
}
