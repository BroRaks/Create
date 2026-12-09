using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace PackPatcher;

/// <summary>
/// %LOCALAPPDATA%\RaksCreate\msauth.json — 마이크로소프트 로그인을 기억해
/// 다음에는 자동으로 로그인한다. (토큰은 이 PC 안에만 저장한다.)
/// 저장할 때는 윈도우 DPAPI(현재 사용자)로 암호화하고, 암호화가 안 되면 예전처럼 평문 JSON 으로 저장한다.
/// </summary>
public static class MsSessionStore
{
    private static string FilePath => Path.Combine(LauncherSettings.FolderPath, "msauth.json");

    public static MsSession? Load()
    {
        try
        {
            if (!File.Exists(FilePath)) return null;
            var outer = JsonNode.Parse(File.ReadAllText(FilePath)) as JsonObject;
            if (outer == null) return null;

            var node = outer;
            if (Bool(outer, "protected"))
            {
                var data = Str(outer, "data");
                if (string.IsNullOrWhiteSpace(data)) return null;

                string? json = null;
                try { json = TryUnprotect(data!); }
                catch (Exception) { json = null; }
                if (json == null) return null;

                node = JsonNode.Parse(json) as JsonObject;
                if (node == null) return null;
            }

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
            // 다른 사용자·다른 PC 에서 복사해 온 파일이거나 깨진 파일이면 없는 것으로 본다.
            return null;
        }
    }

    public static void Save(MsSession session)
    {
        try
        {
            Directory.CreateDirectory(LauncherSettings.FolderPath);

            var inner = new JsonObject
            {
                ["version"] = 2,
                ["username"] = session.Username,
                ["uuid"] = session.Uuid,
                ["accessToken"] = session.AccessToken,
                ["accessTokenExpires"] = session.AccessTokenExpires.ToUniversalTime().ToString("O"),
                ["refreshToken"] = session.RefreshToken ?? "",
                ["xuid"] = session.Xuid ?? "",
                ["lastLogin"] = session.LastLogin.ToUniversalTime().ToString("O")
            };
            var json = inner.ToJsonString(new JsonSerializerOptions { WriteIndented = false });

            string text;
            string? protectedText = null;
            try { protectedText = TryProtect(json); }
            catch (Exception) { protectedText = null; }

            if (protectedText != null)
            {
                text = new JsonObject
                {
                    ["version"] = 2,
                    ["protected"] = true,
                    ["data"] = protectedText
                }.ToJsonString(new JsonSerializerOptions { WriteIndented = true });
            }
            else
            {
                // DPAPI 를 쓸 수 없는 환경이면 예전과 같은 평문 JSON 으로 저장한다.
                text = inner.ToJsonString(new JsonSerializerOptions { WriteIndented = true });
            }

            File.WriteAllText(FilePath, text, new UTF8Encoding(false));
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

    // DPAPI 호출은 따로 떼어 둔다. ProtectedData 어셈블리를 못 찾는 환경에서도
    // 호출하는 쪽의 try/catch 가 잡아 앱이 죽지 않고 평문 저장으로 넘어가게 한다.
    private static string? TryProtect(string json)
    {
        try
        {
            var bytes = ProtectedData.Protect(
                Encoding.UTF8.GetBytes(json), null, DataProtectionScope.CurrentUser);
            return Convert.ToBase64String(bytes);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static string? TryUnprotect(string base64)
    {
        try
        {
            var plain = ProtectedData.Unprotect(
                Convert.FromBase64String(base64), null, DataProtectionScope.CurrentUser);
            return Encoding.UTF8.GetString(plain);
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static string? Str(JsonObject node, string name)
    {
        if (!node.TryGetPropertyValue(name, out var v) || v == null) return null;
        try { return v.GetValue<string>(); } catch (Exception) { return v.ToString(); }
    }

    private static bool Bool(JsonObject node, string name)
    {
        if (!node.TryGetPropertyValue(name, out var v) || v == null) return false;
        try { return v.GetValue<bool>(); }
        catch (Exception) { return bool.TryParse(v.ToString(), out var b) && b; }
    }

    private static DateTimeOffset Time(JsonObject node, string name)
    {
        var raw = Str(node, name);
        return DateTimeOffset.TryParse(raw, out var t) ? t : DateTimeOffset.MinValue;
    }
}
