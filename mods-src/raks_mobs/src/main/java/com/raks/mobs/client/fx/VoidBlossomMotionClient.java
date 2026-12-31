package com.raks.mobs.client.fx;

import com.cerbon.bosses_of_mass_destruction.entity.GeoModel;
import com.cerbon.bosses_of_mass_destruction.entity.custom.void_blossom.VoidBlossomEntity;
import com.raks.mobs.network.VoidBlossomMotionPayload;
import net.minecraft.world.entity.Entity;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.cache.object.BakedGeoModel;
import software.bernie.geckolib.cache.object.GeoBone;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 🌸 공허의 꽃 전용 모션 3종 — 클라이언트 상태 + 코드 보정 (2026-12-31).
 *
 *  · VoidBlossomAnimHolderMixin 이 엔티티 이벤트 90/91/92 를 받을 때 onEvent 로 시작 시각·모션 id 를 기록한다.
 *  · VoidBlossomCodeAnimMixin 이 VoidBlossomCodeAnimations.animate TAIL 에서 apply 를 호출 — GeckoLib 키프레임 JSON
 *    (raks_bloom_coil / raks_petal_slam / raks_spore_recoil) 이 매 프레임 본 값을 먼저 세팅한 뒤라
 *    여기서 더하는 값이 그 프레임의 최종 자세가 된다(원작 코드 애니메이션과 같은 순서).
 *  · 코드 보정 내용(JSON 키프레임 위에 미세 연출만):
 *      - VB-1 개화 충전(90): 충전 중 꽃머리 미세 떨림 (0~99틱 꽃잎 닫힘 위에 긴장감)
 *      - VB-2 꽃잎 앞강타(91): 강타 순간(24~35틱) 꽃머리 충격 떨림
 *      - VB-3 포자 난사 반동(92): 발사 틱마다 서버가 보낸 조준 방향(VoidBlossomMotionPayload)으로 꽃머리(Flower) 회전 보간
 *  · 본 이름은 원작 geo(67본) 그대로 — Flower 만 사용. 없으면 조용히 통과.
 */
public final class VoidBlossomMotionClient {
    private VoidBlossomMotionClient() {}

    public static final class Aim {
        public final int fireTick;
        public final float yawDeg, pitchDeg;

        Aim(int fireTick, float yawDeg, float pitchDeg) {
            this.fireTick = fireTick;
            this.yawDeg = yawDeg;
            this.pitchDeg = pitchDeg;
        }
    }

    public static final class State {
        public final int motionId;
        public final long startGameTime;
        public final List<Aim> aims = new ArrayList<>();

        State(int motionId, long startGameTime) {
            this.motionId = motionId;
            this.startGameTime = startGameTime;
        }
    }

    private static final Map<Integer, State> STATES = new ConcurrentHashMap<>();

    public static final int MOTION_BLOOM_COIL = 0;
    public static final int MOTION_PETAL_SLAM = 1;
    public static final int MOTION_SPORE_RECOIL = 2;

    public static final int CLIP_BLOOM = 180;
    public static final int CLIP_SLAM = 64;
    public static final int CLIP_SPORE = 80;

    public static int motionOfEvent(int eventId) {
        switch (eventId) {
            case 90: return MOTION_BLOOM_COIL;
            case 91: return MOTION_PETAL_SLAM;
            case 92: return MOTION_SPORE_RECOIL;
            default: return -1;
        }
    }

    public static int clipLength(int motionId) {
        switch (motionId) {
            case MOTION_BLOOM_COIL: return CLIP_BLOOM;
            case MOTION_PETAL_SLAM: return CLIP_SLAM;
            case MOTION_SPORE_RECOIL: return CLIP_SPORE;
            default: return 0;
        }
    }

    /** 엔티티 이벤트 90/91/92 수신 — 모션 시작 기록. */
    public static void onEvent(Entity entity, int eventId) {
        try {
            if (!(entity instanceof VoidBlossomEntity)) return;
            int m = motionOfEvent(eventId);
            if (m < 0) return;
            long t = entity.level() != null ? entity.level().getGameTime() : 0L;
            STATES.put(entity.getId(), new State(m, t));
        } catch (Throwable ignored) {}
    }

    /** 발사 방향 페이로드 수신. */
    public static void onAim(VoidBlossomMotionPayload p) {
        try {
            if (p == null) return;
            State st = STATES.get(p.entityId());
            if (st == null) {
                st = new State(p.motionId(), 0L);
                STATES.put(p.entityId(), st);
            }
            st.aims.add(new Aim(p.fireTick(), p.yawDeg(), p.pitchDeg()));
        } catch (Throwable ignored) {}
    }

    public static void clear() {
        STATES.clear();
    }

    private static float wrapDeg(float d) {
        float v = d % 360.0F;
        if (v > 180.0F) v -= 360.0F;
        if (v < -180.0F) v += 360.0F;
        return v;
    }

    /** VoidBlossomCodeAnimations.animate TAIL — 키프레임 JSON 위에 미세 보정. */
    public static void apply(VoidBlossomEntity animatable, AnimationState<?> state, GeoModel<VoidBlossomEntity> geoModel) {
        try {
            if (animatable == null || geoModel == null) return;
            int id = animatable.getId();
            State st = STATES.get(id);
            if (st == null) return;
            long gt = animatable.level() != null ? animatable.level().getGameTime() : 0L;
            float partial = 0F;
            try { partial = state != null ? state.getPartialTick() : 0F; } catch (Throwable ignored) {}
            float elapsed = (gt - st.startGameTime) + partial;
            int clipLen = clipLength(st.motionId);
            if (elapsed < -1F || elapsed > clipLen + 40) {
                STATES.remove(id);
                return;
            }
            BakedGeoModel model = geoModel.getBakedModel(geoModel.getModelResource(animatable));
            if (model == null) return;
            if (st.motionId == MOTION_BLOOM_COIL) {
                if (elapsed >= 0F && elapsed < 100F) {
                    GeoBone flower = model.getBone("Flower").orElse(null);
                    if (flower != null) flower.setRotZ(flower.getRotZ() + (float) Math.sin(elapsed * 1.3F) * 0.016F);
                }
            } else if (st.motionId == MOTION_PETAL_SLAM) {
                if (elapsed >= 24F && elapsed < 36F) {
                    GeoBone flower = model.getBone("Flower").orElse(null);
                    if (flower != null) flower.setRotZ(flower.getRotZ() + (float) Math.sin(elapsed * 2.4F) * 0.028F);
                }
            } else if (st.motionId == MOTION_SPORE_RECOIL) {
                GeoBone flower = model.getBone("Flower").orElse(null);
                if (flower != null && !st.aims.isEmpty()) {
                    float bodyYaw = animatable.yBodyRot;
                    for (int i = 0; i < st.aims.size(); i++) {
                        Aim a = st.aims.get(i);
                        float from = a.fireTick - 4F, to = a.fireTick + 4F;
                        if (elapsed < from || elapsed >= to) continue;
                        float w = (elapsed < a.fireTick) ? (elapsed - from) / 4F : (to - elapsed) / 4F;
                        if (w < 0F) w = 0F;
                        if (w > 1F) w = 1F;
                        float dy = (float) Math.toRadians(wrapDeg(a.yawDeg - bodyYaw));
                        float pitch = (float) Math.toRadians(a.pitchDeg) * 0.6F;
                        flower.setRotY(flower.getRotY() + dy * w);
                        flower.setRotX(flower.getRotX() + pitch * w);
                        break;
                    }
                }
            }
        } catch (Throwable ignored) {}
    }
}
