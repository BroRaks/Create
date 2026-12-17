namespace PackPatcher;

/// <summary>
/// options.txt 일회성 갱신. 버전 플래그(LauncherSettings.OptionsResetVersion)로 딱 한 번만 돈다.
///
///  - v2 이하를 아직 받지 못한 유저(플래그 0~1): 예전 방식대로 기존 파일을
///    _patcher_backup\{설치 버전}\options.txt 로 백업하고 지운다. 지운 자리는
///    이어지는 패치가 팩의 기본 options.txt 로 채운다. (B키 가방 충돌 해소가
///    전체 교체 전제였으므로 이 경로는 그대로 둔다.)
///  - v2 → v3: 파일을 통째로 바꾸지 않고 아래 지정 항목만 교체/추가한다.
///    앉기·인벤토리처럼 개인이 바꿔 둔 키와 나머지 설정은 그대로 남는다.
///    바꾸기 전 파일은 같은 백업 폴더에 복사해 둔다.
///  - options.txt 가 아예 없으면(신규 유저) 손대지 않는다. 이어지는 패치가
///    팩의 기본 options.txt 를 처음 설치 기본값으로 넣어 준다.
/// </summary>
public static class OptionsReset
{
    public const string FileName = "options.txt";

    /// <summary>v3에서 전원에게 강제하는 항목. 이 목록 밖의 줄은 건드리지 않는다.</summary>
    private static readonly (string Key, string Value)[] ForcedEntriesV3 =
    {
        // Combat Roll 구르기 = 왼쪽 Alt
        ("key_keybinds.combat_roll.roll", "key.keyboard.left.alt"),
        // FTB 청크 지도 = T
        ("key_key.ftbchunks.map", "key.keyboard.t"),
        // Simply Tooltips H/G 해제
        ("key_key.simplytooltips.cycle_tab", "key.keyboard.unknown"),
        ("key_key.simplytooltips.capture_gif", "key.keyboard.unknown"),
    };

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
    /// 일회성 갱신을 수행한다. true 면 이번 실행에서 마친 것이라 호출한 쪽이 플래그를 저장하면 된다.
    /// false 면(마치지 못했으면) 플래그를 저장하지 않아 다음 실행에서 다시 시도한다.
    /// </summary>
    /// <param name="fromVersion">지금 저장돼 있는 OptionsResetVersion. 2 미만이면 전체 교체, 2면 지정 항목만 교체.</param>
    public static bool TryResetOnce(string instanceDir, PackManifest manifest, LocalState? stateBefore, int fromVersion, Action<string> log)
    {
        if (!ManifestHasOptions(manifest))
        {
            log("[안내] 이 팩에는 기본 options.txt 가 없어 설정 초기화를 건너뜁니다.");
            return true;
        }

        var target = Path.Combine(instanceDir, FileName);
        var previousVersion = string.IsNullOrWhiteSpace(stateBefore?.Version) ? "미기록" : stateBefore!.Version;
        var versionFolder = PathUtil.SanitizeFolderName(previousVersion);
        var backupPath = Path.Combine(instanceDir, PatcherConfig.BackupFolderName, versionFolder, FileName);

        try
        {
            if (!File.Exists(target))
            {
                // 신규 유저: 패치가 팩의 기본 options.txt 를 넣어 준다.
                log("[설정] 기본 게임 설정(options.txt)을 새로 설치합니다.");
                return true;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(backupPath)!);
            File.Copy(target, backupPath, true);
            try { File.SetAttributes(target, FileAttributes.Normal); } catch { /* 읽기 전용이 아니면 그대로 */ }

            if (fromVersion < 2)
            {
                // v2 전체 교체를 아직 받지 못한 유저는 예전 방식 그대로.
                File.Delete(target);
                log($"[설정] 기본 게임 설정(options.txt)을 새로 설치합니다. 쓰던 파일은 " +
                    $"{PatcherConfig.BackupFolderName}\\{versionFolder}\\{FileName} 에 백업했습니다.");
                return true;
            }

            // v2 → v3: 지정 항목만 교체/추가하고 개인 설정은 보존한다.
            var changed = MergeForcedEntries(target);
            if (changed.Count == 0)
            {
                log("[설정] 키 설정이 이미 최신이라 options.txt 를 그대로 둡니다.");
            }
            else
            {
                log($"[설정] 키 {changed.Count}개만 새 기본값으로 바꿨습니다({string.Join(", ", changed)}). " +
                    $"나머지 개인 설정은 그대로 두고, 바꾸기 전 파일은 " +
                    $"{PatcherConfig.BackupFolderName}\\{versionFolder}\\{FileName} 에 백업했습니다.");
            }
            return true;
        }
        catch (Exception ex)
        {
            log("[오류] options.txt 초기화를 마치지 못했습니다: " + ex.Message + " (다음 실행에서 다시 시도합니다.)");
            return false;
        }
    }

    /// <summary>
    /// options.txt 에서 <see cref="ForcedEntriesV3"/> 항목만 교체하고, 없는 항목은 파일 끝에 추가한다.
    /// 다른 줄·줄 순서·줄바꿈 방식(CRLF/LF)·마지막 줄바꿈 유무는 그대로 유지한다.
    /// 실제로 값이 달라진 키 목록을 돌려준다. 달라진 게 없으면 파일을 다시 쓰지 않는다.
    /// </summary>
    private static List<string> MergeForcedEntries(string target)
    {
        var original = File.ReadAllText(target);
        var newline = original.Contains("\r\n") ? "\r\n" : "\n";
        var hadTrailingNewline = original.EndsWith("\n", StringComparison.Ordinal);

        var lines = new List<string>();
        foreach (var raw in original.Split('\n'))
        {
            // Split('\n') 뒤에 남는 '\r' 를 떼어 줄 내용만 다룬다.
            lines.Add(raw.EndsWith("\r", StringComparison.Ordinal) ? raw[..^1] : raw);
        }
        // 마지막 줄바꿈 때문에 생긴 빈 꼬리 줄은 빼고, 쓸 때 다시 붙인다.
        if (hadTrailingNewline && lines.Count > 0 && lines[^1].Length == 0)
            lines.RemoveAt(lines.Count - 1);

        var changed = new List<string>();
        foreach (var (key, value) in ForcedEntriesV3)
        {
            var prefix = key + ":";
            var wanted = prefix + value;
            var found = false;
            var differs = false;
            for (var i = 0; i < lines.Count; i++)
            {
                if (!lines[i].StartsWith(prefix, StringComparison.Ordinal)) continue;
                found = true;
                if (!string.Equals(lines[i], wanted, StringComparison.Ordinal)) differs = true;
                // 같은 키가 중복돼 있으면 전부 같은 값으로 맞춘다(어느 줄이 이기든 결과가 같게).
                lines[i] = wanted;
            }
            if (!found)
            {
                lines.Add(wanted);
                differs = true;
            }
            if (differs) changed.Add(key);
        }

        if (changed.Count == 0) return changed;

        var merged = string.Join(newline, lines) + (hadTrailingNewline ? newline : "");
        // 임시 파일에 먼저 쓰고 교체해, 도중에 꺼져도 options.txt 가 반쪽이 되지 않게 한다.
        var temp = target + ".tmp";
        File.WriteAllText(temp, merged);
        File.Move(temp, target, true);
        return changed;
    }
}
