using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PackPatcher;

/// <summary>
/// Create 모드 타이틀 화면의 '고글(설정) 버튼'을 끈다.
///
/// Create 6.x 는 client 설정 <c>mainMenuConfigButtonRow</c> 값이 0 이면 타이틀 화면에
/// 버튼을 아예 추가하지 않는다(기본값 2). 이 파일은 그 키 하나만 0 으로 맞추고
/// 나머지 Create 클라이언트 설정과 주석은 그대로 둔다.
///
///   · 파일이 없으면 <c>[client]</c> + 키 한 줄만 새로 만든다 (나머지는 게임이 채운다).
///   · 이미 0 이면 아무것도 하지 않는다.
///   · 실패해도 게임 실행을 막지 않는다.
/// </summary>
public static class CreateClientConfig
{
    /// <summary>게임 폴더 기준 상대 경로.</summary>
    public const string RelativePath = "config/create-client.toml";

    private const string SectionName = "client";
    private const string KeyName = "mainMenuConfigButtonRow";

    // 앞 공백은 유지하고, 값과 뒤쪽 주석을 따로 잡는다.
    private static readonly Regex KeyLinePattern = new(
        @"^(?<indent>[ \t]*)" + KeyName + @"[ \t]*=[ \t]*(?<value>[+-]?\d+)(?<rest>[ \t]*(?:#.*)?)$",
        RegexOptions.CultureInvariant);

    /// <summary>
    /// 게임 폴더의 create-client.toml 을 확인해 고글 버튼을 끈다.
    /// 파일을 실제로 바꿨으면 true.
    /// </summary>
    public static bool EnsureMainMenuButtonHidden(string gameDir, Action<string>? log = null)
    {
        try
        {
            var path = Path.Combine(gameDir, RelativePath.Replace('/', Path.DirectorySeparatorChar));
            var exists = File.Exists(path);
            string? current = exists ? File.ReadAllText(path, Encoding.UTF8) : null;

            var updated = EnsureHidden(current, out var changed);
            if (!changed) return false;

            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            File.WriteAllText(path, updated, new UTF8Encoding(false));
            log?.Invoke($"Create 설정({RelativePath})에서 타이틀 화면 고글 버튼을 껐습니다.");
            return true;
        }
        catch (Exception ex)
        {
            // 설정 파일을 못 고쳐도 게임은 실행되어야 한다.
            log?.Invoke("Create 설정 파일을 고치지 못했습니다: " + ex.Message);
            return false;
        }
    }

    public static string EnsureHidden(string? toml) => EnsureHidden(toml, out _);

    /// <summary>
    /// 주어진 TOML 본문에서 [client] 의 mainMenuConfigButtonRow 만 0 으로 맞춘다.
    /// 바뀐 게 없으면 원문 그대로 돌려주고 changed=false.
    /// </summary>
    public static string EnsureHidden(string? toml, out bool changed)
    {
        changed = false;

        if (string.IsNullOrEmpty(toml))
        {
            changed = true;
            return "[client]\n\t" + KeyName + " = 0\n";
        }

        var bom = toml.Length > 0 && toml[0] == '\uFEFF' ? "\uFEFF" : "";
        var body = bom.Length > 0 ? toml[1..] : toml;

        var newline = body.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
        var normalized = body.Replace("\r\n", "\n", StringComparison.Ordinal);

        // 마지막 개행 여부를 기억해 두고, 줄 단위로 다룬다.
        var endsWithNewline = normalized.EndsWith('\n');
        var lines = normalized.Split('\n');
        if (endsWithNewline && lines.Length > 0 && lines[^1].Length == 0)
            lines = lines[..^1];

        var header = FindSection(lines, SectionName);

        if (header < 0)
        {
            // [client] 가 없으면 파일 끝에 새 섹션으로 붙인다.
            var list = lines.ToList();
            if (list.Count > 0 && list[^1].Trim().Length != 0) list.Add("");
            list.Add("[client]");
            list.Add("\t" + KeyName + " = 0");
            changed = true;
            return bom + string.Join(newline, list) + newline;
        }

        var end = FindSectionEnd(lines, header);

        for (var i = header + 1; i < end; i++)
        {
            var m = KeyLinePattern.Match(lines[i]);
            if (!m.Success) continue;

            if (int.TryParse(m.Groups["value"].Value, out var value) && value == 0)
                return toml; // 이미 꺼져 있다.

            lines[i] = m.Groups["indent"].Value + KeyName + " = 0" + m.Groups["rest"].Value;
            changed = true;
            return bom + string.Join(newline, lines) + (endsWithNewline ? newline : "");
        }

        // 키가 없으면 섹션 머리 바로 다음 줄에 넣는다.
        var inserted = lines.ToList();
        inserted.Insert(header + 1, "\t" + KeyName + " = 0");
        changed = true;
        return bom + string.Join(newline, inserted) + (endsWithNewline ? newline : "");
    }

    private static int FindSection(string[] lines, string name)
    {
        for (var i = 0; i < lines.Length; i++)
        {
            var trimmed = lines[i].Trim();
            if (trimmed.Length == 0 || trimmed[0] == '#') continue;
            if (trimmed == "[" + name + "]") return i;
        }
        return -1;
    }

    private static int FindSectionEnd(string[] lines, int header)
    {
        for (var i = header + 1; i < lines.Length; i++)
        {
            var trimmed = lines[i].Trim();
            if (trimmed.StartsWith('[')) return i;
        }
        return lines.Length;
    }
}
