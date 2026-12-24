package com.raks.mobs;

import net.minecraft.resources.ResourceLocation;
import net.minecraft.sounds.SoundEvent;
import net.neoforged.neoforge.registries.DeferredHolder;
import net.neoforged.neoforge.registries.DeferredRegister;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** 5종 × 5종류(ambient · hurt · death · step · attack) = 25개 전용 사운드 이벤트. */
public final class ModSounds {
    private ModSounds() {}

    private static final List<DeferredHolder<SoundEvent, SoundEvent>> ALL = new ArrayList<>();

    public static final DeferredHolder<SoundEvent, SoundEvent> BROWN_AMBIENT = sound("brown_sporeling.ambient");
    public static final DeferredHolder<SoundEvent, SoundEvent> BROWN_HURT = sound("brown_sporeling.hurt");
    public static final DeferredHolder<SoundEvent, SoundEvent> BROWN_DEATH = sound("brown_sporeling.death");
    public static final DeferredHolder<SoundEvent, SoundEvent> BROWN_STEP = sound("brown_sporeling.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> BROWN_ATTACK = sound("brown_sporeling.attack");

    public static final DeferredHolder<SoundEvent, SoundEvent> RED_AMBIENT = sound("red_sporeling.ambient");
    public static final DeferredHolder<SoundEvent, SoundEvent> RED_HURT = sound("red_sporeling.hurt");
    public static final DeferredHolder<SoundEvent, SoundEvent> RED_DEATH = sound("red_sporeling.death");
    public static final DeferredHolder<SoundEvent, SoundEvent> RED_STEP = sound("red_sporeling.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> RED_ATTACK = sound("red_sporeling.attack");

    public static final DeferredHolder<SoundEvent, SoundEvent> BEAR_AMBIENT = sound("forest_bear.ambient");
    public static final DeferredHolder<SoundEvent, SoundEvent> BEAR_HURT = sound("forest_bear.hurt");
    public static final DeferredHolder<SoundEvent, SoundEvent> BEAR_DEATH = sound("forest_bear.death");
    public static final DeferredHolder<SoundEvent, SoundEvent> BEAR_STEP = sound("forest_bear.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> BEAR_ATTACK = sound("forest_bear.attack");

    public static final DeferredHolder<SoundEvent, SoundEvent> BOAR_AMBIENT = sound("forest_boar.ambient");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOAR_HURT = sound("forest_boar.hurt");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOAR_DEATH = sound("forest_boar.death");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOAR_STEP = sound("forest_boar.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOAR_ATTACK = sound("forest_boar.attack");

    public static final DeferredHolder<SoundEvent, SoundEvent> LORD_AMBIENT = sound("spore_lord.ambient");
    public static final DeferredHolder<SoundEvent, SoundEvent> LORD_HURT = sound("spore_lord.hurt");
    public static final DeferredHolder<SoundEvent, SoundEvent> LORD_DEATH = sound("spore_lord.death");
    public static final DeferredHolder<SoundEvent, SoundEvent> LORD_STEP = sound("spore_lord.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> LORD_ATTACK = sound("spore_lord.attack");

    // ── RRPG 독자 전투모션 — 우클릭 가드 · 저스트 패링 · 발도 (자체 합성 OGG) ──
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_PARRY = sound("combat.parry");
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_GUARD = sound("combat.guard");
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_UNSHEATHE = sound("combat.unsheathe");
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_STEP = sound("combat.step");
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_DODGE = sound("combat.dodge");

    // ── 2026-12-24 타격감 개편 — 다층 레이어 묵직한 타격 · 보스 대검 (자체 합성 OGG) ──
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_HIT = sound("combat.hit");
    public static final DeferredHolder<SoundEvent, SoundEvent> COMBAT_HIT_CRIT = sound("combat.hit_crit");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOSS_SLAM = sound("boss.slam");
    public static final DeferredHolder<SoundEvent, SoundEvent> BOSS_SWING = sound("boss.swing");

    private static DeferredHolder<SoundEvent, SoundEvent> sound(String path) {
        // registered lazily later; holder creation needs the DeferredRegister, which exists at class-init time
        DeferredHolder<SoundEvent, SoundEvent> holder = RaksMobs.SOUNDS.register(path,
                () -> SoundEvent.createVariableRangeEvent(ResourceLocation.fromNamespaceAndPath(RaksMobs.MODID, path)));
        ALL.add(holder);
        return holder;
    }

    public static void register(DeferredRegister<SoundEvent> ignored) {
        // holders are registered inside RaksMobs via SOUNDS.register(modBus); nothing else to do
    }

    public static List<DeferredHolder<SoundEvent, SoundEvent>> all() {
        return Collections.unmodifiableList(ALL);
    }
}
