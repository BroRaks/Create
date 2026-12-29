using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;

namespace PackPatcher;

public sealed class ReleaseInfo
{
    public string TagName { get; init; } = "";
    public string Name { get; init; } = "";
    public string Body { get; init; } = "";
    public string PublishedAt { get; init; } = "";
    public string ManifestUrl { get; init; } = "";
    public long ManifestSize { get; init; }
    public string PackUrl { get; init; } = "";
    public long PackSize { get; init; }
    public string LauncherUrl { get; init; } = "";
    public long LauncherSize { get; init; }
    public List<string> AssetNames { get; init; } = new();

    /// <summary>릴리즈 자산 이름 → { url, size } (대소문자 무시). 레이어 zip 은 manifest.layers[].name 으로 찾는다.</summary>
    public Dictionary<string, ReleaseAsset> Assets { get; init; } = new(StringComparer.OrdinalIgnoreCase);

    public ReleaseAsset? FindAsset(string name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        return Assets.TryGetValue(name.Trim(), out var asset) ? asset : null;
    }
}

/// <summary>릴리즈에 올라온 자산 하나.</summary>
public sealed class ReleaseAsset
{
    public string Name { get; init; } = "";
    public string Url { get; init; } = "";
    public long Size { get; init; }
}

/// <summary>GitHub Releases 최신 릴리즈를 조회하고 asset 을 내려받는다.</summary>
public static class GithubClient
{
    private static readonly HttpClient Client = CreateClient();

    private static HttpClient CreateClient()
    {
        var handler = new SocketsHttpHandler
        {
            AutomaticDecompression = DecompressionMethods.All,
            ConnectTimeout = TimeSpan.FromSeconds(20),
            PooledConnectionLifetime = TimeSpan.FromMinutes(10)
        };
        var client = new HttpClient(handler)
        {
            Timeout = TimeSpan.FromMinutes(30)
        };
        client.DefaultRequestHeaders.UserAgent.ParseAdd(PatcherConfig.UserAgent);
        client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        client.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
        if (!string.IsNullOrWhiteSpace(PatcherConfig.GithubToken))
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", PatcherConfig.GithubToken.Trim());
        return client;
    }

    public static async Task<ReleaseInfo> GetLatestReleaseAsync(CancellationToken ct)
    {
        if (!PatcherConfig.IsConfigured)
            throw new InvalidOperationException(
                "PatcherConfig.cs 의 GithubOwner / GithubRepo 를 먼저 채워 주세요.");

        var url = $"https://api.github.com/repos/{PatcherConfig.GithubOwner}/{PatcherConfig.GithubRepo}/releases/latest";

        HttpResponseMessage response;
        try
        {
            response = await Client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new InvalidOperationException("GitHub 응답이 너무 늦어요. 인터넷 연결을 확인해 주세요.");
        }
        catch (HttpRequestException ex)
        {
            throw new InvalidOperationException("GitHub 에 접속하지 못했어요. 인터넷 연결을 확인해 주세요.\n(" + ex.Message + ")", ex);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.NotFound)
                throw new InvalidOperationException(
                    $"저장소를 찾을 수 없어요: {PatcherConfig.GithubOwner}/{PatcherConfig.GithubRepo}\n" +
                    "PatcherConfig.cs 의 두 줄과, 저장소가 Public 인지 확인해 주세요.");

            if (response.StatusCode == HttpStatusCode.Unauthorized || response.StatusCode == HttpStatusCode.Forbidden)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
                throw new InvalidOperationException(
                    "GitHub 가 요청을 거절했어요(권한/호출 제한).\n" +
                    (PatcherConfig.GithubToken.Length == 0 ? "비공개 저장소라면 PatcherConfig.cs 의 GithubToken 을 채워 주세요.\n" : "") +
                    Shorten(errorBody));
            }

            if (!response.IsSuccessStatusCode)
                throw new InvalidOperationException($"GitHub 응답 오류: {(int)response.StatusCode} {response.ReasonPhrase}");

            await using var stream = await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
            var root = doc.RootElement;

            var tag = root.TryGetProperty("tag_name", out var tagEl) ? tagEl.GetString() ?? "" : "";
            var name = root.TryGetProperty("name", out var nameEl) ? nameEl.GetString() ?? "" : "";
            var body = root.TryGetProperty("body", out var bodyEl) ? bodyEl.GetString() ?? "" : "";
            var published = root.TryGetProperty("published_at", out var pubEl) ? pubEl.GetString() ?? "" : "";

            var info = new ReleaseInfo
            {
                TagName = tag,
                Name = name,
                Body = body,
                PublishedAt = published
            };

            string manifestUrl = "";
            string packUrl = "";
            long manifestSize = 0;
            long packSize = 0;
            string launcherUrl = "";
            long launcherSize = 0;
            var names = new List<string>();
            var assetsByName = new Dictionary<string, ReleaseAsset>(StringComparer.OrdinalIgnoreCase);

            if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
            {
                foreach (var asset in assets.EnumerateArray())
                {
                    var assetName = asset.TryGetProperty("name", out var an) ? an.GetString() ?? "" : "";
                    var downloadUrl = asset.TryGetProperty("browser_download_url", out var du) ? du.GetString() ?? "" : "";
                    var size = asset.TryGetProperty("size", out var sz) && sz.TryGetInt64(out var s) ? s : 0;
                    if (assetName.Length == 0) continue;

                    names.Add(assetName);
                    assetsByName[assetName] = new ReleaseAsset { Name = assetName, Url = downloadUrl, Size = size };

                    if (string.Equals(assetName, PatcherConfig.ManifestAssetName, StringComparison.OrdinalIgnoreCase))
                    {
                        manifestUrl = downloadUrl;
                        manifestSize = size;
                    }
                    else if (string.Equals(assetName, PatcherConfig.PackZipAssetName, StringComparison.OrdinalIgnoreCase))
                    {
                        packUrl = downloadUrl;
                        packSize = size;
                    }
                    else if (string.Equals(assetName, PatcherConfig.CurrentExeName, StringComparison.OrdinalIgnoreCase))
                    {
                        // 런처 자가 업데이트용 exe
                        launcherUrl = downloadUrl;
                        launcherSize = size;
                    }
                }
            }

            if (manifestUrl.Length == 0)
                throw new InvalidOperationException(
                    $"최신 릴리즈({tag})에 {PatcherConfig.ManifestAssetName} 파일이 없어요.\n" +
                    (names.Count == 0 ? "릴리즈에 올라온 파일이 하나도 없어요." : "올라온 파일: " + string.Join(", ", names)) +
                    "\nGitHub Actions(release.yml)가 정상적으로 돌았는지 확인해 주세요.");

            // pack.zip 은 예전 런처·서버 콘솔 호환용 폴백 자산이라, 없어도 3단 레이어(patch-pack.zip 등)로
            // 패치할 수 있다. 실제로 어떤 자산이 필요한지는 PatchRunner 가 manifest.layers 를 보고 정한다.

            return new ReleaseInfo
            {
                TagName = tag,
                Name = name,
                Body = body,
                PublishedAt = published,
                ManifestUrl = manifestUrl,
                ManifestSize = manifestSize,
                PackUrl = packUrl,
                PackSize = packSize,
                LauncherUrl = launcherUrl,
                LauncherSize = launcherSize,
                AssetNames = names,
                Assets = assetsByName
            };
        }
    }

    /// <summary>manifest.json 을 내려받아 파싱한다.</summary>
    public static async Task<PackManifest> DownloadManifestAsync(ReleaseInfo release, CancellationToken ct)
    {
        var text = await GetStringAsync(release.ManifestUrl, ct).ConfigureAwait(false);
        PackManifest? manifest;
        try
        {
            manifest = JsonSerializer.Deserialize<PackManifest>(text);
        }
        catch (JsonException ex)
        {
            throw new InvalidDataException("manifest.json 을 읽지 못했어요(형식 오류).\n" + ex.Message, ex);
        }

        if (manifest == null)
            throw new InvalidDataException("manifest.json 이 비어 있어요.");
        if (string.IsNullOrWhiteSpace(manifest.Version))
            throw new InvalidDataException("manifest.json 에 version 이 없어요.");

        // 실제로 읽히는지 미리 검사 (중복 경로/빈 경로, layers 가 있으면 레이어 색인도)
        manifest.BuildFileMap();
        manifest.BuildLayerIndex();
        return manifest;
    }

    /// <summary>
    /// 저장소 루트의 PATCH_NOTES.txt 를 읽는다. 없거나 비어 있으면 null 을 돌려주고,
    /// 호출한 쪽이 릴리즈 본문으로 대신한다. (GitHub 웹에서 파일만 고치면 바로 반영되는 경로)
    /// </summary>
    public static async Task<string?> GetCustomPatchNotesAsync(CancellationToken ct)
    {
        if (!PatcherConfig.IsConfigured) return null;

        var url = $"{PatcherConfig.PatchNotesUrl}?v={DateTime.UtcNow.Ticks}";
        try
        {
            using var response = await Client
                .GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct)
                .ConfigureAwait(false);

            if (!response.IsSuccessStatusCode) return null;

            var text = await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            if (string.IsNullOrWhiteSpace(text)) return null;

            return text.TrimStart('\uFEFF').Replace("\r\n", "\n").TrimEnd();
        }
        catch (Exception)
        {
            // 인터넷이 잠깐 끊겨도 릴리즈 본문으로 계속 진행한다.
            return null;
        }
    }

    public static async Task<string> GetStringAsync(string url, CancellationToken ct)
    {
        HttpUtil.RequireHttps(url);
        using var response = await Client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"파일을 받지 못했어요: {(int)response.StatusCode} {response.ReasonPhrase}\n{url}");
        return await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
    }

    /// <summary>https URL 을 파일로 내려받는다. 진행률은 받은 바이트 수로 알려 준다.</summary>
    public static async Task<long> DownloadToFileAsync(string url, string destPath, IProgress<long>? byteProgress, CancellationToken ct)
    {
        HttpUtil.RequireHttps(url);

        using var response = await Client.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"다운로드 실패: {(int)response.StatusCode} {response.ReasonPhrase}");

        var total = response.Content.Headers.ContentLength ?? 0;

        var dir = Path.GetDirectoryName(destPath);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

        await using (var src = await response.Content.ReadAsStreamAsync(ct).ConfigureAwait(false))
        await using (var dst = new FileStream(destPath, FileMode.Create, FileAccess.Write, FileShare.None, 1 << 16, FileOptions.Asynchronous))
        {
            var buffer = new byte[1 << 16];
            long received = 0;
            int read;
            while ((read = await src.ReadAsync(buffer, ct).ConfigureAwait(false)) > 0)
            {
                await dst.WriteAsync(buffer.AsMemory(0, read), ct).ConfigureAwait(false);
                received += read;
                byteProgress?.Report(received);
            }
        }

        return total > 0 ? total : new FileInfo(destPath).Length;
    }

    private static string Shorten(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var flat = text.Replace("\r", " ").Replace("\n", " ").Trim();
        return flat.Length <= 300 ? flat : flat.Substring(0, 300) + "…";
    }
}

public static class HttpUtil
{
    /// <summary>다운로드는 https 만 허용한다.</summary>
    public static void RequireHttps(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("https 주소가 아니라서 내려받지 않았어요: " + url);
    }
}
