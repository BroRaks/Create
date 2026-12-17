using System.Net;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace PackPatcher;

/// <summary>
/// %LOCALAPPDATA%\RaksCreate\settings.json — 게임 실행에 쓰는 설정.
/// </summary>
public sealed class LauncherSettings
{
    /// <summary>게임에 줄 메모리(MB). 0 이하면 기본값(8192).</summary>
    public int RamMb { get; set; } = PatcherConfig.DefaultMemoryMb;

    /// <summary>설정 창에서 메모리를 직접 정했는가. (이제 게임 폴더 하나라 항상 설정 값를 쓴다.)</summary>
    public bool RamCustom { get; set; }

    /// <summary>
    /// 설정 파일 형식 버전. 1 = 자동 접속(빠른 서버 참가) 기본값을 끈 1.4.28 이후,
    /// 2 = 예전에 공인 IP로 저장된 서버 주소를 지금 서버 주소(도메인)로 바꾼 1.4.35 이후.
    /// </summary>
    public const int CurrentSettingsSchemaVersion = 2;

    /// <summary>저장된 설정의 형식 버전. 예전 파일에는 없으므로 0으로 읽힌다.</summary>
    public int SettingsSchemaVersion { get; set; }

    /// <summary>options.txt 일회성 갱신을 마친 버전. 예전 파일에는 없으므로 0으로 읽힌다.
    /// 1 = 1.4.29 최초 일회성 설치, 2 = B키 가방 충돌 해소로 전원 1회 덮어쓰기,
    /// 3 = 인벤토리·앉기 키만 보존하고 나머지 키를 팩 기본 options.txt 와 동일하게 교체
    /// (팩에 없는 키는 제거, 그래픽·사운드 등 비키 설정은 보존). 이전 버전을 못 받은 유저도
    /// 같은 방식으로 맞춘다. 4 = FTB 청크 지도 키만 T에서 E로 교체
    /// (지도 안에서 T가 텔레포트 키라 겹침). 5 = 지도 키를 T로 되돌림
    /// (지도 안 텔레포트를 jar 패치로 막음. v3를 받은 유저는 이 키 하나만 바꾸고,
    /// v3 미만 유저는 위 전체 교체 경로로 T까지 한 번에 적용된다).
    /// 어느 쪽이든 기존 파일은 백업하고,
    /// 그다음부터는 다시 보존 목록에 걸려 유저 설정이 유지된다.</summary>
    public const int CurrentOptionsResetVersion = 5;

    /// <summary>options.txt 일회성 갱신을 어디까지 마쳤는가.</summary>
    public int OptionsResetVersion { get; set; }

    /// <summary>이번 실행에서 options.txt 일회성 갱신을 해야 하는가.</summary>
    public bool NeedsOptionsReset => OptionsResetVersion < CurrentOptionsResetVersion;

    /// <summary>게임 시작 시 서버에 자동 접속. (1.4.28부터 기본 꺼짐)</summary>
    public bool AutoConnect { get; set; } = false;

    /// <summary>자동 접속 주소 (비우면 PatcherConfig 값).</summary>
    public string? ServerAddress { get; set; }

    /// <summary>자동 접속 포트.</summary>
    public int ServerPort { get; set; } = PatcherConfig.ServerPort;

    /// <summary>게임이 실행되는 동안 패처 창을 숨긴다.</summary>
    public bool HideWhilePlaying { get; set; } = true;

    /// <summary>직접 고른 자바 경로 (비우면 자동 탐색).</summary>
    public string? JavaPath { get; set; }

    /// <summary>다음 실행 시 보여줄 배경 이미지 번호 (0~2 순환).</summary>
    public int BgIndex { get; set; }

    public static string FolderPath => AppPaths.LocalFolder;

    public static string FilePath => Path.Combine(FolderPath, "settings.json");

    public string EffectiveServerAddress =>
        string.IsNullOrWhiteSpace(ServerAddress) ? PatcherConfig.ServerAddress : ServerAddress!.Trim();

    public int EffectiveServerPort => ServerPort > 0 && ServerPort <= 65535 ? ServerPort : PatcherConfig.ServerPort;

    public int EffectiveRamMb =>
        !RamCustom && RamMb == 4096
            ? PatcherConfig.DefaultMemoryMb
            : (RamMb >= 1024 ? Math.Min(RamMb, 65536) : PatcherConfig.DefaultMemoryMb);

    public static LauncherSettings Load()
    {
        var s = new LauncherSettings();
        try
        {
            if (!File.Exists(FilePath)) return s;
            var node = JsonNode.Parse(File.ReadAllText(FilePath)) as JsonObject;
            if (node == null) return s;

            if (node["ramMb"] is JsonNode ram && int.TryParse(ram.ToString(), out var ramMb) && ramMb > 0) s.RamMb = ramMb;
            if (node["ramCustom"] is JsonNode rc && bool.TryParse(rc.ToString(), out var custom)) s.RamCustom = custom;
            if (node["autoConnect"] is JsonNode ac && bool.TryParse(ac.ToString(), out var auto)) s.AutoConnect = auto;
            if (node["serverAddress"] is JsonNode addr) s.ServerAddress = addr.ToString();
            if (node["serverPort"] is JsonNode port && int.TryParse(port.ToString(), out var p)) s.ServerPort = p;
            if (node["hideWhilePlaying"] is JsonNode hide && bool.TryParse(hide.ToString(), out var h)) s.HideWhilePlaying = h;
            if (node["javaPath"] is JsonNode jp) s.JavaPath = jp.ToString();
            if (node["bgIndex"] is JsonNode bi && int.TryParse(bi.ToString(), out var bgIdx)) s.BgIndex = bgIdx;
            if (node["settingsSchemaVersion"] is JsonNode sv && int.TryParse(sv.ToString(), out var schema)) s.SettingsSchemaVersion = schema;
            if (node["optionsResetVersion"] is JsonNode ov && int.TryParse(ov.ToString(), out var optReset)) s.OptionsResetVersion = optReset;

            var migrated = false;

            // 1.4.28: 예전 기본값(true)으로 저장돼 있던 자동 접속을 한 번만 끈다.
            // 이후 설정 창에서 다시 켜면 settingsSchemaVersion 이 올라가 그대로 유지된다.
            if (s.SettingsSchemaVersion < 1)
            {
                s.AutoConnect = false;
                migrated = true;
            }

            // 1.4.35: 서버 주소를 도메인이 아니라 공인 IP로 저장해 두었던 설정을 지금 서버 주소로 바꾼다.
            // 도메인으로 저장된 값(직접 고른 주소)은 건드리지 않는다.
            if (s.SettingsSchemaVersion < CurrentSettingsSchemaVersion && IsLegacyIpAddress(s.ServerAddress))
            {
                s.ServerAddress = PatcherConfig.ServerAddress;
                migrated = true;
            }

            if (s.SettingsSchemaVersion < CurrentSettingsSchemaVersion)
            {
                s.SettingsSchemaVersion = CurrentSettingsSchemaVersion;
                migrated = true;
            }

            if (migrated) s.Save();
        }
        catch (Exception)
        {
            // 설정 파일이 깨져 있으면 기본값으로 시작한다.
        }
        return s;
    }

    /// <summary>
    /// 예전 런처는 서버 주소를 도메인이 아니라 공인 IP 그대로 저장했다(예: "1.2.3.4", "1.2.3.4:25565").
    /// 그런 값만 옛 주소로 보고 걸러 낸다. 도메인 글자나 사설·로컬 IP는 직접 고른 값으로 본다.
    /// </summary>
    private static bool IsLegacyIpAddress(string? address)
    {
        if (string.IsNullOrWhiteSpace(address)) return false;

        var value = address.Trim();
        var colon = value.LastIndexOf(':');
        if (colon > 0) value = value[..colon];          // "1.2.3.4:25565" → "1.2.3.4"

        if (!IPAddress.TryParse(value, out var ip)) return false;
        if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
        if (IPAddress.IsLoopback(ip)) return false;

        var b = ip.GetAddressBytes();
        var isPrivateOrLocal =
            b[0] == 10 ||
            (b[0] == 192 && b[1] == 168) ||
            (b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
            (b[0] == 169 && b[1] == 254);
        return !isPrivateOrLocal;
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(FolderPath);
            var node = new JsonObject
            {
                ["ramMb"] = EffectiveRamMb,
                ["ramCustom"] = RamCustom,
                ["autoConnect"] = AutoConnect,
                ["serverAddress"] = EffectiveServerAddress,
                ["serverPort"] = EffectiveServerPort,
                ["hideWhilePlaying"] = HideWhilePlaying,
                ["javaPath"] = JavaPath ?? "",
                ["bgIndex"] = BgIndex,
                ["settingsSchemaVersion"] = CurrentSettingsSchemaVersion,
                ["optionsResetVersion"] = OptionsResetVersion
            };
            File.WriteAllText(FilePath, node.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        }
        catch (Exception)
        {
            // 저장 실패가 게임 실행을 막지는 않는다.
        }
    }
}
