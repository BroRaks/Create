using System.Diagnostics;
using CmlLib.Core;
using CmlLib.Core.Auth;
using CmlLib.Core.Installers;
using CmlLib.Core.ProcessBuilder;

namespace PackPatcher;

/// <summary>설치 단계 진행 상황 (상태 줄·상세 줄·진행률). Percent 가 -1 이면 그대로 둔다.</summary>
public sealed record InstallStage(string Stage, string Detail, int Percent);

/// <summary>게임 실행 준비가 끝난 상태.</summary>
public sealed class GameLaunchContext
{
    public required string GameDir { get; init; }
    public required string VersionName { get; init; }
    public required int MemoryMb { get; init; }
    public required string JavaPath { get; init; }
    public required MinecraftPath Path { get; init; }
    public required MinecraftLauncher Launcher { get; init; }
}

/// <summary>
/// CmlLib.Core 을 써서 게임 파일을 런처 폴더에 직접 설치하고, 모드가 붙은 마인크래프트를 실행한다.
/// (CurseForge 나 다른 런처를 거치지 않는다.)
/// </summary>
public static class GameLauncher
{
    /// <summary>
    /// 게임 폴더를 확인하고, 없으면 바닐라·자바·모드 로더를 설치한 뒤 실행 준비를 마친다.
    /// 처음 실행이면 수백 MB 를 내려받는다.
    /// </summary>
    public static async Task<GameLaunchContext> PrepareAsync(
        PackManifest manifest,
        LauncherSettings settings,
        Action<string> log,
        IProgress<InstallStage>? progress,
        CancellationToken ct)
    {
        var mcVersion = (manifest.Minecraft ?? "").Trim();
        if (mcVersion.Length == 0)
        {
            throw new GameLaunchException(
                "이 팩은 게임 버전 정보가 없습니다.\n\n" +
                "빌더를 새로 돌려 manifest.json 에 \"minecraft\" 와 \"loader\" 를 넣어 주세요.\n" +
                "예: python pack-builder/build_pack.py pack --version 1.4 --minecraft 1.21.1 " +
                "--loader neoforge --loader-version 21.1.80");
        }

        var loader = manifest.Loader;
        var loaderType = loader?.NormalizedType ?? "vanilla";
        var loaderVersion = (loader?.Version ?? "").Trim();

        var gameDir = GameFiles.EnsureGameFolder();
        log("게임 폴더: " + gameDir);

        // 타이틀 화면의 Create 고글(설정) 버튼은 이 팩에서 쓰지 않는다.
        // create-client.toml 의 mainMenuConfigButtonRow 한 줄만 0 으로 맞추고, 실패해도 실행은 계속한다.
        CreateClientConfig.EnsureMainMenuButtonHidden(gameDir, log);
        log(loaderType == "vanilla"
            ? $"마인크래프트 {mcVersion} (모드 로더 없음)"
            : $"마인크래프트 {mcVersion} / {loaderType} {loaderVersion}");

        var path = GameFiles.CreatePath();
        var launcher = GameFiles.CreateLauncher(path);

        var firstRun = !GameFiles.IsVanillaInstalled(path, mcVersion);
        if (firstRun)
        {
            GameFiles.EnsureFreeSpace();
            log("처음 실행이라 게임 파일을 설치합니다 (약 1GB, 인터넷 속도에 따라 5~10분).");
        }

        var fileProgress = new Progress<InstallerProgressChangedEventArgs>(p =>
        {
            if (p.TotalTasks <= 0) return;
            var percent = (int)(p.ProgressedTasks * 100L / p.TotalTasks);
            progress?.Report(new InstallStage(
                firstRun ? $"게임 파일 설치 중… {p.ProgressedTasks}/{p.TotalTasks}" : $"게임 파일 확인 중… {p.ProgressedTasks}/{p.TotalTasks}",
                p.Name ?? "",
                Math.Clamp(percent, 0, 100)));
        });

        var byteProgress = new Progress<ByteProgress>(b =>
        {
            if (b.TotalBytes <= 0) return;
            progress?.Report(new InstallStage(
                firstRun ? "게임 파일 설치 중…" : "게임 파일 확인 중…",
                $"{PatchRunner.FormatBytes(b.ProgressedBytes)} / {PatchRunner.FormatBytes(b.TotalBytes)} ({b.ToRatio() * 100:0}%)",
                -1));
        });

        progress?.Report(new InstallStage(
            firstRun ? "게임 파일 설치 중…" : "게임 파일 확인 중…",
            firstRun ? "처음 한 번만 받으면 됩니다" : "",
            0));

        var vanilla = await GameFiles.InstallVanillaAsync(launcher, mcVersion, log, fileProgress, byteProgress, ct);
        ct.ThrowIfCancellationRequested();

        // 자바는 로더 설치(설치기의 후처리 실행)에도 필요하므로 로더보다 먼저 준비한다.
        var requiredJava = GameFiles.RequiredJavaMajor(vanilla, mcVersion);
        log($"필요한 자바: {requiredJava} 이상");
        var javaProgress = new Progress<long>(value =>
            progress?.Report(new InstallStage("자바 준비 중…", $"Java {requiredJava}", (int)Math.Clamp(value, 0, 100))));
        var javaPath = await JavaProvisioner.EnsureAsync(gameDir, settings, requiredJava, log, javaProgress, ct);
        ct.ThrowIfCancellationRequested();

        progress?.Report(new InstallStage("모드 로더 준비 중…", $"NeoForge {loaderVersion}", 0));
        var versionName = await GameFiles.InstallLoaderAsync(
            launcher, mcVersion, manifest, javaPath, log, fileProgress, byteProgress, ct);
        ct.ThrowIfCancellationRequested();

        log("실행 버전: " + versionName);
        log($"메모리: {settings.EffectiveRamMb}MB");

        return new GameLaunchContext
        {
            GameDir = gameDir,
            VersionName = versionName,
            MemoryMb = settings.EffectiveRamMb,
            JavaPath = javaPath,
            Path = path,
            Launcher = launcher
        };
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
            GameLauncherVersion = "1.3"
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
            throw new GameLaunchException(
                "게임 실행 명령을 만들지 못했습니다.\n\n" +
                "게임 파일이 일부 빠졌을 수 있습니다. [게임 시작]을 다시 눌러 파일을 맞춘 뒤 실행해 주세요.\n\n" +
                "(" + GameFiles.FirstLine(ex.Message) + ")",
                ex);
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
}
