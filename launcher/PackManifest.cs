using System.Text.Json.Serialization;

namespace PackPatcher;

/// <summary>release.yml 이 만드는 manifest.json 의 모델.</summary>
public sealed class PackManifest
{
    [JsonPropertyName("version")]
    public string Version { get; set; } = "";

    [JsonPropertyName("displayName")]
    public string? DisplayName { get; set; }

    [JsonPropertyName("generatedAt")]
    public string? GeneratedAt { get; set; }

    [JsonPropertyName("files")]
    public List<PackFileEntry> Files { get; set; } = new();

    /// <summary>유저 설정이라 절대 덮어쓰지도 지우지도 않는 패턴 (예: "saves/**").</summary>
    [JsonPropertyName("preserve")]
    public List<string> Preserve { get; set; } = new();

    /// <summary>이 폴더들 안에서만 "이전 버전에서 사라진 파일"을 삭제한다.</summary>
    [JsonPropertyName("deleteRoots")]
    public List<string> DeleteRoots { get; set; } = new();

    /// <summary>pack.zip 자체의 크기/해시 (있으면 다운로드 직후 검증).</summary>
    [JsonPropertyName("archive")]
    public PackArchive? Archive { get; set; }

    [JsonIgnore]
    public int Count => Files.Count;

    [JsonIgnore]
    public long TotalBytes
    {
        get
        {
            long total = 0;
            foreach (var f in Files) total += f.Size;
            return total;
        }
    }

    /// <summary>경로→엔트리 사전. 경로는 '/' 구분자로 정규화되며, 중복 경로는 오류.</summary>
    public Dictionary<string, PackFileEntry> BuildFileMap()
    {
        var map = new Dictionary<string, PackFileEntry>(StringComparer.OrdinalIgnoreCase);
        foreach (var entry in Files)
        {
            var rel = PathUtil.NormalizeRelative(entry.Path);
            if (rel.Length == 0)
                throw new InvalidDataException("manifest.json 에 빈 파일 경로가 있습니다.");
            if (!map.TryAdd(rel, entry))
                throw new InvalidDataException($"manifest.json 에 같은 경로가 두 번 나옵니다: {rel}");
        }
        return map;
    }
}

public sealed class PackFileEntry
{
    [JsonPropertyName("path")]
    public string Path { get; set; } = "";

    [JsonPropertyName("sha256")]
    public string Sha256 { get; set; } = "";

    [JsonPropertyName("size")]
    public long Size { get; set; }
}

public sealed class PackArchive
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = "pack.zip";

    [JsonPropertyName("size")]
    public long Size { get; set; }

    [JsonPropertyName("sha256")]
    public string Sha256 { get; set; } = "";
}
