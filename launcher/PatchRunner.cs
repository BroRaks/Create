using System.IO.Compression;

namespace PackPatcher;

public sealed record PatchProgress(string Stage, string Detail, int Percent, long DoneBytes, long TotalBytes);

/// <summary>다운로드 함수 (기본: GithubClient.DownloadToFileAsync). 테스트에서 바꿔 끼울 수 있다.</summary>
public delegate Task<long> PatchDownloader(string url, string destPath, IProgress<long>? byteProgress, CancellationToken ct);

public sealed class PatchResult
{
    public int Added { get; init; }
    public int Updated { get; init; }
    public int Deleted { get; init; }
    public int Skipped { get; init; }
    public string Version { get; init; } = "";
    public string BackupFolder { get; init; } = "";

    /// <summary>이번 패치에서 실제로 내려받은 레이어(또는 레거시 pack.zip) 이름.</summary>
    public List<string> DownloadedLayers { get; init; } = new();

    /// <summary>바뀐 파일이 없어 건너뛴 레이어 이름.</summary>
    public List<string> SkippedLayers { get; init; } = new();

    /// <summary>로그용 한 줄 요약 (예: "받은 레이어: patch-pack.zip (1.2 MB) · 건너뜀: …").</summary>
    public string LayerSummary { get; init; } = "";
}

/// <summary>
/// 실제 패치 실행기.
///
/// 3단 레이어 모드 (manifest.layers 가 있을 때):
///   필요한 레이어만 내려받기 → 레이어 zip sha256 검증 → 바뀌는 파일 백업
///   → 레이어 zip 에서 필요한 파일만 스테이징·파일별 sha256 검증(실패하면 인스턴스는 그대로)
///   → 덮어쓰기/삭제 → .packmeta.json 저장 → 오래된 백업 정리
///   · 바뀐 파일이 하나도 없는 레이어는 아예 내려받지 않는다.
///   · 레이어 자산이 없는 릴리즈(구버전 manifest 포함)면 예전처럼 pack.zip 통째로 받는다.
///
/// 레거시 모드 (구버전 manifest):
///   pack.zip 내려받기 → 압축파일 sha256 검증 → 백업 → 스테이징 검증 → 적용/삭제 → 저장
/// </summary>
public static class PatchRunner
{
    private const int DownloadPercent = 55;
    private const int BackupPercentEnd = 70;
    private const int ExtractPercentEnd = 90;

    private sealed record LayerSource(string ZipName, string ZipPath, List<PatchItem> Items);

    public static async Task<PatchResult> RunAsync(
        string instanceDir,
        PackManifest manifest,
        ReleaseInfo release,
        PatchPlan plan,
        LocalState? oldState,
        IProgress<PatchProgress>? progress,
        CancellationToken ct,
        PatchDownloader? downloader = null)
    {
        downloader ??= GithubClient.DownloadToFileAsync;

        var work = Path.Combine(Path.GetTempPath(), "PackPatcher", Guid.NewGuid().ToString("N"));
        var staging = Path.Combine(work, "staging");
        Directory.CreateDirectory(staging);

        try
        {
            var toApply = plan.Items.Where(i => i.Action is PlanAction.Add or PlanAction.Update).ToList();
            var toDelete = plan.Items.Where(i => i.Action == PlanAction.Delete).ToList();
            var toBackup = plan.Items.Where(i => i.Action is PlanAction.Update or PlanAction.Delete).ToList();

            // ── ① 어느 레이어를 내려받을지 정한다 ────────────────────────
            var layerIndex = manifest.BuildLayerIndex();
            var neededLayers = new List<PackLayer>();
            var skippedLayers = new List<PackLayer>();
            var useLayers = layerIndex.HasLayers;
            var fallbackReason = "";

            if (useLayers)
            {
                foreach (var layer in manifest.Layers)
                {
                    // 바뀐(추가·변경) 파일이 하나도 없는 레이어는 받지 않는다.
                    if (plan.NeedsLayer(layer.Id)) neededLayers.Add(layer);
                    else skippedLayers.Add(layer);
                }

                // 받을 파일 중 레이어에 속하지 않는 항목이 있으면(구/신 혼합 manifest) 레거시로 폴백
                foreach (var item in toApply)
                {
                    if (string.IsNullOrEmpty(item.LayerId) || !layerIndex.ById.ContainsKey(item.LayerId))
                    {
                        useLayers = false;
                        fallbackReason = "manifest 에 레이어 정보가 없는 파일이 있어 pack.zip 으로 패치합니다.";
                        break;
                    }
                }

                // 필요한 레이어 자산이 릴리즈에 없으면 레거시(pack.zip)로 폴백
                if (useLayers)
                {
                    foreach (var layer in neededLayers)
                    {
                        var asset = release.FindAsset(layer.Name);
                        if (asset == null || string.IsNullOrEmpty(asset.Url))
                        {
                            useLayers = false;
                            fallbackReason = $"릴리즈 {release.TagName} 에 {layer.Name} 파일이 없어 pack.zip 으로 패치합니다.";
                            break;
                        }
                    }
                }

                if (!useLayers && string.IsNullOrEmpty(release.PackUrl))
                    throw new InvalidDataException(
                        $"릴리즈 {release.TagName} 에 이 패치에 필요한 파일이 없어요.\n" +
                        fallbackReason + "\n올라온 파일: " + string.Join(", ", release.AssetNames));
            }

            // ── ② 내려받기 ─────────────────────────────────────────────
            var sources = new List<LayerSource>();
            var downloadedNames = new List<string>();
            var skippedNames = skippedLayers.Select(l => l.Name).ToList();
            string layerSummary;

            if (useLayers)
            {
                var totalExpected = 0L;
                foreach (var layer in neededLayers) totalExpected += ExpectedLayerSize(layer, release);

                var offset = 0L;
                var layerOrdinal = 0;
                foreach (var layer in neededLayers)
                {
                    ct.ThrowIfCancellationRequested();
                    layerOrdinal++;

                    var asset = release.FindAsset(layer.Name)!;
                    var expected = ExpectedLayerSize(layer, release);
                    var dest = Path.Combine(work, $"layer_{layerOrdinal}_{SafeFileName(layer.Name)}");
                    var baseOffset = offset;
                    var layerName = layer.Name;

                    var byteProgress = new Progress<long>(received =>
                    {
                        var total = totalExpected > 0 ? totalExpected : Math.Max(baseOffset + received, 1);
                        var done = Math.Min(total, baseOffset + received);
                        var percent = total > 0 ? (int)Math.Min(DownloadPercent, done * DownloadPercent / total) : 0;
                        progress?.Report(new PatchProgress(
                            "내려받는 중",
                            $"{layerName} · {BuildDownloadDetail(done, total)}",
                            percent,
                            done,
                            total));
                    });

                    var startPercent = totalExpected > 0
                        ? (int)Math.Min(DownloadPercent, offset * DownloadPercent / totalExpected)
                        : 0;
                    progress?.Report(new PatchProgress("내려받는 중", $"{layer.Name} 내려받기 시작…", startPercent, offset, totalExpected));

                    var got = await downloader(asset.Url, dest, byteProgress, ct).ConfigureAwait(true);

                    if (string.IsNullOrWhiteSpace(layer.Sha256))
                        throw new InvalidDataException($"manifest.json 의 레이어({layer.Id})에 sha256 이 없어 검증할 수 없습니다.");

                    var afterDownload = offset + Math.Max(expected, got);
                    var checkPercent = totalExpected > 0
                        ? (int)Math.Min(DownloadPercent, afterDownload * DownloadPercent / totalExpected)
                        : 0;
                    progress?.Report(new PatchProgress("검증 중", $"{layer.Name} 무결성 확인 중…", checkPercent, afterDownload, Math.Max(totalExpected, afterDownload)));

                    var actual = FileHash.Sha256(dest);
                    if (!string.Equals(actual, layer.Sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException(
                            $"내려받은 {layer.Name} 이 manifest 와 달라요(sha256 불일치).\n다운로드가 끊겼거나 파일이 바뀌었습니다. 다시 시도해 주세요.");

                    downloadedNames.Add(layer.Name);
                    sources.Add(new LayerSource(
                        layer.Name,
                        dest,
                        toApply.Where(i => string.Equals(i.LayerId, layer.Id, StringComparison.OrdinalIgnoreCase)).ToList()));

                    offset += Math.Max(expected, got);
                }

                if (neededLayers.Count == 0)
                    progress?.Report(new PatchProgress("확인 중", "바뀐 파일이 있는 레이어가 없어 내려받지 않습니다.", DownloadPercent, 1, 1));

                layerSummary = BuildLayerSummary(neededLayers, skippedLayers);
            }
            else
            {
                // 레거시 경로 — 예전 manifest(레이어 없음) 또는 레이어 자산이 빠진 릴리즈
                if (string.IsNullOrEmpty(release.PackUrl))
                    throw new InvalidDataException(
                        $"릴리즈 {release.TagName} 에 {PatcherConfig.PackZipAssetName} 파일이 없어요.\n" +
                        "올라온 파일: " + string.Join(", ", release.AssetNames));

                if (fallbackReason.Length > 0)
                    progress?.Report(new PatchProgress("확인 중", fallbackReason, 0, 0, 0));

                var zipPath = Path.Combine(work, "pack.zip");
                var expectedSize = manifest.Archive is { Size: > 0 } archive
                    ? archive.Size
                    : release.PackSize;

                var byteProgress = new Progress<long>(received =>
                {
                    var total = expectedSize > 0 ? expectedSize : Math.Max(received, 1);
                    var percent = (int)Math.Min(DownloadPercent, received * DownloadPercent / total);
                    progress?.Report(new PatchProgress(
                        "내려받는 중",
                        $"{PatcherConfig.PackZipAssetName} · {BuildDownloadDetail(received, expectedSize)}",
                        percent,
                        received,
                        expectedSize));
                });

                progress?.Report(new PatchProgress("내려받는 중", "pack.zip 내려받기 시작…", 0, 0, expectedSize));

                var downloaded = await downloader(release.PackUrl, zipPath, byteProgress, ct).ConfigureAwait(true);

                // 압축파일 자체 검증
                if (manifest.Archive is { Sha256.Length: > 0 } withHash)
                {
                    progress?.Report(new PatchProgress("검증 중", "pack.zip 무결성 확인 중…", DownloadPercent, downloaded, downloaded));
                    var actual = FileHash.Sha256(zipPath);
                    if (!string.Equals(actual, withHash.Sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException(
                            "내려받은 pack.zip 이 manifest 와 달라요(sha256 불일치).\n다운로드가 끊겼거나 파일이 바뀌었습니다. 다시 시도해 주세요.");
                }

                downloadedNames.Add(PatcherConfig.PackZipAssetName);
                sources.Add(new LayerSource(PatcherConfig.PackZipAssetName, zipPath, toApply));
                layerSummary = $"받은 파일: {PatcherConfig.PackZipAssetName} ({FormatBytes(downloaded)} · 통째 패치)";
            }

            // ── ③ 백업 ─────────────────────────────────────────────────
            var backupRoot = Path.Combine(instanceDir, PatcherConfig.BackupFolderName);
            var previousVersion = string.IsNullOrWhiteSpace(oldState?.Version) ? "미기록" : oldState!.Version;
            var backupDir = Path.Combine(backupRoot, PathUtil.SanitizeFolderName(previousVersion));

            var index = 0;
            var total = Math.Max(1, toBackup.Count);
            foreach (var item in toBackup)
            {
                ct.ThrowIfCancellationRequested();
                index++;

                var source = PathUtil.Resolve(instanceDir, item.Path);
                if (!File.Exists(source)) continue;

                var destination = PathUtil.Resolve(backupDir, item.Path);
                var destinationDir = Path.GetDirectoryName(destination);
                if (!string.IsNullOrEmpty(destinationDir)) Directory.CreateDirectory(destinationDir);
                File.Copy(source, destination, true);

                var percent = DownloadPercent + (BackupPercentEnd - DownloadPercent) * index / total;
                progress?.Report(new PatchProgress("백업 중", item.Path, percent, index, total));
            }

            // ── ④ 스테이징에 풀고 파일별 검증 (여기까지는 인스턴스를 건드리지 않는다) ──
            index = 0;
            total = Math.Max(1, toApply.Count);
            foreach (var src in sources)
            {
                using var zip = ZipFile.OpenRead(src.ZipPath);
                var entries = new Dictionary<string, ZipArchiveEntry>(StringComparer.OrdinalIgnoreCase);
                foreach (var entry in zip.Entries)
                {
                    if (string.IsNullOrEmpty(entry.Name)) continue;
                    var name = PathUtil.NormalizeRelative(entry.FullName);
                    if (name.Length == 0) continue;
                    entries[name] = entry;
                }

                foreach (var item in src.Items)
                {
                    ct.ThrowIfCancellationRequested();
                    index++;

                    if (!entries.TryGetValue(item.Path, out var entry))
                        throw new InvalidDataException(
                            $"{src.ZipName} 안에 '{item.Path}' 파일이 없어요. pack-builder 로 다시 만들어 주세요.");

                    var staged = PathUtil.Resolve(staging, item.Path);
                    var stagedDir = Path.GetDirectoryName(staged);
                    if (!string.IsNullOrEmpty(stagedDir)) Directory.CreateDirectory(stagedDir);

                    entry.ExtractToFile(staged, true);

                    var actual = FileHash.Sha256(staged);
                    if (!string.Equals(actual, item.Sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException(
                            $"'{item.Path}' 파일이 손상됐어요(sha256 불일치). 설치를 중단했습니다. 인스턴스는 그대로입니다.");

                    var percent = BackupPercentEnd + (ExtractPercentEnd - BackupPercentEnd) * index / total;
                    progress?.Report(new PatchProgress("검증 중", item.Path, percent, index, total));
                }
            }

            // ── ⑤ 적용 — 여기서부터는 취소를 받지 않는다 (중간 상태를 남기지 않기 위해) ──
            index = 0;
            total = Math.Max(1, toApply.Count);
            foreach (var item in toApply)
            {
                var staged = PathUtil.Resolve(staging, item.Path);
                var target = PathUtil.Resolve(instanceDir, item.Path);
                var targetDir = Path.GetDirectoryName(target);
                if (!string.IsNullOrEmpty(targetDir)) Directory.CreateDirectory(targetDir);
                if (File.Exists(target)) ClearReadOnly(target);

                File.Copy(staged, target, true);

                index++;
                var percent = ExtractPercentEnd + 7 * index / total;
                progress?.Report(new PatchProgress("적용 중", item.Path, percent, index, total));
            }

            index = 0;
            total = Math.Max(1, toDelete.Count);
            foreach (var item in toDelete)
            {
                var target = PathUtil.Resolve(instanceDir, item.Path);
                if (File.Exists(target))
                {
                    ClearReadOnly(target);
                    File.Delete(target);
                    RemoveEmptyParents(instanceDir, item.Path);
                }

                index++;
                var percent = ExtractPercentEnd + 7 + 3 * index / total;
                progress?.Report(new PatchProgress("정리 중", item.Path, percent, index, total));
            }

            // ── ⑥ 설치 기록 저장 — 여기까지 왔으면 성공 ─────────────────
            var newState = LocalState.FromPlan(manifest, plan);
            newState.Save(instanceDir);

            // ── ⑦ 오래된 백업 정리 ────────────────────────────────────
            PruneBackups(backupRoot, backupDir, PatcherConfig.KeepBackupVersions);

            progress?.Report(new PatchProgress("완료", "패치가 끝났습니다.", 100, 1, 1));

            return new PatchResult
            {
                Added = plan.AddCount,
                Updated = plan.UpdateCount,
                Deleted = plan.DeleteCount,
                Skipped = plan.SkipCount,
                Version = manifest.Version,
                BackupFolder = backupDir,
                DownloadedLayers = downloadedNames,
                SkippedLayers = skippedNames,
                LayerSummary = layerSummary
            };
        }
        finally
        {
            try
            {
                if (Directory.Exists(work)) Directory.Delete(work, true);
            }
            catch (Exception)
            {
                // 임시 폴더 정리 실패는 무시 (윈도우가 잠깐 잡고 있을 수 있음)
            }
        }
    }

    private static long ExpectedLayerSize(PackLayer layer, ReleaseInfo release)
    {
        if (layer.Size > 0) return layer.Size;
        var asset = release.FindAsset(layer.Name);
        return asset?.Size > 0 ? asset.Size : 0;
    }

    private static string BuildLayerSummary(List<PackLayer> neededLayers, List<PackLayer> skippedLayers)
    {
        static string Describe(PackLayer layer) =>
            layer.Size > 0 ? $"{layer.Name} ({FormatBytes(layer.Size)})" : layer.Name;

        var got = neededLayers.Count == 0
            ? "없음 (바뀐 파일이 있는 레이어가 없어 내려받지 않음)"
            : string.Join(", ", neededLayers.Select(Describe));
        var skipped = skippedLayers.Count == 0
            ? "없음"
            : string.Join(", ", skippedLayers.Select(Describe));
        return $"받은 레이어: {got} · 건너뜀: {skipped}";
    }

    private static string SafeFileName(string name)
    {
        var normalized = (name ?? "").Replace('\\', '/');
        var file = normalized.Split('/').LastOrDefault() ?? "";
        if (string.IsNullOrWhiteSpace(file) || file == "." || file == "..") file = "layer.zip";
        return file;
    }

    public static string FormatBytes(long bytes)
    {
        if (bytes < 0) return "?";
        if (bytes < 1024) return $"{bytes} B";
        double value = bytes;
        // 단위 배열은 B부터 시작해야 한다: value는 바이트 단위로 시작하므로,
        // 첫 나눗셈(바이트→KB) 뒤의 단위는 KB여야 한다.
        // 이전에는 KB부터 시작해서 MB가 GB로, KB가 MB로 한 단계씩 크게 표시됐다.
        string[] units = { "B", "KB", "MB", "GB", "TB" };
        var unit = 0;
        while (value >= 1024 && unit < units.Length - 1)
        {
            value /= 1024;
            unit++;
        }
        return $"{value:0.#} {units[unit]}";
    }

    private static string BuildDownloadDetail(long received, long total)
    {
        var got = FormatBytes(received);
        if (total <= 0) return $"{got} 받는 중…";
        var remain = Math.Max(0, total - received);
        return $"{got} / {FormatBytes(total)} · 남은 약 {FormatBytes(remain)}";
    }

    private static void ClearReadOnly(string path)
    {
        try
        {
            var attributes = File.GetAttributes(path);
            if ((attributes & FileAttributes.ReadOnly) != 0)
                File.SetAttributes(path, attributes & ~FileAttributes.ReadOnly);
        }
        catch (Exception)
        {
            // 무시 — 복사 단계에서 실패하면 그때 한국어 오류로 안내된다.
        }
    }

    private static void RemoveEmptyParents(string instanceDir, string relativePath)
    {
        var rootFull = Path.GetFullPath(instanceDir).TrimEnd(Path.DirectorySeparatorChar);
        var probe = Path.GetDirectoryName(Path.Combine(rootFull, relativePath.Replace('/', Path.DirectorySeparatorChar)));

        var candidates = new List<string>();
        while (!string.IsNullOrEmpty(probe) && Path.GetFullPath(probe).Length > rootFull.Length)
        {
            var parent = Path.GetDirectoryName(probe);
            if (string.IsNullOrEmpty(parent)) break;

            // 최상위 폴더(mods, kubejs …) 자체는 남긴다
            if (string.Equals(Path.GetFullPath(parent).TrimEnd(Path.DirectorySeparatorChar), rootFull, StringComparison.OrdinalIgnoreCase))
                break;

            candidates.Add(probe);
            probe = parent;
        }

        foreach (var dir in candidates)
        {
            try
            {
                if (Directory.EnumerateFileSystemEntries(dir).Any()) break;
                Directory.Delete(dir);
            }
            catch (Exception)
            {
                break;
            }
        }
    }

    private static void PruneBackups(string backupRoot, string currentBackupDir, int keepVersions)
    {
        try
        {
            if (!Directory.Exists(backupRoot)) return;

            var current = Path.GetFullPath(currentBackupDir).TrimEnd(Path.DirectorySeparatorChar);
            var dirs = Directory.GetDirectories(backupRoot)
                .Where(d => !string.Equals(Path.GetFullPath(d).TrimEnd(Path.DirectorySeparatorChar), current, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(Directory.GetLastWriteTimeUtc)
                .ToList();

            var allowed = Math.Max(0, keepVersions - 1);
            for (var i = allowed; i < dirs.Count; i++)
            {
                try { Directory.Delete(dirs[i], true); }
                catch (Exception) { /* 사용 중이면 다음 기회에 */ }
            }
        }
        catch (Exception)
        {
            // 백업 정리 실패는 패치 성공을 취소하지 않는다.
        }
    }
}
