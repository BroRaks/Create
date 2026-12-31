package com.raks.mobs.client.fx;

/**
 * 1:1 정확한 피격 칸 격자 — 블록 1셀 = 1블록.
 *
 *  · 보스가 실제로 때리는 판정 공식(원 · 링 · 부채꼴 · 직선 · 사각 · 등 뒤 약점 · 발구르기 고리)에
 *    '셀 중심(ix+0.5, iz+0.5)' 이 들어가는 블록 칸만 고른다. 칸이 하나라도 걸치면(면적 교차) 칠하는
 *    방식이 아니라, 실제 판정이 플레이어 '위치' 기준이므로 1블록 칸은 중심 대표점으로 판정한다.
 *    → 맞는 칸은 0.1초 안에 읽히고, 안 맞는 칸은 완전히 투명(장식 바깥 테두리 0).
 *
 *  · 좌표 규약 (Cataclysm 8종 fxPayload · 강철 기사 WroughtnautFxHook 공용):
 *      ox, oz   = 판정 기준점(보스/장판 중심 · 월드 좌표, 소수 가능)
 *      dirRad   = 기준 방향(라디안 · atan2(dz, dx) · MC yaw 0=+Z 기준 전방 = (-sin yaw, cos yaw))
 *      r        = 반지름/길이(블록) · inner = 안쪽 반지름/고리 거리 · w = 직선 반폭 / 고리 상자 반폭
 *      halfRad  = 부채꼴 반각(rad) 또는 등 뒤 약점에서 '정면 차단 반각'(rad)
 *
 *  · 순수 Java(마인크래프트 타입 0) — 단위 테스트에서 그대로 컴파일·실행한다.
 */
public final class ExactTileGrid {
    private ExactTileGrid() {}

    public static final int REGION_CIRCLE = 0;      // dist <= r
    public static final int REGION_RING = 1;        // inner <= dist <= r
    public static final int REGION_CONE = 2;        // dist <= r && |angleDiff| <= halfRad
    public static final int REGION_LINE = 3;        // 0 <= proj <= r && |perp| <= w
    public static final int REGION_SQUARE = 4;      // |dx| <= r && |dz| <= r
    public static final int REGION_REAR = 5;        // dist <= r && |angleDiff| >= halfRad  (등 뒤 약점 = 정면 halfRad 밖)
    public static final int REGION_STOMP_RING = 6;  // 원(반지름 inner)이 셀 ±w 상자와 교차 (발구르기 확산 고리)
    public static final int REGION_STOMP_BAND = 7;  // 발구르기 전체 위험대 — 고리 3,4,5,6 중 하나라도 교차
    public static final int REGION_CORRIDOR = 8;     // 직선 회랑(기점 칸 제외) — 1 <= proj <= r && |perp| <= w (KN-1 강철 돌진 1×12)
    public static final int REGION_COUNT = 9;

    /** 발구르기 확산 거리 — 원작 AnimationFWNStompAttackAI: tick 10/12/14/16 → tick/2 − 2 = 3,4,5,6. */
    public static final double[] STOMP_DISTANCES = { 3.0, 4.0, 5.0, 6.0 };
    /** 발구르기 판정 상자 반폭 (원작 AABB px±1.5, pz±1.5). */
    public static final double STOMP_HALF = 1.5;

    private static final double EPS = 1e-9;
    private static final int BIAS = 0x20000000;

    /** 셀 좌표(ix, iz) → 정렬 가능한 64비트 키 (ix 오름차순 → iz 오름차순). */
    public static long pack(int ix, int iz) {
        return ((long) (ix + BIAS) << 32) | ((iz + BIAS) & 0xFFFFFFFFL);
    }

    public static int cellX(long packed) {
        return (int) (packed >> 32) - BIAS;
    }

    public static int cellZ(long packed) {
        return (int) (packed & 0xFFFFFFFFL) - BIAS;
    }

    /** [-PI, PI) 로 감은 두 각도의 차이. */
    public static double angDiff(double a, double b) {
        double d = a - b;
        while (d >= Math.PI) d -= Math.PI * 2.0;
        while (d < -Math.PI) d += Math.PI * 2.0;
        return d;
    }

    /**
     * 원(반지름 d)이 셀 중심 기준 ±hw 상자와 교차하는가 — 원작 발구르기 판정(원 위 표본점 ±1.5 상자) 그대로.
     */
    public static boolean ringHitsBox(double dx, double dz, double d, double hw) {
        double x0 = dx - hw, x1 = dx + hw, z0 = dz - hw, z1 = dz + hw;
        double minX = (x0 <= 0.0 && x1 >= 0.0) ? 0.0 : Math.min(Math.abs(x0), Math.abs(x1));
        double minZ = (z0 <= 0.0 && z1 >= 0.0) ? 0.0 : Math.min(Math.abs(z0), Math.abs(z1));
        double rMin = Math.sqrt(minX * minX + minZ * minZ);
        double ax = Math.max(Math.abs(x0), Math.abs(x1));
        double az = Math.max(Math.abs(z0), Math.abs(z1));
        double rMax = Math.sqrt(ax * ax + az * az);
        return d >= rMin - EPS && d <= rMax + EPS;
    }

    /**
     * 셀 중심 (cx, cz)이 이 영역의 실제 피격 칸인가.
     * region 0..4 는 Cataclysm 8종 rrpg_boss_cataclysm_fx 의 shape(circle/ring/cone/line/square) 와 1:1.
     */
    public static boolean hit(int region, double cx, double cz, double ox, double oz,
                              double r, double inner, double w, double halfRad, double dirRad) {
        double dx = cx - ox, dz = cz - oz;
        double d2 = dx * dx + dz * dz;
        switch (region) {
            case REGION_CIRCLE:
                return d2 <= r * r + EPS;
            case REGION_RING:
                return d2 <= r * r + EPS && d2 >= inner * inner - EPS;
            case REGION_CONE: {
                if (d2 > r * r + EPS) return false;
                if (d2 < 1e-12) return true;
                return Math.abs(angDiff(Math.atan2(dz, dx), dirRad)) <= halfRad + EPS;
            }
            case REGION_LINE: {
                double ux = Math.cos(dirRad), uz = Math.sin(dirRad);
                double t = dx * ux + dz * uz;
                double p = -dx * uz + dz * ux;
                return t >= -EPS && t <= r + EPS && Math.abs(p) <= w + EPS;
            }
            case REGION_SQUARE:
                return Math.abs(dx) <= r + EPS && Math.abs(dz) <= r + EPS;
            case REGION_REAR: {
                if (d2 > r * r + EPS) return false;
                if (d2 < 1e-12) return false;
                return Math.abs(angDiff(Math.atan2(dz, dx), dirRad)) >= halfRad - EPS;
            }
            case REGION_STOMP_RING:
                return ringHitsBox(dx, dz, inner, w <= 0.0 ? STOMP_HALF : w);
            case REGION_STOMP_BAND: {
                double hw = w <= 0.0 ? STOMP_HALF : w;
                for (int i = 0; i < STOMP_DISTANCES.length; i++) {
                    if (ringHitsBox(dx, dz, STOMP_DISTANCES[i], hw)) return true;
                }
                return false;
            }
            case REGION_CORRIDOR: {
                double ux = Math.cos(dirRad), uz = Math.sin(dirRad);
                double t = dx * ux + dz * uz;
                double p = -dx * uz + dz * ux;
                return t >= 1.0 - EPS && t <= r + EPS && Math.abs(p) <= w + EPS;
            }
            default:
                return false;
        }
    }

    /** 영역을 모두 덮는 후보 반경(블록) — 셀 중심 스캔 범위. */
    public static double boundRadius(int region, double r, double inner, double w) {
        switch (region) {
            case REGION_LINE:
            case REGION_CORRIDOR:
                return r + Math.max(0.0, w) + 1.5;
            case REGION_STOMP_RING:
                return inner + (w <= 0.0 ? STOMP_HALF : w) + 1.5;
            case REGION_STOMP_BAND: {
                double dMax = 0.0;
                for (int i = 0; i < STOMP_DISTANCES.length; i++) dMax = Math.max(dMax, STOMP_DISTANCES[i]);
                return dMax + (w <= 0.0 ? STOMP_HALF : w) + 1.5;
            }
            default:
                return Math.max(0.0, r) + 1.5;
        }
    }

    /**
     * 영역에 들어가는 모든 블록 셀을 [ix 오름차순 → iz 오름차순] 으로 돌려준다 (packed long · 이분 탐색 가능).
     */
    public static long[] collect(int region, double ox, double oz, double r, double inner, double w,
                                 double halfRad, double dirRad) {
        if (region < 0 || region >= REGION_COUNT) return new long[0];
        if (!Double.isFinite(ox) || !Double.isFinite(oz)) return new long[0];
        if (!Double.isFinite(r) && region != REGION_STOMP_RING && region != REGION_STOMP_BAND) return new long[0];
        double bound = boundRadius(region, Double.isFinite(r) ? r : 0.0, inner, w);
        if (bound > 128.0) bound = 128.0;
        int ix0 = (int) Math.floor(ox - bound), ix1 = (int) Math.floor(ox + bound);
        int iz0 = (int) Math.floor(oz - bound), iz1 = (int) Math.floor(oz + bound);
        int maxCells = 4 * 4096;
        long[] tmp = new long[Math.min(maxCells, (ix1 - ix0 + 1) * (iz1 - iz0 + 1))];
        int n = 0;
        for (int ix = ix0; ix <= ix1; ix++) {
            double cx = ix + 0.5;
            for (int iz = iz0; iz <= iz1; iz++) {
                double cz = iz + 0.5;
                if (hit(region, cx, cz, ox, oz, r, inner, w, halfRad, dirRad)) {
                    if (n >= tmp.length) {
                        long[] grow = new long[Math.min(maxCells, tmp.length * 2 + 16)];
                        System.arraycopy(tmp, 0, grow, 0, n);
                        tmp = grow;
                    }
                    tmp[n++] = pack(ix, iz);
                }
            }
        }
        long[] out = new long[n];
        System.arraycopy(tmp, 0, out, 0, n);
        return out;
    }

    /** 셀이 이 영역의 피격 칸인가 (이분 탐색). */
    public static boolean contains(long[] cells, int ix, int iz) {
        if (cells == null || cells.length == 0) return false;
        return java.util.Arrays.binarySearch(cells, pack(ix, iz)) >= 0;
    }

    // ════════════════════════════════════════════════════════════════
    //  2026-12-31 같은 패턴 통짜 묶음 — 셀 합집합 → 축 정렬 사각형 병합 · 바깥 경계선 병합
    //    · 모양(1×N · 3×3 · 3×5 · 13칸 팔각 · 원 · 고리)이 무엇이든 셀 합집합은 그대로(1블록=1셀 경계 유지)
    //    · 안쪽 1×1 격자선 0 — 병합 사각형 채움 + 합집합 외곽선만 그린다.
    // ════════════════════════════════════════════════════════════════

    /**
     * 셀 목록(pack 정렬)을 겹침 없는 축 정렬 사각형으로 탐욕 병합한다.
     *  @return int[]{ ix0, iz0, ix1, iz1, ... } — 셀 좌표 포함 범위([ix0..ix1]×[iz0..iz1] 셀)
     */
    public static int[] mergeRects(long[] cells) {
        if (cells == null || cells.length == 0) return new int[0];
        int n = cells.length;
        java.util.HashMap<Long, Integer> idx = new java.util.HashMap<>(n * 2);
        for (int i = 0; i < n; i++) idx.put(cells[i], i);
        boolean[] used = new boolean[n];
        int[] out = new int[n * 4];
        int m = 0;
        for (int i = 0; i < n; i++) {
            if (used[i]) continue;
            int ix0 = cellX(cells[i]), iz0 = cellZ(cells[i]);
            // 1) +ix 로 최대 폭 (같은 iz 줄에서 미사용 연속 칸)
            int w = 1;
            while (true) {
                Integer j = idx.get(pack(ix0 + w, iz0));
                if (j == null || used[j]) break;
                w++;
            }
            // 2) +iz 로 같은 폭이 전부 비어 있는 최대 높이
            int h = 1;
            outer:
            while (true) {
                for (int k = 0; k < w; k++) {
                    Integer j = idx.get(pack(ix0 + k, iz0 + h));
                    if (j == null || used[j]) break outer;
                }
                h++;
            }
            for (int dz = 0; dz < h; dz++) {
                for (int dx = 0; dx < w; dx++) used[idx.get(pack(ix0 + dx, iz0 + dz))] = true;
            }
            out[m++] = ix0; out[m++] = iz0; out[m++] = ix0 + w - 1; out[m++] = iz0 + h - 1;
        }
        return java.util.Arrays.copyOf(out, m);
    }

    /**
     * 셀 합집합의 바깥 경계선을 직선 구간으로 병합해 돌려준다 (안쪽 영역과 맞닿은 변은 제외).
     *  @return int[]{ x0, z0, x1, z1, side, ... } — 셀 모서리 좌표(블록 경계 정수 · 셀 (ix,iz) 는 [ix,ix+1]×[iz,iz+1])
     *          side 0 = 북(x0..x1, z=z0 · 안쪽 +z) · 1 = 남(z=z0 · 안쪽 −z) · 2 = 서(z0..z1, x=x0 · 안쪽 +x) · 3 = 동(x=x0 · 안쪽 −x)
     */
    public static int[] boundaryRuns(long[] cells) {
        if (cells == null || cells.length == 0) return new int[0];
        int n = cells.length;
        java.util.HashSet<Long> set = new java.util.HashSet<>(n * 2);
        for (int i = 0; i < n; i++) set.add(cells[i]);
        // 북/남 = 수평 변(z 경계 고정, x 따라 연속) · 서/동 = 수직 변(x 경계 고정, z 따라 연속)
        java.util.TreeMap<Integer, java.util.ArrayList<Integer>> north = new java.util.TreeMap<>();
        java.util.TreeMap<Integer, java.util.ArrayList<Integer>> south = new java.util.TreeMap<>();
        java.util.TreeMap<Integer, java.util.ArrayList<Integer>> west = new java.util.TreeMap<>();
        java.util.TreeMap<Integer, java.util.ArrayList<Integer>> east = new java.util.TreeMap<>();
        for (int i = 0; i < n; i++) {
            int ix = cellX(cells[i]), iz = cellZ(cells[i]);
            if (!set.contains(pack(ix, iz - 1))) addRun(north, iz, ix);
            if (!set.contains(pack(ix, iz + 1))) addRun(south, iz + 1, ix);
            if (!set.contains(pack(ix - 1, iz))) addRun(west, ix, iz);
            if (!set.contains(pack(ix + 1, iz))) addRun(east, ix + 1, iz);
        }
        int[] out = new int[n * 20];
        int m = 0;
        m = emitHorizontal(out, m, north, 0);
        m = emitHorizontal(out, m, south, 1);
        m = emitVertical(out, m, west, 2);
        m = emitVertical(out, m, east, 3);
        return java.util.Arrays.copyOf(out, m);
    }

    private static void addRun(java.util.TreeMap<Integer, java.util.ArrayList<Integer>> map, int key, int along) {
        java.util.ArrayList<Integer> list = map.get(key);
        if (list == null) { list = new java.util.ArrayList<>(); map.put(key, list); }
        list.add(along);
    }

    private static int emitHorizontal(int[] out, int m, java.util.TreeMap<Integer, java.util.ArrayList<Integer>> map, int side) {
        for (java.util.Map.Entry<Integer, java.util.ArrayList<Integer>> e : map.entrySet()) {
            int z = e.getKey();
            java.util.ArrayList<Integer> xs = e.getValue();
            java.util.Collections.sort(xs);
            int start = xs.get(0), prev = start;
            for (int k = 1; k < xs.size(); k++) {
                int cur = xs.get(k);
                if (cur == prev + 1) { prev = cur; continue; }
                out[m++] = start; out[m++] = z; out[m++] = prev + 1; out[m++] = z; out[m++] = side;
                start = cur; prev = cur;
            }
            out[m++] = start; out[m++] = z; out[m++] = prev + 1; out[m++] = z; out[m++] = side;
        }
        return m;
    }

    private static int emitVertical(int[] out, int m, java.util.TreeMap<Integer, java.util.ArrayList<Integer>> map, int side) {
        for (java.util.Map.Entry<Integer, java.util.ArrayList<Integer>> e : map.entrySet()) {
            int x = e.getKey();
            java.util.ArrayList<Integer> zs = e.getValue();
            java.util.Collections.sort(zs);
            int start = zs.get(0), prev = start;
            for (int k = 1; k < zs.size(); k++) {
                int cur = zs.get(k);
                if (cur == prev + 1) { prev = cur; continue; }
                out[m++] = x; out[m++] = start; out[m++] = x; out[m++] = prev + 1; out[m++] = side;
                start = cur; prev = cur;
            }
            out[m++] = x; out[m++] = start; out[m++] = x; out[m++] = prev + 1; out[m++] = side;
        }
        return m;
    }
}
