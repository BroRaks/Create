namespace PackPatcher;

/// <summary>
/// 이 파일 하나만 고치면 됩니다.
/// 아래 "여기 두 줄"에 본인 GitHub 아이디와 저장소 이름을 넣고, 위쪽 서버 이름을 바꿔 주세요.
/// </summary>
public static class PatcherConfig
{
    // ▼▼▼ 여기 두 줄만 고치세요 ▼▼▼
    public const string GithubOwner = "BroRaks";   // GitHub 아이디
    public const string GithubRepo  = "Create";     // 저장소 이름
    // ▲▲▲ 여기 두 줄만 고치세요 ▲▲▲

    /// <summary>창 제목과 안내 문구에 쓰이는 서버 이름. 비워 두면 "모드팩"으로 표시됩니다.</summary>
    public const string ServerDisplayName = "Raks Create Server";

    /// <summary>공개 저장소면 비워 두세요. 비공개 저장소에서만 발급한 토큰을 넣습니다.</summary>
    public const string GithubToken = "";

    /// <summary>런처 자체 버전 (팩 버전과 별개). 왼쪽 아래에 "팩 vX · 런처 vY"로 구분해 표시하고,
    /// manifest 의 launcherVersion 이 이 값보다 높을 때만 런처가 스스로를 갱신한다.
    /// 런처 코드를 고쳤으면 반드시 이 값을 올려야 기존 사용자에게 새 exe 가 내려간다.</summary>
    public const string AppVersion = "2.1.0";


    /// <summary>패치노트로 읽을 저장소 루트 파일 이름. GitHub 웹에서 이 파일만 고치면
    /// 릴리즈를 새로 만들지 않아도 다음 실행부터 그대로 반영된다.</summary>
    public const string PatchNotesFileName = "PATCH_NOTES.txt";

    // ── 게임 실행 ─────────────────────────────────────────────
    /// <summary>게임을 실행할 때 자동으로 접속할 서버 주소. 비워 두면 자동 접속하지 않습니다.</summary>
    public const string ServerAddress = "raks.kro.kr";

    /// <summary>자동 접속 포트.</summary>
    public const int ServerPort = 25565;

    /// <summary>메모리 설정이 없을 때 쓰는 기본값(MB).</summary>
    public const int DefaultMemoryMb = 8192;

    // ── 아래는 그대로 두셔도 됩니다 ─────────────────────────────

    public const string ManifestAssetName = "manifest.json";
    public const string PackZipAssetName = "pack.zip";
    // 3단 레이어 자산 이름 (pack-builder 가 만들고 manifest.layers[].name 에도 적힌다)
    public const string ModsPackAssetName = "mods-pack.zip";
    public const string CustomModsPackAssetName = "custom-mods-pack.zip";
    public const string PatchPackAssetName = "patch-pack.zip";
    public const string CurrentExeName = "PackPatcher.exe";

    /// <summary>설치 기록 파일 이름 (인스턴스 폴더 안).</summary>
    public const string MetaFileName = ".packmeta.json";

    /// <summary>덮어쓰기/삭제 전에 원본을 복사해 두는 폴더 이름.</summary>
    public const string BackupFolderName = "_patcher_backup";

    /// <summary>백업을 몇 개 버전까지 남길지.</summary>
    public const int KeepBackupVersions = 2;

    public const string UserAgent = "PackPatcher/2.1.0";

    public static string RepoUrl => $"https://github.com/{GithubOwner}/{GithubRepo}";
    public static string LatestExeUrl => $"{RepoUrl}/releases/latest/download/{CurrentExeName}";

    /// <summary>저장소 기본 브랜치의 PATCH_NOTES.txt (캐시를 피하려고 호출할 때 ?v= 를 붙인다).</summary>
    public static string PatchNotesUrl =>
        $"https://raw.githubusercontent.com/{GithubOwner}/{GithubRepo}/main/{PatchNotesFileName}";
    public static bool IsConfigured =>
        !GithubOwner.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase) &&
        !GithubRepo.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase) &&
        GithubOwner.Trim().Length > 0 &&
        GithubRepo.Trim().Length > 0;

    public static string DisplayServerName => string.IsNullOrWhiteSpace(ServerDisplayName) ? "모드팩" : ServerDisplayName;
}
