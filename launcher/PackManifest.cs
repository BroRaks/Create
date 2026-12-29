using System.Text.Json.Serialization;

namespace PackPatcher;

/// <summary>release.yml 이 만드는 manifest.json 의 모델.</summary>
public sealed class PackManifest
{
    [JsonPropertyName("version")]
    public string Version { get; set; } = "";

    /// <summary>이 팩을 설치할 때 쓰는 런처 버전 (pack-builder 가 PatcherConfig.cs 의 AppVersion 을 그대로 적는다).
    /// 런처는 이 값이 자기 버전보다 높을 때만 자가 업데이트한다 — 모드팩만 새로 올라온 경우
    /// (태그만 올라가고 런처 코드는 그대로인 경우)에는 런처를 다시 받지 않는다.</summary>
    [JsonPropertyName("launcherVersion")]
    public string? LauncherVersion { get; set; }

    [JsonPropertyName("displayName")]
    public string? DisplayName { get; set; }

    [JsonPropertyName("generatedAt")]
    public string? GeneratedAt { get; set; }

    /// <summary>이 팩이 쓰는 마인크래프트 버전 (예: "1.21.1").</summary>
    [JsonPropertyName("minecraft")]
    public string? Minecraft { get; set; }

    /// <summary>이 팩이 쓰는 모드 로더 (예: neoforge 21.1.80).</summary>
    [JsonPropertyName("loader")]
    public PackLoader? Loader { get; set; }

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

    /// <summary>3단 레이어 (mods / custom-mods / patch).
    /// pack-builder 2.x 가 만든 manifest 에만 있고, 없으면(구버전 manifest)는
    /// 예전처럼 pack.zip 을 통째로 내려받는다.</summary>
    [JsonPropertyName("layers")]
    public List<PackLayer> Layers { get; set; } = new();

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

    /// <summary>
    /// 레이어 색인을 만들어 돌려준다. layers 가 없으면 빈 색인(HasLayers = false).
    /// 레이어 안의 파일은 manifest.files 에 반드시 있어야 하고, 한 파일은 한 레이어에만 속한다.
    /// </summary>
    public PackLayerIndex BuildLayerIndex()
    {
        var index = new PackLayerIndex();
        if (Layers == null || Layers.Count == 0) return index;

        var fileMap = BuildFileMap();
        foreach (var layer in Layers)
        {
            var id = (layer.Id ?? "").Trim();
            if (id.Length == 0)
                throw new InvalidDataException("manifest.json layers 에 id 가 비어 있습니다.");
            if (!index.ById.TryAdd(id, layer))
                throw new InvalidDataException($"manifest.json layers 에 같은 id 가 두 번 나옵니다: {id}");
            if (string.IsNullOrWhiteSpace(layer.Name))
                throw new InvalidDataException($"manifest.json layers({id}) 에 name 이 없습니다.");

            layer.Files ??= new List<string>();
            foreach (var raw in layer.Files)
            {
                var rel = PathUtil.NormalizeRelative(raw);
                if (rel.Length == 0) continue;
                if (!fileMap.ContainsKey(rel))
                    throw new InvalidDataException($"manifest.json layers({id}) 에 files 에 없는 경로가 있습니다: {rel}");
                if (!index.ByPath.TryAdd(rel, layer))
                    throw new InvalidDataException($"manifest.json 에 같은 경로가 두 레이어에 나옵니다: {rel}");
            }
        }
        return index;
    }
}

/// <summary>레이어 색인 — 파일 경로로 레이어를 찾고(ByPath), id 로 레이어를 찾는다(ById).</summary>
public sealed class PackLayerIndex
{
    public Dictionary<string, PackLayer> ByPath { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, PackLayer> ById { get; } = new(StringComparer.OrdinalIgnoreCase);
    public bool HasLayers => ById.Count > 0;
}

/// <summary>manifest.json 의 layers[] 한 항목 — 예: {"id":"patch","name":"patch-pack.zip","size":…,"sha256":"…","files":[…]}</summary>
public sealed class PackLayer
{
    [JsonPropertyName("id")]
    public string Id { get; set; } = "";

    [JsonPropertyName("name")]
    public string Name { get; set; } = "";

    [JsonPropertyName("size")]
    public long Size { get; set; }

    [JsonPropertyName("sha256")]
    public string Sha256 { get; set; } = "";

    [JsonPropertyName("fileCount")]
    public int FileCount { get; set; }

    [JsonPropertyName("files")]
    public List<string> Files { get; set; } = new();
}

/// <summary>manifest.json 의 loader — {"type": "neoforge", "version": "21.1.80"}.</summary>
public sealed class PackLoader
{
    [JsonPropertyName("type")]
    public string Type { get; set; } = "";

    [JsonPropertyName("version")]
    public string Version { get; set; } = "";

    /// <summary>"neoforge" / "forge" / "fabric" / "vanilla" 처럼 소문자로 정리한 종류.</summary>
    [JsonIgnore]
    public string NormalizedType
    {
        get
        {
            var value = (Type ?? "").Trim().ToLowerInvariant();
            if (value.Length == 0 || value == "none") return "vanilla";
            if (value.Contains("neoforge") || value == "neo") return "neoforge";
            if (value.Contains("fabric")) return "fabric";
            if (value.Contains("quilt")) return "quilt";
            if (value.Contains("forge")) return "forge";
            return value;
        }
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
