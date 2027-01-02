package com.raks.mobs;

import com.raks.mobs.entity.BrownSporeling;
import com.raks.mobs.entity.ForestGuardian;
import com.raks.mobs.entity.RedSporeling;
import com.raks.mobs.entity.SkeletonWarrior;
import com.raks.mobs.entity.SporeLord;
import com.raks.mobs.entity.TownNpc;
import com.raks.mobs.entity.TrainingDummy;
import com.raks.mobs.entity.TriObsidianDragon;
import com.raks.mobs.network.FishShowPayload;
import com.mojang.logging.LogUtils;
import net.minecraft.core.registries.Registries;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.ai.attributes.Attribute;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.attributes.RangedAttribute;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.event.entity.EntityAttributeCreationEvent;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlersEvent;
import net.neoforged.neoforge.registries.DeferredHolder;
import net.neoforged.neoforge.registries.DeferredRegister;
import org.slf4j.Logger;

import java.lang.reflect.Field;

/**
 * raks_mobs — RRPG 전용 독자 몹 5종 (NeoForge 1.21.1 + GeckoLib 4.9.6).
 *
 *   raks_mobs:brown_sporeling  갈색 포자쟁이 (소형 · 중립/반격)
 *   raks_mobs:red_sporeling    붉은 포자쟁이 (중형 독버섯 · 선공)
 *   raks_mobs:spore_lord       균사체 포자 군주 (거대 독버섯 보스 · Player 전용 타겟 · MAX_HEALTH 16000)
 *   raks_mobs:town_npc         모험가 마을 자체 NPC 6인방 (무적 · 고정 · 역할별 모델)
 *   raks_mobs:training_dummy   훈련용 나무 허수아비 (무적 고정 표적 · 피격 시 damaged 애니 · Credit: BlockverseStudio)
 *   raks_mobs:tri_obsidian_dragon 삼두 흑요석 드래곤 (테스트 보스 · MAX_HEALTH 30000 · ARMOR 10 · 넉백 면역 · 1페이즈 근접/포격 · OP 명령어 전용)
 *   raks_mobs:skeleton_warrior  해골 전사 (검은숲 3구역 근접 전사 · 선공 · 돌진/베기/방패 막기)
 *   raks_mobs:forest_guardian   숲의 수호자 (검은숲 3구역 원거리 궁수 · 선공 · 스트레이핑 · 화살/화살 폭우)
 */
@Mod(RaksMobs.MODID)
public class RaksMobs {
    public static final String MODID = "raks_mobs";
    public static final Logger LOGGER = LogUtils.getLogger();

    public static final DeferredRegister<EntityType<?>> ENTITY_TYPES =
            DeferredRegister.create(Registries.ENTITY_TYPE, MODID);
    public static final DeferredRegister<net.minecraft.sounds.SoundEvent> SOUNDS =
            DeferredRegister.create(Registries.SOUND_EVENT, MODID);

    public static final DeferredHolder<EntityType<?>, EntityType<BrownSporeling>> BROWN_SPORELING =
            ENTITY_TYPES.register("brown_sporeling", () -> EntityType.Builder
                    .of(BrownSporeling::new, MobCategory.MONSTER)
                    .sized(0.65F, 0.95F)
                    .clientTrackingRange(8)
                    .build("raks_mobs:brown_sporeling"));

    public static final DeferredHolder<EntityType<?>, EntityType<RedSporeling>> RED_SPORELING =
            ENTITY_TYPES.register("red_sporeling", () -> EntityType.Builder
                    .of(RedSporeling::new, MobCategory.MONSTER)
                    .sized(0.9F, 1.45F)
                    .clientTrackingRange(8)
                    .build("raks_mobs:red_sporeling"));

    public static final DeferredHolder<EntityType<?>, EntityType<SporeLord>> SPORE_LORD =
            ENTITY_TYPES.register("spore_lord", () -> EntityType.Builder
                    .of(SporeLord::new, MobCategory.MONSTER)
                    .sized(3.5F, 5.8F)
                    .clientTrackingRange(16)
                    .build("raks_mobs:spore_lord"));

    /**
     * 모험가 마을 자체 NPC — role 데이터로 6인방(무기·갑옷·잡화·대장장이·감정사·전직관)을 구분한다.
     * Monster 가 아니라 PathfinderMob · MobCategory.MISC (RRPG 몹 스포너·레벨 대상에서 빠지고 무적).
     */
    public static final DeferredHolder<EntityType<?>, EntityType<TownNpc>> TOWN_NPC =
            ENTITY_TYPES.register("town_npc", () -> EntityType.Builder
                    .of(TownNpc::new, MobCategory.MISC)
                    .sized(0.62F, 1.95F)
                    .clientTrackingRange(10)
                    .build("raks_mobs:town_npc"));

    /**
     * 훈련용 나무 허수아비 — 모험가 마을 북쪽 훈련장의 DPS 측정 표적.
     * Monster 가 아니라 PathfinderMob · MobCategory.MISC (RRPG 적대 몹 정리·레벨 대상에서 빠진다).
     * 모델·텍스처·애니메이션: BlockverseStudio 「Wooden Dummy」 (Free release, non-commercial modification allowed).
     */
    public static final DeferredHolder<EntityType<?>, EntityType<TrainingDummy>> TRAINING_DUMMY =
            ENTITY_TYPES.register("training_dummy", () -> EntityType.Builder
                    .of(TrainingDummy::new, MobCategory.MISC)
                    .sized(0.8F, 2.2F)
                    .clientTrackingRange(10)
                    .build("raks_mobs:training_dummy"));

    /**
     * 삼두 흑요석 드래곤 — GeckoLib 3두 흑요석 드래곤 v3 (55본 · 225큐브 · 1024px + glowmask).
     * 보스방 포탈·구조물 없이 OP 명령어(/드래곤 소환)로만 소환하는 테스트 보스.
     * MAX_HEALTH 30,000 · ARMOR 10 · 넉백 면역 · 1페이즈 근접(물기)/포격(3발 DragonFireball).
     */
    public static final DeferredHolder<EntityType<?>, EntityType<TriObsidianDragon>> TRI_OBSIDIAN_DRAGON =
            ENTITY_TYPES.register("tri_obsidian_dragon", () -> EntityType.Builder
                    .of(TriObsidianDragon::new, MobCategory.MONSTER)
                    .sized(12.0F, 11.6F)
                    .eyeHeight(9.8F)
                    .fireImmune()
                    .clientTrackingRange(32)
                    .build("raks_mobs:tri_obsidian_dragon"));

    /**
     * 해골 전사 — 검은숲(3구역) 근접 전사. GeckoLib 14본 · 22큐브 · 128×128 단일 아틀라스(본체+검+버클러).
     * 선공 · 검/버클러 돌진(charge) · 근접 베기(slash triggered) · 버클러 막기(begin_block→block).
     */
    public static final DeferredHolder<EntityType<?>, EntityType<SkeletonWarrior>> SKELETON_WARRIOR =
            ENTITY_TYPES.register("skeleton_warrior", () -> EntityType.Builder
                    .of(SkeletonWarrior::new, MobCategory.MONSTER)
                    .sized(0.75F, 1.95F)
                    .clientTrackingRange(10)
                    .build("raks_mobs:skeleton_warrior"));

    /**
     * 숲의 수호자 — 검은숲(3구역) 원거리 궁수(5두 히드라). GeckoLib 43본 · 49큐브 · 128×128.
     * 선공 · 적정 거리 유지(스트레이핑) · 화살(fire/strafe_shoot) · 하늘 조준 후 화살 폭우(aim_up→rain_shot).
     */
    public static final DeferredHolder<EntityType<?>, EntityType<ForestGuardian>> FOREST_GUARDIAN =
            ENTITY_TYPES.register("forest_guardian", () -> EntityType.Builder
                    .of(ForestGuardian::new, MobCategory.MONSTER)
                    .sized(1.4F, 3.0F)
                    .clientTrackingRange(12)
                    .build("raks_mobs:forest_guardian"));

    public RaksMobs(IEventBus modBus) {
        widenMaxHealthCap();
        ENTITY_TYPES.register(modBus);
        SOUNDS.register(modBus);
        ModSounds.register(SOUNDS);
        // 🎣 커스텀 낚싯대 5종(kubejs:rod_*) — 진짜 FishingRodItem (실제 FishingHook 찌 연동)
        com.raks.mobs.fish.RaksRodItems.register(modBus);
        modBus.addListener(RaksMobs::onAttributeCreation);
        modBus.addListener(RaksMobs::registerPayloads);
    }

    /** 🐟 물고기 양손 번쩍 자랑(show_off) S2C 패킷 — raks_mobs:fish_showoff · ⚔️ 꽃잎 칼날 BL-B 라인 — raks_mobs:void_blade_line. */
    private static void registerPayloads(RegisterPayloadHandlersEvent event) {
        net.neoforged.neoforge.network.registration.PayloadRegistrar registrar = event.registrar("1");
        registrar.playToClient(FishShowPayload.TYPE, FishShowPayload.STREAM_CODEC, (payload, ctx) ->
                ctx.enqueueWork(() -> {
                    try {
                        com.raks.mobs.client.fish.FishShowClientState.onPayload(payload);
                    } catch (Throwable ignored) {}
                }));
        registrar.playToClient(com.raks.mobs.network.VoidBladeLinePayload.TYPE, com.raks.mobs.network.VoidBladeLinePayload.STREAM_CODEC, (payload, ctx) ->
                ctx.enqueueWork(() -> {
                    try {
                        com.raks.mobs.client.fx.VoidBlossomFxHook.applyBladeLine(payload.cx(), payload.y(), payload.cz(),
                                payload.halfW(), payload.halfLen(), payload.dirRad(), payload.durMs(), payload.trailMs());
                    } catch (Throwable ignored) {}
                }));
        // 🌸 공허의 꽃 VB-3 포자 난사 반동 — 발사 방향 S2C (raks_mobs:void_blossom_motion · 2026-12-31)
        registrar.playToClient(com.raks.mobs.network.VoidBlossomMotionPayload.TYPE, com.raks.mobs.network.VoidBlossomMotionPayload.STREAM_CODEC, (payload, ctx) ->
                ctx.enqueueWork(() -> {
                    try {
                        com.raks.mobs.client.fx.VoidBlossomMotionClient.onAim(payload);
                    } catch (Throwable ignored) {}
                }));
        // 🤸 Epic Fight 회피기(구르기·스텝) 루트 모션 배율 S2C (raks_mobs:dodge_motion · 2027-01-02)
        registrar.playToClient(com.raks.mobs.network.DodgeMotionPayload.TYPE, com.raks.mobs.network.DodgeMotionPayload.STREAM_CODEC, (payload, ctx) ->
                ctx.enqueueWork(() -> {
                    try {
                        com.raks.mobs.compat.EpicFightDodgeMotion.applyOnClient(payload);
                    } catch (Throwable ignored) {}
                }));
        // ⚔️ 강철 기사 KN-2 도약 내려찍기 — 잠금 앵커(3×3 중심) S2C (raks_mobs:wroughtnaut_anchor · 2027-01-01)
        registrar.playToClient(com.raks.mobs.network.WroughtnautAnchorPayload.TYPE, com.raks.mobs.network.WroughtnautAnchorPayload.STREAM_CODEC, (payload, ctx) ->
                ctx.enqueueWork(() -> {
                    try {
                        com.raks.mobs.client.fx.WroughtnautFxHook.onAnchor(payload.entityId(), payload.motionId(),
                                payload.anchorX(), payload.anchorY(), payload.anchorZ());
                    } catch (Throwable ignored) {}
                }));
    }

    /**
     * 바닐라 generic.max_health 의 RangedAttribute 상한(1024)을 올린다.
     * 균사체 포자 군주는 MAX_HEALTH 16000.0 을 실제 속성으로 가진다.
     * (KubeJS 보스 스크립트의 가상 HP 동기화는 그대로 동작한다 — 스크립트가 realHp 비율로 실제 체력을 맞춘다.)
     */
    private static void widenMaxHealthCap() {
        try {
            Attribute attr = Attributes.MAX_HEALTH.value();
            if (attr instanceof RangedAttribute ranged) {
                Field f = RangedAttribute.class.getDeclaredField("maxValue");
                f.setAccessible(true);
                f.setDouble(ranged, 1_000_000.0D);
                LOGGER.info("[raks_mobs] MAX_HEALTH 상한 확장 → {}", ranged.getMaxValue());
            }
        } catch (Throwable t) {
            LOGGER.error("[raks_mobs] MAX_HEALTH 상한 확장 실패 — 보스 체력이 1024로 잘릴 수 있음", t);
        }
    }

    private static void onAttributeCreation(EntityAttributeCreationEvent event) {
        event.put(BROWN_SPORELING.get(), BrownSporeling.createAttributes().build());
        event.put(RED_SPORELING.get(), RedSporeling.createAttributes().build());
        event.put(SPORE_LORD.get(), SporeLord.createAttributes().build());
        event.put(TOWN_NPC.get(), TownNpc.createAttributes().build());
        event.put(TRAINING_DUMMY.get(), TrainingDummy.createAttributes().build());
        event.put(TRI_OBSIDIAN_DRAGON.get(), TriObsidianDragon.createAttributes().build());
        event.put(SKELETON_WARRIOR.get(), SkeletonWarrior.createAttributes().build());
        event.put(FOREST_GUARDIAN.get(), ForestGuardian.createAttributes().build());
    }
}
