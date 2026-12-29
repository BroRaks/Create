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
 */
public final class RenderEntityTracker {
    private RenderEntityTracker() {}

    private static final ThreadLocal<Deque<Player>> STACK = ThreadLocal.withInitial(ArrayDeque::new);

    public static void push(Player p) {
        if (p != null) STACK.get().push(p);
    }

    public static void pop() {
        Deque<Player> d = STACK.get();
        if (!d.isEmpty()) d.pop();
    }

    public static Player current() {
        Deque<Player> d = STACK.get();
        return d.isEmpty() ? null : d.peek();
    }

    public static void clear() {
        STACK.get().clear();
    }
}
