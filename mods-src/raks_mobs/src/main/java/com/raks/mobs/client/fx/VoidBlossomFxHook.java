package com.raks.mobs.client.fx;

import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.core.particles.ParticleType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.protocol.game.ClientboundLevelParticlesPacket;
import net.minecraft.resources.ResourceLocation;

/**
 * 🌸 공허의 꽃(Void Blossom · Bosses of Mass Destruction 1.3.3) 바닥 인디케이터 1:1 → S2-C「코어 플라즈마」 사각 장판·충격파 치환.
 *
 *  BOMD 원본은 서버에서 가시/파동/포자 폭발 예고를 바닥 `+` 십자가 파티클로 브로드캐스트한다:
 *    · {@code SpikeAction.placeSpikes} → {@code Spikes.placeRift(BlockPos up)}:
 *        파티클 {@code bosses_of_mass_destruction:void_blossom_spike_indicator} 를 up.x+0.5 · up.y+0.1 · up.z+0.5 에 송신
 *        (riftTime 20틱 = 1,000ms 뒤 그 칸 damage AABB + SpikeS2CPacket → 실제 가시 생성)
 *    · {@code SpikeWaveAction.placeRifts} → 같은 {@code Spikes.placeRift}: 파티클
 *        {@code void_blossom_spike_wave_indicator} · riftTime 30틱 = 1,500ms (반경 7/14/21 링 블록 전부)
 *    · {@code SporeBallProjectile.doExplosion} → {@code RiftBurst.placeRift(BlockPos up)}: 파티클
 *        {@code bosses_of_mass_destruction:spore_indicator} · riftTime 30틱 = 1,500ms (반경 7 원형 블록 전부)
 *  (전부 decompile 로 확인 — 세 파티클 타입은 공허의 꽃 전용이다.)
 *
 *  → 클라이언트 패킷 단계(VoidBlossomIndicatorMixin)에서 이 세 인디케이터 패킷을 취소해 원본 `+` 십자가를 숨기고,
 *    패킷에 실린 정확한 (x, y, z) = 인디케이터 블록 좌표 그대로 S2-C 사각 장판(SHAPE_VB_CIRCLE · 반폭 0.5 = 가시 판정 1×1 블록)을
 *    같은 높이(y+0.10)에 1:1 로 띄운다. 착탄 사각 충격파(SHAPE_VB_IMPACT)는
 *      · 가시·파동: 실제 가시 생성 패킷(SpikeS2CPacket → VoidBlossomClientSpikeHandler.addSpike, VoidBlossomClientSpikeHandlerMixin)
 *      · 포자 폭발: RiftBurst riftTime(1,500ms) 지연으로
 *    같은 좌표에 맞춰 띄운다. 빛기둥(SHAPE_VB_BEAM)은 그리지 않는다.
 *
 *  좌표 높이: RaksFx 바닥 쿼드는 f.y + 0.10 에 그려진다. BOMD 인디케이터 y 는 up.y + 0.1 이므로
 *  f.y = floor(packet.y) = up.y 를 넘기면 원본 파티클과 정확히 같은 높이(바닥 윗면 + 0.1)에 깔린다.
 *
 *  ★ 2026-12-31 같은 패턴 통짜 묶음 (형락님 "한칸한칸 네모 → 같은 패턴이면 묶어서 하나로"):
 *    원작은 인디케이터를 블록 1칸마다 따로 보낸다 — SpikeAction 13패킷(×3 placement) · SpikeWave 149/464/760패킷 · spore 149패킷 ·
 *    착탄 SpikeS2CPacket 도 가시 1칸마다 addSpike. 한 틱에 몰려오는 같은 종류·같은 높이의 패킷을 80ms 디바운스 창 안에서
 *    한 군집으로 모았다가(flushPending) 1×1 타일 13/149/464/760장 대신 셀 합집합 "통짜 1장"(RaksFx.vbMergedTele / vbMergedImpact)으로 띄운다.
 *    → 원본 `+` 취소(ci.cancel) 100% 그대로 · 판정(서버 피해 AABB = 1×1 블록) 무변경 · 렌더 모양만 군집 1장.
 *    창 안 spore_indicator(SP-B 15×15 1장이 이미 떠 있음)는 예전처럼 `+` 숨김만 한다.
 *
 *  클라이언트 전용 · 실패해도 예외를 밖으로 던지지 않는다(원본 동작 보호).
 */
public final class VoidBlossomFxHook {
    private VoidBlossomFxHook() {}

    private static final String NS = "bosses_of_mass_destruction";
    private static final String ID_SPIKE = NS + ":void_blossom_spike_indicator";
    private static final String ID_WAVE = NS + ":void_blossom_spike_wave_indicator";
    private static final String ID_SPORE = NS + ":spore_indicator";

    /** BOMD 1.3.3 원본 수치 — SpikeAction Spikes(riftTime 20틱) */
    private static final double SPIKE_FUSE_MS = 20 * 50.0;
    /** SpikeWaveAction Spikes(riftTime 30틱) */
    private static final double WAVE_FUSE_MS = 30 * 50.0;
    /** SporeBallProjectile RiftBurst(riftTime 30틱) */
    private static final double SPORE_FUSE_MS = 30 * 50.0;

    /** 사각 타일 반폭(블록) — BOMD 가시 피해 AABB 와 같은 1×1 블록. 원본 + 십자가 파티클(최대 1.0 블록)과 같은 발자국. */
    private static final double TILE_HALF = 0.5;
    /** 착탄 충격파 반폭 — 기존 fxVbImpact 관례(half + 0.6). (포자탄 SP-B 15×15 착탄이 사용) */
    private static final double IMPACT_RADIUS = TILE_HALF + 0.6;
    private static final double IMPACT_MS = 520.0;

    // ── 2026-12-31 원작 인디케이터/착탄 군집 통짜 1장 묶음 ───────────────────────────────────
    /** 같은 패킷 군집을 모으는 디바운스 창 — 한 틱에 몰려오는 패킷(13·149·464·760장)을 기다렸다가 1장으로 합친다. */
    private static final long CLUSTER_DEBOUNCE_NS = 80_000_000L;
    private static final int KIND_SPIKE = 1;
    private static final int KIND_WAVE = 2;
    private static final int KIND_SPORE = 3;
    private static final int KIND_IMPACT = 4;

    /** 모으는 중인 패킷 군집 1개 — 같은 kind · 같은 높이(fy) 패킷을 창 안에서 합친다. */
    private static final class Batch {
        final int kind;
        final int fy;
        final String dim;
        final long firstNs;
        final java.util.HashSet<Long> cells = new java.util.HashSet<>();
        Batch(int kind, int fy, String dim, long firstNs) {
            this.kind = kind; this.fy = fy; this.dim = dim; this.firstNs = firstNs;
        }
    }

    private static final Object LOCK = new Object();
    private static final java.util.ArrayList<Batch> PENDING = new java.util.ArrayList<>();

    /** 패킷 1장(셀 1칸)을 해당 kind·높이 군집에 넣는다 — 창이 지난 옛 군집은 먼저 합쳐 띄운다. */
    private static void enqueue(int kind, int ix, int iz, int fy) {
        synchronized (LOCK) {
            long now = System.nanoTime();
            Batch b = null;
            for (int i = 0; i < PENDING.size(); i++) {
                Batch c = PENDING.get(i);
                if (c.kind != kind || c.fy != fy) continue;
                if (now - c.firstNs > CLUSTER_DEBOUNCE_NS) { PENDING.remove(i); flushOne(c, now); i--; continue; }
                b = c;
                break;
            }
            if (b == null) {
                b = new Batch(kind, fy, RaksFx.getDim(), now);
                PENDING.add(b);
            }
            b.cells.add(ExactTileGrid.pack(ix, iz));
        }
    }

    /** 군집 1개를 셀 합집합 통짜 1장으로 띄운다 (호출자가 LOCK 보유). */
    private static void flushOne(Batch b, long now) {
        try {
            if (b == null || b.cells.isEmpty()) return;
            if (b.dim == null || !b.dim.equals(RaksFx.getDim())) return;   // 차원이 바뀌었으면 버린다
            long[] cells = new long[b.cells.size()];
            int n = 0;
            for (Long c : b.cells) { if (c != null && n < cells.length) cells[n++] = c; }
            if (n != cells.length) cells = java.util.Arrays.copyOf(cells, n);
            if (n == 0) return;
            java.util.Arrays.sort(cells);
            int minIx = Integer.MAX_VALUE, maxIx = Integer.MIN_VALUE, minIz = Integer.MAX_VALUE, maxIz = Integer.MIN_VALUE;
            for (int i = 0; i < n; i++) {
                int ix = ExactTileGrid.cellX(cells[i]), iz = ExactTileGrid.cellZ(cells[i]);
                if (ix < minIx) minIx = ix;
                if (ix > maxIx) maxIx = ix;
                if (iz < minIz) minIz = iz;
                if (iz > maxIz) maxIz = iz;
            }
            double cx = (minIx + maxIx + 1) * 0.5, cz = (minIz + maxIz + 1) * 0.5;
            double hx = (maxIx - minIx + 1) * 0.5, hz = (maxIz - minIz + 1) * 0.5;
            double maxR = Math.sqrt(hx * hx + hz * hz);
            double fy = b.fy;
            if (b.kind == KIND_SPIKE) {
                RaksFx.vbMergedTele(cx, fy, cz, maxR, SPIKE_FUSE_MS, 0.0, cells);
            } else if (b.kind == KIND_WAVE) {
                RaksFx.vbMergedTele(cx, fy, cz, maxR, WAVE_FUSE_MS, 0.0, cells);
            } else if (b.kind == KIND_SPORE) {
                // 창 밖 폴백 — 포자탄 15×15 1장이 없을 때만: 통짜 군집 1장 + 1,500ms 지연 통짜 충격파 1장
                RaksFx.vbMergedTele(cx, fy, cz, maxR, SPORE_FUSE_MS, 0.0, cells);
                RaksFx.vbMergedImpact(cx, fy, cz, maxR, IMPACT_MS, SPORE_FUSE_MS, cells);
            } else if (b.kind == KIND_IMPACT) {
                RaksFx.vbMergedImpact(cx, fy, cz, maxR, IMPACT_MS, 0.0, cells);
            }
        } catch (Throwable ignored) {}
    }

    /** 디바운스 창이 지난 군집을 합쳐 띄운다 — RaksFxRenderer 가 매 프레임 호출. */
    public static void flushPending(long now) {
        synchronized (LOCK) {
            if (PENDING.isEmpty()) return;
            for (int i = 0; i < PENDING.size(); i++) {
                Batch b = PENDING.get(i);
                if (now - b.firstNs >= CLUSTER_DEBOUNCE_NS) {
                    PENDING.remove(i);
                    flushOne(b, now);
                    i--;
                }
            }
        }
    }

    /** QA·정리용 — 대기 중인 군집을 기다리지 않고 지금 모두 합쳐 띄운다. */
    public static void flushPendingNow() {
        synchronized (LOCK) {
            if (PENDING.isEmpty()) return;
            long now = System.nanoTime();
            for (int i = 0; i < PENDING.size(); i++) flushOne(PENDING.get(i), now);
            PENDING.clear();
        }
    }

    /** 접속 종료·차원 이탈 정리 — 아직 합치지 않은 패킷 군집 버리기. */
    public static void clearPending() {
        synchronized (LOCK) { PENDING.clear(); }
    }

    // ── 2026-12-30 포자탄 SP-B「독성 균사 격자 타일」 (15×15 1장 · 독 해골 웅덩이) ─────────
    /** SP-B 장판 반폭 7.5 블록 = 15×15 (BOMD 반경 7 원 149칸 외접 정사각). */
    private static final double SPORE_RADIUS = 7.5;
    private static final double SPORE_IMPACT_MS = 520.0;
    /** 착탄 순간부터 원본 `+` 숨김만 할 spore_indicator 창 길이 = riftTime 1,500ms + 여유 400ms. */
    private static final long SPORE_WINDOW_NS = 1_900_000_000L;
    /** 창 안의 spore_indicator 좌표가 이 장판(반폭 7.5 + 여유) 안인지 판정. */
    private static final double SPORE_WINDOW_HALF = 8.5;
    private static volatile long sporeWindowUntilNs = 0L;
    private static volatile double sporeWinX = 0.0, sporeWinZ = 0.0;

    // ── 2026-12-30 꽃잎 칼날 BL-B「크리스탈 블레이드 라인」 (실제 ±20° 라인 1:1) ──────
    private static final double BLADE_HALF_WIDTH = 1.5;
    private static final double BLADE_HALF_LEN = 8.0;
    /** PetalBladeProjectile ProjectileData.speed = 0.9 블록/틱. */
    private static final double BLADE_SPEED_PER_TICK = 0.9;
    private static final double BLADE_TRAIL_MS = 220.0;
    /** 대상 AABB 중심 = 발 높이 + 0.9 (플레이어 높이 1.8 의 절반) → 바닥 블록 y 보정. */
    private static final double PLAYER_HALF_HEIGHT = 0.9;

    /**
     * 포자탄 착탄 순간 — BOMD SporeBallProjectile.handleEntityEvent(byte)5 HEAD (클라 이벤트 5 는 착탄 1회).
     *  center = blockPosition + 0.5 (doExplosion 의 RiftBurst 중심과 같은 식) · floorY = blockPosition.getY() (장판을 깔 바닥 위 공기 블록).
     *  → SP-B 15×15 독성 균사 격자 장판 1장 (1,500ms) + 1,500ms 지연 SP-B 독 폭발 충격파 1장 (520ms).
     *  이 1.5초 창에 도착하는 spore_indicator 149패킷은 VoidBlossomIndicatorMixin → applyIndicator 가 원본 `+` 숨김만 한다.
     */
    public static void onSporeBallBurst(double cx, double floorY, double cz) {
        try {
            if (!Double.isFinite(cx) || !Double.isFinite(floorY) || !Double.isFinite(cz)) return;
            sporeWinX = cx; sporeWinZ = cz;
            sporeWindowUntilNs = System.nanoTime() + SPORE_WINDOW_NS;
            RaksFx.vbSpore(cx, floorY, cz, SPORE_RADIUS, SPORE_FUSE_MS, 0.0);
            RaksFx.vbSporeImpact(cx, floorY, cz, SPORE_RADIUS, SPORE_IMPACT_MS, SPORE_FUSE_MS);
        } catch (Throwable ignored) {}
    }

    /** 착탄 직후 1.5초 창 안에서 그 포자탄 장판 범위에 들어오는 spore_indicator 패킷인가. */
    public static boolean inSporeWindow(double x, double z) {
        long until = sporeWindowUntilNs;
        if (until <= 0L || System.nanoTime() > until) return false;
        return Math.abs(x - sporeWinX) <= SPORE_WINDOW_HALF && Math.abs(z - sporeWinZ) <= SPORE_WINDOW_HALF;
    }

    /**
     * 꽃잎 칼날 발사 1회 (11발 직선 라인) — BOMD BladeAction.lambda$perform$5 의 MathUtils.lineCallback 가로채기.
     *  start/end = BOMD 가 실제로 만든 ±20° 라인 끝점 (대상 중심 ± 7.0) · eye = 보스 눈 좌표 (투사체 발사점 = eye + 1블록).
     *  → 실제 라인의 바닥 투영으로 BL-B 직선 예고 밴드(반폭 1.5 · 반길이 8.0) 1장 + 도달 시각에 맞춰 BL-B 관통 궤적 220ms.
     */
    public static void onBladeVolley(double sx, double sy, double sz, double ex, double ey, double ez,
                                     double ox, double oy, double oz) {
        try {
            double[] plan = planBladeVolley(sx, sy, sz, ex, ey, ez, ox, oy, oz);
            if (plan == null) return;
            applyBladeLine(plan[0], plan[1], plan[2], plan[3], plan[4], plan[5], plan[6], plan[7]);
        } catch (Throwable ignored) {}
    }

    /**
     * 꽃잎 칼날 1회 라인 → 예고/궤적 파라미터 계산 (서버 믹신이 패킷으로 뿌릴 때 사용).
     * @return {cx, floorY, cz, halfW, halfLen, dirRad, durMs, trailMs} 또는 불량 입력이면 null
     */
    public static double[] planBladeVolley(double sx, double sy, double sz, double ex, double ey, double ez,
                                           double ox, double oy, double oz) {
        if (!Double.isFinite(sx) || !Double.isFinite(sy) || !Double.isFinite(sz)
                || !Double.isFinite(ex) || !Double.isFinite(ey) || !Double.isFinite(ez)) return null;
        double cx = (sx + ex) * 0.5, cy = (sy + ey) * 0.5, cz = (sz + ez) * 0.5;
        double hdx = ex - sx, hdz = ez - sz;
        if (Math.abs(hdx) < 1e-4 && Math.abs(hdz) < 1e-4) return null;
        // rectQuad 로컬 lz(길이) 축 = (-sin ang, cos ang) → 길이 방향 (hdx, hdz) 와 일치하는 ang
        double ang = Math.atan2(hdz, hdx) - Math.PI * 0.5;
        // 바닥 높이 — 라인 중심(= 대상 AABB 중심 y · 발 높이 + 0.9) 기준 (라인은 ±20° 세로 기울기를 가질 수 있다)
        double floorY = Math.floor(cy - PLAYER_HALF_HEIGHT + 0.05);
        double flightMs = 260.0;
        if (Double.isFinite(ox) && Double.isFinite(oy) && Double.isFinite(oz)) {
            double dx = cx - ox, dy = cy - (oy + 1.0), dz = cz - oz;   // 발사점 = 보스 눈 + yAxis 1블록
            double dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            flightMs = Math.max(120.0, Math.min(2400.0, dist / BLADE_SPEED_PER_TICK * 50.0));
        }
        return new double[] { cx, floorY, cz, BLADE_HALF_WIDTH, BLADE_HALF_LEN, ang, flightMs, BLADE_TRAIL_MS };
    }

    /** BL-B 예고 1장 + 지연 궤적 1장 (클라이언트 렌더 목록) — 서버 패킷(VoidBladeLinePayload) 수신 시 각 클라이언트가 호출. */
    public static void applyBladeLine(double cx, double y, double cz, double halfW, double halfLen,
                                      double dirRad, double durMs, double trailMs) {
        try {
            RaksFx.vbLine(cx, y, cz, halfW, halfLen, dirRad, durMs, 0.0);
            RaksFx.vbTrail(cx, y, cz, halfW, halfLen, dirRad, trailMs, durMs);
        } catch (Throwable ignored) {}
    }

    /**
     * 파티클 패킷 처리(VoidBlossomIndicatorMixin → ClientPacketListener.handleParticleEvent HEAD).
     * 공허의 꽃 바닥 인디케이터 패킷이면 원본 `+` 파티클을 취소하고 그 좌표에 S2-C 장판을 띄운다. true = 패킷 취소.
     */
    public static boolean onIndicatorPacket(ClientboundLevelParticlesPacket packet) {
        if (packet == null) return false;
        try {
            String id = particleId(packet.getParticle());
            if (id == null) return false;
            return applyIndicator(id, packet.getX(), packet.getY(), packet.getZ());
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 공허의 꽃 인디케이터 id + 브로드캐스트된 정확한 좌표 → 디바운스 창 안에서 같은 패턴군을 모아 통짜 1장으로 띄운다.
     * true = 공허의 꽃 인디케이터(원본 + 십자 파티클 숨김 대상).
     */
    public static boolean applyIndicator(String id, double x, double y, double z) {
        try {
            int kind;
            if (ID_SPIKE.equals(id)) {
                kind = KIND_SPIKE;          // 착탄은 실제 가시 생성(SpikeS2CPacket → addSpike)에서
            } else if (ID_WAVE.equals(id)) {
                kind = KIND_WAVE;
            } else if (ID_SPORE.equals(id)) {
                // 2026-12-30 SP-B — 포자탄 착탄 창(1.5초) 안의 spore_indicator 149패킷은 원본 `+` 숨김만.
                //   단일 15×15 장판(vbSpore) + 지연 독 폭발(vbSporeImpact)은 onSporeBallBurst 가 1번만 띄운다.
                if (inSporeWindow(x, z)) return true;
                kind = KIND_SPORE;
            } else {
                return false;
            }
            if (!Double.isFinite(x) || !Double.isFinite(y) || !Double.isFinite(z)) return true; // 좌표 불량 — 원본 +만 숨김
            int ix = (int) Math.floor(x), iz = (int) Math.floor(z), fy = (int) Math.floor(y);
            enqueue(kind, ix, iz, fy);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /**
     * 실제 가시 생성 좌표(SpikeS2CPacket → VoidBlossomClientSpikeHandler.addSpike(BlockPos groundPos)) 순간 착탄 충격파.
     * 패킷의 BlockPos 는 인디케이터가 떴던 up 블록의 '바닥'(groundPos = up.below()) 이므로 높이는 groundPos.y + 1.
     * 같은 틱에 몰려오는 13·149·464·760개 addSpike 는 한 군집으로 모아 통짜 충격파 1장으로 띄운다.
     */
    public static void onSpikeBurst(BlockPos groundPos) {
        if (groundPos == null) return;
        try {
            enqueue(KIND_IMPACT, groundPos.getX(), groundPos.getZ(), groundPos.getY() + 1);
        } catch (Throwable ignored) {}
    }

    /** ParticleOptions → 레지스트리 id 문자열 (예: bosses_of_mass_destruction:void_blossom_spike_indicator). */
    public static String particleId(ParticleOptions opts) {
        if (opts == null) return null;
        try {
            ParticleType<?> type = opts.getType();
            if (type == null) return null;
            ResourceLocation rl = BuiltInRegistries.PARTICLE_TYPE.getKey(type);
            return rl == null ? null : rl.toString();
        } catch (Throwable t) {
            return null;
        }
    }
}
