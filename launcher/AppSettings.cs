using System.Text.Json;

namespace PackPatcher;

/// <summary>%APPDATA%\PackPatcher\settings.json — 마지막으로 고른 인스턴스 폴더를 기억한다.</summary>
public sealed class AppSettings
{
    public string? InstancePath { get; set; }

    private static string FolderPath =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "PackPatcher");

    private static string FilePath => Path.Combine(FolderPath, "settings.json");

    public static AppSettings Load()
    {
        try
        {
            if (File.Exists(FilePath))
            {
                var json = File.ReadAllText(FilePath);
                var settings = JsonSerializer.Deserialize<AppSettings>(json);
                if (settings != null) return settings;
            }
        }
        catch (Exception)
        {
            // 설정이 깨져 있으면 기본값으로 시작한다.
        }
        return new AppSettings();
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(FolderPath);
            File.WriteAllText(FilePath, JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true }));
        }
        catch (Exception)
        {
            // 설정 저장 실패는 패치를 막지 않는다.
        }
    }
}
