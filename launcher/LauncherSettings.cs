using System.Text.Json;
using System.Text.Json.Nodes;

namespace PackPatcher;

/// <summary>
/// %LOCALAPPDATA%\RaksCreateServer\settings.json — 게임 실행에 쓰는 설정.
/// (인스턴스 위치를 기억하는 %APPDATA%\PackPatcher\settings.json 과는 별개 파일입니다.)
/// </summary>
public sealed class LauncherSettings
{
    /// <summary>게임에 줄 메모리(MB). 0 이하면 기본값(4096).</summary>
    public int RamMb { get; set; } = PatcherConfig.DefaultMemoryMb;

    /// <summary>설정 창에서 메모리를 직접 정했는가. false 면 CurseForge 인스턴스의 allocatedMemory 를 쓴다.</summary>
    public bool RamCustom { get; set; }

    /// <summary>게임 시작 시 서버에 자동 접속.</summary>
    public bool AutoConnect { get; set; } = true;

    /// <summary>자동 접속 주소 (비우면 PatcherConfig 값).</summary>
    public string? ServerAddress { get; set; }

    /// <summary>자동 접속 포트.</summary>
    public int ServerPort { get; set; } = PatcherConfig.ServerPort;

    /// <summary>게임이 실행되는 동안 패처 창을 숨긴다.</summary>
    public bool HideWhilePlaying { get; set; } = true;

    /// <summary>직접 고른 자바 경로 (비우면 자동 탐색).</summary>
    public string? JavaPath { get; set; }

    public static string FolderPath =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RaksCreateServer");

    public static string FilePath => Path.Combine(FolderPath, "settings.json");

    public string EffectiveServerAddress =>
        string.IsNullOrWhiteSpace(ServerAddress) ? PatcherConfig.ServerAddress : ServerAddress!.Trim();

    public int EffectiveServerPort => ServerPort > 0 && ServerPort <= 65535 ? ServerPort : PatcherConfig.ServerPort;

    public int EffectiveRamMb => RamMb >= 1024 ? Math.Min(RamMb, 65536) : PatcherConfig.DefaultMemoryMb;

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
        }
        catch (Exception)
        {
            // 설정 파일이 깨져 있으면 기본값으로 시작한다.
        }
        return s;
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
                ["javaPath"] = JavaPath ?? ""
            };
            File.WriteAllText(FilePath, node.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        }
        catch (Exception)
        {
            // 저장 실패가 게임 실행을 막지는 않는다.
        }
    }
}
