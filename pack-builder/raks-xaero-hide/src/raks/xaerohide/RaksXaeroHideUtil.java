package raks.xaerohide;

import java.util.UUID;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.entity.player.Player;

/**
 * raks_xaero_hide — 관전(isSpectator) · 투명(isInvisible) 상태의 플레이어를 Xaero 미니맵·월드맵에서
 * 숨길 때 쓰는 공용 판정 유틸. (v1.2.0: 미니맵 복원으로 미니맵·월드맵 믹신 모두 사용)
 *
 * <p>NeoForge 1.21.1 은 Mojang official 이름으로 동작하므로 호출 대상도 모두 official 이름이다.
 * (Player#isSpectator(), Entity#isInvisible(), ClientLevel#getPlayerByUUID(UUID))
 */
public final class RaksXaeroHideUtil {

    private RaksXaeroHideUtil() {
    }

    /** 이 플레이어를 숨겨야 하는가 — 관전 모드이거나 투명 상태. */
    public static boolean isHiddenState(Player player) {
        return player != null && (player.isSpectator() || player.isInvisible());
    }

    /** 보고 있는 본인(mc.player)이 관전/투명 상태인가 — 본인 화살표·인게임 얼굴 숨김용. */
    public static boolean isLocalPlayerHidden() {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null) {
            return false;
        }
        LocalPlayer player = mc.player;
        return isHiddenState(player);
    }

    /**
     * 클라이언트 세계에 실제 엔티티가 있는 플레이어(UUID)가 관전/투명 상태인가.
     * 클라이언트에 그 플레이어 엔티티가 없으면(멀리 있어 추적 중이 아님) false — 이 경우는
     * 서버 쪽 트래커 동기화 필터가 이미 보내지 않는다.
     */
    public static boolean isHiddenByUuid(UUID uuid) {
        if (uuid == null) {
            return false;
        }
        Minecraft mc = Minecraft.getInstance();
        if (mc == null) {
            return false;
        }
        ClientLevel level = mc.level;
        if (level == null) {
            return false;
        }
        Player player = level.getPlayerByUUID(uuid);
        return isHiddenState(player);
    }
}
