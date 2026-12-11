using System.IO.Compression;

namespace PackPatcher;

public sealed record PatchProgress(string Stage, string Detail, int Percent, long DoneBytes, long TotalBytes);

public sealed class PatchResult
{
    public int Added { get; init; }
    public int Updated { get; init; }
    public int Deleted { get; init; }
    public int Skipped { get; init; }
    public string Version { get; init; } = "";
    public string BackupFolder { get; init; } = "";
}

/// <summary>
/// 실제 패치 실행기.
///   ① pack.zip 내려받기 → ② (있으면) 압축파일 sha256 검증 → ③ 바뀌는 파일 백업
///   → ④ 압축을 풀어 파일별 sha256 검증(여기까지 실패하면 인스턴스는 그대로)
///   → ⑤ 덮어쓰기/삭제 → ⑥ .packmeta.json 저장 → ⑦ 오래된 백업 정리
/// </summary>
public static class PatchRunner
{
    private const int DownloadPercent = 55;
    private const int BackupPercentEnd = 70;
    private const int ExtractPercentEnd = 90;

    public static async Task<PatchResult> RunAsync(
        string instanceDir,
        PackManifest manifest,
        ReleaseInfo release,
        PatchPlan plan,
        LocalState? oldState,
        IProgress<PatchProgress>? progress,
        CancellationToken ct)
    {
        var work = Path.Combine(Path.GetTempPath(), "PackPatcher", Guid.NewGuid().ToString("N"));
        var staging = Path.Combine(work, "staging");
        var zipPath = Path.Combine(work, "pack.zip");
        Directory.CreateDirectory(staging);

        try
        {
            var expectedSize = manifest.Archive is { Size: > 0 } archive
                ? archive.Size
                : release.PackSize;

            var byteProgress = new Progress<long>(received =>
            {
                var total = expectedSize > 0 ? expectedSize : Math.Max(received, 1);
                var percent = (int)Math.Min(DownloadPercent, received * DownloadPercent / total);
                progress?.Report(new PatchProgress(
                    "내려받는 중",
                    BuildDownloadDetail(received, expectedSize),
                    percent,
                    received,
                    expectedSize));
            });

            progress?.Report(new PatchProgress("내려받는 중", "pack.zip 내려받기 시작…", 0, 0, expectedSize));

            var downloaded = await GithubClient.DownloadToFileAsync(release.PackUrl, zipPath, byteProgress, ct)
                .ConfigureAwait(true);

            // ② 압축파일 자체 검증
            if (manifest.Archive is { Sha256.Length: > 0 } withHash)
            {
                progress?.Report(new PatchProgress("검증 중", "pack.zip 무결성 확인 중…", DownloadPercent, downloaded, downloaded));
                var actual = FileHash.Sha256(zipPath);
                if (!string.Equals(actual, withHash.Sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException(
                        "내려받은 pack.zip 이 manifest 와 달라요(sha256 불일치).\n다운로드가 끊겼거나 파일이 바뀌었습니다. 다시 시도해 주세요.");
            }

            // ③ 백업
            var backupRoot = Path.Combine(instanceDir, PatcherConfig.BackupFolderName);
            var previousVersion = string.IsNullOrWhiteSpace(oldState?.Version) ? "미기록" : oldState!.Version;
            var backupDir = Path.Combine(backupRoot, PathUtil.SanitizeFolderName(previousVersion));

            var toApply = plan.Items.Where(i => i.Action is PlanAction.Add or PlanAction.Update).ToList();
            var toDelete = plan.Items.Where(i => i.Action == PlanAction.Delete).ToList();
            var toBackup = plan.Items.Where(i => i.Action is PlanAction.Update or PlanAction.Delete).ToList();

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

            // ④ 스테이징에 풀고 파일별 검증 (여기까지는 인스턴스를 건드리지 않는다)
            var entries = new Dictionary<string, ZipArchiveEntry>(StringComparer.OrdinalIgnoreCase);
            using (var zip = ZipFile.OpenRead(zipPath))
            {
                foreach (var entry in zip.Entries)
                {
                    if (string.IsNullOrEmpty(entry.Name)) continue;
                    var name = PathUtil.NormalizeRelative(entry.FullName);
                    if (name.Length == 0) continue;
                    entries[name] = entry;
                }

                index = 0;
                total = Math.Max(1, toApply.Count);
                foreach (var item in toApply)
                {
                    ct.ThrowIfCancellationRequested();
                    index++;

                    if (!entries.TryGetValue(item.Path, out var entry))
                        throw new InvalidDataException(
                            $"pack.zip 안에 '{item.Path}' 파일이 없어요. pack-builder 로 다시 만들어 주세요.");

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

            // ⑤ 적용 — 여기서부터는 취소를 받지 않는다 (중간 상태를 남기지 않기 위해)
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

            // ⑥ 설치 기록 저장 — 여기까지 왔으면 성공
            var newState = LocalState.FromPlan(manifest, plan);
            newState.Save(instanceDir);

            // ⑦ 오래된 백업 정리
            PruneBackups(backupRoot, backupDir, PatcherConfig.KeepBackupVersions);

            progress?.Report(new PatchProgress("완료", "패치가 끝났습니다.", 100, 1, 1));

            return new PatchResult
            {
                Added = plan.AddCount,
                Updated = plan.UpdateCount,
                Deleted = plan.DeleteCount,
                Skipped = plan.SkipCount,
                Version = manifest.Version,
                BackupFolder = backupDir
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
