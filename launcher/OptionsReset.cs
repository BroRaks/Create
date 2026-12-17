using System.Reflection;

namespace PackPatcher;

/// <summary>
/// options.txt 일회성 갱신. 버전 플래그(LauncherSettings.OptionsResetVersion)로 딱 한 번만 돈다.
///
/// v3 (이번 릴리즈): 모든 유저의 키(key_ 항목)를 팩 기본 options.txt 와 동일하게 맞춘다.
/// 단, 인벤토리 키(key_key.inventory)와 앉기 키(키 이름에 sit/seat 토큰이 든 항목)만
/// 각자 바꿔 둔 기존 값을 보존한다. 키가 아닌 설정(그래픽·사운드 등)은 개인 설정 그대로 둔다.
/// 팩에 없는 key_ 항목은 팩과 동일하게 맞추기 위해 제거한다(인벤토리·앉기 키는 예외로 보존).
///
/// 팩 기본값은 빌드 때 pack/options.txt 를 내장 리소스로 넣어 읽으므로,
/// 릴리즈 전에 pack/options.txt 를 바꾸면 그 내용이 그대로 적용된다.
///
///  - 바꾸기 전 파일은 _patcher_backup\{설치 버전}\options.txt 에 백업한다.
///  - options.txt 가 아예 없으면(신규 유저) 손대지 않는다. 이어지는 패치가
///    팩의 기본 options.txt 를 처음 설치 기본값으로 넣어 준다.
///  - 실패하면 플래그를 올리지 않아 다음 실행에서 다시 시도한다.
/// </summary>
public static class OptionsReset
{
    public const string FileName = "options.txt";

    /// <summary>PackPatcher.csproj 가 pack/options.txt 를 이 이름으로 내장한다.</summary>
    private const string EmbeddedPackOptionsName = "pack-options.txt";

    /// <summary>manifest 에 기본 options.txt 가 들어 있는가. 없으면 되돌릴 기본값이 없으므로 초기화하지 않는다.</summary>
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
    /// <param name="fromVersion">지금 저장돼 있는 OptionsResetVersion. v3에서는 값과 무관하게 모두 같은 방식으로 맞춘다.</param>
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

            var packText = ReadEmbeddedPackOptions();
            if (packText == null)
            {
                log("[오류] 런처에 내장된 기본 options.txt 를 찾지 못했습니다. (다음 실행에서 다시 시도합니다.)");
                return false;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(backupPath)!);
            File.Copy(target, backupPath, true);
            try { File.SetAttributes(target, FileAttributes.Normal); } catch { /* 읽기 전용이 아니면 그대로 */ }

            var (changed, removed, kept) = MergePackKeys(target, packText);
            if (changed == 0 && removed == 0)
            {
                log("[설정] 키 설정이 이미 팩 기본값과 같아 options.txt 를 그대로 둡니다.");
            }
            else
            {
                log($"[설정] 키를 팩 기본값으로 맞췄습니다(변경·추가 {changed}개, 팩에 없는 키 제거 {removed}개, " +
                    $"인벤토리·앉기 키 {kept}개는 쓰던 값 유지). 그래픽·사운드 등 나머지 개인 설정은 그대로 두고, " +
                    $"바꾸기 전 파일은 {PatcherConfig.BackupFolderName}\\{versionFolder}\\{FileName} 에 백업했습니다.");
            }
            return true;
        }
        catch (Exception ex)
        {
            log("[오류] options.txt 초기화를 마치지 못했습니다: " + ex.Message + " (다음 실행에서 다시 시도합니다.)");
            return false;
        }
    }

    private static string? ReadEmbeddedPackOptions()
    {
        var assembly = Assembly.GetExecutingAssembly();
        using var stream = assembly.GetManifestResourceStream(EmbeddedPackOptionsName);
        if (stream == null) return null;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    /// <summary>인벤토리·앉기 키인가. 이 키들만 기존 값을 보존한다.</summary>
    private static bool IsPreservedKey(string keyName)
    {
        if (string.Equals(keyName, "key_key.inventory", StringComparison.Ordinal)) return true;
        // 앉기 키는 팩 기본 파일에 없어 모드마다 이름이 다를 수 있다.
        // 이름 토큰(. _ 로 나눈 조각)에 sit/seat 가 든 항목을 앉기 키로 본다. (예: key_key.gsit.sit, key_sit.sit)
        foreach (var token in keyName.Split('.', '_'))
        {
            if (string.Equals(token, "sit", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(token, "seat", StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    /// <summary>줄이 key_ 항목이면 키 이름을, 아니면 null 을 돌려준다.</summary>
    private static string? KeyNameOf(string line)
    {
        if (!line.StartsWith("key_", StringComparison.Ordinal)) return null;
        var colon = line.IndexOf(':');
        return colon > 0 ? line[..colon] : null;
    }

    /// <summary>
    /// 기존 options.txt 의 key_ 항목을 팩 기본값과 동일하게 맞춘다.
    /// 인벤토리·앉기 키와 키가 아닌 줄은 그대로 두고, 팩에 없는 key_ 항목은 제거한다.
    /// 줄 순서·줄바꿈 방식(CRLF/LF)·마지막 줄바꿈 유무는 유지하고, 없는 키는 파일 끝에 추가한다.
    /// 달라진 게 없으면 파일을 다시 쓰지 않는다. (변경·추가 수, 제거 수, 보존 수)를 돌려준다.
    /// </summary>
    private static (int Changed, int Removed, int Kept) MergePackKeys(string target, string packText)
    {
        // 팩 기본 키: 이름 → 줄 전체. 중복이면 첫 줄만 쓴다.
        var packKeys = new Dictionary<string, string>(StringComparer.Ordinal);
        var packOrder = new List<string>();
        foreach (var raw in packText.Split('\n'))
        {
            var line = raw.EndsWith("\r", StringComparison.Ordinal) ? raw[..^1] : raw;
            var name = KeyNameOf(line);
            if (name == null || packKeys.ContainsKey(name)) continue;
            packKeys[name] = line;
            packOrder.Add(name);
        }

        var original = File.ReadAllText(target);
        var newline = original.Contains("\r\n") ? "\r\n" : "\n";
        var hadTrailingNewline = original.EndsWith("\n", StringComparison.Ordinal);

        var lines = new List<string>();
        foreach (var raw in original.Split('\n'))
            lines.Add(raw.EndsWith("\r", StringComparison.Ordinal) ? raw[..^1] : raw);
        if (hadTrailingNewline && lines.Count > 0 && lines[^1].Length == 0)
            lines.RemoveAt(lines.Count - 1);

        var changed = 0;
        var removed = 0;
        var kept = 0;
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var result = new List<string>();

        foreach (var line in lines)
        {
            var name = KeyNameOf(line);
            if (name == null)
            {
                result.Add(line); // 키가 아닌 설정은 개인 값 그대로
                continue;
            }
            if (!seen.Add(name))
            {
                removed++; // 같은 키 중복 줄은 첫 줄만 남긴다
                continue;
            }
            if (IsPreservedKey(name))
            {
                kept++;
                result.Add(line);
            }
            else if (packKeys.TryGetValue(name, out var packLine))
            {
                if (!string.Equals(line, packLine, StringComparison.Ordinal)) changed++;
                result.Add(packLine);
            }
            else
            {
                removed++; // 팩에 없는 키는 제거해 팩과 동일하게 맞춘다
            }
        }

        // 기존 파일에 없던 팩 키를 끝에 추가한다. 인벤토리 키가 없던 경우도 팩 기본값으로 채운다.
        foreach (var name in packOrder)
        {
            if (seen.Contains(name)) continue;
            result.Add(packKeys[name]);
            changed++;
        }

        if (changed == 0 && removed == 0) return (0, 0, kept);

        var merged = string.Join(newline, result) + (hadTrailingNewline ? newline : "");
        // 임시 파일에 먼저 쓰고 교체해, 도중에 꺼져도 options.txt 가 반쪽이 되지 않게 한다.
        var temp = target + ".tmp";
        File.WriteAllText(temp, merged);
        File.Move(temp, target, true);
        return (changed, removed, kept);
    }
}
