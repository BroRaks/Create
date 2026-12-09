using System.Diagnostics;
using CmlLib.Core;
using CmlLib.Core.Auth;
using CmlLib.Core.Installers;
using CmlLib.Core.ProcessBuilder;
using CmlLib.Core.Version;

namespace PackPatcher;

/// <summary>게임 실행 준비가 끝난 상태.</summary>
public sealed class GameLaunchContext
{
    public required string InstanceDir { get; init; }
    public required string InstallDir { get; init; }
    public required string VersionName { get; init; }
    public required int MemoryMb { get; init; }
    public required string JavaPath { get; init; }
    public required InstanceInfo Info { get; init; }
    public required InstanceMinecraftPath Path { get; init; }
    public required MinecraftLauncher Launcher { get; init; }
}

/// <summary>
/// CmlLib.Core 을 써서 모드가 붙은 마인크래프트를 직접 실행한다.
/// (CurseForge 앱을 거치지 않는다.)
/// </summary>
public static class GameLauncher
{
    /// <summary>인스턴스·공용 파일·버전·자바를 확인한다. (파일 다운로드는 하지 않는다)</summary>
    public static async Task<GameLaunchContext> PrepareAsync(
        string instanceDir,
        LauncherSettings settings,
        Action<string> log,
        IProgress<long> javaProgress,
        CancellationToken ct)
    {
        var info = InstanceInfo.Load(instanceDir);
        log("인스턴스: " + (string.IsNullOrWhiteSpace(info.Name) ? Path.GetFileName(instanceDir) : info.Name));
        if (!string.IsNullOrWhiteSpace(info.McVersion))
            log($"마인크래프트 {info.McVersion} / 로더 {info.LoaderName ?? "-"}");

        var installDir = CurseForgeInstall.FindInstallDir(instanceDir);
        log("공용 파일 폴더: " + installDir);

        var versionName = CurseForgeInstall.ResolveVersionName(installDir, info, log);
        log("실행 버전: " + versionName);

        var path = new InstanceMinecraftPath(instanceDir, installDir);
        var parameters = MinecraftLauncherParameters.CreateDefault(path);

        // 자바는 우리가 따로 찾거나(없으면 Adoptium 에서) 받아서 넘겨 준다.
        // CmlLib 의 자바 추출기를 그대로 두면 Install\runtime 에 자바를 또 받아 오므로(100MB+) 뺀다.
        try
        {
            var javaExtractor = parameters.FileExtractors?.OfType<CmlLib.Core.FileExtractors.JavaFileExtractor>().FirstOrDefault();
            if (javaExtractor != null) parameters.FileExtractors!.Remove(javaExtractor);
        }
        catch (Exception)
        {
            // 추출기를 못 빼도 실행에는 지장이 없다.
        }

        var launcher = new MinecraftLauncher(parameters);

        IVersion version;
        try
        {
            version = await launcher.GetVersionAsync(versionName, ct);
        }
        catch (Exception ex)
        {
            throw new GameLaunchException(
                $"버전 파일({versionName}.json)을 읽지 못했습니다.\n\n" +
                "CurseForge 앱에서 이 인스턴스를 한 번 실행해 게임 파일을 받은 뒤 다시 시도해 주세요.",
                ex);
        }

        var requiredJava = GuessJavaMajor(info.McVersion);
        if (version.JavaVersion?.MajorVersion is { } majorText &&
            int.TryParse(majorText, out var required) && required > 0)
            requiredJava = required;
        log($"필요한 자바: {requiredJava} 이상");

        var javaPath = await JavaProvisioner.EnsureAsync(installDir, info, settings, requiredJava, log, javaProgress, ct);

        // 설정에서 직접 정했으면 그 값을, 아니면 CurseForge 인스턴스의 allocatedMemory 를 쓴다.
        var memory = settings.RamCustom
            ? settings.EffectiveRamMb
            : (info.AllocatedMemoryMb >= 1024 ? info.AllocatedMemoryMb : settings.EffectiveRamMb);
        log($"메모리: {memory}MB");

        return new GameLaunchContext
        {
            InstanceDir = instanceDir,
            InstallDir = installDir,
            VersionName = versionName,
            MemoryMb = memory,
            JavaPath = javaPath,
            Info = info,
            Path = path,
            Launcher = launcher
        };
    }

    /// <summary>게임에 필요한 파일을 검증·다운로드한다.</summary>
    public static async Task InstallAsync(
        GameLaunchContext ctx,
        IProgress<InstallerProgressChangedEventArgs>? fileProgress,
        IProgress<ByteProgress>? byteProgress,
        CancellationToken ct)
    {
        await ctx.Launcher.InstallAsync(ctx.VersionName, fileProgress!, byteProgress!, ct);
    }

    /// <summary>자바를 띄운다. 표준출력과 종료 이벤트를 그대로 넘겨 준다.</summary>
    public static async Task<ProcessWrapper> StartAsync(
        GameLaunchContext ctx,
        MsSession session,
        string? serverIp,
        int serverPort,
        Action<string> onOutput,
        Action<ProcessWrapper> onExit,
        CancellationToken ct)
    {
        var cmlSession = new MSession(session.Username, session.AccessToken, session.Uuid)
        {
            UserType = "msa"
        };
        if (!string.IsNullOrWhiteSpace(session.Xuid)) cmlSession.Xuid = session.Xuid;

        var option = new MLaunchOption
        {
            Path = ctx.Path,
            Session = cmlSession,
            JavaPath = ctx.JavaPath,
            MaximumRamMb = ctx.MemoryMb,
            VersionType = "release",
            GameLauncherName = PatcherConfig.DisplayServerName,
            GameLauncherVersion = "1.2"
        };

        if (!string.IsNullOrWhiteSpace(serverIp))
        {
            option.ServerIp = serverIp;
            option.ServerPort = serverPort;
        }

        Process process;
        try
        {
            process = await ctx.Launcher.BuildProcessAsync(ctx.VersionName, option, ct);
        }
        catch (Exception ex)
        {
            throw new GameLaunchException("게임 실행 명령을 만들지 못했습니다.\n\n" + ex.Message, ex);
        }

        var wrapper = new ProcessWrapper(process);
        wrapper.OutputReceived += (_, line) => onOutput(line);
        wrapper.Exited += (_, _) => onExit(wrapper);

        try
        {
            wrapper.StartWithEvents();
        }
        catch (Exception ex)
        {
            throw new GameLaunchException(
                "게임(자바)을 실행하지 못했습니다.\n\n자바: " + ctx.JavaPath + "\n" + ex.Message, ex);
        }

        return wrapper;
    }

    /// <summary>마인크래프트 버전으로 필요한 자바 버전을 어림한다. (버전 JSON 을 못 읽을 때만 사용)</summary>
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
}
