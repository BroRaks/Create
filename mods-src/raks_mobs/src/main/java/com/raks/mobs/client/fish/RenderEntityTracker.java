package com.raks.mobs.client.fish;

import net.minecraft.world.entity.player.Player;

import java.util.ArrayDeque;
import java.util.Deque;

/**
 * 🎣 지금 이 스레드에서 '어떤 플레이어를 그리려고 아이템 렌더(ItemRenderer.renderStatic)에 들어가는지' 추적한다.
 *
 *   LivingEntityRenderer.render(HEAD) → ItemInHandLayer.renderArmWithItem(HEAD) → ItemInHandRenderer.renderItem(HEAD)
 *   → ItemRenderer.renderStatic(HEAD) 순서로 push/pop 이 겹쳐 쌓인다(스택).
 *   ItemRendererMixin 은 HEAD 에서 이 추적값과 renderStatic 의 entity 가 '정확히 같은 Player' 일 때만 캡처를 저장한다.
 *   값이 없거나 다르면 누구 것인지 모르는 렌더 → 저장하지 않고 버린다(낚싯줄이 주변 유저에게 붙는 오염 차단).
 *
 *   2026-12-29 (2차): LivingEntityRenderer.render 는 그 엔티티의 보간 partialTick 도 함께 push 한다.
 *   3인칭 캡처가 poseStack 이동열과 정확히 같은 '소유자 렌더 위치'(Entity.getPosition(partial))를 얻기 위해서다.
 *   (1인칭 손 렌더 ItemInHandRenderer.renderItem 은 partialTick 인자가 없어 NaN 으로 push 하고,
 *    조회/캡처 쪽에서 Minecraft.getTimer().getGameTimeDeltaPartialTick(true) 을 쓴다.)
 */
public final class RenderEntityTracker {
    private RenderEntityTracker() {}

    private record Entry(Player player, float partial) {}

    private static final ThreadLocal<Deque<Entry>> STACK = ThreadLocal.withInitial(ArrayDeque::new);

    public static void push(Player p) {
        push(p, Float.NaN);
    }

    public static void push(Player p, float partial) {
        if (p != null) STACK.get().push(new Entry(p, partial));
    }

    public static void pop() {
        Deque<Entry> d = STACK.get();
        if (!d.isEmpty()) d.pop();
    }

    public static Player current() {
        Deque<Entry> d = STACK.get();
        return d.isEmpty() ? null : d.peek().player();
    }

    /**
     * 스택 위에서부터 처음 유효한 partialTick — 3인칭이면 맨 아래 LivingEntityRenderer.push(player, partial) 값이 잡히고,
     * 1인칭(손 렌더)이면 유효값이 없어 NaN 이다.
     */
    public static float currentPartial() {
        for (Entry e : STACK.get()) {
            if (Float.isFinite(e.partial())) return e.partial();
        }
        return Float.NaN;
    }

    public static void clear() {
        STACK.get().clear();
    }
}
