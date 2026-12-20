package net.minecraft.world.entity;

import java.util.UUID;
import net.minecraft.world.entity.player.Player;

/** Compile-time stub (Minecraft 1.21.1 Mojang mappings, only the members this mod uses). */
public abstract class Entity {
    public boolean isSpectator() {
        return false;
    }

    public boolean isInvisible() {
        return false;
    }

    public boolean isInvisibleTo(Player player) {
        return false;
    }

    public UUID getUUID() {
        return null;
    }
}
