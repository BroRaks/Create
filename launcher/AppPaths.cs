namespace PackPatcher;

/// <summary>
/// 앱이 쓰는 폴더를 한 곳에 모아 둔다. 폴더 이름을 바꾸려면 <see cref="FolderName"/> 만 고치면 된다.
/// </summary>
public static class AppPaths
{
    /// <summary>%LOCALAPPDATA%·%APPDATA% 아래에 만드는 폴더 이름.</summary>
    public const string FolderName = "RaksCreate";

    /// <summary>
    /// %LOCALAPPDATA%\RaksCreate — 이 PC 안에만 두는 것들.
    /// 설정(settings.json), 계정(msauth.json), 로그인 창(webview2), 자동으로 받은 자바(runtime).
    /// </summary>
    public static string LocalFolder =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), FolderName);

    /// <summary>
    /// %APPDATA%\RaksCreate — 게임 폴더(minecraft)를 두는 곳.
    /// </summary>
    public static string RoamingFolder =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), FolderName);

    /// <summary>
    /// %APPDATA%\RaksCreate\minecraft — 게임 작업 폴더.
    /// versions·libraries·assets·mods·config·kubejs·saves 가 모두 이 안에 생긴다.
    /// </summary>
    public static string GameFolder => Path.Combine(RoamingFolder, "minecraft");

    /// <summary>게임 폴더를 만들고 그 경로를 돌려준다.</summary>
    public static string EnsureGameFolder()
    {
        var folder = GameFolder;
        Directory.CreateDirectory(folder);
        return folder;
    }
}
