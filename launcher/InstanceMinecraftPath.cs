using CmlLib.Core;

namespace PackPatcher;

/// <summary>
/// CurseForge 는 "게임 폴더(인스턴스)"와 "공용 파일(Install)"을 나눠 쓴다.
/// CmlLib 은 BasePath 를 게임 폴더로 쓰므로 BasePath 는 인스턴스로 두고,
/// 라이브러리·버전·에셋·런타임은 Install 쪽을 가리키게 한다.
/// </summary>
public sealed class InstanceMinecraftPath : MinecraftPath
{
    public string InstallDir { get; }

    public InstanceMinecraftPath(string instanceDir, string installDir) : base(instanceDir)
    {
        InstallDir = installDir;

        // MinecraftPath 의 경로 getter 들(버전 jar/json, natives, 에셋 인덱스/오브젝트, 로그 설정)은
        // 모두 아래 속성을 기준으로 만들어지므로 이것만 바꿔 주면 된다.
        Library = Path.Combine(installDir, "libraries");
        Versions = Path.Combine(installDir, "versions");
        Assets = Path.Combine(installDir, "assets");
        Runtime = Path.Combine(installDir, "runtime");
        Resource = Path.Combine(installDir, "resources");
    }
}
