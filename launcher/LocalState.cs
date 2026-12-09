using System.Text.Json;
using System.Text.Json.Serialization;

namespace PackPatcher;

/// <summary>
/// 인스턴스 폴더 안의 .packmeta.json — "마지막으로 설치한 버전"과 "파일별 sha256".
/// 이 파일이 있어야 다음 패치 때 지워야 할 파일을 알 수 있다.
/// </summary>
public sealed class LocalState
{
    [JsonPropertyName("version")]
    public string Version { get; set; } = "";

    [JsonPropertyName("installedAt")]
    public string? InstalledAt { get; set; }

    [JsonPropertyName("files")]
    public Dictionary<string, string> Files { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    [JsonIgnore]
    public bool IsEmpty => Files.Count == 0 && string.IsNullOrEmpty(Version);

    public static string GetPath(string instanceDir) =>
        Path.Combine(instanceDir, PatcherConfig.MetaFileName);

    public static LocalState? TryLoad(string instanceDir)
    {
        try
        {
            var path = GetPath(instanceDir);
            if (!File.Exists(path)) return null;

            var json = File.ReadAllText(path);
            var state = JsonSerializer.Deserialize<LocalState>(json, JsonOptions);
            if (state == null) return null;

            var normalized = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var kv in state.Files)
            {
                var rel = PathUtil.NormalizeRelative(kv.Key);
                if (rel.Length == 0) continue;
                normalized[rel] = kv.Value;
            }
            state.Files = normalized;
            return state;
        }
        catch (Exception)
        {
            // 깨진 파일이면 "설치 기록 없음" 으로 보고 진행한다 (이 경우 삭제는 하지 않는다).
            return null;
        }
    }

    public void Save(string instanceDir)
    {
        var path = GetPath(instanceDir);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, JsonOptions));
        if (File.Exists(path))
        {
            try { File.SetAttributes(path, FileAttributes.Normal); } catch { /* 무시 */ }
        }
        File.Move(tmp, path, true);
    }

    public static LocalState FromManifest(PackManifest manifest)
    {
        var state = new LocalState
        {
            Version = manifest.Version,
            InstalledAt = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"),
            Files = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        };
        foreach (var entry in manifest.Files)
        {
            var rel = PathUtil.NormalizeRelative(entry.Path);
            if (rel.Length == 0) continue;
            state.Files[rel] = entry.Sha256;
        }
        return state;
    }

    /// <summary>
    /// 이번 패치가 실제로 관리하는 파일만 기록한다.
    /// preserve 로 건너뛴 유저 파일과, 지운 파일은 기록에 남기지 않는다.
    /// </summary>
    public static LocalState FromPlan(PackManifest manifest, PatchPlan plan)
    {
        var state = new LocalState
        {
            Version = manifest.Version,
            InstalledAt = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"),
            Files = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        };

        foreach (var item in plan.Items)
        {
            if (item.Preserved) continue;
            if (item.Action == PlanAction.Delete) continue;
            if (string.IsNullOrWhiteSpace(item.Sha256)) continue;

            var rel = PathUtil.NormalizeRelative(item.Path);
            if (rel.Length == 0) continue;
            state.Files[rel] = item.Sha256;
        }

        return state;
    }

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping
    };
}
