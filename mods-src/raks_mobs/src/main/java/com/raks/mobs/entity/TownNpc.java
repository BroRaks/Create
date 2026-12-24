package com.raks.mobs.entity;

import net.minecraft.nbt.CompoundTag;
import net.minecraft.network.chat.Component;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import software.bernie.geckolib.animatable.GeoEntity;
import software.bernie.geckolib.animatable.instance.AnimatableInstanceCache;
import software.bernie.geckolib.animation.AnimatableManager;
import software.bernie.geckolib.animation.AnimationController;
import software.bernie.geckolib.animation.AnimationState;
import software.bernie.geckolib.animation.PlayState;
import software.bernie.geckolib.animation.RawAnimation;
import software.bernie.geckolib.util.GeckoLibUtil;

import java.util.Locale;

/**
 * 모험가 마을 자체 NPC (raks_mobs:town_npc · 2026-12-24).
 *
 *   하나의 엔티티 타입에 역할(role) 데이터를 실어 6인방을 구분한다.
 *     weapon  → 무기상인   (무기 상점)
 *     armor   → 갑옷상인   (갑옷 상점)
 *     general → 잡화상인   (포션 + 초기화권 4종)
 *     smith   → 대장장이   (강화 · 각인 대화 카드)
 *     appraise→ 감정사     (감정 창)
 *     advance → 전직관     (전직 창)
 *
 *  · 무적(invulnerable) · 넉백 면역 · 밀치기 불가 · 이동 0 · 원거리 소멸 없음.
 *  · 플레이어를 바라보는 LookAtPlayerGoal — 제자리에 선 채 몸을 돌려 맞이한다.
 *  · 우클릭 → mobInteract 는 SUCCESS 만 돌려주고, 실제 UI 연결은 KubeJS(TownNpc_Server_v1.js)가
 *    ItemEvents.entityInteracted 에서 역할별로 처리한다.
 *  · 이름표: CustomName("무기상인" 등) 하나만 바닐라 렌더러로 보여 준다(NameTagHider 가 통과시킴).
 *  · GeckoLib 3D 모델: 역할별 geo/animations/textures — TownNpcModel 이 역할 키로 고른다.
 */
public class TownNpc extends PathfinderMob implements GeoEntity {
    public static final String ROLE_WEAPON = "weapon";
    public static final String ROLE_ARMOR = "armor";
    public static final String ROLE_GENERAL = "general";
    public static final String ROLE_SMITH = "smith";
    public static final String ROLE_APPRAISE = "appraise";
    public static final String ROLE_ADVANCE = "advance";

    /** 등록 순서 — QA · 미리보기와 같은 순서. */
    public static final String[] ROLE_KEYS = {
            ROLE_WEAPON, ROLE_ARMOR, ROLE_GENERAL, ROLE_SMITH, ROLE_APPRAISE, ROLE_ADVANCE
    };
    /** 역할별 기본 이름표(한글). KubeJS 가 CustomName 을 따로 붙이지 않아도 이 이름이 보인다. */
    public static final String[] ROLE_NAMES = {
            "무기상인", "갑옷상인", "잡화상인", "대장장이", "감정사", "전직관"
    };

    private static final EntityDataAccessor<String> DATA_ROLE =
            SynchedEntityData.defineId(TownNpc.class, EntityDataSerializers.STRING);

    private static final RawAnimation IDLE = RawAnimation.begin().thenLoop("idle");

    private final AnimatableInstanceCache geoCache = GeckoLibUtil.createInstanceCache(this);

    public TownNpc(EntityType<? extends TownNpc> type, Level level) {
        super(type, level);
        this.setPersistenceRequired();
        this.setInvulnerable(true);
        this.setSilent(true);
        this.setCanPickUpLoot(false);
        this.setCustomNameVisible(true);
        this.xpReward = 0;
        this.applyDefaultName(ROLE_WEAPON);
    }

    public static AttributeSupplier.Builder createAttributes() {
        return Mob.createMobAttributes()
                .add(Attributes.MAX_HEALTH, 100.0D)
                .add(Attributes.MOVEMENT_SPEED, 0.0D)
                .add(Attributes.KNOCKBACK_RESISTANCE, 1.0D)
                .add(Attributes.FOLLOW_RANGE, 16.0D);
    }

    @Override
    protected void registerGoals() {
        // 제자리에 서서 가까운 플레이어를 바라본다. 이동 계열 Goal 은 넣지 않는다.
        this.goalSelector.addGoal(1, new LookAtPlayerGoal(this, Player.class, 8.0F, 0.35F));
        this.goalSelector.addGoal(2, new RandomLookAroundGoal(this));
    }

    @Override
    protected void defineSynchedData(SynchedEntityData.Builder builder) {
        super.defineSynchedData(builder);
        builder.define(DATA_ROLE, ROLE_WEAPON);
    }

    // ── 역할 데이터 ───────────────────────────────────────────────
    public String getRole() {
        String raw = "";
        try {
            raw = this.entityData.get(DATA_ROLE);
        } catch (Throwable ignored) {
        }
        return normalizeRole(raw);
    }

    public void setRole(String role) {
        String key = normalizeRole(role);
        try {
            this.entityData.set(DATA_ROLE, key);
        } catch (Throwable ignored) {
        }
        this.applyDefaultName(key);
    }

    public static String normalizeRole(String raw) {
        String s = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        for (String k : ROLE_KEYS) {
            if (k.equals(s)) return k;
        }
        return ROLE_WEAPON;
    }

    public static String defaultNameOf(String roleKey) {
        String key = normalizeRole(roleKey);
        for (int i = 0; i < ROLE_KEYS.length; i++) {
            if (ROLE_KEYS[i].equals(key)) return ROLE_NAMES[i];
        }
        return ROLE_NAMES[0];
    }

    private void applyDefaultName(String roleKey) {
        try {
            Component cur = this.getCustomName();
            if (cur == null || cur.getString().isEmpty()) {
                this.setCustomName(Component.literal(defaultNameOf(roleKey)));
            }
        } catch (Throwable ignored) {
        }
        this.setCustomNameVisible(true);
    }

    @Override
    public void addAdditionalSaveData(CompoundTag tag) {
        super.addAdditionalSaveData(tag);
        tag.putString("Role", this.getRole());
    }

    @Override
    public void readAdditionalSaveData(CompoundTag tag) {
        super.readAdditionalSaveData(tag);
        String role = ROLE_WEAPON;
        if (tag.contains("Role")) {
            role = tag.getString("Role");
        }
        this.setRole(role);
    }

    // ── 이름표 · 상호작용 ─────────────────────────────────────────
    @Override
    public boolean isCustomNameVisible() {
        return true;
    }

    @Override
    public boolean shouldShowName() {
        return true;
    }

    @Override
    public void setCustomNameVisible(boolean visible) {
        super.setCustomNameVisible(true);
    }

    @Override
    protected InteractionResult mobInteract(Player player, InteractionHand hand) {
        // 실제 UI 는 KubeJS ItemEvents.entityInteracted 가 역할별로 연다.
        // 여기서는 바닐라 상호작용(이름표·리드줄 등)이 끼어들지 않게 성공만 돌려준다.
        return InteractionResult.sidedSuccess(this.level().isClientSide);
    }

    // ── 무적 · 고정 ───────────────────────────────────────────────
    @Override
    public boolean isInvulnerableTo(DamageSource source) {
        return true;
    }

    @Override
    public boolean hurt(DamageSource source, float amount) {
        return false;
    }

    @Override
    public boolean isPushable() {
        return false;
    }

    @Override
    public void push(Entity entity) {
        // 밀치기 불가
    }

    @Override
    public void push(double x, double y, double z) {
        // 밀치기 불가
    }

    @Override
    public void knockback(double strength, double x, double z) {
        // 넉백 면역
    }

    @Override
    public boolean removeWhenFarAway(double distanceToClosestPlayer) {
        return false;
    }

    @Override
    public boolean requiresCustomPersistence() {
        return true;
    }

    @Override
    public void checkDespawn() {
        // 원거리 소멸 없음
    }

    // ── GeckoLib ─────────────────────────────────────────────────
    @Override
    public void registerControllers(AnimatableManager.ControllerRegistrar controllers) {
        controllers.add(new AnimationController<>(this, "main", 6, TownNpc::animState));
    }

    private static <T extends TownNpc> PlayState animState(AnimationState<T> state) {
        return state.setAndContinue(IDLE);
    }

    @Override
    public AnimatableInstanceCache getAnimatableInstanceCache() {
        return geoCache;
    }
}
