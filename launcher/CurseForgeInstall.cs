using System.Text.Json;

namespace PackPatcher;

/// <summary>게임 실행 단계에서 사용자에게 그대로 보여 줄 수 있는 오류.</summary>
public sealed class GameLaunchException : Exception
{
    public GameLaunchException(string message) : base(message) { }
    public GameLaunchException(string message, Exception? inner) : base(message, inner) { }
}

/// <summary>
/// CurseForge 인스턴스 폴더와 공용 파일(Install) 폴더를 잇고,
/// minecraftinstance.json 에서 로더·메모리·자바 정보를 읽는다.
/// </summary>
public static class CurseForgeInstall
{
    /// <summary>
    /// CurseForge 공용 파일 폴더(Install)를 찾는다.
    /// 보통 ...\curseforge\minecraft\Instances\&lt;이름&gt; 의 두 단계 위에 ...\curseforge\minecraft\Install 이 있다.
    /// </summary>
    public static string FindInstallDir(string instanceDir)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var candidate in InstallCandidates(instanceDir))
        {
            if (string.IsNullOrWhiteSpace(candidate)) continue;
            string full;
            try { full = Path.GetFullPath(candidate); } catch (Exception) { continue; }
            if (!seen.Add(full)) continue;
            if (!Directory.Exists(full)) continue;
            if (Directory.Exists(Path.Combine(full, "versions")) ||
                Directory.Exists(Path.Combine(full, "libraries")))
                return full;
        }

        throw new GameLaunchException(
            "CurseForge 공용 파일 폴더(Install)를 찾지 못했습니다.\n\n" +
            "보통 아래 위치에 있습니다:\n" +
            "%USERPROFILE%\\curseforge\\minecraft\\Install\n\n" +
            "CurseForge 앱에서 이 인스턴스를 한 번 실행해 파일을 받은 뒤 다시 시도해 주세요.");
    }

    private static IEnumerable<string> InstallCandidates(string instanceDir)
    {
        string? dir = instanceDir;
        for (var i = 0; i < 4 && !string.IsNullOrEmpty(dir); i++)
        {
            yield return Path.Combine(dir!, "Install");
            yield return Path.Combine(dir!, "install");
            dir = Path.GetDirectoryName(dir);
        }

        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!string.IsNullOrEmpty(home))
            yield return Path.Combine(home, "curseforge", "minecraft", "Install");

        var docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        if (!string.IsNullOrEmpty(docs))
        {
            yield return Path.Combine(docs, "curseforge", "minecraft", "Install");
            yield return Path.Combine(docs, "Curse", "Minecraft", "Install");
        }

        var oneDrive = Environment.GetEnvironmentVariable("OneDrive");
        if (!string.IsNullOrEmpty(oneDrive))
            yield return Path.Combine(oneDrive, "Documents", "curseforge", "minecraft", "Install");

        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        if (!string.IsNullOrEmpty(appData))
            yield return Path.Combine(appData, "curseforge", "minecraft", "Install");
    }

    /// <summary>Install\versions 안에서 이 인스턴스가 써야 할 버전 폴더 이름을 고른다.</summary>
    public static string ResolveVersionName(string installDir, InstanceInfo info, Action<string>? log = null)
    {
        var versionsDir = Path.Combine(installDir, "versions");
        if (!Directory.Exists(versionsDir))
            throw new GameLaunchException(
                "공용 파일 폴더에 versions 폴더가 없습니다.\n\n" + versionsDir +
                "\n\nCurseForge 앱에서 이 인스턴스를 한 번 실행해 주세요.");

        var folders = new List<string>();
        try
        {
            foreach (var d in Directory.GetDirectories(versionsDir))
            {
                var name = Path.GetFileName(d);
                if (!string.IsNullOrWhiteSpace(name)) folders.Add(name);
            }
        }
        catch (Exception ex)
        {
            throw new GameLaunchException("versions 폴더를 읽지 못했습니다.\n\n" + versionsDir, ex);
        }

        if (folders.Count == 0)
            throw new GameLaunchException(
                "공용 파일 폴더에 게임 버전이 하나도 없습니다.\n\n" + versionsDir +
                "\n\nCurseForge 앱에서 이 인스턴스를 한 번 실행해 주세요.");

        // 1) 이름이 정확히 맞는 것부터
        foreach (var candidate in ExactCandidates(info))
        {
            var hit = folders.FirstOrDefault(f => string.Equals(f, candidate, StringComparison.OrdinalIgnoreCase));
            if (hit != null) return hit;
            var noSpace = candidate.Replace(" ", "");
            hit = folders.FirstOrDefault(f => string.Equals(f.Replace(" ", ""), noSpace, StringComparison.OrdinalIgnoreCase));
            if (hit != null) return hit;
        }

        // 2) 버전 JSON 을 읽어 모드 로더 체인을 따라간다
        var scored = new List<(string Name, int Score)>();
        foreach (var folder in folders)
        {
            var meta = VersionFolderInfo.TryRead(Path.Combine(versionsDir, folder, folder + ".json"));
            var score = 0;
            if (meta != null)
            {
                if (!string.IsNullOrWhiteSpace(info.McVersion) &&
                    string.Equals(meta.InheritsFrom, info.McVersion, StringComparison.OrdinalIgnoreCase))
                    score += 4;
                if (!string.IsNullOrWhiteSpace(info.LoaderId) &&
                    !string.IsNullOrWhiteSpace(meta.MainClass) &&
                    meta.MainClass!.Contains(info.LoaderId!, StringComparison.OrdinalIgnoreCase))
                    score += 3;
                if (string.Equals(meta.Id, info.LoaderName, StringComparison.OrdinalIgnoreCase))
                    score += 5;
            }

            if (!string.IsNullOrWhiteSpace(info.LoaderVersion) &&
                folder.Contains(info.LoaderVersion!, StringComparison.OrdinalIgnoreCase))
                score += 2;
            if (!string.IsNullOrWhiteSpace(info.LoaderId) &&
                folder.Contains(info.LoaderId!, StringComparison.OrdinalIgnoreCase))
                score += 2;

            if (score > 0) scored.Add((folder, score));
        }

        if (scored.Count > 0)
        {
            var best = scored.OrderByDescending(s => s.Score).ThenBy(s => s.Name.Length).First();
            log?.Invoke($"버전 폴더를 골랐습니다: {best.Name}");
            return best.Name;
        }

        // 3) 마지막: 마인크래프트 버전 이름 그대로
        var vanilla = folders.FirstOrDefault(f => string.Equals(f, info.McVersion, StringComparison.OrdinalIgnoreCase));
        if (vanilla != null)
        {
            throw new GameLaunchException(
                $"모드 로더 버전 폴더를 찾지 못했습니다. ({info.LoaderName ?? "로더 정보 없음"})\n\n" +
                "CurseForge 앱에서 이 인스턴스를 한 번 실행해 모드 로더 파일을 받아 주세요.\n\n" +
                "지금 있는 버전 폴더:\n" + string.Join("\n", folders.Take(12)));
        }

        throw new GameLaunchException(
            "실행할 게임 버전을 찾지 못했습니다.\n\n" +
            $"인스턴스 정보: 마인크래프트 {info.McVersion ?? "?"} / 로더 {info.LoaderName ?? "?"}\n" +
            "versions 폴더에 있는 버전:\n" + string.Join("\n", folders.Take(12)));
    }

    private static IEnumerable<string> ExactCandidates(InstanceInfo info)
    {
        var mc = info.McVersion?.Trim();
        var loaderId = info.LoaderId?.Trim();
        var loaderVersion = info.LoaderVersion?.Trim();
        var loaderName = info.LoaderName?.Trim();

        if (!string.IsNullOrWhiteSpace(loaderName)) yield return loaderName!;
        if (!string.IsNullOrWhiteSpace(loaderId) && !string.IsNullOrWhiteSpace(loaderVersion))
        {
            yield return $"{loaderId}-{loaderVersion}";
            if (!string.IsNullOrWhiteSpace(mc))
            {
                yield return $"{mc}-{loaderId}-{loaderVersion}";
                yield return $"{mc}-{loaderId}";
            }
        }
        if (!string.IsNullOrWhiteSpace(mc) && !string.IsNullOrWhiteSpace(loaderName))
            yield return $"{mc}-{loaderName}";
        if (!string.IsNullOrWhiteSpace(mc) && !string.IsNullOrWhiteSpace(info.ForgeVersion))
            yield return $"{mc}-forge-{info.ForgeVersion}";
    }

    private sealed class VersionFolderInfo
    {
        public string? Id { get; init; }
        public string? InheritsFrom { get; init; }
        public string? MainClass { get; init; }

        public static VersionFolderInfo? TryRead(string jsonPath)
        {
            try
            {
                if (!File.Exists(jsonPath)) return null;
                using var doc = JsonDocument.Parse(File.ReadAllText(jsonPath));
                var root = doc.RootElement;
                return new VersionFolderInfo
                {
                    Id = Str(root, "id"),
                    InheritsFrom = Str(root, "inheritsFrom"),
                    MainClass = Str(root, "mainClass")
                };
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static string? Str(JsonElement root, string name) =>
            root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    }
}

/// <summary>minecraftinstance.json 에서 읽은 인스턴스 정보.</summary>
public sealed class InstanceInfo
{
    public string InstanceDir { get; init; } = "";
    public string? Name { get; init; }
    public string? McVersion { get; init; }
    public string? LoaderName { get; init; }
    public string? LoaderId { get; init; }
    public string? LoaderVersion { get; init; }
    public string? ForgeVersion { get; init; }
    public int AllocatedMemoryMb { get; init; }
    public string? JavaPath { get; init; }
    public int? JavaMajor { get; init; }

    public static InstanceInfo Load(string instanceDir)
    {
        var jsonPath = Path.Combine(instanceDir, "minecraftinstance.json");
        if (!File.Exists(jsonPath))
            throw new GameLaunchException(
                "minecraftinstance.json 이 없어서 게임을 실행할 수 없습니다.\n\n" + instanceDir +
                "\n\nCurseForge 인스턴스 폴더를 골라 주세요.");

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(File.ReadAllText(jsonPath));
        }
        catch (Exception ex)
        {
            throw new GameLaunchException("minecraftinstance.json 을 읽지 못했습니다.\n\n" + jsonPath, ex);
        }

        using (doc)
        {
            var root = doc.RootElement;

            var mcVersion = Str(root, "gameVersion") ?? Str(root, "mcVersion") ??
                            Str(Nested(root, "installedModpack"), "gameVersion");

            string? loaderName = null;
            string? loaderId = null;
            string? loaderVersion = null;
            string? forgeVersion = null;
            var loader = Nested(root, "baseModLoader");
            if (loader is { } l)
            {
                loaderName = Str(l, "name");
                loaderVersion = Str(l, "version");
                forgeVersion = Str(l, "forgeVersion");
                var maven = Str(l, "mavenVersion");
                if (!string.IsNullOrWhiteSpace(maven))
                {
                    var parts = maven!.Split(':');
                    if (parts.Length >= 3)
                    {
                        loaderId = parts[1].Trim();
                        if (string.IsNullOrWhiteSpace(loaderVersion)) loaderVersion = parts[2].Trim();
                    }
                }
                if (string.IsNullOrWhiteSpace(loaderId) && !string.IsNullOrWhiteSpace(loaderName))
                {
                    var dash = loaderName!.IndexOf('-');
                    if (dash > 0) loaderId = loaderName.Substring(0, dash);
                }
            }

            var memory = Num(root, "allocatedMemory") ?? 0;
            if (memory < 1024) memory = PatcherConfig.DefaultMemoryMb;

            int? javaMajor = null;
            var javaVersion = Nested(root, "javaVersion");
            if (javaVersion is { } jv && Num(jv, "majorVersion") is { } jm) javaMajor = (int)jm;

            return new InstanceInfo
            {
                InstanceDir = instanceDir,
                Name = Str(root, "name"),
                McVersion = mcVersion,
                LoaderName = loaderName,
                LoaderId = NormalizeLoaderId(loaderId),
                LoaderVersion = loaderVersion,
                ForgeVersion = forgeVersion,
                AllocatedMemoryMb = (int)memory,
                JavaPath = Str(root, "javaPath"),
                JavaMajor = javaMajor
            };
        }
    }

    private static string? NormalizeLoaderId(string? id)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;
        var v = id.Trim().ToLowerInvariant();
        if (v.Contains("neoforge")) return "neoforge";
        if (v.Contains("fabric")) return "fabric";
        if (v.Contains("quilt")) return "quilt";
        if (v.Contains("forge")) return "forge";
        return v;
    }

    private static JsonElement? Nested(JsonElement root, string name)
    {
        if (root.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Object) return v;
        return null;
    }

    private static string? Str(JsonElement? root, string name)
    {
        if (root is not { } r) return null;
        if (!r.TryGetProperty(name, out var v)) return null;
        return v.ValueKind switch
        {
            JsonValueKind.String => v.GetString(),
            JsonValueKind.Number => v.ToString(),
            _ => null
        };
    }

    private static long? Num(JsonElement root, string name)
    {
        if (!root.TryGetProperty(name, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n)) return n;
        if (v.ValueKind == JsonValueKind.String && long.TryParse(v.GetString(), out var s)) return s;
        return null;
    }
}
