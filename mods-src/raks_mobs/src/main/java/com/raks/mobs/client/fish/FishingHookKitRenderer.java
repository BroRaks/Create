package com.raks.mobs.client.fish;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.raks.mobs.RaksMobs;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.FishingHook;
import net.minecraft.world.phys.Vec3;

/**
 * 🎣 낚싯대 커스텀 키트 인월드 렌더러 (2026-12-28) — EntityType.FISHING_BOBBER 에 등록해 바닐라 찌 렌더를 대체한다.
 *
 *   · 찌: 파츠 아이콘(32×32)을 카메라 빌보드(0.5배)로 — 내 찌는 장착 찌(fishing_parts_v2 equip.bobber),
 *         다른 플레이어의 찌는 서버가 동기화한 그 플레이어의 장착 찌(FishingRodTipPos.PLAYER_PARTS).
 *         동기화 값이 아직 없을 때만 기본 외형(bobber_basic)으로 폴백. 입질(DATA_BITING) 중에는 살짝 흔들림.
 *         ★ 찌 스프라이트의 아랫변이 정확히 FishingHook 엔티티 좌표(수면, local y=0)에 닿도록 그린다 — 바닐라처럼 중심을
 *           수면에 두면 찌가 반쯤 물에 잠겨 보이고 물고기 입질 지점(훅 좌표)과 시각 위치가 어긋났다(2026-12-28 형락님 제보).
 *   · 바늘: 찌 아래 0.30블록에 hook_*.png 스프라이트(0.25배).
 *   · 낚싯줄: 바닐라와 같은 포물선 사그라짐 16분절 — 단, RenderType.lines() 로 '독립 선분'(32정점)을 쓴다.
 *            RenderType.lineStrip() 공유 버퍼는 여러 찌의 낚싯줄을 한 폴리라인으로 이어 붙여
 *            내 줄이 다른 플레이어의 찌·손과 V자로 이어지는 버그(2026-12-28 제보)가 있었다.
 *   · 시작점: 1순위 = 실제로 그려진 모델 팁 캡처(FishingRodTipPos.anchoredTipOrNull — ItemRendererMixin 이 손 렌더 포즈를 기록 ·
 *            1인칭 sway·스윙·장착 딥·3인칭 팔 포즈 포함 1:1) → 폴백 = 정적 1인칭 계산(firstPersonTipOrNull) → 3인칭 손(thirdPersonHand).
 *            남의 찌에는 내 팁·파츠를 절대 쓰지 않는다.
 *   · 형광 전자찌(bobber_led): 풀브라이트(LightTexture.FULL_BRIGHT) + 가산 발광 글로우 쿼드 RenderType.eyes(글로우 텍스처).
 *   · 텍스처: assets/raks_mobs/textures/entity/{bobber_*,hook_*}.png (fishing_parts 20종 중 10장) + bobber_led_glow.png.
 */
public class FishingHookKitRenderer extends EntityRenderer<FishingHook> {
    private static final String[] BOBBERS = { "bobber_basic", "bobber_hole", "bobber_bar", "bobber_led", "bobber_carbon" };
    private static final String[] HOOKS = { "hook_iron", "hook_barbed", "hook_double", "hook_carbon", "hook_titanium" };
    private static final String[] LINES = { "line_nylon", "line_mono", "line_pe", "line_fluoro", "line_titanium" };
    /** 줄 16분절 — 각 분절을 LINES(2정점)로 따로 그린다(RenderType.lines = VertexFormat.Mode.LINES). */
    private static final int SEGMENTS = 16;

    public FishingHookKitRenderer(EntityRendererProvider.Context ctx) {
        super(ctx);
    }

    @Override
    public ResourceLocation getTextureLocation(FishingHook entity) {
        return tex("bobber_basic");
    }

    private static ResourceLocation tex(String name) {
        return ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/entity/" + name + ".png");
    }

    /** 남의 찌·줄을 그릴 때, 소유자가 관전·투명 상태이고 보는 본인이 관전자가 아니면 숨긴다. */
    private static boolean isHiddenOwner(Minecraft mc, Player owner) {
        try {
            if (!(owner.isSpectator() || owner.isInvisible())) return false;
            return mc == null || mc.player == null || !mc.player.isSpectator();
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static String normalized(String name, String[] allowed, String fallback) {
        if (name != null) {
            for (String s : allowed) if (s.equals(name)) return name;
        }
        return fallback;
    }

    @Override
    public void render(FishingHook hook, float entityYaw, float partialTick, PoseStack poseStack,
                       MultiBufferSource buffer, int packedLight) {
        Player owner = hook.getPlayerOwner();
        if (owner == null) return;
        Minecraft mc = Minecraft.getInstance();
        boolean local = mc != null && owner == mc.player;
        // 👻 2026-12-29 — 관전 모드(또는 투명) 플레이어의 낚싯줄·찌·바늘은 타 플레이어에게 그리지 않는다.
        //   (형락님 제보: "관전모드인데 사람들이 나보인데" — 관전 중에도 남아 있는 찌·줄이 남에게 보이던 것 차단)
        if (!local && isHiddenOwner(mc, owner)) return;
        // 소유자별 처리 — 내 찌는 내 장착 파츠(찌·바늘·줄), 다른 플레이어의 찌는 서버가 동기화한 그 플레이어의 장착 파츠.
        //   (2026-12-29 — 예전에는 타 플레이어가 항상 기본 외형 고정이라 파츠를 바꿔도 본인에게만 보였다.)
        //   동기화 값이 아직 없을 때만 기본 외형(bobber_basic · hook_iron · line_nylon)으로 폴백한다.
        String[] other = null;
        if (!local) {
            try { other = FishingRodTipPos.playerPartsOrNull(String.valueOf(owner.getUUID())); } catch (Throwable ignored) {}
        }
        String bobber = local
                ? normalized(FishingRodTipPos.localBobber, BOBBERS, "bobber_basic")
                : normalized(other != null && other.length > 0 ? other[0] : null, BOBBERS, "bobber_basic");
        String hookName = local
                ? normalized(FishingRodTipPos.localHook, HOOKS, "hook_iron")
                : normalized(other != null && other.length > 2 ? other[2] : null, HOOKS, "hook_iron");
        String lineName = local
                ? normalized(FishingRodTipPos.localLine, LINES, "line_nylon")
                : normalized(other != null && other.length > 1 ? other[1] : null, LINES, "line_nylon");
        boolean led = "bobber_led".equals(bobber);
        try {
            // ── ① 낚싯줄 — 독립 선분(LINES) 16개. 버퍼를 다른 찌와 공유해도 선분끼리 절대 이어지지 않는다 ──
            // 2026-12-29 긴급 수정: 소유자 UUID 의 슬롯만(로컬 1P→1P 슬롯, 그 외→3P 슬롯) · TTL · 3.5블록 클램프를
            //   통과한 캡처만 사용하고, 아니면 owner 기반 수학 폴백 → 최후 눈 앞 0.35블록. (하늘 솟구침·주변 유저 줄 오염 차단)
            Vec3 hand = FishingRodTipPos.resolveTipOrNull(owner, partialTick);
            if (hand == null) hand = FishingRodTipPos.safeFallback(owner, partialTick);
            Vec3 hookTop = hook.getPosition(partialTick).add(0.0, 0.25, 0.0);
            float dx = (float) (hand.x - hookTop.x);
            float dy = (float) (hand.y - hookTop.y);
            float dz = (float) (hand.z - hookTop.z);
            int col = FishingRodTipPos.lineColor(lineName);
            int r = (col >> 16) & 0xFF, g = (col >> 8) & 0xFF, b = col & 0xFF;
            PoseStack.Pose linePose = poseStack.last();
            VertexConsumer lineBuf = buffer.getBuffer(RenderType.lines());
            for (int i = 0; i < SEGMENTS; i++) {
                float f0 = i / (float) SEGMENTS;
                float f1 = (i + 1) / (float) SEGMENTS;
                stringSegment(dx, dy, dz, lineBuf, linePose, f0, f1, r, g, b);
            }

            // ── ② 찌 (카메라 빌보드 · 0.5배 스케일 · 아랫변 = 훅 좌표(수면) local y=0) ──
            float bob = 0.0F;
            try {
                if (hook.isInWater()) {
                    // 물 위에 떠 있을 때 미세한 상하 흔들림
                    bob = 0.02F * Mth.sin((hook.tickCount + partialTick) * 0.35F);
                }
            } catch (Throwable ignored) {}
            poseStack.pushPose();
            try {
                poseStack.translate(0.0, bob, 0.0);
                poseStack.scale(0.5F, 0.5F, 0.5F);
                try { poseStack.mulPose(this.entityRenderDispatcher.cameraOrientation()); } catch (Throwable ignored) {}
                PoseStack.Pose bp = poseStack.last();
                int light = led ? LightTexture.FULL_BRIGHT : packedLight;
                VertexConsumer bobBuf = buffer.getBuffer(RenderType.entityCutoutNoCull(tex(bobber)));
                // x −0.5..0.5 · y 0..1 (아랫변 local y=0 → 월드 훅 좌표), 텍스처 v=1 이 아래
                billboardQuad(bobBuf, bp, light, 0.0F, 1.0F);
            } finally {
                poseStack.popPose();
            }

            // ── ②-b 형광 전자찌 LED 발광 — 풀브라이트 가산 글로우(낮/밤 모두 불빛) ──
            if (led) {
                float pulse = 0.86F + 0.14F * Mth.sin((hook.tickCount + partialTick) * 0.55F);
                float glowScale = 0.72F * pulse;
                poseStack.pushPose();
                try {
                    poseStack.translate(0.0, bob + 0.36F, 0.0);
                    poseStack.scale(glowScale, glowScale, glowScale);
                    try { poseStack.mulPose(this.entityRenderDispatcher.cameraOrientation()); } catch (Throwable ignored) {}
                    PoseStack.Pose gp = poseStack.last();
                    VertexConsumer glowBuf = buffer.getBuffer(RenderType.eyes(tex("bobber_led_glow")));
                    billboardQuad(glowBuf, gp, LightTexture.FULL_BRIGHT, -0.5F, 0.5F);
                    // 작은 반짝임(중심 하이라이트) — 더 작고 밝은 두 번째 글로우
                    poseStack.scale(0.45F, 0.45F, 0.45F);
                    PoseStack.Pose gp2 = poseStack.last();
                    billboardQuad(glowBuf, gp2, LightTexture.FULL_BRIGHT, -0.5F, 0.5F);
                } finally {
                    poseStack.popPose();
                }
            }

            // ── ③ 바늘 (찌 아래 0.30블록 · 0.25배) ──
            poseStack.pushPose();
            try {
                poseStack.translate(0.0, -0.30F + bob, 0.0);
                poseStack.scale(0.25F, 0.25F, 0.25F);
                try { poseStack.mulPose(this.entityRenderDispatcher.cameraOrientation()); } catch (Throwable ignored) {}
                PoseStack.Pose hp = poseStack.last();
                VertexConsumer hookBuf = buffer.getBuffer(RenderType.entityCutoutNoCull(tex(hookName)));
                billboardQuad(hookBuf, hp, led ? LightTexture.FULL_BRIGHT : packedLight, -0.5F, 0.5F);
            } finally {
                poseStack.popPose();
            }
        } catch (Throwable t) {
            // 렌더 실패가 클라를 죽이지 않게 — 첫 1회만 로그
            if (!warned) {
                warned = true;
                RaksMobs.LOGGER.error("[raks_mobs] FishingHookKitRenderer 오류", t);
            }
        }
    }

    private static boolean warned = false;

    /**
     * 카메라 정면 빌보드 사각형 1장 — x 는 −0.5..0.5, y 는 yBot..yTop (로컬, 스케일 적용 전).
     * 텍스처 uv 는 윗변이 v=0, 아랫변이 v=1.
     */
    private static void billboardQuad(VertexConsumer vc, PoseStack.Pose pose, int light, float yBot, float yTop) {
        vertex(vc, pose, light, 0.0F, yBot, 0, 1);
        vertex(vc, pose, light, 1.0F, yBot, 1, 1);
        vertex(vc, pose, light, 1.0F, yTop, 1, 0);
        vertex(vc, pose, light, 0.0F, yTop, 0, 0);
    }

    private static void vertex(VertexConsumer vc, PoseStack.Pose pose, int light, float x, float y, int u, int v) {
        vc.addVertex(pose, x - 0.5F, y, 0.0F)
                .setColor(-1)
                .setUv((float) u, (float) v)
                .setOverlay(OverlayTexture.NO_OVERLAY)
                .setLight(light)
                .setNormal(pose, 0.0F, 1.0F, 0.0F);
    }

    /**
     * 바닐라 FishingHookRenderer.stringVertex 와 같은 포물선 식의 한 '선분'을 독립된 두 정점(LINES)으로 그린다.
     *   바닐라: x = dx·f, y = dy·(f² + f)·0.5 + 0.25, z = dz·f   (f=0 이 훅, f=1 이 손 = dx·1, dy·1+0.25)
     *   ★ 2026-12-28 이식 오류 수정: y = (dy·f·f + f)·0.5 + 0.25 로 잘못 옮겨 손 끝이 dy 의 절반 높이에서 멈춰
     *     낚싯줄이 낚싯대 팁에 닿지 않던 버그(사진의 팁 어긋남) — 바닐라 식 dy·(f²+f) 로 바로잡았다.
     */
    private static void stringSegment(float dx, float dy, float dz, VertexConsumer vc, PoseStack.Pose pose,
                                      float f0, float f1, int r, int g, int b) {
        float x0 = dx * f0;
        float y0 = (dy * (f0 * f0 + f0)) * 0.5F + 0.25F;
        float z0 = dz * f0;
        float x1 = dx * f1;
        float y1 = (dy * (f1 * f1 + f1)) * 0.5F + 0.25F;
        float z1 = dz * f1;
        float sx = x1 - x0;
        float sy = y1 - y0;
        float sz = z1 - z0;
        float len = Mth.sqrt(sx * sx + sy * sy + sz * sz);
        if (len > 1.0E-6F) {
            sx /= len; sy /= len; sz /= len;
        } else {
            sx = 0.0F; sy = 1.0F; sz = 0.0F;
        }
        vc.addVertex(pose, x0, y0, z0).setColor(r, g, b, 255).setNormal(pose, sx, sy, sz);
        vc.addVertex(pose, x1, y1, z1).setColor(r, g, b, 255).setNormal(pose, sx, sy, sz);
    }
}
