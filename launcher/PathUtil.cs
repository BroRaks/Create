using System.Text;

namespace PackPatcher;

/// <summary>manifest 경로를 안전하게 다루는 도구 모음. 경로 탈출(../, 절대경로, 드라이브 문자)을 막는다.</summary>
public static class PathUtil
{
    private static readonly char[] InvalidNameChars = { '<', '>', ':', '"', '/', '\\', '|', '?', '*' };

    private static readonly HashSet<string> ReservedNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "CON", "PRN", "AUX", "NUL",
        "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"
    };

    /// <summary>"mods\a.jar", "./mods/a.jar" → "mods/a.jar"</summary>
    public static string NormalizeRelative(string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return string.Empty;

        var p = path.Trim().Replace('\\', '/');
        while (p.StartsWith("./", StringComparison.Ordinal)) p = p.Substring(2);
        while (p.Contains("//", StringComparison.Ordinal)) p = p.Replace("//", "/", StringComparison.Ordinal);
        return p.Trim('/');
    }

    /// <summary>manifest 에 실려도 되는 경로인지 (패처가 직접 쓰는 파일/폴더는 보호).</summary>
    public static bool IsReserved(string relative)
    {
        var p = NormalizeRelative(relative);
        if (p.Length == 0) return true;
        if (string.Equals(p, PatcherConfig.MetaFileName, StringComparison.OrdinalIgnoreCase)) return true;
        if (string.Equals(p, PatcherConfig.BackupFolderName, StringComparison.OrdinalIgnoreCase)) return true;
        if (p.StartsWith(PatcherConfig.BackupFolderName + "/", StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }

    /// <summary>
    /// 상대경로를 root 아래의 절대경로로 바꾼다.
    /// 안전하지 않으면 InvalidDataException 을 던진다.
    /// </summary>
    public static string Resolve(string root, string relative)
    {
        var rel = NormalizeRelative(relative);
        if (rel.Length == 0)
            throw new InvalidDataException("파일 경로가 비어 있습니다.");

        if (rel.StartsWith("/", StringComparison.Ordinal) || rel.Contains(':'))
            throw new InvalidDataException($"안전하지 않은 경로입니다(절대경로): {relative}");

        var segments = rel.Split('/');
        foreach (var seg in segments)
        {
            if (seg.Length == 0 || seg == "." || seg == "..")
                throw new InvalidDataException($"안전하지 않은 경로입니다(상위 폴더): {relative}");

            if (seg.IndexOfAny(InvalidNameChars) >= 0)
                throw new InvalidDataException($"안전하지 않은 경로입니다(사용할 수 없는 문자): {relative}");

            if (seg.EndsWith(".", StringComparison.Ordinal) || seg.EndsWith(" ", StringComparison.Ordinal))
                throw new InvalidDataException($"안전하지 않은 경로입니다(끝에 점/공백): {relative}");

            var dot = seg.IndexOf('.');
            var stem = dot >= 0 ? seg.Substring(0, dot) : seg;
            if (ReservedNames.Contains(stem))
                throw new InvalidDataException($"안전하지 않은 경로입니다(예약된 이름): {relative}");
        }

        var rootFull = Path.GetFullPath(root);
        var full = Path.GetFullPath(Path.Combine(rootFull, rel.Replace('/', Path.DirectorySeparatorChar)));

        var rootWithSep = rootFull.EndsWith(Path.DirectorySeparatorChar)
            ? rootFull
            : rootFull + Path.DirectorySeparatorChar;

        if (!full.StartsWith(rootWithSep, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException($"안전하지 않은 경로입니다(폴더 밖): {relative}");

        return full;
    }

    /// <summary>이 상대경로가 deleteRoots 중 하나 아래에 있는가.</summary>
    public static bool IsUnderDeleteRoot(IEnumerable<string> deleteRoots, string relative)
    {
        var rel = NormalizeRelative(relative);
        foreach (var root in deleteRoots)
        {
            var r = NormalizeRelative(root);
            if (r.Length == 0) continue;
            if (string.Equals(rel, r, StringComparison.OrdinalIgnoreCase)) return true;
            if (rel.StartsWith(r + "/", StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }

    /// <summary>폴더 이름으로 쓸 수 없는 문자를 _ 로 바꾼다 (백업 폴더 이름용).</summary>
    public static string SanitizeFolderName(string name)
    {
        var sb = new StringBuilder(name.Length);
        foreach (var ch in name)
        {
            if (Array.IndexOf(InvalidNameChars, ch) >= 0 || char.IsControl(ch)) sb.Append('_');
            else sb.Append(ch);
        }
        var result = sb.ToString().Trim().TrimEnd('.');
        return result.Length == 0 ? "unknown" : result;
    }
}
