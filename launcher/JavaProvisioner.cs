using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Text.RegularExpressions;

namespace PackPatcher;

/// <summary>
/// 게임을 실행할 자바를 찾고, 없으면 Adoptium 에서 JRE 를 받아 런처 폴더에 풀어 쓴다.
/// (관리자 권한 없이 %LOCALAPPDATA% 에만 설치한다.)
/// </summary>
public static class JavaProvisioner
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(5) };

    public static string RuntimeRoot => Path.Combine(LauncherSettings.FolderPath, "runtime");

    public static string DownloadedHome(int major) => Path.Combine(RuntimeRoot, $"java-{major}");

    /// <summary>게임 실행에 쓸 javaw.exe 경로를 돌려준다. 없으면 Adoptium 에서 받아 설치한다.</summary>
    public static async Task<string> EnsureAsync(
        string gameDir,
        LauncherSettings settings,
        int requiredMajor,
        Action<string> log,
        IProgress<long>? downloadProgress,
        CancellationToken ct)
    {
        var rejected = new List<string>();

        // 1) 설정에서 직접 고른 자바
        if (!string.IsNullOrWhiteSpace(settings.JavaPath))
        {
            var picked = ResolveExe(settings.JavaPath!);
            if (picked != null)
            {
                var major = GetMajorVersion(picked);
                if (major is null || major >= requiredMajor) return picked;
                rejected.Add($"설정한 자바: {picked} (Java {major})");
                log($"[안내] 설정한 자바가 Java {major} 라서 이 팩(Java {requiredMajor} 필요)에 쓰지 못합니다.");
            }
            else
            {
                log("[안내] 설정에 적힌 자바 경로를 찾지 못했습니다: " + settings.JavaPath);
            }
        }

        // 2) 이미 내려받아 둔 자바
        var downloaded = Path.Combine(DownloadedHome(requiredMajor), "bin", "javaw.exe");
        if (File.Exists(downloaded))
        {
            var major = GetMajorVersion(downloaded);
            if (major is null || major >= requiredMajor)
            {
                log("자바: " + downloaded);
                return downloaded;
            }
        }

        // 3) 이 PC 에 이미 있는 자바들 (게임 폴더·마인크래프트 런타임 포함)
        foreach (var (exe, label) in ExistingCandidates(gameDir))
        {
            var major = GetMajorVersion(exe);
            if (major is null || major >= requiredMajor)
            {
                log($"자바({label}): {exe}");
                return exe;
            }
            rejected.Add($"{label}: Java {major} ({exe})");
        }

        // 4) 없으면 내려받는다
        log($"Java {requiredMajor} 를 찾지 못해 Adoptium 에서 자동으로 받습니다… (처음 한 번만, 약 40~60MB)");
        try
        {
            var home = await DownloadAsync(requiredMajor, log, downloadProgress, ct);
            var exe = Path.Combine(home, "bin", "javaw.exe");
            if (!File.Exists(exe))
                throw new GameLaunchException("자바를 내려받았지만 javaw.exe 를 찾지 못했습니다.\n\n" + home);
            log("자바 준비 완료: " + exe);
            return exe;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            var message =
                $"Java {requiredMajor} 를 자동으로 설치하지 못했습니다.\n\n" +
                (rejected.Count > 0 ? "이 PC 에서 찾은 자바:\n" + string.Join("\n", rejected.Take(6)) + "\n\n" : "") +
                "인터넷이 막혀 있거나 다운로드 서버가 응답하지 않았습니다.\n\n" +
                $"https://adoptium.net/temurin/releases/?version={requiredMajor} 에서\n" +
                "\"Eclipse Temurin JRE " + requiredMajor + " (x64, .msi 또는 .zip)\" 를 설치한 뒤,\n" +
                "[설정] → Java 경로에서 직접 골라 주세요.\n\n" +
                "(" + FirstLine(ex.Message) + ")";
            throw new GameLaunchException(message, ex);
        }
    }

    /// <summary>설정에 적힌 경로(폴더 또는 exe)를 javaw.exe 로 바꾼다.</summary>
    public static string? ResolveExe(string path)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(path)) return null;
            var full = Path.GetFullPath(path.Trim().Trim('"'));
            if (File.Exists(full))
            {
                if (full.EndsWith("javaw.exe", StringComparison.OrdinalIgnoreCase)) return full;
                if (full.EndsWith("java.exe", StringComparison.OrdinalIgnoreCase))
                {
                    var javaw = Path.Combine(Path.GetDirectoryName(full)!, "javaw.exe");
                    return File.Exists(javaw) ? javaw : full;
                }
                return null;
            }
            if (Directory.Exists(full))
            {
                var javaw = Path.Combine(full, "bin", "javaw.exe");
                if (File.Exists(javaw)) return javaw;
                var java = Path.Combine(full, "bin", "java.exe");
                if (File.Exists(java)) return java;
            }
        }
        catch (Exception)
        {
            // 경로가 이상하면 없는 것으로 본다.
        }
        return null;
    }

    /// <summary>자바 실행 파일을 콘솔용(java.exe)으로 바꾼다. 로더 설치기는 출력을 읽어야 해서 콘솔용이 좋다.</summary>
    public static string ToConsoleJava(string javaExe)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(javaExe)) return javaExe;
            if (!javaExe.EndsWith("javaw.exe", StringComparison.OrdinalIgnoreCase)) return javaExe;
            var console = Path.Combine(Path.GetDirectoryName(javaExe) ?? "", "java.exe");
            return File.Exists(console) ? console : javaExe;
        }
        catch (Exception)
        {
            return javaExe;
        }
    }

    /// <summary>이 PC 에 이미 있는 자바 실행 파일들 (우선순위 순).</summary>
    public static IEnumerable<(string Exe, string Label)> ExistingCandidates(string gameDir)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var exe in FindJavaw(Path.Combine(gameDir, "runtime"), "게임 폴더 자바", 3))
            if (seen.Add(exe)) yield return (exe, "게임 폴더 자바");

        foreach (var exe in FindJavaw(RuntimeRoot, "런처가 받은 자바", 3))
            if (seen.Add(exe)) yield return (exe, "런처가 받은 자바");

        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        if (!string.IsNullOrEmpty(appData))
            foreach (var exe in FindJavaw(Path.Combine(appData, ".minecraft", "runtime"), "마인크래프트 런타임", 3))
                if (seen.Add(exe)) yield return (exe, "마인크래프트 런타임");

        var javaHome = Environment.GetEnvironmentVariable("JAVA_HOME");
        if (!string.IsNullOrWhiteSpace(javaHome))
        {
            var exe = ResolveExe(javaHome!);
            if (exe != null && seen.Add(exe)) yield return (exe, "JAVA_HOME");
        }

        foreach (var root in ProgramFileRoots())
        {
            foreach (var pattern in new[] { "Java", "Eclipse Adoptium", "Eclipse Foundation", "Microsoft", "Amazon Corretto", "Zulu", "BellSoft", "JetBrains" })
            {
                var dir = Path.Combine(root, pattern);
                if (!Directory.Exists(dir)) continue;
                IEnumerable<string> subs;
                try { subs = Directory.GetDirectories(dir); }
                catch (Exception) { continue; }
                foreach (var sub in subs)
                {
                    var exe = ResolveExe(sub);
                    if (exe != null && seen.Add(exe)) yield return (exe, Path.GetFileName(sub));
                }
            }
        }
    }

    private static IEnumerable<string> FindJavaw(string root, string label, int maxDepth)
    {
        if (!Directory.Exists(root)) yield break;
        List<string> found;
        try
        {
            found = Directory.EnumerateFiles(root, "javaw.exe", SearchOption.AllDirectories)
                .Where(p => p.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}", StringComparison.OrdinalIgnoreCase))
                .Where(p => Depth(root, p) <= maxDepth + 4)
                .ToList();
        }
        catch (Exception)
        {
            yield break;
        }

        // 최신 자바가 위로 오게 정렬
        foreach (var exe in found.OrderByDescending(p => GetMajorVersion(p) ?? 0))
            yield return exe;
    }

    private static int Depth(string root, string path)
    {
        var rel = path.Substring(Math.Min(root.Length, path.Length)).Trim(Path.DirectorySeparatorChar);
        return rel.Count(c => c == Path.DirectorySeparatorChar);
    }

    private static IEnumerable<string> ProgramFileRoots()
    {
        var pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        var pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        if (!string.IsNullOrEmpty(pf)) yield return pf;
        if (!string.IsNullOrEmpty(pf86)) yield return pf86;
    }

    private static readonly Dictionary<string, int?> VersionCache = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>javaw.exe 경로에서 자바 메이저 버전을 읽는다 (release 파일 → java -version 순).</summary>
    public static int? GetMajorVersion(string javaExe)
    {
        if (VersionCache.TryGetValue(javaExe, out var cached)) return cached;
        var major = DetectMajorVersion(javaExe);
        VersionCache[javaExe] = major;
        return major;
    }

    private static int? DetectMajorVersion(string javaExe)
    {
        try
        {
            var bin = Path.GetDirectoryName(javaExe);
            var home = bin != null ? Path.GetDirectoryName(bin) : null;
            if (home != null)
            {
                var release = Path.Combine(home, "release");
                if (File.Exists(release))
                {
                    foreach (var line in File.ReadLines(release))
                    {
                        if (!line.StartsWith("JAVA_VERSION=", StringComparison.OrdinalIgnoreCase)) continue;
                        var value = line.Substring("JAVA_VERSION=".Length).Trim().Trim('"');
                        var parsed = ParseMajor(value);
                        if (parsed > 0) return parsed;
                    }
                }
            }
        }
        catch (Exception)
        {
            // release 파일을 못 읽으면 실행해서 확인한다.
        }

        try
        {
            var console = Path.Combine(Path.GetDirectoryName(javaExe) ?? "", "java.exe");
            if (!File.Exists(console)) console = javaExe;
            var psi = new ProcessStartInfo(console)
            {
                UseShellExecute = false,
                RedirectStandardError = true,
                RedirectStandardOutput = true,
                CreateNoWindow = true,
                Arguments = "-version"
            };
            using var p = Process.Start(psi);
            if (p == null) return null;
            var text = p.StandardError.ReadToEnd() + p.StandardOutput.ReadToEnd();
            if (!p.WaitForExit(4000)) { try { p.Kill(true); } catch (Exception) { } }
            var m = Regex.Match(text, "version \"([^\"]+)\"");
            if (m.Success) return ParseMajor(m.Groups[1].Value);
        }
        catch (Exception)
        {
            // 실행까지 실패하면 버전을 모르는 것으로 본다.
        }
        return null;
    }

    private static int ParseMajor(string version)
    {
        var m = Regex.Match(version ?? "", @"^(\d+)(?:\.(\d+))?");
        if (!m.Success) return 0;
        var first = int.Parse(m.Groups[1].Value);
        if (first == 1 && m.Groups[2].Success) return int.Parse(m.Groups[2].Value);
        return first;
    }

    /// <summary>Adoptium 에서 JRE 를 받아 %LOCALAPPDATA%\RaksCreate\runtime\java-{major} 에 푼다.</summary>
    public static async Task<string> DownloadAsync(int major, Action<string> log, IProgress<long>? progress, CancellationToken ct)
    {
        var url = $"https://api.adoptium.net/v3/binary/latest/{major}/ga/windows/x64/jre/hotspot/normal/eclipse?project=jdk";
        var work = Path.Combine(Path.GetTempPath(), AppPaths.FolderName + "Java", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        var zipPath = Path.Combine(work, "jre.zip");

        try
        {
            log($"자바 내려받는 중… (Java {major})");
            using (var response = await Http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct))
            {
                if (!response.IsSuccessStatusCode)
                    throw new GameLaunchException($"자바 다운로드 서버가 응답하지 않았습니다 (HTTP {(int)response.StatusCode}).");
                var total = response.Content.Headers.ContentLength ?? 0;
                await using var src = await response.Content.ReadAsStreamAsync(ct);
                await using var dst = File.Create(zipPath);
                var buffer = new byte[81920];
                long received = 0;
                int read;
                while ((read = await src.ReadAsync(buffer, ct)) > 0)
                {
                    await dst.WriteAsync(buffer.AsMemory(0, read), ct);
                    received += read;
                    progress?.Report(total > 0 ? received * 100 / total : received);
                }
                log($"자바 내려받기 완료 ({PatchRunner.FormatBytes(received)})");
            }

            var extractDir = Path.Combine(work, "x");
            ZipFile.ExtractToDirectory(zipPath, extractDir);

            var root = Directory.EnumerateDirectories(extractDir)
                .FirstOrDefault(d => File.Exists(Path.Combine(d, "bin", "javaw.exe")))
                ?? extractDir;
            if (!File.Exists(Path.Combine(root, "bin", "javaw.exe")))
                throw new GameLaunchException("내려받은 자바 압축 파일 안에 javaw.exe 가 없습니다.");

            var target = DownloadedHome(major);
            if (Directory.Exists(target))
            {
                try { Directory.Delete(target, true); } catch (Exception) { }
            }
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);

            try
            {
                Directory.Move(root, target);
            }
            catch (IOException)
            {
                // 다른 드라이브/잠김이면 복사로 대체
                CopyDirectory(root, target);
            }
            return target;
        }
        finally
        {
            try { if (Directory.Exists(work)) Directory.Delete(work, true); } catch (Exception) { }
        }
    }

    private static void CopyDirectory(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var dir in Directory.GetDirectories(from, "*", SearchOption.AllDirectories))
            Directory.CreateDirectory(dir.Replace(from, to));
        foreach (var file in Directory.GetFiles(from, "*", SearchOption.AllDirectories))
            File.Copy(file, file.Replace(from, to), true);
    }

    private static string FirstLine(string text)
    {
        var idx = text.IndexOf('\n');
        return (idx > 0 ? text.Substring(0, idx) : text).Trim();
    }
}
