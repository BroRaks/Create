package com.raks.mobs.client;

import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderGuiEvent;
import net.neoforged.neoforge.client.event.RenderGuiLayerEvent;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * RRPG HUD 자바 렌더러 (2026-12-26) — 기존 KubeJS RpgHud_Client_v1.js 의 매 프레임 그리기를
 * 자바로 옮긴 것. 레이아웃·색·수치는 JS 원본(설계 560×132, 5번 울트라 미니멀)과 1:1 동일.
 * 상태(레벨/마나/스킬/포션/회피)는 KubeJS 가 틱마다 public static 세터(double/String 전용)로 밀어 넣고,
 * HP/흡수는 플레이어에서 직접 읽는다. JS 쪽은 이 클래스가 있으면 그리기를 건너뛰고, 없으면 기존 JS 그리기로 폴백.
 */
@EventBusSubscriber(modid = "raks_mobs", bus = EventBusSubscriber.Bus.GAME, value = Dist.CLIENT)
public final class RpgHudRenderer {
    private RpgHudRenderer() {}

    // ── JS 가 틱마다 밀어 넣는 상태 ──────────────────────────────
    private static volatile long lastPushAt = 0;
    private static volatile double level, exp, need, maxed, mana, manaMax, hotbarMode, hasJob;
    private static final Skill[] skills = new Skill[5];
    private static volatile double potHp, potMp, healRem, healCd = 12000, manaRem, manaCd = 12000;
    private static volatile double dodgeAvail, dodgeActive, dodgeProgress = 1, dodgeRemainMs, dodgeFlashA;
    // HUD 편집 모드(2026-12-30) — KubeJS HudEdit_Client_v1.js 가 틱마다 밀어 넣는다
    private static volatile double layoutDx, layoutDy, layoutScale = 1, layoutEditing, layoutHidden;
    // 피격/마나 섬광은 자바에서 직접 감지
    private static double lastHp = -1, lastMana = -1;
    private static long hitFlashUntil = 0, manaFlashUntil = 0;

    private static final class Skill {
        String icon = "", keyLabel = "";
        double rem, total, locked, noMana, flashRem, primedColor = -1, unlock = 1, empty = 1;
        long remAt;
    }
    static { for (int i = 0; i < 5; i++) skills[i] = new Skill(); }

    public static void pushState(double level_, double exp_, double need_, double maxed_,
                                 double mana_, double manaMax_, double hotbarMode_, double hasJob_) {
        level = level_; exp = exp_; need = need_; maxed = maxed_;
        mana = mana_; manaMax = manaMax_; hotbarMode = hotbarMode_; hasJob = hasJob_;
        lastPushAt = System.currentTimeMillis();
    }
    public static void pushSkill(double idx, String icon, String keyLabel, double rem, double total,
                                 double locked, double noMana, double flashRem, double primedColor,
                                 double unlock, double empty) {
        int i = (int) idx;
        if (i < 0 || i >= 5) return;
        Skill s = skills[i];
        s.icon = icon == null ? "" : icon;
        s.keyLabel = keyLabel == null ? "" : keyLabel;
        s.rem = rem; s.total = total; s.locked = locked; s.noMana = noMana;
        s.flashRem = flashRem; s.primedColor = primedColor; s.unlock = unlock; s.empty = empty;
        s.remAt = System.currentTimeMillis();
    }
    public static void pushPotion(double hp, double mp, double healRem_, double healCd_,
                                  double manaRem_, double manaCd_) {
        potHp = hp; potMp = mp; healRem = healRem_; healCd = healCd_; manaRem = manaRem_; manaCd = manaCd_;
    }
    public static void pushDodge(double avail, double active, double progress, double remainMs, double flashA) {
        dodgeAvail = avail; dodgeActive = active; dodgeProgress = progress;
        dodgeRemainMs = remainMs; dodgeFlashA = flashA;
    }
    public static void clearState() { lastPushAt = 0; lastHp = -1; lastMana = -1; }
    public static void pushLayout(double dx, double dy, double scale, double editing) {
        layoutDx = dx;
        layoutDy = dy;
        layoutScale = (scale > 0.01 && scale < 10) ? scale : 1;
        layoutEditing = editing;
    }
    // HUD 편집 표시/숨김(2026-12-31) — 1 이면 인게임에서 이 HUD 를 아예 그리지 않는다(0 ops).
    public static void pushHidden(double hidden) {
        layoutHidden = hidden != 0 ? 1 : 0;
    }

    // ── 상수 (JS 원본과 동일) ────────────────────────────────────
    private static final double PADB_D = 3, HUD_W_D = 560, HUD_H_D = 132, SCALE_K = 0.44;
    private static final double SLOT_D = 38, SLOT_GAP_D = 5, SLOT_ICON_D = 28, SLOT_TOP_D = 23.5;
    private static final double SLOT_PAD_D = 7, SLOT_TEX_D = 52, HUD_TOP_D = 16.5, KEY_TEXT_DY_D = 37.2;
    private static final double LEVEL_CX_D = 28, LEVEL_CY_D = 104, BAR_X_D = 64, BAR_W_D = 362;
    private static final double POT1_X_D = 448, POT2_X_D = 508, POT_W_D = 52, POT_Y_D = 76;
    private static final double DODGE_ICON_D = 34, DODGE_TOP_D = 25;
    private static final double SHADOW_X_D = -6, SHADOW_Y_D = 68, SHADOW_W_D = 572, SHADOW_H_D = 66;
    private static final int HOTBAR_LIFT_PX = 24;

    private static final int WHITE = 0xFFFFFFFF, LV_LABEL = 0xFFC4CEDC, HP_LABEL = 0xFFFFCEC8,
            MP_LABEL = 0xFFB8DEFF, EXP_TEXT = 0xFFD4D6DE, PCT_TEXT = 0xFFF4E6BE,
            HP_HI = 0xFFEE625E, HP_LO = 0xFFC83C42, HP_LOW_HI = 0xFFFFA46B, HP_LOW_LO = 0xFFE2583C,
            MP_HI = 0xFF569EEE, MP_LO = 0xFF3A76CC, MP_LOW_HI = 0xFFB49AE0, MP_LOW_LO = 0xFF7B5BA6,
            XP_HI = 0xFFF0DEA4, XP_LO = 0xFFCCB26C, TRACK = 0x18FFFFFF,
            ABSORB_HI = 0xFFFBE58A, ABSORB_MAIN = 0xFFE8C34A, POT_KEY = 0xFFE4E8F0,
            POT_HP = 0xFFFFA0A0, POT_MP = 0xFF96C8FF, COUNT_DIM = 0xFF6E685E,
            KEY_HI = 0xFFF8F9FC, KEY_LOCKED = 0xFFAAB0BA, LOCK_TXT = 0xFFE8ECF2,
            GOLD = 0xFFF2C94C, GOLD_HI = 0xFFFFE58A, MANA_TXT = 0xFF9CC8FF,
            TILE_FALLBACK = 0xFF1A1E28;

    private static final String TEX_BASE = "kubejs:textures/gui/rrpg_hud/";
    private static final Map<String, ResourceLocation> TEX = new HashMap<>();
    private static final Map<String, int[]> TEX_PX = new HashMap<>();
    static {
        tex("skillTile", "v5_skill_tile.png", 208, 208);
        tex("panelShadow", "v5_shadow_panel.png", 1144, 132);
        tex("potionHp", "v5_potion_hp.png", 176, 176);
        tex("potionMp", "v5_potion_mp.png", 176, 176);
        tex("icons", "icons_skills.png", 384, 192);
        tex("misc", "icons_misc.png", 128, 32);
        tex("dodgeStep", "dodge_step.png", 64, 64);
        tex("dodgeStepDim", "dodge_step_dim.png", 64, 64);
    }
    private static void tex(String name, String file, int w, int h) {
        TEX.put(name, ResourceLocation.parse(TEX_BASE + file));
        TEX_PX.put(name, new int[]{w, h});
    }
    private static final Map<String, int[]> ICON_UV = new HashMap<>();
    static {
        String[][] rows = {
            {"shield_rush","whirl_slash","backstab","shadow_step","pierce_shot","multi_shot","fireball","lightning"},
            {"heal_field","barrier","earth_shatter","iron_roar","lava_cleave","venom_flurry","smoke_veil","abyss_exec"},
            {"gale_rain","vine_snare","star_meteor","frost_lance","meteor_fall","thunder_storm","pure_talisman","spirit_totem"},
            {"immortal_palace"}
        };
        for (int y = 0; y < rows.length; y++)
            for (int x = 0; x < rows[y].length; x++) ICON_UV.put(rows[y][x], new int[]{x, y});
    }

    private static final Set<String> HIDE_LAYERS = Set.of(
            "minecraft:player_health", "minecraft:armor_level", "minecraft:food_level",
            "minecraft:experience_bar", "minecraft:experience_level", "minecraft:hotbar",
            "appleskin:food_offset", "appleskin:hunger_restored", "appleskin:saturation_level",
            "appleskin:exhaustion_level", "appleskin:health_offset", "appleskin:health_restored");

    private static boolean isRrpg(Minecraft mc) {
        if (mc.level == null) return false;
        String d = mc.level.dimension().location().toString();
        return d.contains("kubejs:rrpg");
    }
    private static boolean fresh() { return System.currentTimeMillis() - lastPushAt < 1500; }
    private static double hudScaleFor(int w, int h) {
        double s = (w / 480.0) * SCALE_K;
        s = Math.min(s, (w - 8) / HUD_W_D);
        s = Math.min(s, (h * 0.56) / HUD_H_D);
        if (s > 3.0) s = 3.0;
        if (s < 0.12) s = 0.12;
        return s;
    }
    private static int hudPadB(double s) { return Math.max(1, (int) Math.round(PADB_D * s)); }
    private static int hotbarLift() { return hotbarMode != 0 ? HOTBAR_LIFT_PX : 0; }
    private static int hudTopLift(double s) {
        return hudPadB(s) + (int) Math.round(HUD_H_D * s) - (int) Math.round(HUD_TOP_D * s) + hotbarLift();
    }

    // ── 바닐라 레이어 숨김 + 채팅/액션바 올리기 (JS onLayerPre/Post 동일) ──
    private static final Map<String, Integer> layerShiftDepth = new HashMap<>();

    @SubscribeEvent(priority = EventPriority.LOWEST)
    public static void onLayerPre(RenderGuiLayerEvent.Pre event) {
        Minecraft mc = Minecraft.getInstance();
        if (!isRrpg(mc) || !fresh()) return;
        String id = event.getName().toString();
        if (id.equals("minecraft:hotbar") && hotbarMode != 0) return;
        if (HIDE_LAYERS.contains(id)) { event.setCanceled(true); return; }
        if (id.equals("minecraft:chat") || id.equals("minecraft:overlay_message")) {
            GuiGraphics g = event.getGuiGraphics();
            double s = hudScaleFor(g.guiWidth(), g.guiHeight());
            int lift = id.equals("minecraft:chat")
                    ? hudTopLift(s) + Math.max(10, (int) Math.round(12 * s))
                    : Math.max(0, hudTopLift(s) + 6 - 63);
            if (lift > 0) {
                g.pose().pushPose();
                g.pose().translate(0, -lift, 0);
                layerShiftDepth.merge(id, 1, Integer::sum);
            }
        }
    }

    @SubscribeEvent(priority = EventPriority.LOWEST)
    public static void onLayerPost(RenderGuiLayerEvent.Post event) {
        String id = event.getName().toString();
        int d = layerShiftDepth.getOrDefault(id, 0);
        if (d <= 0) return;
        event.getGuiGraphics().pose().popPose();
        layerShiftDepth.put(id, Math.max(0, d - 1));
    }

    // ── 그리기 도우미 ────────────────────────────────────────────
    private static int withAlpha(int rgb, int a) {
        a = Math.max(0, Math.min(255, a));
        return (a << 24) | (rgb & 0xFFFFFF);
    }
    private static double clamp01(double v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    private static void fillRect(GuiGraphics g, double x, double y, double w, double h, int col) {
        int ww = (int) Math.round(w), hh = (int) Math.round(h);
        if (ww <= 0 || hh <= 0) return;
        int x0 = (int) Math.round(x), y0 = (int) Math.round(y);
        g.fill(x0, y0, x0 + ww, y0 + hh, col);
    }
    private static void fillChamfer(GuiGraphics g, double x, double y, double w, double h, double ch, int col) {
        int ww = (int) Math.round(w), hh = (int) Math.round(h), c2 = (int) Math.round(ch);
        int xx = (int) Math.round(x), yy = (int) Math.round(y);
        if (ww <= 0 || hh <= 0) return;
        if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return; }
        c2 = Math.min(c2, hh / 2); c2 = Math.min(c2, ww / 2);
        if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return; }
        for (int r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + r, ww - 2 * (c2 - r), 1, col);
        fillRect(g, xx, yy + c2, ww, hh - 2 * c2, col);
        for (int r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + hh - 1 - r, ww - 2 * (c2 - r), 1, col);
    }
    private static boolean blitFull(GuiGraphics g, String name, double x, double y, double w, double h) {
        ResourceLocation rl = TEX.get(name); int[] px = TEX_PX.get(name);
        if (rl == null || px == null || w <= 0 || h <= 0) return false;
        RenderSystem.enableBlend(); RenderSystem.defaultBlendFunc(); RenderSystem.setShaderColor(1, 1, 1, 1);
        g.blit(rl, (int) Math.round(x), (int) Math.round(y), (int) Math.round(w), (int) Math.round(h),
                0f, 0f, px[0], px[1], px[0], px[1]);
        return true;
    }
    private static boolean blitUV(GuiGraphics g, String name, double x, double y, double w, double h,
                                  int u, int v, int uw, int vh) {
        ResourceLocation rl = TEX.get(name); int[] px = TEX_PX.get(name);
        if (rl == null || px == null || w <= 0 || h <= 0) return false;
        RenderSystem.enableBlend(); RenderSystem.defaultBlendFunc(); RenderSystem.setShaderColor(1, 1, 1, 1);
        g.blit(rl, (int) Math.round(x), (int) Math.round(y), (int) Math.round(w), (int) Math.round(h),
                (float) u, (float) v, uw, vh, px[0], px[1]);
        return true;
    }
    private static void drawScaled(GuiGraphics g, Font font, String text, double x, double y,
                                   int color, boolean shadow, double k) {
        if (text == null || text.isEmpty()) return;
        if (k > 0.985 && k < 1.015) {
            g.drawString(font, text, (int) Math.round(x), (int) Math.round(y), color, shadow);
            return;
        }
        g.pose().pushPose();
        g.pose().translate((float) x, (float) y, 0);
        g.pose().scale((float) k, (float) k, 1);
        g.drawString(font, text, 0, 0, color, shadow);
        g.pose().popPose();
    }
    /** align l/c/r, maxW 초과 시 축소. 실제 그린 폭 반환 (JS drawScaledAt 동일) */
    private static double drawScaledAt(GuiGraphics g, Font font, String text, double x, double y,
                                       int color, boolean shadow, double k, char align, double maxW) {
        if (text == null || text.isEmpty()) return 0;
        double w = font.width(text) * k;
        if (maxW > 0 && w > maxW && w > 0) { k = k * (maxW / w); w = maxW; }
        double x0 = align == 'c' ? x - w / 2 : align == 'r' ? x - w : x;
        drawScaled(g, font, text, Math.round(x0), y, color, shadow, k);
        return w;
    }
    private static double v5Text(GuiGraphics g, Font font, String text, double x, double top,
                                 double sizeD, double s, int color, boolean shadow, char align, double maxW) {
        return drawScaledAt(g, font, text, x, top, color, shadow, (sizeD / 8) * s, align, maxW);
    }

    // ── 바/레벨/포션/스킬 (JS drawV5* 동일) ─────────────────────
    private static int drawV5Bar(GuiGraphics g, int x, int y, int w, int h, double ratio,
                                 int cTop, int cBot, int trackCol) {
        double r = clamp01(ratio);
        if (w < 2 || h < 1) return 0;
        fillRect(g, x, y, w, h, trackCol);
        int fw = (int) Math.round(w * r);
        if (fw > 0) {
            int hTop = Math.max(1, Math.min(h, (int) Math.round(h * 0.45)));
            fillRect(g, x, y, fw, hTop, cTop);
            if (h - hTop > 0) fillRect(g, x, y + hTop, fw, h - hTop, cBot);
            fillRect(g, x + fw - 1, y, 1, h, withAlpha(0xFFFFFF, 190));
        }
        return fw;
    }

    private static void drawHp(GuiGraphics g, Font font, int x, int yBar, int w, int h, double s,
                               int y0, double hp, double maxHp, double absorb, long now) {
        double ratio = clamp01(maxHp > 0 ? hp / maxHp : 0);
        boolean low = ratio <= 0.3;
        double flashA = hitFlashUntil > now ? (hitFlashUntil - now) / 380.0 : 0;
        flashA = clamp01(flashA);
        int fw = drawV5Bar(g, x, yBar, w, h, ratio, low ? HP_LOW_HI : HP_HI, low ? HP_LOW_LO : HP_LO,
                low ? withAlpha(0xFFE2583C, 30) : TRACK);
        if (absorb >= 0.5 && maxHp > 0) {
            double absF = Math.min(absorb / maxHp, 1 - ratio);
            if (absF > 0) {
                int aw = (int) Math.round(w * absF);
                int ah = Math.max(1, Math.min(h, (int) Math.round(h * 0.45)));
                if (aw > 0) {
                    fillRect(g, x + fw, yBar, aw, ah, ABSORB_HI);
                    if (h - ah > 0) fillRect(g, x + fw, yBar + ah, aw, h - ah, ABSORB_MAIN);
                }
            }
        }
        if (low) {
            double pulse = 0.5 + 0.5 * Math.sin(now / 140.0);
            int pcol = withAlpha(0xFFE2583C, (int) Math.round(110 + 120 * pulse));
            fillRect(g, x - 1, yBar - 1, w + 2, 1, pcol);
            fillRect(g, x - 1, yBar + h, w + 2, 1, pcol);
            fillRect(g, x - 1, yBar, 1, h, pcol);
            fillRect(g, x + w, yBar, 1, h, pcol);
        }
        if (flashA > 0) {
            fillRect(g, x, yBar, w, h, withAlpha(0xFFFFFF, (int) Math.round(flashA * 120)));
            int ec = withAlpha(0xFFFFD9C8, (int) Math.round(flashA * 235));
            fillRect(g, x, yBar, w, 1, ec);
            fillRect(g, x, yBar + h - 1, w, 1, ec);
        }
        int labTop = y0 + (int) Math.round((81.5 - 3.8) * s);
        int valTop = y0 + (int) Math.round((81.5 - 4.3) * s);
        double labW = v5Text(g, font, "HP", x, labTop, 7.6, s, HP_LABEL, true, 'l', 0);
        String valTxt = Math.max(0, (int) Math.ceil(hp)) + " / " + Math.max(1, (int) Math.ceil(maxHp));
        double maxV = Math.max(8, w - labW - Math.round(6 * s));
        double vw = v5Text(g, font, valTxt, x + w, valTop, 8.6, s, WHITE, true, 'r', maxV);
        if (absorb >= 0.5) {
            double maxA = w - labW - vw - Math.round(8 * s);
            if (maxA > 6) v5Text(g, font, "+" + (int) Math.ceil(absorb),
                    x + w - vw - Math.round(3 * s), valTop, 8.6, s, GOLD_HI, true, 'r', maxA);
        }
    }

    private static void drawMp(GuiGraphics g, Font font, int x, int yBar, int w, int h, double s,
                               int y0, long now) {
        double ratio = clamp01(manaMax > 0 ? mana / manaMax : 0);
        boolean low = manaMax > 0 && ratio <= 0.2;
        drawV5Bar(g, x, yBar, w, h, ratio, low ? MP_LOW_HI : MP_HI, low ? MP_LOW_LO : MP_LO,
                low ? withAlpha(0xFF7B5BA6, 34) : TRACK);
        double flashA = manaFlashUntil > now ? (manaFlashUntil - now) / 320.0 : 0;
        if (flashA > 0) {
            flashA = Math.min(1, flashA);
            int fc = withAlpha(0xFF9CD0FF, (int) Math.round(flashA * 200));
            fillRect(g, x, yBar, w, 1, fc);
            fillRect(g, x, yBar + h - 1, w, 1, fc);
        }
        int labTop = y0 + (int) Math.round((99.6 - 3.1) * s);
        int valTop = y0 + (int) Math.round((99.6 - 4.3) * s);
        double labW = v5Text(g, font, "MP", x, labTop, 7.6, s, MP_LABEL, true, 'l', 0);
        String valTxt = (int) Math.floor(Math.max(0, mana)) + " / " + (int) Math.max(0, Math.floor(manaMax));
        double maxV = Math.max(8, w - labW - Math.round(6 * s));
        v5Text(g, font, valTxt, x + w, valTop, 8.6, s, WHITE, true, 'r', maxV);
    }

    private static void drawExp(GuiGraphics g, Font font, int x, double s, int y0, int w) {
        boolean isMaxed = maxed != 0;
        double ratio = isMaxed ? 1 : clamp01(need > 0 ? exp / need : 0);
        int txtTop = y0 + (int) Math.round((117.6 - 3.55) * s);
        String coreTxt = isMaxed ? "EXP MAX" : ("EXP " + (long) exp + " / " + (long) need);
        String pctTxt = isMaxed ? "MAX" : (Math.round(ratio * 100) + "%");
        double pctW = font.width(pctTxt) * (7.9 / 8) * s;
        double maxCore = Math.max(10, w - pctW - Math.round(8 * s));
        v5Text(g, font, coreTxt, x, txtTop, 7.1, s, EXP_TEXT, true, 'l', maxCore);
        v5Text(g, font, pctTxt, x + w, txtTop, 7.9, s, PCT_TEXT, true, 'r', 0);
        int barY = y0 + (int) Math.round(123.6 * s);
        int barH = Math.max(1, (int) Math.round(3.5 * s));
        drawV5Bar(g, x, barY, w, barH, ratio, XP_HI, XP_LO, withAlpha(0xFFFFFF, 22));
        if (isMaxed) fillRect(g, x, barY, w, 1, withAlpha(0xFFFFF2B0, 220));
    }

    private static void drawLevel(GuiGraphics g, Font font, int x0, int y0, double s) {
        int cx = x0 + (int) Math.round(LEVEL_CX_D * s);
        int cy = y0 + (int) Math.round(LEVEL_CY_D * s);
        String numTxt = String.valueOf((int) level);
        double maxW = Math.max(6, Math.round(44 * s));
        double kLv = (7.8 / 8) * s, kNum = (20.0 / 8) * s;
        double wLv = font.width("Lv.") * kLv;
        if (wLv > maxW && wLv > 0) kLv = kLv * (maxW / wLv);
        double wNum = font.width(numTxt) * kNum;
        if (wNum > maxW && wNum > 0) kNum = kNum * (maxW / wNum);
        double hLv = 8 * kLv, hNum = 8 * kNum;
        int gapY = Math.max(1, (int) Math.round(2 * s));
        int top = (int) Math.round(cy - (hLv + gapY + hNum) / 2);
        drawScaledAt(g, font, "Lv.", cx, top, LV_LABEL, true, kLv, 'c', maxW);
        drawScaledAt(g, font, numTxt, cx, Math.round(top + hLv + gapY), WHITE, true, kNum, 'c', maxW);
    }

    private static void drawSkillIcon(GuiGraphics g, String icon, int x, int y, int sz) {
        int[] uv = ICON_UV.get(icon);
        if (uv != null && blitUV(g, "icons", x, y, sz, sz, uv[0] * 48, uv[1] * 48, 48, 48)) return;
        // 아이콘 없는 스킬 — 금색 다이아몬드 (JS 폴백 동일)
        int cx = x + sz / 2, cy = y + sz / 2, r = Math.max(2, sz / 3);
        for (int dy = -r; dy <= r; dy++) {
            int half = r - Math.abs(dy);
            fillRect(g, cx - half, cy + dy, half * 2 + 1, 1, GOLD);
        }
    }

    private static void drawSkillSlot(GuiGraphics g, Font font, int x, int y, int ss, double s,
                                      Skill sk, long now) {
        int pad = (int) Math.round(SLOT_PAD_D * s);
        int blitSz = (int) Math.round(SLOT_TEX_D * s);
        if (!blitFull(g, "skillTile", x - pad, y - pad, blitSz, blitSz)) {
            fillRect(g, x + pad, y + Math.round(2 * s), ss, ss, withAlpha(0x000000, 80));
            fillChamfer(g, x, y, ss, ss, Math.max(1, Math.round(8 * s)), TILE_FALLBACK);
        }
        if (sk.empty != 0) {
            int et = Math.max(1, (int) Math.round(s));
            int inn = (int) Math.round(3 * s);
            int dim = withAlpha(0xFFFFFF, 30);
            fillRect(g, x + inn, y + inn, ss - inn * 2, et, dim);
            fillRect(g, x + inn, y + ss - inn - et, ss - inn * 2, et, dim);
            fillRect(g, x + inn, y + inn, et, ss - inn * 2, dim);
            fillRect(g, x + ss - inn - et, y + inn, et, ss - inn * 2, dim);
            return;
        }
        int gsz = Math.max(4, (int) Math.round(SLOT_ICON_D * s));
        int gx = x + (int) Math.round((SLOT_D - SLOT_ICON_D) * 0.5 * s);
        int gy = y + (int) Math.round((SLOT_D - SLOT_ICON_D) * 0.5 * s);
        drawSkillIcon(g, sk.icon, gx, gy, gsz);

        double rem = Math.max(0, sk.rem - (now - sk.remAt));
        double flashA = clamp01((sk.flashRem - (now - sk.remAt)) / 350.0);
        double kCd = (10.2 / 8) * s, kLk = (7.8 / 8) * s;
        if (sk.locked != 0) {
            fillRect(g, x, y, ss, ss, withAlpha(0x0A0C12, 140));
            double lkK = (13.5 / 8) * s;
            // 자물쇠 아이콘 (icons_misc lock 셀: u=96, 7×8 design ×4)
            blitUV(g, "misc", Math.round(x + ss / 2.0 - 7 * lkK / 2),
                    Math.round(y + ss * (16.5 / 46) - 8 * lkK / 2), 7 * lkK, 8 * lkK, 96, 0, 28, 32);
            v5Text(g, font, "Lv." + (int) sk.unlock, x + ss / 2.0,
                    Math.round(y + ss * (33.5 / 46) - 4 * kLk), 7.8, s, LOCK_TXT, true, 'c',
                    Math.max(4, ss - Math.round(2 * s)));
        } else if (rem > 0) {
            double frac = sk.total > 0 ? clamp01(rem / sk.total) : 0;
            fillRect(g, x, y, ss, ss, withAlpha(0x04060A, 130));
            int veilH = (int) Math.round(ss * frac);
            if (veilH > 0) fillRect(g, x, y, ss, veilH, withAlpha(0x000000, 70));
            int bh = Math.max(1, (int) Math.round(1.6 * s));
            int barY = y + ss - bh;
            fillRect(g, x, barY, ss, bh, 0xE60E0D0B);
            int progW = (int) Math.round(ss * (1 - frac));
            if (progW > 0) fillRect(g, x, barY, progW, bh, GOLD);
            String cdTxt = String.format("%.1fs", Math.ceil(rem / 100) / 10);
            v5Text(g, font, cdTxt, x + ss / 2.0, Math.round(y + ss / 2.0 - 4 * kCd),
                    10.2, s, WHITE, true, 'c', Math.max(4, ss - Math.round(s)));
        } else if (sk.noMana != 0) {
            fillRect(g, x, y, ss, ss, withAlpha(0x101A24, 155));
            v5Text(g, font, "마나", x + ss / 2.0, Math.round(y + ss * 0.16), 6.2, s, MANA_TXT, true, 'c', Math.max(4, ss - 2));
            v5Text(g, font, "부족", x + ss / 2.0, Math.round(y + ss * 0.54), 6.2, s, MANA_TXT, true, 'c', Math.max(4, ss - 2));
        }
        if (flashA > 0) {
            fillRect(g, x, y, ss, ss, withAlpha(0xFFFFF2B0, (int) Math.round(flashA * 90)));
            int et = Math.max(1, (int) Math.round(s));
            int gcol = withAlpha(0xFFFFE58A, (int) Math.round(flashA * 220));
            fillRect(g, x - et, y - et, ss + et * 2, et, gcol);
            fillRect(g, x - et, y + ss, ss + et * 2, et, gcol);
            fillRect(g, x - et, y - et, et, ss + et * 2, gcol);
            fillRect(g, x + ss, y - et, et, ss + et * 2, gcol);
        }
        if (sk.primedColor >= 0) {
            int pc1 = (int) sk.primedColor & 0xFFFFFF;
            double pulse = 0.72 + 0.28 * Math.sin(now / 170.0);
            int glowA = (int) Math.round(210 * pulse);
            int e1 = Math.max(1, (int) Math.round(s));
            int gc = withAlpha(0xFFFFD96A, glowA);
            fillRect(g, x - e1, y - e1, ss + 2 * e1, e1, gc);
            fillRect(g, x - e1, y + ss, ss + 2 * e1, e1, gc);
            fillRect(g, x - e1, y - e1, e1, ss + 2 * e1, gc);
            fillRect(g, x + ss, y - e1, e1, ss + 2 * e1, gc);
            int rc = withAlpha(0xFF000000 | pc1, 235);
            fillRect(g, x, y, ss, e1, rc);
            fillRect(g, x, y + ss - e1, ss, e1, rc);
            fillRect(g, x, y, e1, ss, rc);
            fillRect(g, x + ss - e1, y, e1, ss, rc);
            int mkS = Math.max(3, (int) Math.round(4 * s));
            int mkX = x + ss - mkS - (int) Math.round(s);
            int mkY = y + (int) Math.round(s);
            int mkT = Math.max(1, (int) Math.round(s));
            fillRect(g, mkX, mkY, mkS, mkT, GOLD_HI);
            fillRect(g, mkX + mkT, mkY + mkT, mkS - mkT * 2, mkT, GOLD_HI);
            fillRect(g, mkX, mkY + mkT * 2, mkS, mkT, GOLD_HI);
        }
    }

    private static void drawSkillBar(GuiGraphics g, Font font, int w, int y0, double s, long now) {
        int ss = Math.max(4, (int) Math.round(SLOT_D * s));
        int gap = (int) Math.round(SLOT_GAP_D * s);
        int startX = (int) Math.round(w / 2.0 - (ss * 5 + gap * 4) / 2.0);
        int sy = y0 + (int) Math.round(SLOT_TOP_D * s);
        int keyTop = sy + (int) Math.round(KEY_TEXT_DY_D * s);
        double keyMaxW = Math.max(4, ss + Math.round(6 * s));
        for (int i = 0; i < 5; i++) {
            Skill sk = skills[i];
            int sx = startX + i * (ss + gap);
            drawSkillSlot(g, font, sx, sy, ss, s, sk, now);
            if (!sk.keyLabel.isEmpty()) {
                boolean locked = sk.empty == 0 && sk.locked != 0;
                v5Text(g, font, sk.keyLabel, sx + ss / 2.0, keyTop, 9.4, s,
                        (locked || sk.empty != 0) ? KEY_LOCKED : KEY_HI, true, 'c', keyMaxW);
            }
        }
    }

    private static void drawPotion(GuiGraphics g, Font font, int x, double s, int y0,
                                   String keyTxt, boolean isHp, double count, double rem, double cd) {
        int pw = (int) Math.round(POT_W_D * s);
        int fl = (int) Math.round(44 * s);
        int fx = x + (int) Math.round((15.5 - 22) * s);
        int fy = y0 + (int) Math.round((POT_Y_D + 33 - 22) * s);
        if (!blitFull(g, isHp ? "potionHp" : "potionMp", fx, fy, fl, fl)) {
            fillRect(g, x + Math.round(3 * s), y0 + Math.round((POT_Y_D + 22) * s),
                    Math.round(25 * s), Math.round(20 * s), withAlpha(0x000000, 110));
        }
        int keyTop = y0 + (int) Math.round((POT_Y_D + 12 - 3.8) * s);
        int labTop = y0 + (int) Math.round((POT_Y_D + 12 - 3.6) * s);
        v5Text(g, font, "[" + keyTxt + "]", x + Math.round(3 * s), keyTop, 7.6, s, POT_KEY, true, 'l', 0);
        v5Text(g, font, isHp ? "HP" : "MP", x + pw - Math.round(3 * s), labTop, 7.2, s,
                isHp ? POT_HP : POT_MP, true, 'r', 0);
        int boxX = x + (int) Math.round(4 * s);
        int boxW = (int) Math.round(23 * s);
        int boxY = y0 + (int) Math.round((POT_Y_D + 17) * s);
        int boxH = (int) Math.round(32 * s);
        if (rem > 0 && boxW > 2 && boxH > 2) {
            fillRect(g, boxX, boxY, boxW, boxH, 0xAA0B0A09);
            double frac = cd > 0 ? clamp01(rem / cd) : 0;
            String secTxt = String.format("%.1f", Math.ceil(rem / 100) / 10);
            double kSec = (7.6 / 8) * s;
            v5Text(g, font, secTxt, boxX + boxW / 2.0, Math.round(boxY + boxH / 2.0 - 4 * kSec),
                    7.6, s, GOLD_HI, true, 'c', Math.max(4, boxW - Math.round(s)));
            int barH = Math.max(1, (int) Math.round(2 * s));
            int barY = boxY + boxH - barH;
            fillRect(g, boxX, barY, boxW, barH, 0xE60E0D0B);
            int pfill = (int) Math.round(boxW * (1 - frac));
            if (pfill > 0) fillRect(g, boxX, barY, pfill, barH, GOLD);
        }
        v5Text(g, font, "×" + Math.max(0, (int) Math.floor(count)), x + pw - Math.round(3 * s),
                y0 + Math.round((POT_Y_D + 44.5 - 5.8) * s), 11.6, s,
                count > 0 ? WHITE : COUNT_DIM, true, 'r', Math.max(4, pw - Math.round(4 * s)));
    }

    private static void drawDodge(GuiGraphics g, Font font, int x0, int y0, double s) {
        if (dodgeAvail == 0) return;
        int size = Math.max(4, (int) Math.round(DODGE_ICON_D * s));
        int cx = x0 + (int) Math.round((POT2_X_D + POT_W_D / 2) * s);
        int x = (int) Math.round(cx - size / 2.0);
        int y = y0 + (int) Math.round(DODGE_TOP_D * s);
        int rad0 = Math.max(1, (int) Math.round(7.3 * s));
        int inset = Math.max(1, (int) Math.round(3 * s));
        boolean cooling = dodgeActive != 0;
        double progress = clamp01(dodgeProgress);
        boolean hasDim = blitFull(g, "dodgeStepDim", x, y, size, size);
        if (!hasDim) fillChamfer(g, x, y, size, size, rad0, TILE_FALLBACK);
        int cutPx = (int) Math.round(64 * progress);
        if (!cooling) {
            if (!blitFull(g, "dodgeStep", x, y, size, size) && !hasDim)
                fillChamfer(g, x + inset, y + inset, size - inset * 2, size - inset * 2,
                        Math.max(1, rad0 - inset), 0xFFE6F2FA);
        } else {
            int destH = (int) Math.round(cutPx * size / 64.0);
            if (cutPx >= 1 && destH >= 1) {
                int cutY = y + size - destH;
                if (!blitUV(g, "dodgeStep", x, cutY, size, destH, 0, 64 - cutPx, 64, cutPx) && !hasDim)
                    fillRect(g, x + inset, cutY, size - inset * 2, Math.max(1, destH - inset), 0xFFB8DCF2);
            }
        }
        if (dodgeFlashA > 0) fillChamfer(g, x, y, size, size, rad0, withAlpha(0xFFFFFF, (int) dodgeFlashA));
        if (cooling) {
            String secTxt = String.format("%.1f", Math.ceil(dodgeRemainMs / 100) / 10);
            v5Text(g, font, secTxt, cx, y + size - Math.round(7.1 * s), 6.6, s, GOLD_HI, true, 'c',
                    size - Math.round(2 * s));
        }
    }

    @SubscribeEvent(priority = EventPriority.LOW)
    public static void onHud(RenderGuiEvent.Post event) {
        if (layoutHidden != 0) return;
        Minecraft mc = Minecraft.getInstance();
        boolean editing = layoutEditing != 0;
        if (mc.player == null || mc.level == null || (mc.screen != null && !editing)) return;
        if (mc.options.hideGui) return;
        if (!isRrpg(mc) || !fresh()) { lastHp = -1; lastMana = -1; return; }
        GuiGraphics g = event.getGuiGraphics();
        Font font = mc.font;
        int w = g.guiWidth(), h = g.guiHeight();
        long now = System.currentTimeMillis();
        double hp = mc.player.getHealth(), maxHp = mc.player.getMaxHealth();
        double absorb = mc.player.getAbsorptionAmount();
        if (lastHp >= 0 && hp < lastHp - 0.001) hitFlashUntil = now + 380;
        lastHp = hp;
        if (lastMana >= 0 && mana < lastMana - 0.5 && manaMax > 0) manaFlashUntil = now + 320;
        lastMana = mana;

        double s = hudScaleFor(w, h);
        int totalW = (int) Math.round(HUD_W_D * s);
        int totalH = (int) Math.round(HUD_H_D * s);
        int x0 = Math.max(1, (int) Math.round((w - totalW) / 2.0));
        int y0 = h - hudPadB(s) - totalH - hotbarLift();

        // HUD 편집(2026-12-30) — 오프셋·배율. 기본값(0,0,1)이면 pose 변환을 아예 하지 않는다(기존과 픽셀 동일)
        double ldx = layoutDx, ldy = layoutDy, lsc = layoutScale;
        if (!(lsc >= 0.6 && lsc <= 1.6)) lsc = 1.0;
        boolean posed = Math.abs(ldx) > 0.001 || Math.abs(ldy) > 0.001 || Math.abs(lsc - 1.0) > 0.0001;
        if (posed) {
            double cx0 = x0 + totalW / 2.0;
            double cy0 = y0 + totalH / 2.0;
            g.pose().pushPose();
            g.pose().translate(cx0 + ldx, cy0 + ldy, 0);
            g.pose().scale((float) lsc, (float) lsc, 1);
            g.pose().translate(-cx0, -cy0, 0);
        }
        try {
            RenderSystem.enableBlend(); RenderSystem.defaultBlendFunc(); RenderSystem.setShaderColor(1, 1, 1, 1);
            int shX = x0 + (int) Math.round(SHADOW_X_D * s);
            int shY = y0 + (int) Math.round(SHADOW_Y_D * s);
            int shW = (int) Math.round(SHADOW_W_D * s);
            int shH = (int) Math.round(SHADOW_H_D * s);
            if (shY + shH > h) shH = h - shY;
            if (shY < 0) { shH += shY; shY = 0; }
            if (!(shW > 0 && shH > 0) || !blitFull(g, "panelShadow", shX, shY, shW, shH)) {
                fillRect(g, x0 + Math.round(30 * s), y0 + Math.round(112 * s),
                        Math.round(500 * s), Math.round(14 * s), withAlpha(0x000000, 46));
            }
            if (hasJob != 0) drawSkillBar(g, font, w, y0, s, now);
            drawDodge(g, font, x0, y0, s);
            drawLevel(g, font, x0, y0, s);
            int bx = x0 + (int) Math.round(BAR_X_D * s);
            int bw = (int) Math.round(BAR_W_D * s);
            drawHp(g, font, bx, y0 + (int) Math.round(86.5 * s), bw,
                    Math.max(1, (int) Math.round(7.4 * s)), s, y0, hp, maxHp, absorb, now);
            drawMp(g, font, bx, y0 + (int) Math.round(104.6 * s), bw,
                    Math.max(1, (int) Math.round(6.2 * s)), s, y0, now);
            drawExp(g, font, bx, s, y0, bw);
            long pushAge = now - lastPushAt;
            drawPotion(g, font, x0 + (int) Math.round(POT1_X_D * s), s, y0, "1", true, potHp,
                    Math.max(0, healRem - pushAge), healCd);
            drawPotion(g, font, x0 + (int) Math.round(POT2_X_D * s), s, y0, "2", false, potMp,
                    Math.max(0, manaRem - pushAge), manaCd);
            RenderSystem.enableBlend(); RenderSystem.defaultBlendFunc(); RenderSystem.setShaderColor(1, 1, 1, 1);
        } finally {
            if (posed) g.pose().popPose();
        }
    }
}
