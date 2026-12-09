namespace PackPatcher;

/// <summary>커스포지 인스턴스 폴더(%USERPROFILE%\curseforge\minecraft\Instances\*)를 찾는다.</summary>
public static class InstanceFinder
{
    public sealed record FoundInstance(string Name, string Path, DateTime LastWrite);

    public static List<FoundInstance> FindAll()
    {
        var result = new List<FoundInstance>();
        foreach (var root in CandidateRoots())
        {
            if (!Directory.Exists(root)) continue;
            try
            {
                foreach (var dir in Directory.EnumerateDirectories(root))
                {
                    if (!LooksLikeInstance(dir)) continue;
                    var name = Path.GetFileName(dir);
                    var lastWrite = SafeLastWrite(dir);
                    result.Add(new FoundInstance(name, dir, lastWrite));
                }
            }
            catch (UnauthorizedAccessException) { }
            catch (IOException) { }
        }

        return result
            .GroupBy(i => Path.GetFullPath(i.Path), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .OrderByDescending(i => i.LastWrite)
            .ToList();
    }

    /// <summary>인스턴스 폴더로 보이는가 (커포지 표식 파일 또는 모드폴더가 있는가).</summary>
    public static bool LooksLikeInstance(string dir)
    {
        if (!Directory.Exists(dir)) return false;
        return File.Exists(Path.Combine(dir, "minecraftinstance.json"))
               || Directory.Exists(Path.Combine(dir, "mods"))
               || Directory.Exists(Path.Combine(dir, "kubejs"));
    }

    private static IEnumerable<string> CandidateRoots()
    {
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!string.IsNullOrEmpty(home))
            yield return Path.Combine(home, "curseforge", "minecraft", "Instances");

        var docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
        if (!string.IsNullOrEmpty(docs))
        {
            yield return Path.Combine(docs, "curseforge", "minecraft", "Instances");
            yield return Path.Combine(docs, "Curse", "Minecraft", "Instances");
        }

        var oneDrive = Environment.GetEnvironmentVariable("OneDrive");
        if (!string.IsNullOrEmpty(oneDrive))
            yield return Path.Combine(oneDrive, "Documents", "curseforge", "minecraft", "Instances");

        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        if (!string.IsNullOrEmpty(appData))
            yield return Path.Combine(appData, "curseforge", "minecraft", "Instances");
    }

    private static DateTime SafeLastWrite(string dir)
    {
        try { return Directory.GetLastWriteTimeUtc(dir); }
        catch (Exception) { return DateTime.MinValue; }
    }
}
