using System.Text;
using System.Text.RegularExpressions;

namespace PackPatcher;

/// <summary>
/// manifest 의 preserve 패턴 매칭기.
///   *   → 폴더 구분자를 넘지 않는 아무 글자
///   **  → 폴더 구분자까지 포함한 아무 글자
///   ?   → 한 글자
///   "saves/" 처럼 / 로 끝나면 "saves/**" 와 같게 본다.
/// </summary>
public static class GlobMatcher
{
    private static readonly Dictionary<string, Regex> Cache = new(StringComparer.Ordinal);
    private static readonly object CacheLock = new();

    public static bool Matches(string pattern, string relativePath)
    {
        if (string.IsNullOrWhiteSpace(pattern)) return false;

        var p = PathUtil.NormalizeRelative(pattern);
        var path = PathUtil.NormalizeRelative(relativePath);
        if (p.Length == 0 || path.Length == 0) return false;

        return GetRegex(p).IsMatch(path);
    }

    public static bool MatchesAny(IEnumerable<string> patterns, string relativePath)
    {
        foreach (var pattern in patterns)
        {
            if (Matches(pattern, relativePath)) return true;
        }
        return false;
    }

    private static Regex GetRegex(string pattern)
    {
        lock (CacheLock)
        {
            if (Cache.TryGetValue(pattern, out var cached)) return cached;

            var regex = new Regex(ToRegexSource(pattern), RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            Cache[pattern] = regex;
            return regex;
        }
    }

    private static string ToRegexSource(string pattern)
    {
        var sb = new StringBuilder("^");
        for (var i = 0; i < pattern.Length; i++)
        {
            var c = pattern[i];
            switch (c)
            {
                case '*':
                    if (i + 1 < pattern.Length && pattern[i + 1] == '*')
                    {
                        i++;
                        // "**/" 는 "폴더가 0개 이상" 이라는 뜻으로 처리
                        if (i + 1 < pattern.Length && pattern[i + 1] == '/')
                        {
                            i++;
                            sb.Append("(?:.*/)?");
                        }
                        else
                        {
                            sb.Append(".*");
                        }
                    }
                    else
                    {
                        sb.Append("[^/]*");
                    }
                    break;
                case '?':
                    sb.Append("[^/]");
                    break;
                default:
                    sb.Append(Regex.Escape(c.ToString()));
                    break;
            }
        }
        sb.Append('$');
        return sb.ToString();
    }
}
