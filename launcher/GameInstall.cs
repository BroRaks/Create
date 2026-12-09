using CmlLib.Core;
using CmlLib.Core.FileExtractors;
using CmlLib.Core.Installers;
using CmlLib.Core.Installer.NeoForge;
using CmlLib.Core.Installer.NeoForge.Installers;
using CmlLib.Core.Version;

namespace PackPatcher;

/// <summary>게임 실행 단계에서 사용자에게 그대로 보여 줄 수 있는 오류.</summary>
public sealed class GameLaunchException : Exception
{
    public GameLaunchException(string message) : base(message) { }
    public GameLaunchException(string message, Exception? inner) : base(message, inner) { }
}

/// <summary>
/// 게임 파일을 런처 자기 폴더(%APPDATA%\RaksCreate\minecraft)에 직접 설치한다.
/// 바닐라(클라이언트 jar·라이브러리·에셋) → 모드 로더(NeoForge) 순서.
/// CurseForge 나 다른 런처는 필요 없다.
/// </summary>
public static class GameFiles
{
    /// <summary>게임 작업 폴더 (%APPDATA%\RaksCreate\minecraft).</summary>
    public static string GameDir => AppPaths.GameFolder;

    /// <summary>게임 파일을 받는 데 필요한 대략의 빈 공간 (바닐라 + 로더 + 모드팩).</summary>
    private const long RequiredFreeBytes = 2L * 1024 * 1024 * 1024;

    /// <summary>게임 폴더를 만들고 그 경로를 돌려준다.</summary>
    public static string EnsureGameFolder() => AppPaths.EnsureGameFolder();

    /// <summary>게임 폴더를 만들고 CmlLib 경로 객체를 만든다.</summary>
    public static MinecraftPath CreatePath()
    {
        Directory.CreateDirectory(GameDir);
        return new MinecraftPath(GameDir);
    }

    /// <summary>
    /// CmlLib 런처를 만든다. 자바는 JavaProvisioner 가 직접 준비하므로
    /// CmlLib 의 자바 추출기는 빼 둔다(같은 자바를 또 받아 오지 않게).
    /// </summary>
    public static MinecraftLauncher CreateLauncher(MinecraftPath path)
    {
        var parameters = MinecraftLauncherParameters.CreateDefault(path);
        try
        {
            var javaExtractor = parameters.FileExtractors?.OfType<JavaFileExtractor>().FirstOrDefault();
            if (javaExtractor != null && parameters.FileExtractors != null)
                parameters.FileExtractors.Remove(javaExtractor);
        }
        catch (Exception)
        {
            // 추출기를 못 빼도 실행에는 지장이 없다.
        }
        return new MinecraftLauncher(parameters);
    }

    /// <summary>이미 바닐라 클라이언트가 설치돼 있는가 (처음 실행 안내에 쓴다).</summary>
    public static bool IsVanillaInstalled(string? mcVersion)
    {
        if (string.IsNullOrWhiteSpace(mcVersion)) return false;
        try
        {
            return IsVanillaInstalled(new MinecraftPath(GameDir), mcVersion);
        }
        catch (Exception)
        {
            return false;
        }
    }

    /// <summary>이미 바닐라 클라이언트가 설치돼 있는가 (처음 실행 안내에 쓴다).</summary>
    public static bool IsVanillaInstalled(MinecraftPath path, string? mcVersion)
    {
        if (string.IsNullOrWhiteSpace(mcVersion)) return false;
        try
        {
            return File.Exists(path.GetVersionJsonPath(mcVersion)) &&
                   File.Exists(path.GetVersionJarPath(mcVersion));
        }
        catch (Exception)
        {
            return false;
        }
    }

    /// <summary>게임 폴더가 있는 드라이브에 충분한 빈 공간이 있는지 확인한다.</summary>
    public static void EnsureFreeSpace()
    {
        try
        {
            var root = Path.GetPathRoot(Path.GetFullPath(GameDir));
            if (string.IsNullOrEmpty(root)) return;
            var drive = new DriveInfo(root);
            if (!drive.IsReady) return;
            if (drive.AvailableFreeSpace >= RequiredFreeBytes) return;

            throw new GameLaunchException(
                "디스크 공간이 부족합니다.\n\n" +
                $"게임 폴더: {GameDir}\n" +
                $"남은 공간: {PatchRunner.FormatBytes(drive.AvailableFreeSpace)} / 필요: 약 2 GB\n\n" +
                "필요 없는 파일을 지운 뒤 다시 [게임 시작]을 눌러 주세요.");
        }
        catch (GameLaunchException)
        {
            throw;
        }
        catch (Exception)
        {
            // 드라이브 정보를 못 읽어도 설치는 계속한다.
        }
    }

    /// <summary>바닐라 마인크래프트(버전 JSON·클라이언트 jar·라이브러리·에셋)를 설치한다.</summary>
    public static async Task<IVersion> InstallVanillaAsync(
        MinecraftLauncher launcher,
        string mcVersion,
        Action<string> log,
        IProgress<InstallerProgressChangedEventArgs>? fileProgress,
        IProgress<ByteProgress>? byteProgress,
        CancellationToken ct)
    {
        IVersion version;
        try
        {
            version = await launcher.GetVersionAsync(mcVersion, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            throw new GameLaunchException(
                $"마인크래프트 {mcVersion} 버전 정보를 받지 못했습니다.\n\n" +
                "인터넷 연결을 확인하거나, 잠시 뒤 다시 [게임 시작]을 눌러 주세요.\n\n" +
                "(" + FirstLine(ex.Message) + ")",
                ex);
        }

        try
        {
            await launcher.InstallAsync(version, fileProgress, byteProgress, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            throw new GameLaunchException(
                $"마인크래프트 {mcVersion} 게임 파일을 내려받지 못했습니다.\n\n" +
                "다운로드가 중간에 끊겼거나 디스크가 가득 찼을 수 있습니다.\n" +
                "다시 [게임 시작]을 누르면 이미 받은 파일은 건너뛰고 이어서 받습니다.\n\n" +
                "(" + FirstLine(ex.Message) + ")",
                ex);
        }

        return version;
    }

    /// <summary>
    /// manifest 의 로더 정보대로 모드 로더를 설치하고, 실행에 쓸 버전 이름을 돌려준다.
    /// 로더가 없으면(바닐라) 마인크래프트 버전 이름을 그대로 돌려준다.
    /// </summary>
    public static async Task<string> InstallLoaderAsync(
        MinecraftLauncher launcher,
        string mcVersion,
        PackManifest manifest,
        string javaPath,
        Action<string> log,
        IProgress<InstallerProgressChangedEventArgs>? fileProgress,
        IProgress<ByteProgress>? byteProgress,
        CancellationToken ct)
    {
        var loader = manifest.Loader;
        var type = loader?.NormalizedType ?? "vanilla";
        var loaderVersion = (loader?.Version ?? "").Trim();

        if (type == "vanilla")
        {
            log("모드 로더 없이 바닐라로 실행합니다.");
            return mcVersion;
        }

        if (type != "neoforge")
        {
            throw new GameLaunchException(
                $"이 팩은 '{type}' 로더를 쓰는데, 이 런처는 지금 NeoForge 만 자동 설치할 수 있습니다.\n\n" +
                $"필요한 로더: {type} {loaderVersion}\n\n" +
                "빌더에서 --loader neoforge 로 다시 만들어 주시거나,\n" +
                "형락님께 이 팩의 로더 종류를 알려 주세요.");
        }

        if (loaderVersion.Length == 0)
        {
            throw new GameLaunchException(
                "팩 정보(manifest.json)에 NeoForge 버전이 없습니다.\n\n" +
                "빌더를 다시 돌려 loader.version 을 넣어 주세요.\n" +
                "예: --loader neoforge --loader-version 21.1.80");
        }

        var consoleJava = JavaProvisioner.ToConsoleJava(javaPath);
        var options = new NeoForgeInstallOptions
        {
            JavaPath = consoleJava,
            FileProgress = fileProgress,
            ByteProgress = byteProgress,
            InstallerOutput = new Progress<string>(line => log("[로더] " + line)),
            CancellationToken = ct,
            SkipIfAlreadyInstalled = true
        };

        // 이미 설치돼 있으면 네트워크/설치기를 거치지 않고 바로 쓴다.
        var expectedName = $"neoforge-{loaderVersion}";
        string versionName;
        if (File.Exists(launcher.MinecraftPath.GetVersionJsonPath(expectedName)))
        {
            versionName = expectedName;
            log($"이미 설치된 모드 로더를 씁니다: {versionName}");
        }
        else
        {
            try
            {
                var installer = new NeoForgeInstaller(launcher);
                log($"NeoForge {loaderVersion} 설치 중… (처음 한 번만, 몇 분 걸립니다)");
                versionName = await installer.Install(mcVersion, loaderVersion, options);
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (Exception ex)
            {
                var message = FirstLine(ex.Message);
                if (message.Contains("Cannot find version name", StringComparison.OrdinalIgnoreCase))
                {
                    throw new GameLaunchException(
                        $"NeoForge {loaderVersion} 버전을 찾지 못했습니다.\n\n" +
                        $"마인크래프트 {mcVersion} 에는 NeoForge {loaderVersion} 이 없을 수 있습니다.\n" +
                        "https://maven.neoforged.net/releases/net/neoforged/neoforge/ 에서 버전을 확인한 뒤\n" +
                        "빌더를 다시 돌려 주세요.",
                        ex);
                }

                throw new GameLaunchException(
                    $"NeoForge {loaderVersion} 설치에 실패했습니다.\n\n" +
                    "인터넷 연결을 확인하고 다시 [게임 시작]을 눌러 주세요.\n" +
                    "계속 실패하면 아래 폴더의 로그를 확인해 주세요:\n" + GameDir + "\n\n" +
                    "(" + message + ")",
                    ex);
            }
        }

        log("모드 로더 준비 완료: " + versionName);

        // 로더 버전이 요구하는 라이브러리까지 한 번 더 맞춘다(이미 있으면 빠르게 끝난다).
        try
        {
            await launcher.InstallAsync(versionName, fileProgress, byteProgress, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            throw new GameLaunchException(
                $"모드 로더({versionName})에 필요한 파일을 마저 받지 못했습니다.\n\n" +
                "다시 [게임 시작]을 누르면 이어서 받습니다.\n\n" +
                "(" + FirstLine(ex.Message) + ")",
                ex);
        }

        return versionName;
    }

    /// <summary>게임에 필요한 자바 버전. 버전 JSON 의 값을 우선 쓰고, 없으면 마인크래프트 버전으로 어림한다.</summary>
    public static int RequiredJavaMajor(IVersion version, string? mcVersion)
    {
        if (version.JavaVersion?.MajorVersion is { } majorText &&
            int.TryParse(majorText, out var major) && major > 0)
            return major;

        return GuessJavaMajor(mcVersion);
    }

    /// <summary>마인크래프트 버전으로 필요한 자바 버전을 어림한다.</summary>
    public static int GuessJavaMajor(string? mcVersion)
    {
        if (string.IsNullOrWhiteSpace(mcVersion)) return 21;
        var parts = mcVersion.Split('.');
        if (parts.Length < 2 || !int.TryParse(parts[0], out var major)) return 21;
        if (major != 1) return 21;
        if (!int.TryParse(parts[1], out var minor)) return 21;

        return minor switch
        {
            >= 21 => 21,
            >= 18 => 17,
            17 => 16,
            _ => 8
        };
    }

    internal static string FirstLine(string text)
    {
        var line = (text ?? "").Split('\n')[0].Trim();
        return line.Length > 200 ? line.Substring(0, 200) + "…" : line;
    }
}
