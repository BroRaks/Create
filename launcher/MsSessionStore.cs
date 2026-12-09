using System.Text.Json;
using System.Text.Json.Nodes;

namespace PackPatcher;

/// <summary>
/// %LOCALAPPDATA%\RaksCreateServer\msauth.json — 마이크로소프트 로그인을 기억해
/// 다음에는 자동으로 로그인한다. (토큰은 이 PC 안에만 저장한다.)
/// </summary>
public static class MsSessionStore
{
    private static string FilePath => Path.Combine(LauncherSettings.FolderPath, "msauth.json");

    public static MsSession? Load()
    {
        try
        {
            if (!File.Exists(FilePath)) return null;
            var node = JsonNode.Parse(File.ReadAllText(FilePath)) as JsonObject;
            if (node == null) return null;

            var session = new MsSession
            {
                Username = Str(node, "username") ?? "",
                Uuid = Str(node, "uuid") ?? "",
                AccessToken = Str(node, "accessToken") ?? "",
                RefreshToken = Str(node, "refreshToken"),
                Xuid = Str(node, "xuid"),
                AccessTokenExpires = Time(node, "accessTokenExpires"),
                LastLogin = Time(node, "lastLogin")
            };

            if (string.IsNullOrWhiteSpace(session.RefreshToken) && string.IsNullOrWhiteSpace(session.AccessToken))
                return null;
            return session;
        }
        catch (Exception)
        {
            return null;
        }
    }

    public static void Save(MsSession session)
    {
        try
        {
            Directory.CreateDirectory(LauncherSettings.FolderPath);
            var node = new JsonObject
            {
                ["version"] = 1,
                ["username"] = session.Username,
                ["uuid"] = session.Uuid,
                ["accessToken"] = session.AccessToken,
                ["accessTokenExpires"] = session.AccessTokenExpires.ToUniversalTime().ToString("O"),
                ["refreshToken"] = session.RefreshToken ?? "",
                ["xuid"] = session.Xuid ?? "",
                ["lastLogin"] = session.LastLogin.ToUniversalTime().ToString("O")
            };
            File.WriteAllText(FilePath, node.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        }
        catch (Exception)
        {
            // 저장에 실패해도 이번 실행은 계속한다.
        }
    }

    public static void Delete()
    {
        try
        {
            if (File.Exists(FilePath)) File.Delete(FilePath);
        }
        catch (Exception)
        {
            // 지우지 못해도 앱은 계속 동작한다.
        }
    }

    private static string? Str(JsonObject node, string name)
    {
        if (!node.TryGetPropertyValue(name, out var v) || v == null) return null;
        try { return v.GetValue<string>(); } catch (Exception) { return v.ToString(); }
    }

    private static DateTimeOffset Time(JsonObject node, string name)
    {
        var raw = Str(node, name);
        return DateTimeOffset.TryParse(raw, out var t) ? t : DateTimeOffset.MinValue;
    }
}
