using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace PackPatcher;

internal enum LauncherUpdateOutcome
{
    /// <summary>새 exe 를 받아 update.cmd 를 띄웠다. 이제 런처를 닫으면 된다.</summary>
    Started,

    /// <summary>할 일이 없거나 이 PC 에서는 안전하게 못 한다.</summary>
    Skipped,

    /// <summary>내려받기·검사 중 문제가 생겼다. 런처는 그대로 계속 쓴다.</summary>
    Failed
}

internal readonly record struct LauncherUpdateResult(LauncherUpdateOutcome Outcome, string Message);

/// <summary>
/// 런처가 자기 자신을 새 버전으로 갈아 끼우는 자가 업데이트.
///
/// · <b>버전이 높아질 때만</b> 동작한다. manifest.json 의 launcherVersion 이
///   지금 PatcherConfig.AppVersion 보다 클 때뿐이라, 모드팩만 새 태그로 올라온 경우
///   (release.yml 이 매번 PackPatcher.exe 도 다시 빌드하지만 AppVersion 은 그대로인 경우)에는
///   런처를 다시 받지 않고 그냥 지나간다. → 재실행 무한 루프 없음.
/// · 새 exe 를 받아 두고, 짧은 배치 파일(update.cmd)을 숨김 실행한 뒤 스스로 종료한다.
///   배치는 런처가 완전히 끝나기를 기다렸다가(move /y 재시도) exe 를 덮어쓰고 다시 실행한다.
/// · 경로는 배치 안에 직접 쓰지 않고 환경 변수로 넘긴다. 설치 경로에 한글이 있어도
///   배치 파일의 코드페이지(cp949/utf-8) 문제로 깨지지 않는다.
/// </summary>
internal static class LauncherUpdater
{
    /// <summary>같은 버전으로 두 번 재실행하지 않도록 남기는 기록.</summary>
    private static string AttemptMarkerPath => Path.Combine(AppPaths.LocalFolder, "launcher-update.json");

    public static string UpdateScriptPath => Path.Combine(Path.GetTempPath(), "RaksLauncherUpdate.cmd");

    // ─────────────────────────────────────────── 버전 비교

    /// <summary>"1.4" · "v1.4.1" · "1.4.1+build3" 처럼 와도 비교할 수 있게 네 자리 버전으로 만든다.
    /// 해석할 수 없으면 null (그때는 업데이트하지 않는다).</summary>
    public static Version? ParseVersion(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;

        var value = text.Trim();
        if (value.Length > 0 && (value[0] == 'v' || value[0] == 'V')) value = value.Substring(1);

        // 1.4.1-beta / 1.4.1+build 같은 꼬리표는 숫자 부분만 본다.
        var core = value.Split('-', '+')[0].Trim();
        if (core.Length == 0) return null;

        var bits = core.Split('.');
        if (bits.Length > 4) return null;

        var numbers = new int[4];
        for (var i = 0; i < bits.Length; i++)
        {
            if (!int.TryParse(bits[i], NumberStyles.None, CultureInfo.InvariantCulture, out numbers[i]))
                return null;
        }

        return new Version(numbers[0], numbers[1], numbers[2], numbers[3]);
    }

    /// <summary>새 런처 버전이 지금보다 <b>엄격히 높을 때만</b> true.</summary>
    public static bool ShouldUpdate(string? latestLauncherVersion)
    {
        var current = ParseVersion(PatcherConfig.AppVersion);
        var next = ParseVersion(latestLauncherVersion);
        if (current == null || next == null) return false;
        return next > current;
    }

    // ─────────────────────────────────────────── 실행

    /// <summary>새 런처를 받아 교체 스크립트를 띄운다. Started 면 호출한 쪽이 앱을 닫아야 한다.</summary>
    public static async Task<LauncherUpdateResult> RunAsync(
        ReleaseInfo release, string? latestLauncherVersion, IProgress<long>? byteProgress, CancellationToken ct)
    {
        if (!ShouldUpdate(latestLauncherVersion))
            return new LauncherUpdateResult(LauncherUpdateOutcome.Skipped, "지금이 최신 런처입니다.");

        if (!TryGetInstallPath(out var exePath, out var skipReason))
            return new LauncherUpdateResult(LauncherUpdateOutcome.Skipped, skipReason);

        if (string.IsNullOrWhiteSpace(release.LauncherUrl))
            return new LauncherUpdateResult(LauncherUpdateOutcome.Skipped,
                $"릴리즈 {release.TagName} 에 {PatcherConfig.CurrentExeName} 파일이 없습니다.");

        if (AlreadyAttempted(latestLauncherVersion!))
            return new LauncherUpdateResult(LauncherUpdateOutcome.Skipped,
                $"{latestLauncherVersion} 자동 업데이트를 이미 시도했습니다. 같은 버전으로 다시 시도하지 않습니다.");

        if (!CanWriteBesideExe(exePath, out var writeReason))
            return new LauncherUpdateResult(LauncherUpdateOutcome.Skipped,
                "런처가 있는 폴더에 쓸 수 없어 자동 업데이트를 건너뜁니다. " + writeReason);

        var newExe = Path.Combine(Path.GetTempPath(), $"PackPatcher_update_{SafeName(latestLauncherVersion!)}.exe");
        try
        {
            if (File.Exists(newExe)) File.Delete(newExe);
            await GithubClient.DownloadToFileAsync(release.LauncherUrl, newExe, byteProgress, ct)
                .ConfigureAwait(false);

            if (!LooksLikeWindowsExe(newExe))
            {
                TryDelete(newExe);
                return new LauncherUpdateResult(LauncherUpdateOutcome.Failed,
                    "받은 파일이 실행 파일이 아니어서 덮어쓰지 않았습니다.");
            }

            // 여기서부터는 이 PC 에 시도했다는 기록을 남긴다 (설령 교체가 실패해도 무한 반복하지 않게).
            MarkAttempt(latestLauncherVersion!);

            var script = WriteUpdateScript();
            StartUpdateScript(script, exePath, newExe);
            return new LauncherUpdateResult(LauncherUpdateOutcome.Started, "새 런처를 받아 교체를 시작합니다.");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            TryDelete(newExe);
            return new LauncherUpdateResult(LauncherUpdateOutcome.Failed, ex.Message);
        }
    }

    /// <summary>지금 실행 중인 런처의 exe 경로. dotnet 으로 띄운 개발 실행이면 건너뛴다.</summary>
    private static bool TryGetInstallPath(out string exePath, out string reason)
    {
        exePath = Environment.ProcessPath ?? "";
        reason = "";

        if (exePath.Length == 0 || !exePath.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            reason = "실행 파일 경로를 찾지 못했습니다. (개발용 실행으로 보입니다)";
            return false;
        }

        if (!string.Equals(Path.GetFileName(exePath), PatcherConfig.CurrentExeName, StringComparison.OrdinalIgnoreCase))
        {
            reason = $"실행 파일 이름이 {PatcherConfig.CurrentExeName} 이 아니라서 건너뜁니다. ({Path.GetFileName(exePath)})";
            return false;
        }

        return true;
    }

    private static bool CanWriteBesideExe(string exePath, out string reason)
    {
        reason = "";
        try
        {
            var dir = Path.GetDirectoryName(exePath);
            if (string.IsNullOrEmpty(dir))
            {
                reason = "설치 폴더를 찾지 못했습니다.";
                return false;
            }

            var probe = Path.Combine(dir, ".rks-write-test");
            File.WriteAllText(probe, "1");
            File.Delete(probe);
            return true;
        }
        catch (Exception ex)
        {
            reason = "(" + ex.Message + ")";
            return false;
        }
    }

    private static bool LooksLikeWindowsExe(string path)
    {
        try
        {
            var info = new FileInfo(path);
            if (!info.Exists || info.Length < char.MaxValue * 8) return false; // 최소 0.5MB

            using var stream = File.OpenRead(path);
            var head = new byte[2];
            return stream.Read(head, 0, 2) == 2 && head[0] == (byte)'M' && head[1] == (byte)'Z';
        }
        catch
        {
            return false;
        }
    }

    // ─────────────────────────────────────────── 교체 스크립트

    // 내용은 순수 ASCII 여야 한다(배치 파일은 시스템 코드페이지로 읽힌다). 경로는 전부 환경 변수로 넘긴다.
    private const string UpdateScript = """
        @echo off
        setlocal enableextensions
        rem Raks Create launcher self-update.
        rem RKS_TARGET = current launcher exe, RKS_NEW = downloaded exe, RKS_DIR = install folder
        rem Wait until the running launcher exits, replace the exe, then start it again.
        copy /y "%RKS_TARGET%" "%RKS_TARGET%.bak" >nul 2>&1
        for /l %%i in (1,1,40) do (
          if not exist "%RKS_NEW%" goto run
          move /y "%RKS_NEW%" "%RKS_TARGET%" >nul 2>&1
          if not exist "%RKS_NEW%" goto run
          ping -n 2 127.0.0.1 >nul
        )
        :run
        if exist "%RKS_NEW%" del "%RKS_NEW%" >nul 2>&1
        if exist "%RKS_TARGET%" start "" /d "%RKS_DIR%" "%RKS_TARGET%"
        (goto) 2>nul & del "%~f0"
        """;

    private static string WriteUpdateScript()
    {
        var path = UpdateScriptPath;
        // 배치 내용은 순수 ASCII. 경로는 전부 환경 변수로 넘기므로 인코딩 걱정이 없다.
        File.WriteAllText(path, UpdateScript.Replace("\r\n", "\n").Replace("\n", "\r\n"), Encoding.ASCII);
        return path;
    }

    private static void StartUpdateScript(string scriptPath, string targetExe, string newExe)
    {
        var dir = Path.GetDirectoryName(targetExe) ?? Path.GetTempPath();

        var start = new ProcessStartInfo
        {
            FileName = Environment.GetEnvironmentVariable("ComSpec") ?? "cmd.exe",
            Arguments = $"/c \"\"{scriptPath}\"\"",
            WorkingDirectory = Path.GetTempPath(),
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };
        start.Environment["RKS_TARGET"] = targetExe;
        start.Environment["RKS_NEW"] = newExe;
        start.Environment["RKS_DIR"] = dir;

        Process.Start(start);
    }

    private static string SafeName(string version)
    {
        var sb = new StringBuilder(version.Length);
        foreach (var c in version)
            sb.Append(char.IsLetterOrDigit(c) || c == '.' || c == '_' || c == '-' ? c : '_');
        return sb.ToString();
    }

    private static void TryDelete(string path)
    {
        try
        {
            if (File.Exists(path)) File.Delete(path);
        }
        catch (Exception)
        {
            // 남아 있어도 다음 실행에서 덮어쓴다.
        }
    }

    // ─────────────────────────────────────────── 재시도 기록

    private sealed class AttemptRecord
    {
        [JsonPropertyName("target")]
        public string Target { get; set; } = "";

        [JsonPropertyName("attemptedAt")]
        public string AttemptedAt { get; set; } = "";
    }

    /// <summary>이미 이 버전(또는 더 새 버전)으로 바꾸려다 실패한 적이 있으면 다시 시도하지 않는다.</summary>
    private static bool AlreadyAttempted(string targetVersion)
    {
        try
        {
            if (!File.Exists(AttemptMarkerPath)) return false;
            var record = JsonSerializer.Deserialize<AttemptRecord>(File.ReadAllText(AttemptMarkerPath));
            var target = ParseVersion(targetVersion);
            var done = ParseVersion(record?.Target);
            if (target == null || done == null) return false;
            return done >= target;
        }
        catch (Exception)
        {
            return false;
        }
    }

    private static void MarkAttempt(string targetVersion)
    {
        try
        {
            Directory.CreateDirectory(AppPaths.LocalFolder);
            var record = new AttemptRecord
            {
                Target = targetVersion,
                AttemptedAt = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture)
            };
            File.WriteAllText(AttemptMarkerPath,
                JsonSerializer.Serialize(record, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch (Exception)
        {
            // 기록을 못 남겨도 업데이트 자체는 계속한다.
        }
    }
}
