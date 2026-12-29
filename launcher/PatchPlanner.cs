namespace PackPatcher;

/// <summary>
/// 새 manifest 와 인스턴스 폴더의 실제 파일을 비교해 "무엇을 받고, 무엇을 지울지" 계산한다.
/// .packmeta.json 이 없으면(직접 설치한 모드팩) 덮어쓰기만 하고 삭제는 하지 않는다.
/// </summary>
public static class PatchPlanner
{
    public static PatchPlan Build(
        string instanceDir,
        PackManifest manifest,
        LocalState? state,
        Action<string>? log,
        CancellationToken ct)
    {
        var plan = new PatchPlan();
        var newMap = manifest.BuildFileMap();
        var preserve = manifest.Preserve ?? new List<string>();
        // 3단 레이어 색인 (구버전 manifest 면 비어 있음 → LayerId 는 빈 문자열)
        var layerIndex = manifest.BuildLayerIndex();
        string LayerOf(string rel) => layerIndex.ByPath.TryGetValue(rel, out var layer) ? layer.Id : string.Empty;

        foreach (var entry in manifest.Files)
        {
            ct.ThrowIfCancellationRequested();

            var rel = PathUtil.NormalizeRelative(entry.Path);
            if (PathUtil.IsReserved(rel))
                throw new InvalidDataException($"manifest.json 에 패처가 보호하는 경로가 들어 있습니다: {rel}");

            var target = PathUtil.Resolve(instanceDir, rel);

            if (GlobMatcher.MatchesAny(preserve, rel))
            {
                // 보존 파일은 기본적으로 건드리지 않지만, 파일이 아예 없으면
                // 처음 설치 기본값으로 한 번만 넣어준다 (예: pack/options.txt).
                // 이미 있으면 유저가 바꾼 설정을 그대로 둔다.
                if (!File.Exists(target))
                {
                    plan.Items.Add(new PatchItem
                    {
                        Path = rel,
                        Action = PlanAction.Add,
                        Sha256 = entry.Sha256,
                        Size = entry.Size,
                        Reason = "처음 설치 기본값 (없을 때만 설치)",
                        LayerId = LayerOf(rel)
                    });
                    continue;
                }

                plan.Items.Add(new PatchItem
                {
                    Path = rel,
                    Action = PlanAction.Skip,
                    Sha256 = entry.Sha256,
                    Size = entry.Size,
                    Reason = "유저 설정 보존",
                    Preserved = true,
                    LayerId = LayerOf(rel)
                });
                continue;
            }

            if (!File.Exists(target))
            {
                plan.Items.Add(new PatchItem
                {
                    Path = rel,
                    Action = PlanAction.Add,
                    Sha256 = entry.Sha256,
                    Size = entry.Size,
                    Reason = "새 파일",
                    LayerId = LayerOf(rel)
                });
                continue;
            }

            var localHash = FileHash.Sha256(target);
            if (string.Equals(localHash, entry.Sha256, StringComparison.OrdinalIgnoreCase))
            {
                plan.Items.Add(new PatchItem
                {
                    Path = rel,
                    Action = PlanAction.Skip,
                    Sha256 = entry.Sha256,
                    Size = entry.Size,
                    Reason = "이미 같음",
                    LayerId = LayerOf(rel)
                });
                continue;
            }

            var userModified = state != null
                               && state.Files.TryGetValue(rel, out var oldHash)
                               && !string.IsNullOrEmpty(oldHash)
                               && !string.Equals(oldHash, localHash, StringComparison.OrdinalIgnoreCase);

            plan.Items.Add(new PatchItem
            {
                Path = rel,
                Action = PlanAction.Update,
                Sha256 = entry.Sha256,
                Size = entry.Size,
                Reason = userModified ? "유저가 수정한 파일" : "새 버전으로 변경",
                UserModified = userModified,
                LayerId = LayerOf(rel)
            });

            if (userModified) plan.UserModified.Add(rel);
        }

        // 서버 전용 스크립트 정리 (2026-12-22): kubejs/server_scripts 는
        // server-pack.zip 으로 분리돼 클라이언트 manifest 에 더 이상 없다.
        // .packmeta.json 기록이 없어도(직접 설치) 폴더에 남은 파일을 지운다.
        // (기록이 있는 설치는 아래 삭제 루트 규칙으로도 지워지지만, 여기서
        //  먼저 계획에 넣고 중복은 plannedDeletes 로 막는다)
        var plannedDeletes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var serverScriptsDir = Path.Combine(instanceDir, "kubejs", "server_scripts");
        if (Directory.Exists(serverScriptsDir))
        {
            foreach (var full in Directory.EnumerateFiles(serverScriptsDir, "*", SearchOption.AllDirectories))
            {
                ct.ThrowIfCancellationRequested();
                var rel = Path.GetRelativePath(instanceDir, full).Replace('\\', '/');
                var path = PathUtil.NormalizeRelative(rel);
                if (path.Length == 0 || newMap.ContainsKey(path)) continue;
                if (PathUtil.IsReserved(path)) continue;
                if (GlobMatcher.MatchesAny(preserve, path)) continue;
                if (!plannedDeletes.Add(path)) continue;
                long size = 0;
                try { size = new FileInfo(full).Length; } catch (Exception) { /* 무시 */ }
                plan.Items.Add(new PatchItem
                {
                    Path = path,
                    Action = PlanAction.Delete,
                    Size = size,
                    Reason = "서버 전용 스크립트 (클라이언트에서 제거)"
                });
            }
        }

        // 이전 버전에서 사라진 파일 정리 (.packmeta.json 이 있을 때만)
        if (state != null)
        {
            foreach (var rel in state.Files.Keys)
            {
                ct.ThrowIfCancellationRequested();

                var path = PathUtil.NormalizeRelative(rel);
                if (path.Length == 0 || newMap.ContainsKey(path)) continue;
                if (PathUtil.IsReserved(path)) continue;
                if (!PathUtil.IsUnderDeleteRoot(manifest.DeleteRoots ?? new List<string>(), path)) continue;
                if (GlobMatcher.MatchesAny(preserve, path)) continue;

                string target;
                try
                {
                    target = PathUtil.Resolve(instanceDir, path);
                }
                catch (InvalidDataException)
                {
                    log?.Invoke("이전 기록에 이상한 경로가 있어 건너뜀: " + path);
                    continue;
                }

                if (!File.Exists(target)) continue;
                if (!plannedDeletes.Add(path)) continue;

                long size = 0;
                try { size = new FileInfo(target).Length; } catch (Exception) { /* 무시 */ }

                plan.Items.Add(new PatchItem
                {
                    Path = path,
                    Action = PlanAction.Delete,
                    Size = size,
                    Reason = "이전 버전에서 빠진 파일"
                });
            }
        }

        plan.Compute();
        return plan;
    }
}
