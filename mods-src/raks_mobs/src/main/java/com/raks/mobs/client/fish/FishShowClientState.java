package com.raks.mobs.client.fish;

import com.raks.mobs.RaksMobs;
import com.raks.mobs.network.FishShowPayload;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.ClientTickEvent;

import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * 🐟 물고기 양손 번쩍 자랑(show_off) 클라이언트 상태 — 서버 raks_mobs:fish_showoff 패킷으로 채운다.
 *
 *   entityId → Show(어종·cm·kg·판정·남은 틱). 클라 틱에서 남은 틱을 줄이고 0이 되면 제거.
 *   3인칭 양팔 번쩍 포즈(FishShowPose) · 머리 위 물고기(Fish3DRenderer.renderShowOff) ·
 *   1인칭 트로피 뷰(Fish3DRenderer.handleFirstPerson) 가 이 표를 읽는다.
 */
@EventBusSubscriber(modid = RaksMobs.MODID, bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class FishShowClientState {
    public static final class Show {
        public final String base;
        public final float sizeCm;
        public final float weightKg;
        public final int tier; // 0 normal · 1 대어 · 2 월척
        public int ticksLeft;
        private final long startNanos = System.nanoTime();

        Show(FishShowPayload p) {
            this.base = p.base();
            this.sizeCm = p.sizeCm();
            this.weightKg = p.weightKg();
            this.tier = p.tier();
            this.ticksLeft = p.ticksLeft();
        }

        /** 0→1 (0.3초) ease-out — 번쩍 들어올리는 임팩트. */
        public float lift() {
            float t = ((System.nanoTime() - startNanos) / 1_000_000_000.0F) / 0.30F;
            if (t < 0F) t = 0F;
            if (t > 1F) t = 1F;
            return 1F - (1F - t) * (1F - t);
        }

        /** 0→1 (0.2초) ease-out — 양팔을 머리 위로 올리는 포즈 전환. */
        public float poseEase() {
            float t = ((System.nanoTime() - startNanos) / 1_000_000_000.0F) / 0.20F;
            if (t < 0F) t = 0F;
            if (t > 1F) t = 1F;
            return 1F - (1F - t) * (1F - t);
        }
    }

    private static final Map<Integer, Show> SHOWS = new HashMap<>();

    private FishShowClientState() {}

    /** 서버 패킷 적용 — 클라이언트 스레드에서 호출. */
    public static void onPayload(FishShowPayload p) {
        if (p == null) return;
        if (p.ticksLeft() <= 0) {
            SHOWS.remove(p.entityId());
        } else {
            SHOWS.put(p.entityId(), new Show(p));
        }
    }

    public static Show get(int entityId) {
        return SHOWS.get(entityId);
    }

    public static boolean isShowing(int entityId) {
        return SHOWS.containsKey(entityId);
    }

    @SubscribeEvent
    public static void onClientTick(ClientTickEvent.Post event) {
        if (SHOWS.isEmpty()) return;
        try {
            Iterator<Map.Entry<Integer, Show>> it = SHOWS.entrySet().iterator();
            while (it.hasNext()) {
                Show s = it.next().getValue();
                if (--s.ticksLeft <= 0) it.remove();
            }
        } catch (Throwable ignored) {}
    }

    /** 접속 종료·월드 변경 시 잔여 상태 정리. */
    public static void clearAll() {
        SHOWS.clear();
    }
}
