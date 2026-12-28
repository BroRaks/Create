package com.raks.mobs.client.fish;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import com.raks.mobs.RaksMobs;
import com.raks.mobs.fish.FishItems;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.ArmedModel;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.client.renderer.entity.layers.ItemInHandLayer;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.BlockPos;
import net.minecraft.util.Mth;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.neoforged.neoforge.client.event.RenderHandEvent;
import org.joml.Matrix4f;
import org.joml.Vector3f;
import software.bernie.geckolib.cache.object.BakedGeoModel;
import software.bernie.geckolib.cache.object.GeoQuad;
import software.bernie.geckolib.cache.object.GeoVertex;
import software.bernie.geckolib.model.GeoModel;
import software.bernie.geckolib.renderer.GeoObjectRenderer;
import software.bernie.geckolib.renderer.GeoRenderer;
import software.bernie.geckolib.renderer.layer.GeoRenderLayer;

/**
 * 🐟 낚시 3D 물고기 22종 렌더 — "cm 실제 크기 비례" 3D 모델.
 *
 *   ① 손에 들고 있을 때 (3인칭 · F5 · 다른 플레이어 시점)
 *        ItemInHandLayerMixin → overrideHeldItem(): 바닐라 2D 아이콘 대신 3D 물고기 모델을
 *        한 손에 세워 든다(머리 위, 꼬리 아래). 크기는 그 물고기의 fish_size(cm) 그대로 — S = worldLen/(Lz/16).
 *   ② 1인칭으로 들고 있을 때
 *        RenderHandEvent → handleFirstPerson(): 같은 3D 물고기를 화면 오른손 앞에 세워 든다(cm 비례, 큰 물고기는 손을 앞으로 뻗는다).
 *   ③ 우클릭 양손 번쩍 자랑(show_off · 6초)
 *        서버 FishShowHandler 가 시작 → FishShowClientState 에 표시.
 *        · 3인칭: PlayerModelMixin → FishShowPose (양팔 −190°·벌림 ±14°·머리 −12°·허리 −4°)
 *                 + renderShowOff() — 머리 위 2.20블록(+큰 물고기 추가 상승)에 물고기를 "cm 비례 스케일"로 번쩍 들어 올려
 *                   좌우로 살짝 흔들며(swing 애니) 보여 준다(= 이만한 크기 잡았다 자랑).
 *        · 1인칭: handleFirstPerson() 이 트로피 뷰 — 들어 올린 물고기를 화면 위쪽에 크게 보여 준다(거리만 크기에 맞춰 물러남).
 *        · 자랑 중에는 손에 든 2D 아이콘/3D 물고기를 숨긴다.
 */
public final class Fish3DRenderer {
    private static final float TAU = (float) (Math.PI * 2.0);
    private static final float PLAYER_MODEL_SCALE = 0.9375F;
    /**
     * 🐟 머리 위 만세 들기 높이 기준 (2026-12-29 형락님 "두 손 위에 물고기 배가 닿아 얹힌 느낌 · 머리 관통 금지" — 바운딩 박스 실측).
     *
     *   HumanoidModel(1.21.1) 박스 실측 (PlayerRenderer scale 0.9375 · translate(0,-1.501,0) · 모델 32px = 1.875블록):
     *     · 머리 꼭대기 = y 1.875 (model y −8px) · 겉층 모자(hat, +0.5px) 꼭대기 = 1.904 · 머리/모자 반폭 = 4.5px = 0.264블록
     *     · 만세 팔(FishShowPose ARM_X −190° · ARM_Z ±14° · wob ±0.03rad): rightArm 큐브(로컬 y −2..10, z ±2)를 돌린
     *       최고점 = y 1.911블록(오른손) / 1.883(왼손) · 손바닥 중심 1.866 — 2026-12-29 이전 상수 2.20 은 손끝보다 +0.29,
     *       큰 물고기는 sizeLift 까지 더해져 +0.45 이상 허공에 떠 있었다(제보 사진 1108·1109).
     *   → 이제 "물고기 배 밑면(모델 minY = 0 · bottomPx 보정)이 만세 손끝에 딱 얹히는 높이"로 정렬한다:
     *       bellyY = max(손끝 + SHOW_HAND_GAP + sizeLift,  머리/모자 꼭대기 + 머리 반폭·tan|rollW| + 0.01)
     *     · 2번째 항이 "기울어진(rollW 최대 −8.5°) 물고기 배가 머리/모자 위를 뚫지 않는" 최소 높이를 보장한다.
     *     · 작은 물고기(roll −1.5~−6.5°) → 손끝 + 0.02~0.04블록에 딱 얹힘, 큰 물고기도 손끝에서 0.02~0.07 위 (허공 X).
     *     · 1인칭 트로피 뷰(handleFirstPerson)도 같은 폭 −0.12블록: 0.42 → 0.30.
     */
    private static final float SHOW_HAND_TOP_Y = 1.911F;
    private static final float SHOW_HEAD_TOP_Y = 1.904F;
    private static final float SHOW_HEAD_HALF_W = 0.264F;
    private static final float SHOW_HAND_GAP = 0.02F;
    /** 큰 물고기 추가 여유 — 기존 0.05/블록·상한 0.62 → 0.008/블록·상한 0.05 (손끝 정렬을 망치지 않는 미세 여유만). */
    private static final float SHOW_SIZE_LIFT_PER_BLOCK = 0.008F;
    private static final float SHOW_SIZE_LIFT_MAX = 0.05F;
    /** 1인칭 머리 위 들기 높이(뷰 공간 블록) — 2026-12-29: 0.42 → 0.30 (−0.12블록). */
    private static final float FP_OVERHEAD_Y = 0.30F;
    /** 1인칭 카메라 최대 거리(블록) — 900cm 범고래(1인칭 상한 7.0블록)도 화면을 완전히 가리지 않게 4.4 에서 끊는다. */
    private static final float FP_DIST_MAX = 4.40F;
    /** PlayerRenderer.scale(0.9375) · translate(0,-1.501,0) 뒤 원점 높이(블록) = 1.501 × 0.9375. */
    private static final float M_ORIGIN_Y = 1.501F * PLAYER_MODEL_SCALE;

    private static GeoObjectRenderer<FishAnimatable> renderer;
    private static boolean errorLogged = false;

    private Fish3DRenderer() {}

    /**
     * GeoObjectRenderer 기본 preRender 는 블록 중앙 보정(+0.5, +0.51, +0.5)을 넣는다.
     * 물고기는 손·머리 위 앵커를 우리가 블록 단위로 직접 잡으므로 그 보정을 생략한다.
     */
    private static final class FishObjectRenderer extends GeoObjectRenderer<FishAnimatable> {
        FishObjectRenderer(GeoModel<FishAnimatable> model) {
            super(model);
        }

        @Override
        public void preRender(PoseStack poseStack, FishAnimatable animatable, BakedGeoModel model,
                              MultiBufferSource bufferSource, VertexConsumer buffer, boolean isReRender,
                              float partialTick, int packedLight, int packedOverlay, int colour) {
            scaleModelForRender(1.0F, 1.0F, poseStack, animatable, model, isReRender, partialTick, packedLight, packedOverlay);
        }

        /**
         * 2026-12-26 형락님 — "꼬리하고 이상함" (청새치 꼬리·지느러미가 검정 네모 판자로 보임) 수정.
         *
         *   물고기 텍스처는 지느러미·꼬리 바깥이 전부 alpha=0(투명)이다. 이 투명 픽셀이 네모 판자로 그려지지 않도록
         *   렌더 타입을 명시적으로 RenderType.entityCutoutNoCull(texture) 로 고정한다(alpha &lt; 0.1 컷아웃 · 뒷면 cull 없음).
         *   GeckoLib GeoModel 기본값도 entityCutoutNoCull 이지만, 다른 모델/설정이 바뀌어도 여기서 항상 보장한다.
         */
        @Override
        public RenderType getRenderType(FishAnimatable animatable, ResourceLocation texture,
                                        MultiBufferSource bufferSource, float partialTick) {
            return RenderType.entityCutoutNoCull(texture);
        }

        /**
         * 2026-12-26 형락님 — "쉐이더 끄면 물고기 검정으로 보임" 수정.
         *
         *   GeckoLib 기본 createVerticesOfQuad 는 (a) 포즈의 normal 행렬을 그대로 통과시켜(스케일 1/S·역회전) 정규화되지 않은
         *   normal 을 넘기고, (b) packedLight 를 그대로 uv2 에 쓴다. 바닐라(쉐이더 OFF) entity 셰이더는
         *     vertexColor = minecraft_mix_light(Light0/1_Direction, Normal, Color) · lightMapColor = texelFetch(Sampler2, UV2/16)
         *   로 색을 곱하므로, normal 이 0/NaN 이거나 UV2(lightmap) 가 0 이면 물고기가 새까맣게(검정 실루엣) 그려진다.
         *   (쉐이더팩이 켜져 있으면 팩이 자체 조명을 써서 가려진다 — 그래서 "쉐이더 끌 때만 검정" 으로 보였다.)
         *
         *   여기서는 버텍스마다 직접 보정해 쓴다:
         *     · normal : 길이 0/비정상/무한대 → (0,1,0) 대체, 그 외는 단위벡터로 정규화.
         *     · light  : packedLight 가 0·비정상이면 실제 주변 밝기(물고기/플레이어 위치의 LevelRenderer.getLightColor)로 보정.
         *     · overlay: 항상 OverlayTexture.NO_OVERLAY (붉은 피격 틴트 방지).
         *     · colour : alpha 는 항상 FF, 0 이면 Color.WHITE(0xFFFFFFFF) 로 대체.
         *   렌더 타입은 GeoModel 기본 그대로 RenderType.entityCutoutNoCull(texture).
         */
        @Override
        public void createVerticesOfQuad(GeoQuad quad, Matrix4f poseState, Vector3f normal, VertexConsumer buffer,
                                         int packedLight, int packedOverlay, int colour) {
            Vector3f n = new Vector3f(normal);
            float len2 = n.lengthSquared();
            if (!(len2 > 1.0E-8F) || !Float.isFinite(len2)) {
                n.set(0.0F, 1.0F, 0.0F);
            } else {
                n.normalize();
            }
            int light = safeLight(packedLight);
            int col = (colour == 0) ? 0xFFFFFFFF : (colour | 0xFF000000);
            int overlay = OverlayTexture.NO_OVERLAY;
            Vector3f vertexPos = new Vector3f();
            GeoVertex[] vertices = quad.vertices();
            for (GeoVertex vertex : vertices) {
                poseState.transformPosition(vertex.position(), vertexPos);
                buffer.addVertex(vertexPos.x(), vertexPos.y(), vertexPos.z(), col, vertex.texU(), vertex.texV(),
                        overlay, light, n.x(), n.y(), n.z());
            }
        }
    }

    /**
     * packedLight(uv2) 보정 — block/sky 두 성분이 모두 0 인 비정상 값이면 실제 주변 밝기로 채운다.
     * FULL_BRIGHT 고정이 아니라 지금 이 자리의 하늘·블록 광원(낮/밤·동굴 그대로)을 쓴다.
     */
    public static int safeLight(int packedLight) {
        int block = (packedLight & 0xFFFF) >> 4;
        int sky = (packedLight >>> 20) & 0xF;
        if (packedLight != 0 && (block > 0 || sky > 0)) return packedLight;
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc != null && mc.level != null) {
                BlockPos pos = null;
                if (mc.player != null) pos = BlockPos.containing(mc.player.getEyePosition(1.0F));
                if (pos != null) {
                    int real = LevelRenderer.getLightColor(mc.level, pos);
                    if (real != 0) return real;
                }
            }
        } catch (Throwable ignored) {}
        return LightTexture.FULL_SKY;   // 최후의 최후 (월드조차 없을 때) — 하늘광 15
    }

    /**
     * 🐟 발광 레이어 (2026-12-29 형락님 "아직도 물고기들 테두리에 투명으로 비치는 버그있어" 수정).
     *
     *   원인: GeckoLib 기본 AutoGlowingGeoLayer 는 `geo_glowing_layer` RenderType — shader rendertype_entity_translucent_emissive ·
     *   TRANSLUCENT 블렌드 · **WRITE_MASK = depth write ON** · **alpha discard 없음** — 으로 *모든 물고기 모델*
     *   (53종 전부, glowmask 가 비어 있는 종 포함)을 한 번 더 그렸다. 그래서 지느러미·꼬리 쿼드 안의 alpha=0 픽셀까지
     *   보이지 않는 깊이를 써서, 물고기 뒤에 나중에 그려지는 수면·지형 일부가 사각형으로 뚫려(하늘이 비쳐) 보였다.
     *   → 여기서는 ① glowmask 에 실제 발광 픽셀이 있는 어종만, ② glowmask PNG 자체를 alpha-cutout RenderType
     *     (entityCutoutNoCull — alpha<0.1 discard · 불투명 픽셀만 depth) 으로, ③ FULL_BRIGHT 로 다시 그린다.
     *     alpha=0 픽셀은 절대 depth 를 쓰지 않는다.
     */
     /** glowmask 에 발광 픽셀이 실제로 있는 어종 (53종 중 4종 — 2026-12-29 QA 실측: anglerfish 2px · dragon_carp 287px · golden_carp 197px · oarfish 20px). */
    private static final java.util.Set<String> GLOW_BASES = java.util.Set.of(
            "fish_anglerfish", "fish_dragon_carp", "fish_golden_carp", "fish_oarfish");

    private static final class FishGlowLayer extends GeoRenderLayer<FishAnimatable> {
        FishGlowLayer(GeoRenderer<FishAnimatable> renderer) {
            super(renderer);
        }

        @Override
        public void render(PoseStack poseStack, FishAnimatable animatable, BakedGeoModel bakedModel, RenderType renderType,
                           MultiBufferSource bufferSource, VertexConsumer buffer, float partialTick, int packedLight, int packedOverlay) {
            try {
                String base = animatable == null ? null : animatable.base();
                if (base == null || !GLOW_BASES.contains(base)) return;
                ResourceLocation glow = ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, "textures/entity/" + base + "_glowmask.png");
                RenderType rt = RenderType.entityCutoutNoCull(glow);
                getRenderer().reRender(bakedModel, poseStack, bufferSource, animatable, rt, bufferSource.getBuffer(rt),
                        partialTick, LightTexture.FULL_BRIGHT, packedOverlay, 0xFFFFFFFF);
            } catch (Throwable ignored) {}
        }
    }

    private static GeoObjectRenderer<FishAnimatable> renderer() {
        if (renderer == null) {
            GeoObjectRenderer<FishAnimatable> r = new FishObjectRenderer(new FishGeoModel());
            r.addRenderLayer(new FishGlowLayer(r));
            renderer = r;
        }
        return renderer;
    }

    /** 3D 물고기 한 마리 렌더 — 현재 poseStack 기준(호출자가 위치·회전·스케일을 잡는다). */
    public static void render(PoseStack pose, String base, boolean swing, MultiBufferSource buffer, int light, float partialTick) {
        if (!FishItems.known(base)) return;
        try {
            GeoObjectRenderer<FishAnimatable> r = renderer();
            r.render(pose, FishAnimatable.of(base, swing), buffer, null, null, safeLight(light), partialTick);
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                RaksMobs.LOGGER.error("[raks_mobs] 3D 물고기 렌더 오류 (" + base + ")", t);
            }
        }
    }

    // ════════════════════════════════════════════════════════════════
    // ① 3인칭 손에 들고 있기 — ItemInHandLayerMixin 에서 호출
    //    반환 true = 바닐라 2D 아이콘 렌더를 취소(우리가 3D 로 그렸거나 자랑 중 숨김).
    // ════════════════════════════════════════════════════════════════
    public static boolean overrideHeldItem(ItemInHandLayer<?, ?> layer, LivingEntity entity, ItemStack stack,
                                           ItemDisplayContext ctx, HumanoidArm arm, PoseStack pose,
                                           MultiBufferSource buffer, int light) {
        if (!FishItems.isFishItem(stack)) return false;
        try {
            // 양손 번쩍 자랑 중 — 손에 든 2D/3D 물고기는 숨긴다(머리 위 renderShowOff 가 그린다).
            if (FishShowClientState.isShowing(entity.getId())) return true;
            // 2026-12-25 형락님 — 플레이어가 물고기를 들면 한 손 세로 들기가 아니라 머리 위 가로 만세 들기.
            //   손 아이템은 숨기고 RenderLivingEvent.Post(renderShowOff)가 머리 위에 가로로 그린다.
            if (entity instanceof Player) return true;
            String base = FishItems.baseOf(stack);
            if (!FishItems.known(base)) return false;

            double cm = FishItems.sizeCmOf(stack);
            float S = FishItems.sizeScale(base, cm);
            float ly = FishItems.lyPx(base);
            float lz = FishItems.lzPx(base);
            float pt = partialTick();

            pose.pushPose();
            try {
                Object pm = layer.getParentModel();
                if (pm instanceof ArmedModel) ((ArmedModel) pm).translateToHand(arm, pose);
                // 바닐라 3인칭 손 기준틀 (ItemInHandLayer 와 같은 변환)
                pose.mulPose(Axis.XP.rotationDegrees(-90.0F));
                pose.mulPose(Axis.YP.rotationDegrees(180.0F));
                pose.translate(arm == HumanoidArm.LEFT ? -0.0625F : 0.0625F, 0.125F, -0.625F);
                // 이 기준틀: +x=플레이어 오른쪽 · +y=정면 · +z=위.
                // 물고기: 머리(−z)를 위로 세우고(+z→아래), 정면에서 옆면이 보이게(x→정면, 등→오른쪽).
                // 손은 꼬리 쪽 35% 지점을 잡는다.
                pose.mulPose(Axis.YP.rotationDegrees(180.0F));
                pose.mulPose(Axis.ZP.rotationDegrees(90.0F));
                // 2026-12-25 수정 — scale 을 먼저! (예전: px 단위 translate 를 scale 앞에 둬서 블록 단위로 해석 → 물고기가 손에서 5~6블록 하늘로 날아갔다)
                //   잡는 지점 p=(0, ly/2, +0.15·Lz) 를 원점(손바닥)으로 보내려면 −p (스케일 뒤라 px 단위 그대로 유효).
                pose.scale(S, S, S);
                pose.translate(0.0F, -ly * 0.5F / 16.0F, -0.15F * lz / 16.0F); // px→블록 (GeckoLib 내부 /16 과 맞춤, 안 나누면 16배 날아감)
                render(pose, base, false, buffer, light, pt);
            } finally {
                pose.popPose();
            }
            return true;
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                RaksMobs.LOGGER.error("[raks_mobs] 3D 물고기 손 렌더 오류", t);
            }
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════
    // ②③ 1인칭 — 손에 들고 있기 / 양손 번쩍 자랑(트로피 뷰)
    //    RenderHandEvent 에서 호출. 반환 true = 바닐라 손 렌더 취소.
    // ════════════════════════════════════════════════════════════════
    public static boolean handleFirstPerson(RenderHandEvent event) {
        ItemStack stack = event.getItemStack();
        if (!FishItems.isFishItem(stack)) return false;
        String base = FishItems.baseOf(stack);
        if (!FishItems.known(base)) return false;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null) return false;
        try {
            boolean left = event.getHand() == InteractionHand.OFF_HAND;
            float sg = left ? -1F : 1F;
            double cm = FishItems.sizeCmOf(stack);
            // 1인칭은 3인칭(WORLD_MAX 10.0)과 따로 상한(FP_WORLD_MAX 7.0)을 쓴다 — 화면을 완전히 가리지 않게
            float worldLen = FishItems.firstPersonLenOf(cm);
            float S = FishItems.firstPersonScale(base, cm);
            float ly = FishItems.lyPx(base);
            float pt = event.getPartialTick();
            FishShowClientState.Show show = FishShowClientState.get(mc.player.getId());
            boolean showing = show != null && event.getHand() == InteractionHand.MAIN_HAND && base.equals(show.base);

            PoseStack ps = event.getPoseStack();
            ps.pushPose();
            try {
                if (showing) {
                    // 양손 번쩍 자랑 — 화면 위쪽으로 치켜든 트로피 뷰 (거리만 크기에 맞춰 물러난다)
                    float age = mc.player.tickCount + pt;
                    float bob = 0.020F * Mth.sin(age * TAU * 2F / 25F);
                    float yawW = 3.0F * Mth.sin(age * TAU * 2F / 40F);
                    float rollW = 2.5F * Mth.sin(age * TAU * 2F / 22F);
                    float lift = show.lift() * 0.10F;
                    float dist = Mth.clamp(0.95F + worldLen * 0.62F, 1.0F, FP_DIST_MAX);
                    ps.translate(0.0F, FP_OVERHEAD_Y + bob + lift + worldLen * 0.02F, -dist);
                    // 머리 위로 세워 올린 물고기(머리 위·옆면이 카메라로) · 살짝 흔들림
                    // 가로 들기: 길이축(z)→화면 가로(x), 등(+y) 위 · 배 아래(머리 쪽). 머리(−z)는 왼쪽.
                    ps.mulPose(Axis.ZP.rotationDegrees(rollW));
                    ps.mulPose(Axis.YP.rotationDegrees(90.0F + yawW));
                    // 2026-12-25 수정 — scale 먼저, 그 다음 px 단위 translate (물고기 무게중심 y=ly/2 를 원점으로)
                    ps.scale(S, S, S);
                    ps.translate(0.0F, -FishItems.bottomPx(base) / 16.0F, 0.0F); // 배 밑면을 앵커에 (px→블록)
                    render(ps, base, true, event.getMultiBufferSource(), event.getPackedLight(), pt);
                } else {
                    // 손에 들고 있기 — 오른손(또는 왼손) 앞에 물고기를 머리 위로 세워 든다. 큰 물고기는 손을 앞·위로 뻗는다.
                    // 머리 위 가로 만세 들기(1인칭): 화면 위쪽 중앙, 배 아래(머리 쪽)·등 위, 길이 가로.
                    float dist = Mth.clamp(0.95F + worldLen * 0.62F, 1.0F, FP_DIST_MAX);
                    ps.translate(0.0F, FP_OVERHEAD_Y + event.getEquipProgress() * -0.6F + worldLen * 0.02F, -dist);
                    ps.mulPose(Axis.YP.rotationDegrees(90.0F));
                    ps.scale(S, S, S);
                    ps.translate(0.0F, -FishItems.bottomPx(base) / 16.0F, 0.0F);
                    render(ps, base, false, event.getMultiBufferSource(), event.getPackedLight(), pt);
                }
            } finally {
                ps.popPose();
            }
            return true;
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                RaksMobs.LOGGER.error("[raks_mobs] 1인칭 3D 물고기 렌더 오류", t);
            }
            return false;
        }
    }

    // ════════════════════════════════════════════════════════════════
    // ③ 3인칭 양손 번쩍 자랑 — 머리 위에 물고기를 cm 비례 스케일로 들어 올린다.
    //    RenderLivingEvent.Post 에서 호출(플레이어 모델 뒤).
    // ════════════════════════════════════════════════════════════════
    public static void renderShowOff(PoseStack basePose, Player player, float partialTick,
                                     MultiBufferSource buffer, int packedLight) {
        FishShowClientState.Show show = FishShowClientState.get(player.getId());
        // 자랑 중이 아니어도 물고기를 들고 있으면 머리 위 가로 만세로 그린다 (2026-12-25 형락님)
        ItemStack held = null;
        if (show == null) {
            if (FishItems.isFishItem(player.getMainHandItem())) held = player.getMainHandItem();
            else if (FishItems.isFishItem(player.getOffhandItem())) held = player.getOffhandItem();
            if (held == null) return;
        }
        if (player.isSpectator() || player.isInvisible()) return;
        String base = show != null ? show.base : FishItems.baseOf(held);
        if (!FishItems.known(base)) return;
        try {
            float bodyRot = Mth.rotLerp(partialTick, player.yBodyRotO, player.yBodyRot);
            float age = player.tickCount + partialTick;
            float bob = 0.020F * Mth.sin(age * TAU * 2F / 25F);
            float yawW = 3.0F * Mth.sin(age * TAU * 2F / 40F);
            float rollW = (show == null ? -4.0F : (show.tier == 2 ? -6.0F : (show.tier == 1 ? -5.5F : -4.0F)))
                    + 2.5F * Mth.sin(age * TAU * 2F / 22F);
            float lift = show != null ? show.lift() * 0.06F : 0.0F;
            double cm = show != null ? show.sizeCm : FishItems.sizeCmOf(held);
            float S = FishItems.sizeScale(base, cm);
            // 2026-12-29: 고정 2.20 기준을 폐기 — 아래에서 "배 밑면 = 만세 손끝" 높이(bellyY)로 직접 정렬한다.
            //   sizeLift 는 아주 큰 물고기의 미세 여유만(+0~0.05): 5.0블록(400cm) +0.034 · 10블록(900cm) +0.05.
            float sizeLift = Mth.clamp((FishItems.worldLenOf(cm) - 0.8F) * SHOW_SIZE_LIFT_PER_BLOCK, 0.0F, SHOW_SIZE_LIFT_MAX);
            // 배 밑면(모델 minY) 목표 높이 — 손끝에 얹히되, 기울기(rollW)만큼 머리/모자 위를 뚫지 않는 최소 높이 이상.
            float tilt = (float) Math.tan(Math.toRadians(Math.abs(rollW)));
            float bellyY = Math.max(SHOW_HAND_TOP_Y + SHOW_HAND_GAP + sizeLift,
                    SHOW_HEAD_TOP_Y + SHOW_HEAD_HALF_W * tilt + 0.01F);

            basePose.pushPose();
            try {
                // 바닐라 플레이어 렌더 기준틀로 들어간다 (RenderLivingEvent.Post poseStack = 발 위치)
                basePose.mulPose(Axis.YP.rotationDegrees(180.0F - bodyRot));
                basePose.scale(-1.0F, -1.0F, 1.0F);
                basePose.scale(PLAYER_MODEL_SCALE, PLAYER_MODEL_SCALE, PLAYER_MODEL_SCALE);
                basePose.translate(0.0F, -1.501F, 0.0F);
                // 0.9375 배율을 되돌려 이후 단위를 블록으로 맞춘다 (원점 = 발 위 1.407블록)
                basePose.scale(1.0F / PLAYER_MODEL_SCALE, 1.0F / PLAYER_MODEL_SCALE, 1.0F / PLAYER_MODEL_SCALE);
                // 배 밑면 = bellyY(만세 손끝 정렬 · 머리 안 뚫음) · 살짝 앞(−0.078블록) · 숨쉬기 bob · 시작 0.3초 번쩍 lift
                // 2026-12-25 — 물고기 모델 최하단(배/지느러미 바닥 yMinPx)이 손바닥 끝에 정확히 닿도록: 모델 y 최하단을 원점으로.
                basePose.translate(0.0F, (M_ORIGIN_Y - bellyY) - bob - lift, -0.078F);
                // 물고기 배가 손바닥에 닿고 등이 위로, 머리는 플레이어 왼쪽(어깨선과 나란히) — 좌우로 살짝 흔든다
                basePose.mulPose(Axis.YP.rotationDegrees(yawW));
                basePose.mulPose(Axis.ZP.rotationDegrees(180.0F + rollW));
                basePose.mulPose(Axis.YP.rotationDegrees(90.0F));
                basePose.scale(S, S, S);
                // 물고기 최하단(y=0 정규화 · 모델마다 −1~+0.3px)을 손바닥 높이에 딱 맞춘다
                basePose.translate(0.0F, -FishItems.bottomPx(base) / 16.0F, 0.0F); // px→블록
                render(basePose, base, show != null, buffer, packedLight, partialTick);
            } finally {
                basePose.popPose();
            }
        } catch (Throwable t) {
            if (!errorLogged) {
                errorLogged = true;
                RaksMobs.LOGGER.error("[raks_mobs] 3D 물고기 자랑 렌더 오류", t);
            }
        }
    }

    private static float partialTick() {
        try {
            Minecraft mc = Minecraft.getInstance();
            return mc == null ? 0F : mc.getTimer().getGameTimeDeltaPartialTick(false);
        } catch (Throwable ignored) {
            return 0F;
        }
    }
}
