using System.Drawing.Drawing2D;
using System.Reflection;

namespace PackPatcher;

/// <summary>런처 화면의 색·글꼴·모양을 한 곳에 모아 둔다.</summary>
internal static class Theme
{
    // 황동(구리) 계열 강조색 — Create 스팀펑크 느낌
    public static readonly Color Accent = Color.FromArgb(232, 174, 98);
    public static readonly Color AccentLight = Color.FromArgb(248, 206, 142);
    public static readonly Color AccentDeep = Color.FromArgb(178, 118, 52);

    public static readonly Color TextPrimary = Color.FromArgb(247, 242, 233);
    public static readonly Color TextSecondary = Color.FromArgb(205, 197, 184);
    public static readonly Color TextMuted = Color.FromArgb(158, 152, 143);

    public static readonly Color CardFill = Color.FromArgb(170, 14, 16, 21);
    public static readonly Color CardBorder = Color.FromArgb(46, 255, 238, 208);
    public static readonly Color CardHeaderLine = Color.FromArgb(34, 255, 238, 208);

    public static readonly Color Online = Color.FromArgb(118, 214, 146);
    public static readonly Color Offline = Color.FromArgb(226, 124, 96);
    public static readonly Color Busy = Color.FromArgb(230, 190, 110);

    public static readonly Color FallbackBack = Color.FromArgb(19, 21, 26);

    public static Font Ui(float size, FontStyle style = FontStyle.Regular) =>
        new("Malgun Gothic", size, style, GraphicsUnit.Point);

    public static string FontName => "Malgun Gothic";

    public static GraphicsPath Round(RectangleF r, float radius)
    {
        var path = new GraphicsPath();
        if (radius <= 0.5f || r.Width <= 0 || r.Height <= 0)
        {
            path.AddRectangle(r);
            return path;
        }

        var d = Math.Min(radius * 2f, Math.Min(r.Width, r.Height));
        path.AddArc(r.X, r.Y, d, d, 180, 90);
        path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }

    private static readonly string[] BgResources =
    {
        "PackPatcher.Resources.launcher_bg.jpg",
        "PackPatcher.Resources.launcher_bg_2.jpg",
        "PackPatcher.Resources.launcher_bg_3.jpg",
    };

    /// <summary>exe 안에 넣어 둔 배경 일러스트를 읽는다.</summary>
    public static Bitmap? LoadBackground(int index = 0)
    {
        try
        {
            var asm = Assembly.GetExecutingAssembly();
            var resName = BgResources[((index % BgResources.Length) + BgResources.Length) % BgResources.Length];
            using var stream = asm.GetManifestResourceStream(resName);
            if (stream == null) return null;
            using var image = Image.FromStream(stream);
            return new Bitmap(image);
        }
        catch (Exception)
        {
            return null;
        }
    }

    public static Icon? LoadAppIcon()
    {
        try
        {
            var asm = Assembly.GetExecutingAssembly();
            using var stream = asm.GetManifestResourceStream("PackPatcher.Resources.app.ico");
            if (stream == null) return null;
            return new Icon(stream);
        }
        catch (Exception)
        {
            return null;
        }
    }
}
