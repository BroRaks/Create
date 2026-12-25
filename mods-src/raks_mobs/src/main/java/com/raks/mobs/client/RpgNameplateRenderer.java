package com.raks.mobs.client;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Camera;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;
import net.neoforged.api.distmarker.Dist;
import net.neoforged.bus.api.SubscribeEvent;
import net.neoforged.fml.common.EventBusSubscriber;
import net.neoforged.neoforge.client.event.RenderGuiEvent;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * RRPG 몹 이름표 — RpgLevel_Client_v1.js onHud/plate 렌더링의 자바 이전본 (2026-12-26 HUD 모드화 2단계).
 * 알약 체력바 열 단위 fill(약 274회)+갑옷 아이콘 픽셀 fill(116회)이 몹당 약 400 draw 를 만들던
 * 구조를 자바 루프로 옮겼다. 좌표·크기·색·표시 조건(근접7 풀/에임20/보스24/피격5초/가림검사)은
 * 기존 JS 와 1:1 동일하게 유지한다 — 디자인 변경 없음.
 *
 * 값 주입: KubeJS 클라이언트 스크립트가 틱마다 push(myLevel, mobListCsv) 호출.
 *   mobListCsv 형식은 서버 rpg:mobs 패킷 그대로 "id:level[,id:level:hp:max...]".
 * 자바 클래스가 없으면 JS 가 기존 그리기 경로로 폴백한다.
 */
@EventBusSubscriber(modid = "raks_mobs", value = Dist.CLIENT)
public final class RpgNameplateRenderer {
    private RpgNameplateRenderer() {}

    // ── KubeJS 주입 상태 ──
    private static volatile int myLevel = 1;
    private static volatile String mobCsv = "";
    private static volatile long mobCsvAt = 0;
    private static Map<Integer, double[]> parsed = new HashMap<>(); // id → [level, hp, max]
    private static String parsedFrom = null;

    /** KubeJS 틱 푸시 — Rhino 오버로드 모호성 방지를 위해 (double, String) 만 사용 */
    public static void push(double level, String csv) {
        myLevel = (int) level;
        String c = csv == null ? "" : csv;
        if (!c.equals(mobCsv)) {
            mobCsv = c;
        }
        mobCsvAt = System.currentTimeMillis();
    }

    private static Map<Integer, double[]> mobs() {
        String csv = mobCsv;
        if (csv.equals(parsedFrom)) return parsed;
        Map<Integer, double[]> next = new HashMap<>();
        if (!csv.isEmpty()) {
            for (String part : csv.split(",")) {
                String[] kv = part.split(":");
                if (kv.length < 2) continue;
                try {
                    int id = Integer.parseInt(kv[0].trim());
                    double lv = Double.parseDouble(kv[1]);
                    double hp = kv.length >= 4 ? Double.parseDouble(kv[2]) : 0;
                    double max = kv.length >= 4 ? Double.parseDouble(kv[3]) : 0;
                    next.put(id, new double[]{lv, hp, max});
                } catch (NumberFormatException ignored) {}
            }
        }
        parsed = next;
        parsedFrom = csv;
        return next;
    }

    // ── 기존 JS 상수 1:1 ──
    private static final double SHOW_DIST = 24;
    private static final double AIM_DIST = 20;
    private static final double CLOSE_DIST = 7;
    private static final long HIT_HOLD_MS = 5000;
    private static final double DEG = Math.PI / 180;
    private static final double PLATE_WORLD_UNIT = 0.023;
    private static final double PLATE_WORLD_UNIT_AIM = 0.020;
    private static final double PLATE_MAX_SCALE = 1.85;
    private static final double PLATE_MAX_SCALE_AIM = 1.50;

    private static final int CREAM = 0xFFF4F1EA;
    private static final int YELLOW = 0xFFF2C94C;
    private static final int RED = 0xFFFF6B5E;
    private static final int GREY = 0xFFB8B2A4;
    private static final int HP_TEXT = 0xFFFFF9EC;
    private static final int HP_EDGE = 0xFF7E1116;
    private static final int HP_TRACK = 0xFF3A1416;
    private static final int HP_MAIN = 0xFFD62828;
    private static final int HP_HI = 0xFFF2584E;
    private static final int HP_LOW_MAIN = 0xFFE0902C;
    private static final int HP_LOW_HI = 0xFFFFC66B;

    private static final Map<Integer, Double> lastHpSeen = new HashMap<>();
    private static final Map<Integer, Long> hitUntil = new HashMap<>();
    private static final Map<Integer, long[]> occCache = new HashMap<>(); // id → [at, v]
    private static long mapsPrunedAt = 0;

    private static void prune(long now) {
        if (now - mapsPrunedAt < 10000) return;
        mapsPrunedAt = now;
        hitUntil.entrySet().removeIf(e -> e.getValue() <= now);
        lastHpSeen.keySet().retainAll(hitUntil.keySet());
        if (lastHpSeen.size() > 512) { lastHpSeen.clear(); hitUntil.clear(); }
        occCache.entrySet().removeIf(e -> now - e.getValue()[0] > 10000);
    }

    @SubscribeEvent
    public static void onRenderGui(RenderGuiEvent.Post event) {
        Minecraft mc = Minecraft.getInstance();
        LocalPlayer player = mc.player;
        ClientLevel level = mc.level;
        if (player == null || level == null) return;
        if (mc.screen != null) return;
        if (mc.options.hideGui) return;
        String dim = level.dimension().location().toString();
        if (!dim.contains("kubejs:rrpg")) return;
        long now = System.currentTimeMillis();
        if (now - mobCsvAt > 3000) return;
        Map<Integer, double[]> mobLevels = mobs();
        if (mobLevels.isEmpty()) return;
        prune(now);

        GuiGraphics g = event.getGuiGraphics();
        Font font = mc.font;
        int sw = g.guiWidth(), sh = g.guiHeight();
        float partialTick = event.getPartialTick().getGameTimeDeltaPartialTick(true);

        Camera cam = mc.gameRenderer.getMainCamera();
        Vec3 camPos = cam.getPosition();
        double yawDeg = cam.getYRot(), pitchDeg = cam.getXRot();
        double fov = readFov(mc, cam, partialTick);

        // camBasis (JS 동일)
        double yaw = yawDeg * DEG, pitch = pitchDeg * DEG;
        double cp = Math.cos(pitch);
        double fx = -Math.sin(yaw) * cp, fy = -Math.sin(pitch), fz = Math.cos(yaw) * cp;
        double rl = Math.sqrt(fz * fz + fx * fx);
        double rx, rz;
        if (rl < 1e-6) { rx = -Math.cos(yaw); rz = -Math.sin(yaw); }
        else { rx = -fz / rl; rz = fx / rl; }
        double ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;

        double tanH = Math.tan(fov * DEG / 2);
        double aspect = (double) sw / sh;

        int drawn = 0, guard = 0;
        for (Entity ent : level.entitiesForRendering()) {
            if (guard >= 512 || drawn >= 32) break;
            guard++;
            if (ent == player) continue;
            double[] info = mobLevels.get(ent.getId());
            if (info == null) continue;
            double mobLevel = info[0];
            if (mobLevel == 0) continue;
            double ex = ent.getX(), ey = ent.getY(), ez = ent.getZ();
            double ddx = ex - camPos.x, ddy = ey - camPos.y, ddz = ez - camPos.z;
            if (ddx * ddx + ddy * ddy + ddz * ddz > (SHOW_DIST + 2) * (SHOW_DIST + 2)) continue;
            Set<String> tags = ent.getTags();
            if (tags.contains("rrpg_dummy") || tags.contains("rrpg_dummy_label")) continue;
            String baseName = ent.getName().getString();
            if (baseName.isEmpty()) continue;
            if (!(ent instanceof LivingEntity living)) continue;
            double hp = living.getHealth(), maxHp = living.getMaxHealth();
            double rawMax = maxHp;
            boolean vital = info[2] > 0;
            if (vital) { hp = info[1]; maxHp = info[2]; }
            if (!(hp > 0) || !Double.isFinite(hp) || !Double.isFinite(maxHp)) continue;
            if (!living.isAlive()) continue;
            if (living.isInvisible()) continue;

            int idKey = ent.getId();
            Double prevHp = lastHpSeen.get(idKey);
            if (prevHp != null && hp < prevHp - 0.01) hitUntil.put(idKey, now + HIT_HOLD_MS);
            lastHpSeen.put(idKey, hp);
            if (living.hurtTime > 0) hitUntil.put(idKey, now + HIT_HOLD_MS);

            double eh = ent.getBbHeight(), ew = ent.getBbWidth();
            double tx = ex, ty = ey + eh + 0.80, tz = ez;
            double dx = tx - camPos.x, dy = ty - camPos.y, dz = tz - camPos.z;
            double dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist > SHOW_DIST || dist < 0.5) continue;

            boolean bossLike = vital || rawMax >= 250
                    || tags.contains("rrpg_boss") || tags.contains("rrpg_boss_spore")
                    || tags.contains("rrpg_boss_add") || tags.contains("rrpg_boss_minion");
            boolean isClose = dist <= CLOSE_DIST;
            boolean holdHit = now < hitUntil.getOrDefault(idKey, 0L);
            boolean full;
            if (bossLike || isClose) full = true;
            else if (dist <= AIM_DIST) {
                if (aimedAt(camPos, fx, fy, fz, ex, ey, ez, ew * 0.5, eh, dist) || holdHit) full = false;
                else continue;
            } else if (holdHit) full = false;
            else continue;

            double zr = dx * fx + dy * fy + dz * fz;
            if (zr <= 0.1) continue;
            double xr = dx * rx + dz * rz;
            double yr = dx * ux + dy * uy + dz * uz;
            double ndcX = (xr / zr) / (tanH * aspect);
            double ndcY = (yr / zr) / tanH;
            if (ndcX < -1.1 || ndcX > 1.1 || ndcY < -1.1 || ndcY > 1.1) continue;
            double sx = sw / 2.0 + ndcX * (sw / 2.0);
            double sy = sh / 2.0 - ndcY * (sh / 2.0);

            long[] occ = occCache.get(idKey);
            if (occ == null || now - occ[0] > 150) {
                occ = new long[]{now, occluded(level, player, camPos, ex, ey + eh * 0.6, ez) ? 1 : 0};
                occCache.put(idKey, occ);
            }
            if (occ[1] == 1) continue;

            double pxPerBlock = (sh / 2.0) / (tanH * zr);
            if (full) {
                double scale = Math.max(0.42, Math.min(PLATE_MAX_SCALE, pxPerBlock * PLATE_WORLD_UNIT));
                double defVal = defenseOf(living, mobLevel, bossLike);
                drawPlateFull(g, font, sx, sy, scale, baseName, (int) mobLevel, defVal, hp, maxHp);
            } else {
                double scale = Math.max(0.38, Math.min(PLATE_MAX_SCALE_AIM, pxPerBlock * PLATE_WORLD_UNIT_AIM));
                drawPlateAim(g, font, sx, sy, scale, baseName, hp, maxHp);
            }
            drawn++;
        }
    }

    // GameRenderer.getFov 는 protected — JS 가 리플렉션으로 읽던 실제 프레임 FOV(질주 보정 포함)를 그대로 읽는다
    private static java.lang.reflect.Method getFovMethod = null;
    private static boolean getFovTried = false;
    private static double readFov(Minecraft mc, Camera cam, float partialTick) {
        try {
            if (!getFovTried) {
                getFovTried = true;
                getFovMethod = mc.gameRenderer.getClass().getDeclaredMethod("getFov", Camera.class, float.class, boolean.class);
                getFovMethod.setAccessible(true);
            }
            if (getFovMethod != null) {
                double f = ((Number) getFovMethod.invoke(mc.gameRenderer, cam, partialTick, true)).doubleValue();
                if (f >= 10 && f <= 150) return f;
            }
        } catch (Exception ignored) {}
        double opt = mc.options.fov().get();
        return (opt >= 20 && opt <= 130) ? opt : 70;
    }

    private static boolean occluded(ClientLevel level, LocalPlayer player, Vec3 cam, double tx, double ty, double tz) {
        try {
            Vec3 to = new Vec3(tx, ty, tz);
            ClipContext ctx = new ClipContext(cam, to, ClipContext.Block.COLLIDER, ClipContext.Fluid.NONE, player);
            BlockHitResult hit = level.clip(ctx);
            if (hit.getType() != HitResult.Type.BLOCK) return false;
            Vec3 loc = hit.getLocation();
            double dx = loc.x - tx, dy = loc.y - ty, dz = loc.z - tz;
            return dx * dx + dy * dy + dz * dz > 0.64;
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean aimedAt(Vec3 cam, double dx, double dy, double dz,
                                   double ex, double ey, double ez, double halfW, double height, double dist) {
        double pad = 0.22 + dist * 0.018;
        double tmin = 0, tmax = 9999;
        double[][] axes = {
                {cam.x, dx, ex - halfW - pad, ex + halfW + pad},
                {cam.y, dy, ey - pad, ey + height + pad},
                {cam.z, dz, ez - halfW - pad, ez + halfW + pad},
        };
        for (double[] a : axes) {
            double o = a[0], d = a[1], lo = a[2], hi = a[3];
            if (Math.abs(d) < 1e-7) {
                if (o < lo || o > hi) return false;
            } else {
                double t1 = (lo - o) / d, t2 = (hi - o) / d;
                if (t1 > t2) { double s = t1; t1 = t2; t2 = s; }
                if (t1 > tmin) tmin = t1;
                if (t2 < tmax) tmax = t2;
                if (tmin > tmax) return false;
            }
        }
        return tmax >= 0 && tmin <= AIM_DIST;
    }

    private static double defenseOf(LivingEntity ent, double mobLevel, boolean bossLike) {
        double v = ent.getAttributeValue(Attributes.ARMOR);
        if (bossLike) return Math.max(0, v);
        double lvArmor = Math.round((Math.max(1, mobLevel) - 1) * 0.05 * 100) / 100.0;
        if (v < lvArmor) v = lvArmor;
        return v;
    }

    private static String fmtDef(double v) {
        double n = Math.max(0, v);
        if (n >= 10) return String.valueOf(Math.round(n));
        if (n >= 1) return trimNum(Math.round(n * 10) / 10.0);
        return trimNum(Math.round(n * 100) / 100.0);
    }

    private static String fmtDefPct(double v) {
        double pct = Math.min(80, Math.max(0, v) * 4);
        if (pct >= 10) return String.valueOf(Math.round(pct));
        return trimNum(Math.round(pct * 10) / 10.0);
    }

    private static String trimNum(double n) {
        if (n == Math.floor(n)) return String.valueOf((long) n);
        return String.valueOf(n);
    }

    private static int levelColor(int mobLevel) {
        int diff = mobLevel - myLevel;
        if (diff >= 5) return RED;
        if (diff >= 3) return YELLOW;
        if (diff <= -5) return GREY;
        return CREAM;
    }

    // ── 그리기 (JS fillPill/drawHpBar/drawArmorIcon/drawPlate* 1:1) ──
    private static void fillRect(GuiGraphics g, double x, double y, double w, double h, int col) {
        int ww = (int) Math.round(w), hh = (int) Math.round(h);
        if (ww <= 0 || hh <= 0) return;
        int x0 = (int) Math.round(x), y0 = (int) Math.round(y);
        g.fill(x0, y0, x0 + ww, y0 + hh, col);
    }

    private static void fillPill(GuiGraphics g, int x, int y, int w, int h, int maxW, int colMain, int colHi) {
        int lim = Math.min(maxW, w);
        if (w <= 0 || h <= 0 || lim <= 0) return;
        int r = h / 2;
        for (int c = 0; c < lim; c++) {
            int top = 0, hcol = h;
            if (c < r) {
                double d = r - c - 0.5;
                double half = Math.sqrt(Math.max(0, (double) r * r - d * d));
                top = (int) Math.round(r - half);
                hcol = (int) Math.round(r + half) - top;
            } else if (c >= w - r) {
                double d = c - (w - r) + 0.5;
                double half = Math.sqrt(Math.max(0, (double) r * r - d * d));
                top = (int) Math.round(r - half);
                hcol = (int) Math.round(r + half) - top;
            }
            if (hcol <= 0) continue;
            fillRect(g, x + c, y + top, 1, hcol, colMain);
            if (hcol >= 3 && colHi != 0) fillRect(g, x + c, y + top, 1, 1, colHi);
        }
    }

    private static void drawHpBar(GuiGraphics g, Font font, int bx, int by, int barW, int barH,
                                  double hp, double maxHp, String hpText) {
        double ratio = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
        boolean low = ratio <= 0.3;
        fillPill(g, bx, by, barW, barH, barW, HP_EDGE, 0);
        if (barW > 2 && barH > 2) {
            fillPill(g, bx + 1, by + 1, barW - 2, barH - 2, barW - 2, HP_TRACK, 0);
            int lim = (int) Math.round((barW - 2) * ratio);
            if (lim > 0) fillPill(g, bx + 1, by + 1, barW - 2, barH - 2, lim,
                    low ? HP_LOW_MAIN : HP_MAIN, low ? HP_LOW_HI : HP_HI);
        }
        if (hpText != null && !hpText.isEmpty()) {
            int tw = font.width(hpText);
            int ty = by + (int) Math.round((barH - 8) / 2.0);
            g.drawString(font, hpText, bx + (int) Math.round((barW - tw) / 2.0), ty, HP_TEXT, true);
        }
    }

    private static final String[] ARMOR_ICON = {
            "###...###", "#########", "#########", ".#######.", ".#######.",
            ".#######.", "..#####..", "..##.##..", "..##.##.."
    };

    private static void drawArmorIcon(GuiGraphics g, int x, int y) {
        for (int i = 0; i < ARMOR_ICON.length; i++)
            for (int j = 0; j < ARMOR_ICON[i].length(); j++)
                if (ARMOR_ICON[i].charAt(j) == '#') fillRect(g, x + j + 1, y + i + 1, 1, 1, 0xB01A1C20);
        for (int i = 0; i < ARMOR_ICON.length; i++)
            for (int j = 0; j < ARMOR_ICON[i].length(); j++)
                if (ARMOR_ICON[i].charAt(j) == '#') fillRect(g, x + j, y + i, 1, 1, 0xFFDADDE4);
    }

    private static void drawPlateFull(GuiGraphics g, Font font, double sx, double sy, double scale,
                                      String baseName, int mobLevel, double defVal, double hp, double maxHp) {
        String hpText = (long) Math.ceil(Math.max(0, hp)) + " / " + (long) Math.ceil(Math.max(1, maxHp));
        String lvText = "Lv." + mobLevel;
        String defText = fmtDef(defVal) + " (" + fmtDefPct(defVal) + "%)";
        int nameW = font.width(baseName);
        int lvW = font.width(lvText);
        int defW = font.width(defText);
        int line2W = lvW + 4 + 9 + 3 + defW;
        double nameScale = 1.15;
        int nameSW = (int) Math.round(nameW * nameScale);
        int barW = Math.max(70, Math.max(nameSW + 8, line2W + 6));
        int totalW = Math.max(barW, Math.max(nameSW, line2W));
        int barH = 10;
        int barY = -barH;
        int line2Y = barY - 13;
        int nameY = line2Y - 13;
        PoseStack pose = g.pose();
        pose.pushPose();
        pose.translate(Math.round(sx), Math.round(sy), 0);
        pose.scale((float) scale, (float) scale, 1);
        int x0 = -Math.round(totalW / 2f);
        pose.pushPose();
        pose.translate(-Math.round(nameSW / 2f), nameY, 0);
        pose.scale((float) nameScale, (float) nameScale, 1);
        g.drawString(font, baseName, 0, 0, CREAM, true);
        pose.popPose();
        int l2x = -Math.round(line2W / 2f);
        g.drawString(font, lvText, l2x, line2Y, levelColor(mobLevel), true);
        drawArmorIcon(g, l2x + lvW + 4, line2Y);
        g.drawString(font, defText, l2x + lvW + 4 + 9 + 3, line2Y, HP_TEXT, true);
        drawHpBar(g, font, x0, barY, barW, barH, hp, maxHp, hpText);
        pose.popPose();
    }

    private static void drawPlateAim(GuiGraphics g, Font font, double sx, double sy, double scale,
                                     String baseName, double hp, double maxHp) {
        int nameW = font.width(baseName);
        int barH = 6;
        int barW = Math.max(38, nameW + 6);
        int barY = -barH;
        int nameY = barY - 11;
        PoseStack pose = g.pose();
        pose.pushPose();
        pose.translate(Math.round(sx), Math.round(sy), 0);
        pose.scale((float) scale, (float) scale, 1);
        g.drawString(font, baseName, -Math.round(nameW / 2f), nameY, CREAM, true);
        drawHpBar(g, font, -Math.round(barW / 2f), barY, barW, barH, hp, maxHp, "");
        pose.popPose();
    }
}
