using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;

namespace PackPatcher;

/// <summary>서버 목록 핑 결과.</summary>
public sealed record ServerStatus(bool Online, int OnlinePlayers, int MaxPlayers, string Motd, string Version, string? Error)
{
    /// <summary>어디에서 확인했는지: direct(공인 주소) · local(이 PC) · web(외부 확인 서비스).</summary>
    public string Source { get; init; } = "direct";

    public string Summary => Online ? $"온라인 ({OnlinePlayers}/{MaxPlayers})" : "오프라인";
}

/// <summary>
/// 마인크래프트 서버 목록 핑(handshake + status)으로 서버가 켜져 있는지 확인한다.
/// 실패해도 앱은 그대로 동작한다("오프라인").
/// </summary>
public static class ServerPing
{
    private const int StatusState = 1;
    private const int ProtocolVersion = 767; // 1.21.1. 상태 응답에는 영향이 없고, 서버가 자기 버전을 알려 준다.

    /// <summary>한 번의 SLP 시도. 실패하면 이유를 Error 에 담아 돌려준다.</summary>
    public static async Task<ServerStatus> PingAsync(string host, int port, int timeoutMs = 4000, CancellationToken outer = default)
    {
        if (string.IsNullOrWhiteSpace(host))
            return Fail("주소 없음");

        using var timeout = new CancellationTokenSource(timeoutMs);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(timeout.Token, outer);
        var ct = linked.Token;

        try
        {
            using var client = new TcpClient { NoDelay = true };
            await client.ConnectAsync(host, port, ct).ConfigureAwait(false);
            await using var stream = client.GetStream();

            using var ms = new MemoryStream();
            WriteVarInt(ms, 0x00);                 // packet id: handshake
            WriteVarInt(ms, ProtocolVersion);      // protocol version
            WriteString(ms, host);                 // server address
            ms.WriteByte((byte)(port >> 8));       // port (big-endian)
            ms.WriteByte((byte)(port & 0xFF));
            WriteVarInt(ms, StatusState);          // next state: status

            await WritePacketAsync(stream, ms.ToArray(), ct).ConfigureAwait(false);

            // status request
            await WritePacketAsync(stream, new byte[] { 0x00 }, ct).ConfigureAwait(false);

            var length = await ReadVarIntAsync(stream, ct).ConfigureAwait(false);
            if (length <= 0 || length > 4 * 1024 * 1024)
                return Fail("응답이 올바르지 않습니다");

            var buffer = new byte[length];
            var read = 0;
            while (read < length)
            {
                var n = await stream.ReadAsync(buffer.AsMemory(read, length - read), ct).ConfigureAwait(false);
                if (n <= 0) break;
                read += n;
            }
            if (read < length)
                return Fail("응답을 끝까지 받지 못했습니다");

            using var payload = new MemoryStream(buffer);
            _ = await ReadVarIntAsync(payload, ct).ConfigureAwait(false);   // packet id (0x00)
            var json = await ReadStringAsync(payload, ct).ConfigureAwait(false);

            return Parse(json);
        }
        catch (OperationCanceledException)
        {
            return Fail("시간 초과");
        }
        catch (SocketException ex)
        {
            return Fail(Describe(ex));
        }
        catch (Exception ex)
        {
            return Fail(ex.Message);
        }
    }

    /// <summary>
    /// 공인 주소로 먼저 확인하고, 안 되면 ① 이 PC(127.0.0.1) ② 외부 확인 서비스 순서로 다시 본다.
    /// 공유기 왕복(NAT loopback)이 안 되거나 PC 방화벽이 막아도 "켜져 있는 서버"를 놓치지 않는다.
    /// </summary>
    public static async Task<ServerStatus> PingWithFallbackAsync(string host, int port, CancellationToken outer = default)
    {
        var direct = await PingAsync(host, port, 4000, outer).ConfigureAwait(false);
        if (direct.Online || outer.IsCancellationRequested) return direct;

        if (!IsLocalAddress(host))
        {
            var local = await PingAsync("127.0.0.1", port, 1200, outer).ConfigureAwait(false);
            if (local.Online) return local with { Source = "local" };
        }

        var web = await PingViaWebAsync(host, port, outer).ConfigureAwait(false);
        if (web is { Online: true }) return web with { Source = "web" };

        return direct;
    }

    private static bool IsLocalAddress(string host)
    {
        var h = host.Trim();
        if (string.Equals(h, "localhost", StringComparison.OrdinalIgnoreCase)) return true;
        if (!IPAddress.TryParse(h, out var ip)) return false;
        if (IPAddress.IsLoopback(ip)) return true;
        var bytes = ip.GetAddressBytes();
        if (ip.AddressFamily == AddressFamily.InterNetwork)
            return bytes[0] == 10
                   || (bytes[0] == 192 && bytes[1] == 168)
                   || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31);
        return ip.IsIPv6LinkLocal;
    }

    private static string Describe(SocketException ex) => ex.SocketErrorCode switch
    {
        SocketError.ConnectionRefused => "연결 거부",
        SocketError.HostNotFound => "주소를 찾지 못함",
        SocketError.TimedOut => "시간 초과",
        SocketError.NetworkUnreachable or SocketError.HostUnreachable => "네트워크 연결 없음",
        SocketError.AccessDenied => "방화벽이 막음",
        _ => "연결 실패 (" + ex.SocketErrorCode + ")"
    };

    private static ServerStatus Fail(string? reason) => new(false, 0, 0, "", "", reason ?? "확인 불가");

    private static ServerStatus Parse(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            var online = 0;
            var max = 0;
            if (root.TryGetProperty("players", out var players))
            {
                if (players.TryGetProperty("online", out var o) && o.TryGetInt32(out var ov)) online = ov;
                if (players.TryGetProperty("max", out var m) && m.TryGetInt32(out var mv)) max = mv;
            }

            var motd = "";
            if (root.TryGetProperty("description", out var desc))
                motd = ReadChat(desc);

            var version = "";
            if (root.TryGetProperty("version", out var v) && v.TryGetProperty("name", out var vn))
                version = vn.GetString() ?? "";

            return new ServerStatus(true, online, max, motd, version, null);
        }
        catch (Exception ex)
        {
            return Fail("응답을 읽지 못했습니다: " + ex.Message);
        }
    }

    // ─────────────────────────────────────── 외부 확인(https) — 공유기 왕복·방화벽 문제 우회

    private static readonly HttpClient Web = CreateWebClient();

    private static HttpClient CreateWebClient()
    {
        var client = new HttpClient { Timeout = TimeSpan.FromSeconds(6) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd(PatcherConfig.UserAgent);
        return client;
    }

    /// <summary>api.mcsrvstat.us 에 물어본다. 이 서비스는 바깥에서 서버로 접속해 보므로
    /// 이 PC의 네트워크 사정(공유기 왕복·방화벽)과 무관하게 켜져 있는지 알 수 있다.</summary>
    private static async Task<ServerStatus?> PingViaWebAsync(string host, int port, CancellationToken outer)
    {
        try
        {
            var url = $"https://api.mcsrvstat.us/3/{Uri.EscapeDataString(host)}:{port}";
            using var response = await Web.GetAsync(url, outer).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode) return null;

            var json = await response.Content.ReadAsStringAsync(outer).ConfigureAwait(false);
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            if (!root.TryGetProperty("online", out var on) || on.ValueKind != JsonValueKind.True)
                return Fail("외부에서도 응답 없음");

            var online = 0;
            var max = 0;
            if (root.TryGetProperty("players", out var players))
            {
                if (players.TryGetProperty("online", out var o) && o.TryGetInt32(out var ov)) online = ov;
                if (players.TryGetProperty("max", out var m) && m.TryGetInt32(out var mv)) max = mv;
            }

            var motd = "";
            if (root.TryGetProperty("motd", out var m2) && m2.TryGetProperty("clean", out var clean) &&
                clean.ValueKind == JsonValueKind.Array)
            {
                var parts = new List<string>();
                foreach (var line in clean.EnumerateArray())
                    if (line.ValueKind == JsonValueKind.String) parts.Add(line.GetString() ?? "");
                motd = string.Join(" ", parts).Trim();
            }

            var version = root.TryGetProperty("version", out var ver) && ver.ValueKind == JsonValueKind.String
                ? ver.GetString() ?? ""
                : "";

            return new ServerStatus(true, online, max, motd, version, null) { Source = "web" };
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static string ReadChat(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.String:
                return element.GetString() ?? "";
            case JsonValueKind.Object:
                var sb = new StringBuilder();
                if (element.TryGetProperty("text", out var text) && text.ValueKind == JsonValueKind.String)
                    sb.Append(text.GetString());
                if (element.TryGetProperty("extra", out var extra) && extra.ValueKind == JsonValueKind.Array)
                    foreach (var item in extra.EnumerateArray())
                        sb.Append(ReadChat(item));
                return sb.ToString();
            case JsonValueKind.Array:
                var arr = new StringBuilder();
                foreach (var item in element.EnumerateArray())
                    arr.Append(ReadChat(item));
                return arr.ToString();
            default:
                return "";
        }
    }

    // ─────────────────────────────────────── 패킷 쓰기/읽기

    private static async Task WritePacketAsync(NetworkStream stream, byte[] payload, CancellationToken ct)
    {
        using var ms = new MemoryStream();
        WriteVarInt(ms, payload.Length);
        ms.Write(payload, 0, payload.Length);
        var data = ms.ToArray();
        await stream.WriteAsync(data, ct).ConfigureAwait(false);
        await stream.FlushAsync(ct).ConfigureAwait(false);
    }

    private static void WriteVarInt(Stream stream, int value)
    {
        var v = unchecked((uint)value);
        do
        {
            var temp = (byte)(v & 0x7F);
            v >>= 7;
            if (v != 0) temp |= 0x80;
            stream.WriteByte(temp);
        } while (v != 0);
    }

    private static void WriteString(Stream stream, string text)
    {
        var bytes = Encoding.UTF8.GetBytes(text);
        WriteVarInt(stream, bytes.Length);
        stream.Write(bytes, 0, bytes.Length);
    }

    private static async Task<int> ReadVarIntAsync(Stream stream, CancellationToken ct)
    {
        var value = 0;
        var position = 0;
        var buffer = new byte[1];
        while (true)
        {
            var read = await stream.ReadAsync(buffer.AsMemory(0, 1), ct).ConfigureAwait(false);
            if (read <= 0) throw new IOException("연결이 끊겼습니다");
            var b = buffer[0];
            value |= (b & 0x7F) << position;
            if ((b & 0x80) == 0) break;
            position += 7;
            if (position >= 32) throw new IOException("VarInt 가 너무 깁니다");
        }
        return value;
    }

    private static async Task<string> ReadStringAsync(Stream stream, CancellationToken ct)
    {
        var length = await ReadVarIntAsync(stream, ct).ConfigureAwait(false);
        if (length <= 0) return "";
        if (length > 1024 * 1024) throw new IOException("문자열이 너무 깁니다");
        var buffer = new byte[length];
        var read = 0;
        while (read < length)
        {
            var n = await stream.ReadAsync(buffer.AsMemory(read, length - read), ct).ConfigureAwait(false);
            if (n <= 0) break;
            read += n;
        }
        return Encoding.UTF8.GetString(buffer, 0, read);
    }
}
