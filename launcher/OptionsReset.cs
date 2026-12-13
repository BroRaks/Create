namespace PackPatcher;

/// <summary>
/// 1.4.29: 기본 게임 설정(options.txt)을 딱 한 번 새로 설치한다.
/// 기존 파일은 _patcher_backup\{설치 버전}\options.txt 로 옮겨 두고 지운다.
/// 지운 자리는 이어지는 패치가 팩의 기본 options.txt 로 채우고,
/// 그다음부터는 다시 manifest 의 '보존' 목록에 걸려 유저 설정이 유지된다.
/// </summary>
public static class OptionsReset
{
    public const string FileName = "options.txt";

    /// <summary>manifest 에 기본 options.txt 가 들어 있는가. 없으면 지우기만 하고 되돌릴 수 없으므로 초기화하지 않는다.</summary>
    public static bool ManifestHasOptions(PackManifest manifest)
    {
        foreach (var entry in manifest.Files)
        {
            if (string.Equals(PathUtil.NormalizeRelative(entry.Path), FileName, StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    /// <summary>
    /// options.txt 를 백업하고 지운다. true 면 이번 실행에서 초기화를 마친 것이라 호출한 쪽이 플래그를 저장하면 된다.
    /// false 면(지우지 못했으면) 플래그를 저장하지 않아 다음 실행에서 다시 시도한다.
    /// </summary>
    public static bool TryResetOnce(string instanceDir, PackManifest manifest, LocalState? stateBefore, Action<string> log)
    {
        if (!ManifestHasOptions(manifest))
        {
            log("[안내] 이 팩에는 기본 options.txt 가 없어 설정 초기화를 건너뜁니다.");
            return true;
        }

        var target = Path.Combine(instanceDir, FileName);
        var previousVersion = string.IsNullOrWhiteSpace(stateBefore?.Version) ? "미기록" : stateBefore!.Version;
        var versionFolder = PathUtil.SanitizeFolderName(previousVersion);

        try
        {
            if (File.Exists(target))
            {
                var backupDir = Path.Combine(instanceDir, PatcherConfig.BackupFolderName, versionFolder);
                Directory.CreateDirectory(backupDir);
                File.Copy(target, Path.Combine(backupDir, FileName), true);

                try { File.SetAttributes(target, FileAttributes.Normal); } catch { /* 읽기 전용이 아니면 그대로 */ }
                File.Delete(target);

                log($"[설정] 기본 게임 설정(options.txt)을 새로 설치합니다. 쓰던 파일은 " +
                    $"{PatcherConfig.BackupFolderName}\\{versionFolder}\\{FileName} 에 백업했습니다.");
            }
            else
            {
                log("[설정] 기본 게임 설정(options.txt)을 새로 설치합니다.");
            }
        }
        catch (Exception ex)
        {
            log("[오류] options.txt 초기화를 마치지 못했습니다: " + ex.Message + " (다음 실행에서 다시 시도합니다.)");
            return false;
        }

        return true;
    }
}
