using System.Net;
using System.Net.Http;
using System.Text.Json.Nodes;

namespace PackPatcher;

/// <summary>로그인 과정에서 그대로 보여 줄 수 있는 오류.</summary>
public sealed class MsLoginException : Exception
{
    public MsLoginException(string message, Exception? inner = null) : base(message, inner) { }
}

/// <summary>마이크로소프트 OAuth 토큰.</summary>
public sealed record MsTokens(string AccessToken, string? RefreshToken, DateTimeOffset ExpiresAt);

/// <summary>게임 실행에 쓰는 마인크래프트 세션.</summary>
public sealed class MsSession
{
    public string Username { get; set; } = "";
    public string Uuid { get; set; } = "";
    public string AccessToken { get; set; } = "";
    public DateTimeOffset AccessTokenExpires { get; set; }
    public string? RefreshToken { get; set; }
    public string? Xuid { get; set; }
    public DateTimeOffset LastLogin { get; set; }

    /// <summary>지금 바로 게임 실행에 쓸 수 있는 토큰인가.</summary>
    public bool IsUsable =>
        !string.IsNullOrWhiteSpace(AccessToken) &&
        !string.IsNullOrWhiteSpace(Uuid) &&
        AccessTokenExpires > DateTimeOffset.UtcNow.AddMinutes(5);
}

/// <summary>
/// 마이크로소프트 계정으로 로그인해서 마인크래프트 세션(정품 토큰)을 얻는다.
/// 앱 안에 뜨는 로그인 창(WebView2)이 login.live.com 페이지를 열고,
/// 로그인이 끝나 리다이렉트된 주소의 code 를 로그인 창이 넘겨 준다.
///   ① 마이크로소프트 OAuth(code) → ② Xbox Live → ③ XSTS → ④ 마인크래프트 → ⑤ 프로필
/// </summary>
public static class MicrosoftLogin
{
    private const string ClientId = "00000000402b5328";           // 마인크래프트(자바 에디션) 공용 클라이언트
    private const string Scope = "XboxLive.signin offline_access";
    private const string AuthorizeUrl = "https://login.live.com/oauth20_authorize.srf";
    private const string RedirectUri = "https://login.live.com/oauth20_desktop.srf";
    private const string TokenUrl = "https://login.live.com/oauth20_token.srf";
    private const string XblUrl = "https://user.auth.xboxlive.com/user/authenticate";
    private const string XstsUrl = "https://xsts.auth.xboxlive.com/xsts/authorize";
    private const string McLoginUrl = "https://api.minecraftservices.com/authentication/login_with_xbox";
    private const string McProfileUrl = "https://api.minecraftservices.com/minecraft/profile";

    private static readonly HttpClient Http = CreateHttp();

    private static HttpClient CreateHttp()
    {
        var c = new HttpClient { Timeout = TimeSpan.FromSeconds(40) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd(PatcherConfig.UserAgent);
        c.DefaultRequestHeaders.Accept.ParseAdd("application/json");
        return c;
    }

    // ─────────────────────────────────────── ① 로그인 창(WebView2)

    /// <summary>로그인 창이 열 주소. 로그인이 끝나면 <see cref="RedirectUri"/> 로 돌아온다.</summary>
    public static string AuthorizationUrl { get; } =
        AuthorizeUrl +
        "?client_id=" + ClientId +
        "&response_type=code" +
        "&redirect_uri=" + Uri.EscapeDataString(RedirectUri) +
        "&scope=" + Uri.EscapeDataString(Scope) +
        "&prompt=select_account" +
        "&mkt=ko-KR";

    /// <summary>로그인이 끝나 돌아온 주소인가.</summary>
    public static bool IsRedirectUrl(string? url) =>
        !string.IsNullOrEmpty(url) &&
        url.StartsWith(RedirectUri, StringComparison.OrdinalIgnoreCase);

    /// <summary>리다이렉트 주소의 code (없으면 null).</summary>
    public static string? CodeFromRedirect(string? url)
    {
        var query = QueryOf(url);
        return query.TryGetValue("code", out var code) && !string.IsNullOrWhiteSpace(code) ? code : null;
    }

    /// <summary>리다이렉트 주소에 담긴 오류 (없으면 null, null).</summary>
    public static (string? Error, string? Description) ErrorFromRedirect(string? url)
    {
        var query = QueryOf(url);
        query.TryGetValue("error", out var error);
        query.TryGetValue("error_description", out var description);
        return (error, description);
    }

    /// <summary>로그인 창이 넘겨 준 code 를 액세스 토큰으로 바꾼다.</summary>
    public static async Task<MsTokens> ExchangeCodeAsync(string code, CancellationToken ct)
    {
        var form = new Dictionary<string, string>
        {
            ["client_id"] = ClientId,
            ["code"] = code,
            ["grant_type"] = "authorization_code",
            ["redirect_uri"] = RedirectUri
        };

        var (ok, json, text, status) = await PostTokenAsync(form, ct);
        if (!ok)
            throw new MsLoginException(TokenErrorMessage(json, text, status));

        var access = Str(json, "access_token");
        if (string.IsNullOrWhiteSpace(access))
            throw new MsLoginException("로그인 응답을 읽지 못했습니다.\n\n" + Shorten(text));

        return new MsTokens(
            access!,
            Str(json, "refresh_token"),
            DateTimeOffset.UtcNow.AddSeconds(Int(json, "expires_in") ?? 3600));
    }

    /// <summary>저장해 둔 refresh token 으로 조용히 새 토큰을 받는다.</summary>
    public static async Task<MsTokens> RefreshAsync(string refreshToken, CancellationToken ct)
    {
        var form = new Dictionary<string, string>
        {
            ["client_id"] = ClientId,
            ["refresh_token"] = refreshToken,
            ["grant_type"] = "refresh_token",
            ["redirect_uri"] = RedirectUri
        };

        var (ok, json, text, status) = await PostTokenAsync(form, ct);
        if (!ok)
        {
            // 서버·클라이언트 조합에 따라 redirect_uri 를 싫어할 수 있어 최소 항목으로 한 번 더 시도한다.
            var minimal = new Dictionary<string, string>
            {
                ["client_id"] = ClientId,
                ["refresh_token"] = refreshToken,
                ["grant_type"] = "refresh_token"
            };
            (ok, json, text, status) = await PostTokenAsync(minimal, ct);
        }

        if (!ok)
            throw new MsLoginException("로그인 정보를 갱신하지 못했습니다. 다시 로그인해 주세요.");

        var access = Str(json, "access_token");
        if (string.IsNullOrWhiteSpace(access))
            throw new MsLoginException("로그인 정보를 갱신하지 못했습니다. 다시 로그인해 주세요.");

        return new MsTokens(
            access!,
            Str(json, "refresh_token") ?? refreshToken,
            DateTimeOffset.UtcNow.AddSeconds(Int(json, "expires_in") ?? 3600));
    }

    private static async Task<(bool Ok, JsonObject? Json, string Text, HttpStatusCode Status)> PostTokenAsync(
        Dictionary<string, string> form, CancellationToken ct)
    {
        try
        {
            using var res = await Http.PostAsync(TokenUrl, new FormUrlEncodedContent(form), ct);
            var text = await res.Content.ReadAsStringAsync(ct);
            JsonObject? json = null;
            try { json = JsonNode.Parse(text) as JsonObject; } catch (Exception) { }
            return (res.IsSuccessStatusCode && json != null, json, text, res.StatusCode);
        }
        catch (HttpRequestException ex)
        {
            throw new MsLoginException("인터넷에 연결하지 못했습니다.\n네트워크를 확인한 뒤 다시 시도해 주세요.", ex);
        }
        catch (TaskCanceledException ex) when (!ct.IsCancellationRequested)
        {
            throw new MsLoginException("로그인 서버 응답이 너무 늦습니다.\n잠시 뒤 다시 시도해 주세요.", ex);
        }
    }

    private static string TokenErrorMessage(JsonObject? json, string raw, HttpStatusCode status)
    {
        var error = Str(json, "error");
        var description = Str(json, "error_description");

        if (error == "invalid_grant")
            return "로그인 정보가 만료되었거나 올바르지 않습니다.\n[다시 로그인]을 눌러 새로 로그인해 주세요.";

        var detail = string.IsNullOrWhiteSpace(description) ? error : error + ": " + description;
        return $"로그인 정보를 받지 못했습니다 (HTTP {(int)status}).\n\n" +
               (string.IsNullOrWhiteSpace(detail) ? Shorten(raw) : Shorten(detail)) +
               "\n잠시 뒤 다시 시도해 주세요.";
    }

    private static Dictionary<string, string> QueryOf(string? url)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrEmpty(url)) return result;

        var start = url.IndexOf('?');
        if (start < 0 || start == url.Length - 1) return result;

        var query = url.Substring(start + 1);
        var hash = query.IndexOf('#');
        if (hash >= 0) query = query.Substring(0, hash);

        foreach (var part in query.Split('&'))
        {
            if (part.Length == 0) continue;
            var eq = part.IndexOf('=');
            var key = eq < 0 ? part : part.Substring(0, eq);
            var value = eq < 0 ? "" : part.Substring(eq + 1);
            try
            {
                result[Uri.UnescapeDataString(key)] = Uri.UnescapeDataString(value);
            }
            catch (Exception)
            {
                result[key] = value;
            }
        }
        return result;
    }

    // ─────────────────────────────────────── ②~⑤ Xbox → 마인크래프트

    /// <summary>마이크로소프트 토큰으로 마인크래프트 세션(이름·UUID·액세스 토큰)을 만든다.</summary>
    public static async Task<MsSession> SignInAsync(MsTokens tokens, CancellationToken ct)
    {
        var (userHash, xblToken) = await XboxUserTokenAsync(tokens.AccessToken, ct);
        var (xstsToken, xuid) = await XstsAsync(userHash, xblToken, ct);
        var (mcToken, mcExpires) = await MinecraftTokenAsync(userHash, xstsToken, ct);
        var (uuid, name) = await MinecraftProfileAsync(mcToken, ct);

        return new MsSession
        {
            Username = name,
            Uuid = uuid,
            AccessToken = mcToken,
            AccessTokenExpires = mcExpires,
            RefreshToken = tokens.RefreshToken,
            Xuid = xuid,
            LastLogin = DateTimeOffset.UtcNow
        };
    }

    private static async Task<(string UserHash, string Token)> XboxUserTokenAsync(string msAccessToken, CancellationToken ct)
    {
        var judgments = new[] { "d=", "t=" };
        string? lastBody = null;

        foreach (var prefix in judgments)
        {
            var body = new JsonObject
            {
                ["Properties"] = new JsonObject
                {
                    ["AuthMethod"] = "RPS",
                    ["SiteName"] = "user.auth.xboxlive.com",
                    ["RpsTicket"] = prefix + msAccessToken
                },
                ["RelyingParty"] = "http://auth.xboxlive.com",
                ["TokenType"] = "JWT"
            };

            using var res = await PostJsonAsync(XblUrl, body, ct);
            var text = await res.Content.ReadAsStringAsync(ct);
            if (res.IsSuccessStatusCode)
            {
                var json = JsonNode.Parse(text) as JsonObject;
                var token = Str(json, "Token");
                var uhs = Str(FirstXui(json), "uhs");
                if (!string.IsNullOrWhiteSpace(token) && !string.IsNullOrWhiteSpace(uhs))
                    return (uhs!, token!);
                lastBody = text;
            }
            else
            {
                lastBody = text;
            }
        }

        throw new MsLoginException(
            "Xbox Live 인증에 실패했습니다.\n\n" + Shorten(lastBody));
    }

    private static async Task<(string Token, string? Xuid)> XstsAsync(string userHash, string xblToken, CancellationToken ct)
    {
        var body = new JsonObject
        {
            ["Properties"] = new JsonObject
            {
                ["SandboxId"] = "RETAIL",
                ["UserTokens"] = new JsonArray { xblToken }
            },
            ["RelyingParty"] = "rp://api.minecraftservices.com/",
            ["TokenType"] = "JWT"
        };

        using var res = await PostJsonAsync(XstsUrl, body, ct);
        var text = await res.Content.ReadAsStringAsync(ct);
        var json = JsonNode.Parse(text) as JsonObject;

        if (!res.IsSuccessStatusCode)
        {
            var xerr = Long(json, "XErr");
            throw new MsLoginException(XstsMessage(xerr, text));
        }

        var token = Str(json, "Token");
        var xuid = Str(FirstXui(json), "xid");
        if (string.IsNullOrWhiteSpace(token))
            throw new MsLoginException("Xbox Live 인증 응답을 읽지 못했습니다.\n\n" + Shorten(text));
        return (token!, xuid);
    }

    private static string XstsMessage(long? xerr, string raw)
    {
        return xerr switch
        {
            2148916233 => "이 마이크로소프트 계정에는 Xbox 프로필이 없습니다.\n\n" +
                          "https://www.xbox.com 에서 무료로 Xbox 프로필을 만든 뒤 다시 시도해 주세요.",
            2148916235 => "Xbox Live 를 지원하지 않는 국가/지역으로 등록된 계정입니다.\n" +
                          "마이크로소프트 계정의 국가를 바꾼 뒤 다시 시도해 주세요.",
            2148916236 or 2148916237 => "성인 인증이 필요한 계정입니다.\n" +
                          "https://www.xbox.com 에서 본인 확인을 마친 뒤 다시 시도해 주세요.",
            2148916238 => "미성년자 계정이라 Xbox Live 이용이 제한되어 있습니다.\n" +
                          "가족 그룹의 보호자가 이 계정에 마인크래프트 이용을 허용해야 합니다.",
            _ => $"Xbox Live 인증에 실패했습니다 (XErr {xerr?.ToString() ?? "?"}).\n\n" + Shorten(raw)
        };
    }

    private static async Task<(string Token, DateTimeOffset Expires)> MinecraftTokenAsync(string userHash, string xstsToken, CancellationToken ct)
    {
        var body = new JsonObject { ["identityToken"] = $"XBL3.0 x={userHash};{xstsToken}" };

        using var res = await PostJsonAsync(McLoginUrl, body, ct);
        var text = await res.Content.ReadAsStringAsync(ct);
        var json = JsonNode.Parse(text) as JsonObject;

        if (!res.IsSuccessStatusCode)
        {
            if ((int)res.StatusCode == 429)
                throw new MsLoginException("마인크래프트 로그인 요청이 너무 많습니다.\n1~2분 뒤 다시 시도해 주세요.");
            throw new MsLoginException("마인크래프트 로그인에 실패했습니다.\n\n" + Shorten(text));
        }

        var token = Str(json, "access_token");
        if (string.IsNullOrWhiteSpace(token))
            throw new MsLoginException("마인크래프트 로그인 응답을 읽지 못했습니다.\n\n" + Shorten(text));
        // 응답은 보통 86400초(24시간)
        var expires = DateTimeOffset.UtcNow.AddSeconds(Int(json, "expires_in") ?? 86400);
        return (token!, expires);
    }

    private static async Task<(string Uuid, string Name)> MinecraftProfileAsync(string mcToken, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, McProfileUrl);
        req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", mcToken);

        using var res = await Http.SendAsync(req, ct);
        var text = await res.Content.ReadAsStringAsync(ct);

        if (res.StatusCode == HttpStatusCode.NotFound)
            throw new MsLoginException(
                "이 계정에는 마인크래프트: 자바 에디션이 없습니다.\n\n" +
                "minecraft.net 에서 자바 에디션을 구매한 계정인지 확인해 주세요.\n" +
                "게임패스로 플레이하는 계정이라면 마인크래프트 런처에서 한 번 로그인해 게임을 받아 두어야 합니다.");

        if (!res.IsSuccessStatusCode)
            throw new MsLoginException($"마인크래프트 프로필을 읽지 못했습니다 (HTTP {(int)res.StatusCode}).\n\n" + Shorten(text));

        var json = JsonNode.Parse(text) as JsonObject;
        var id = Str(json, "id");
        var name = Str(json, "name");
        if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(name))
            throw new MsLoginException("마인크래프트 프로필 응답을 읽지 못했습니다.\n\n" + Shorten(text));

        return (id!.Replace("-", ""), name!);
    }

    // ─────────────────────────────────────── 도우미

    private static async Task<HttpResponseMessage> PostJsonAsync(string url, JsonObject body, CancellationToken ct)
    {
        try
        {
            var content = new StringContent(body.ToJsonString(), System.Text.Encoding.UTF8, "application/json");
            return await Http.PostAsync(url, content, ct);
        }
        catch (HttpRequestException ex)
        {
            throw new MsLoginException("인터넷에 연결하지 못했습니다.\n네트워크를 확인한 뒤 다시 시도해 주세요.", ex);
        }
        catch (TaskCanceledException ex) when (!ct.IsCancellationRequested)
        {
            throw new MsLoginException("로그인 서버 응답이 너무 늦습니다.\n잠시 뒤 다시 시도해 주세요.", ex);
        }
    }

    /// <summary>Xbox 응답의 DisplayClaims.xui[0] 노드.</summary>
    private static JsonNode? FirstXui(JsonNode? json)
    {
        if (json is not JsonObject root) return null;
        if (!root.TryGetPropertyValue("DisplayClaims", out var claims) || claims is not JsonObject c) return null;
        if (!c.TryGetPropertyValue("xui", out var xui) || xui is not JsonArray arr || arr.Count == 0) return null;
        return arr[0];
    }

    private static string? Str(JsonNode? node, string name)
    {
        if (node is not JsonObject obj) return null;
        if (!obj.TryGetPropertyValue(name, out var v) || v == null) return null;
        try { return v.GetValue<string>(); }
        catch (Exception) { return v.ToString(); }
    }

    private static int? Int(JsonNode? node, string name)
    {
        if (node is not JsonObject obj) return null;
        if (!obj.TryGetPropertyValue(name, out var v) || v == null) return null;
        try { return v.GetValue<int>(); }
        catch (Exception) { return int.TryParse(v.ToString(), out var i) ? i : null; }
    }

    private static long? Long(JsonNode? node, string name)
    {
        if (node is not JsonObject obj) return null;
        if (!obj.TryGetPropertyValue(name, out var v) || v == null) return null;
        try { return v.GetValue<long>(); }
        catch (Exception) { return long.TryParse(v.ToString(), out var i) ? i : null; }
    }

    private static string Shorten(string? text, int max = 300)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        text = text.Trim();
        return text.Length <= max ? text : text.Substring(0, max) + "…";
    }
}
