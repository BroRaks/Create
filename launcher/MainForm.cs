using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Text;
using CmlLib.Core.ProcessBuilder;

namespace PackPatcher;

public sealed class MainForm : Form
{
    // ── 테두리 없는 창: 끌어서 옮기기 / 가장자리로 크기 조절 ───────────────
    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);

    private const int WM_NCLBUTTONDOWN = 0xA1;
    private const int WM_NCHITTEST = 0x84;
    private const int HTCAPTION = 0x2;

    // ── 상태 ───────────────────────────────────────────────────────────
    private readonly List<string> _logLines = new();
    private ReleaseInfo? _release;
    private PackManifest? _manifest;
    private LocalState? _state;
    private LauncherSettings _settings = new();
    private CancellationTokenSource? _cts;
    private MsSession? _session;
    private ServerStatus? _server;
    private bool _serverChecking;
    private bool _busy;
    private bool _gameRunning;
    private bool _closing;
    private int _pingSeq;
    private int _gameExitCount;
    private string _lastServerLog = "";

    private string _statusLine = "시작하는 중…";
    private string _detailLine = "";
    private int _progressValue;
    private bool _progressVisible;
    private string _notesText = "패치노트를 불러오는 중…";
    private bool _notesFromFile;
    private int _notesScroll;
    private int _notesContentHeight;

    private Bitmap? _bg;
    private readonly System.Windows.Forms.Timer _pingTimer = new() { Interval = 60_000 };

    // ── 글꼴 ───────────────────────────────────────────────────────────
    private readonly Font _fTitle = Theme.Ui(27f, FontStyle.Bold);
    private readonly Font _fStatus = Theme.Ui(12.5f, FontStyle.Bold);
    private readonly Font _fDetail = Theme.Ui(8.5f);
    private readonly Font _fCardTitle = Theme.Ui(11.5f, FontStyle.Bold);
    private readonly Font _fNotes = Theme.Ui(8.7f);
    private readonly Font _fPlay = Theme.Ui(13.5f, FontStyle.Bold);
    private readonly Font _fButton = Theme.Ui(10.5f);
    private readonly Font _fSmall = Theme.Ui(8.5f);
    private readonly Font _fAccount = Theme.Ui(9.5f, FontStyle.Bold);
    private readonly Font _fVersion = Theme.Ui(8f);

    // ── 레이아웃 ───────────────────────────────────────────────────────
    private float S = 1f;
    private Rectangle _titleBar;
    private Rectangle _progressTrack;
    private Rectangle _notesCard;
    private Rectangle _notesBody;
    private Rectangle _playRect;
    private Rectangle _settingsRect;
    private Rectangle _logoutRect;
    private Rectangle _minRect;
    private Rectangle _closeRect;
    private Rectangle _badgeRect;

    private enum Hot
    {
        None,
        Play,
        Settings,
        Logout,
        Minimize,
        Close,
        Badge,
        Notes
    }

    private Hot _hover = Hot.None;
    private Hot _pressed = Hot.None;

    public MainForm()
    {
        InitializeUi();
        Load += MainForm_Load;
        FormClosing += (_, _) =>
        {
            _closing = true;
            _pingTimer.Stop();
            try { _cts?.Cancel(); } catch (Exception) { }
        };
    }

    private void InitializeUi()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint
                 | ControlStyles.OptimizedDoubleBuffer
                 | ControlStyles.UserPaint
                 | ControlStyles.ResizeRedraw, true);

        Text = PatcherConfig.DisplayServerName;
        Icon = Theme.LoadAppIcon();
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.None;
        Font = Theme.Ui(9f);
        BackColor = Theme.FallbackBack;
        DoubleBuffered = true;
        MaximizeBox = false;
        S = DeviceDpi / 96f;
        ClientSize = new Size(Px(1120), Px(690));
        MinimumSize = new Size(Px(980), Px(640));
        MaximumSize = new Size(Px(2560), Px(1600));

        _bg = Theme.LoadBackground();
        LayoutUi();

        _pingTimer.Tick += async (_, _) => await CheckServerAsync();
    }

    private int Px(float value) => (int)Math.Round(value * S);

    private void LayoutUi()
    {
        S = DeviceDpi / 96f;

        var w = ClientSize.Width;
        var h = ClientSize.Height;

        _titleBar = new Rectangle(0, 0, w, Px(48));

        _closeRect = new Rectangle(w - Px(46), Px(9), Px(32), Px(30));
        _minRect = new Rectangle(_closeRect.X - Px(38), Px(9), Px(32), Px(30));
        _logoutRect = new Rectangle(_minRect.X - Px(84), Px(11), Px(74), Px(26));

        var playW = Px(236);
        var playH = Px(58);
        _playRect = new Rectangle(w - Px(48) - playW, h - Px(44) - playH, playW, playH);
        _settingsRect = new Rectangle(_playRect.X - Px(12) - Px(118), _playRect.Y, Px(118), playH);
        _badgeRect = new Rectangle(_playRect.Right - Px(340), _playRect.Y - Px(36), Px(340), Px(26));

        var columnX = Px(48);
        var maxNotesW = Math.Max(Px(260), _settingsRect.X - Px(24) - columnX);
        var columnW = Math.Min(Px(452), maxNotesW);

        // 부제(건축·스팀펑크·농사·RPG)를 뺀 만큼 상태·진행 바·설명을 위로 올려
        // 제목 아래와 패치노트 카드 위의 여백이 위아래 비슷해지게 맞춘다.
        _progressTrack = new Rectangle(columnX, Px(240), Math.Max(120, columnW - Px(64)), Px(9));

        var notesTop = Px(318);
        var notesH = Math.Max(Px(150), h - notesTop - Px(44));
        _notesCard = new Rectangle(columnX, notesTop, columnW, notesH);
        _notesBody = new Rectangle(_notesCard.X + Px(20), _notesCard.Y + Px(62),
            _notesCard.Width - Px(44), _notesCard.Height - Px(80));
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        LayoutUi();
        Invalidate();
    }

    protected override void OnDpiChanged(DpiChangedEventArgs e)
    {
        base.OnDpiChanged(e);
        S = DeviceDpi / 96f;
        MinimumSize = new Size(Px(980), Px(640));
        MaximumSize = new Size(Px(2560), Px(1600));
        ClientSize = new Size(Px(1120), Px(690));
        LayoutUi();
        Invalidate();
    }

    // ─────────────────────────────────────────── 그리기

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

        var w = ClientSize.Width;
        var h = ClientSize.Height;

        PaintBackdrop(g, w, h);
        PaintTitleBar(g, w);
        PaintLeftColumn(g);
        PaintNotes(g);
        PaintServerBadge(g);
        PaintButtons(g);
        PaintVersionTag(g, h);
    }

    private void PaintBackdrop(Graphics g, int w, int h)
    {
        if (_bg != null)
        {
            var iw = _bg.Width;
            var ih = _bg.Height;
            var scale = Math.Max((float)w / iw, (float)h / ih);
            var dw = iw * scale;
            var dh = ih * scale;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.DrawImage(_bg, new RectangleF((w - dw) / 2f, (h - dh) / 2f, dw, dh));
        }
        else
        {
            using var brush = new LinearGradientBrush(new Rectangle(0, 0, w, h),
                Color.FromArgb(28, 32, 40), Color.FromArgb(12, 13, 17), LinearGradientMode.Vertical);
            g.FillRectangle(brush, 0, 0, w, h);
        }

        // 왼쪽 글자가 읽히도록 어두운 그라데이션
        var leftW = (int)Math.Ceiling(Math.Max(w * 0.70f, 460f));
        using (var left = new LinearGradientBrush(
                   new Rectangle(0, 0, leftW, h),
                   Color.FromArgb(243, 9, 11, 15),
                   Color.FromArgb(0, 9, 11, 15),
                   LinearGradientMode.Horizontal))
        {
            left.WrapMode = WrapMode.TileFlipXY;
            g.FillRectangle(left, 0, 0, leftW, h);
        }

        // 아래쪽 버튼·배지가 읽히도록
        var bottomTop = (int)Math.Floor(h * 0.58f);
        var bottomH = Math.Max(1, h - bottomTop);
        using (var bottom = new LinearGradientBrush(
                   new Rectangle(0, bottomTop, w, bottomH),
                   Color.FromArgb(0, 7, 8, 11),
                   Color.FromArgb(186, 7, 8, 11),
                   LinearGradientMode.Vertical))
        {
            bottom.WrapMode = WrapMode.TileFlipXY;
            g.FillRectangle(bottom, 0, bottomTop, w, bottomH);
        }

        // 위쪽 얇은 띠(창 프레임 느낌)
        using (var topBand = new SolidBrush(Color.FromArgb(150, 6, 7, 10)))
            g.FillRectangle(topBand, 0, 0, w, Px(48));
        using (var hair = new Pen(Color.FromArgb(26, 255, 236, 200), 1f))
            g.DrawLine(hair, 0, Px(48), w, Px(48));
    }

    private void PaintTitleBar(Graphics g, int w)
    {
        DrawText(g, PatcherConfig.DisplayServerName, _fSmall,
            Color.FromArgb(220, 238, 230, 216),
            new Rectangle(Px(20), 0, w / 2, Px(48)),
            TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

        var account = _session?.Username ?? "로그인 안 됨";

        // 닉네임 길이를 실제로 재서 [초록 점][여백][닉네임] 순서로 오른쪽 정렬한다.
        // 점을 닉네임 위에 겹쳐 두지 않으므로 이름이 길어져도 절대 글자와 겹치지 않는다.
        var dotSize = Px(7);
        var dotGap = Px(6);
        var rightEdge = _logoutRect.X - Px(14);          // 로그아웃 버튼과 최소 14px 여유
        var maxNameW = Px(220);
        var measuredName = TextRenderer.MeasureText(g, account, _fAccount, new Size(Px(800), Px(48)),
            TextFormatFlags.SingleLine | TextFormatFlags.NoPadding);
        var nameW = Math.Min(measuredName.Width + Px(2), maxNameW);
        var nameBounds = new Rectangle(rightEdge - nameW, 0, nameW, Px(48));

        DrawText(g, account, _fAccount,
            _session == null ? Theme.TextMuted : Theme.TextPrimary,
            nameBounds,
            TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis);

        var dot = new Rectangle(nameBounds.X - dotGap - dotSize, (Px(48) - dotSize) / 2, dotSize, dotSize);
        using (var brush = new SolidBrush(_session == null ? Theme.TextMuted : Theme.Online))
            g.FillEllipse(brush, dot);

        PaintChip(g, _logoutRect, "로그아웃", _hover == Hot.Logout, _pressed == Hot.Logout, _session == null);
        PaintGlyph(g, _minRect, false, _hover == Hot.Minimize, _pressed == Hot.Minimize);
        PaintGlyph(g, _closeRect, true, _hover == Hot.Close, _pressed == Hot.Close);
    }

    private void PaintChip(Graphics g, Rectangle r, string text, bool hover, bool pressed, bool disabled)
    {
        var rect = new RectangleF(r.X + 0.5f, r.Y + 0.5f, r.Width - 1f, r.Height - 1f);
        using var path = Theme.Round(rect, Px(6));
        using (var fill = new SolidBrush(Color.FromArgb(disabled ? 40 : hover ? 70 : 46, 12, 14, 18)))
            g.FillPath(fill, path);
        using (var pen = new Pen(Color.FromArgb(disabled ? 30 : hover ? 110 : 60, 255, 238, 208), 1f))
            g.DrawPath(pen, path);

        var color = disabled ? Color.FromArgb(110, 160, 154, 145)
            : pressed ? Theme.AccentLight
            : hover ? Theme.TextPrimary
            : Color.FromArgb(215, 226, 218, 204);

        TextRenderer.DrawText(g, text, _fSmall, r, color,
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }

    private void PaintGlyph(Graphics g, Rectangle r, bool close, bool hover, bool pressed)
    {
        if (hover)
        {
            using var path = Theme.Round(new RectangleF(r.X + 1f, r.Y + 1f, r.Width - 2f, r.Height - 2f), Px(6));
            using var brush = new SolidBrush(close ? Color.FromArgb(205, 190, 58, 46) : Color.FromArgb(80, 255, 255, 255));
            g.FillPath(brush, path);
        }

        var color = hover && close ? Color.White : Color.FromArgb(220, 240, 234, 222);
        using var pen = new Pen(color, 1.4f);
        var cx = r.X + r.Width / 2f;
        var cy = r.Y + r.Height / 2f;

        if (close)
        {
            g.DrawLine(pen, cx - 4.5f, cy - 4.5f, cx + 4.5f, cy + 4.5f);
            g.DrawLine(pen, cx + 4.5f, cy - 4.5f, cx - 4.5f, cy + 4.5f);
        }
        else
        {
            g.DrawLine(pen, cx - 5f, cy, cx + 5f, cy);
        }
    }

    private void PaintLeftColumn(Graphics g)
    {
        var x = _notesCard.X;
        var width = _notesCard.Width;

        var barRect = new RectangleF(x, Px(96), Px(64), Px(3));
        using (var bar = new LinearGradientBrush(
                   new RectangleF(barRect.X, barRect.Y, barRect.Width + Px(40), Math.Max(barRect.Height, 1f)),
                   Theme.Accent, Color.FromArgb(0, Theme.Accent), LinearGradientMode.Horizontal))
        {
            g.FillRectangle(bar, barRect);
        }

        DrawText(g, PatcherConfig.DisplayServerName, _fTitle, Theme.TextPrimary,
            new Rectangle(x - Px(2), Px(108), width + Px(40), Px(54)),
            TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.NoPadding, shadow: true);

        DrawText(g, _statusLine, _fStatus, Theme.TextPrimary,
            new Rectangle(x, Px(198), width + Px(20), Px(28)),
            TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis,
            shadow: true);

        PaintProgress(g);

        if (!string.IsNullOrEmpty(_detailLine))
        {
            DrawText(g, _detailLine, _fDetail, Theme.TextMuted,
                new Rectangle(x, Px(262), width + Px(20), Px(20)),
                TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis,
                shadow: true);
        }
    }

    private void PaintProgress(Graphics g)
    {
        var track = new RectangleF(_progressTrack.X, _progressTrack.Y, _progressTrack.Width, _progressTrack.Height);
        using var path = Theme.Round(track, track.Height / 2f);
        using (var back = new SolidBrush(Color.FromArgb(96, 255, 246, 232)))
            g.FillPath(back, path);

        var value = Math.Clamp(_progressValue, 0, 100);
        if (value > 0)
        {
            var fillW = Math.Max(track.Height, track.Width * value / 100f);
            var fillRect = new RectangleF(track.X, track.Y, fillW, track.Height);
            using var fillPath = Theme.Round(fillRect, track.Height / 2f);
            using var lg = new LinearGradientBrush(
                new RectangleF(fillRect.X, fillRect.Y, Math.Max(fillRect.Width, 1f), fillRect.Height),
                Theme.AccentLight, Theme.AccentDeep, LinearGradientMode.Horizontal);
            g.FillPath(lg, fillPath);

            using var glow = new Pen(Color.FromArgb(70, 255, 226, 174), 1f);
            g.DrawPath(glow, fillPath);
        }

        if (_progressVisible)
        {
            DrawText(g, $"{value}%", _fSmall, Color.FromArgb(228, 240, 232, 218),
                new Rectangle(_progressTrack.Right + Px(14), _progressTrack.Y - Px(9), Px(60), Px(26)),
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding, shadow: true);
        }
    }

    private void PaintNotes(Graphics g)
    {
        var card = _notesCard;
        using (var path = Theme.Round(new RectangleF(card.X, card.Y, card.Width, card.Height), Px(14)))
        {
            using (var fill = new SolidBrush(Theme.CardFill))
                g.FillPath(fill, path);

            using (var sheen = new LinearGradientBrush(
                       new RectangleF(card.X, card.Y, card.Width, Math.Max(card.Height * 0.5f, 1f)),
                       Color.FromArgb(20, 255, 255, 255), Color.FromArgb(0, 255, 255, 255),
                       LinearGradientMode.Vertical))
            {
                var old = g.Clip;
                g.SetClip(path, CombineMode.Intersect);
                g.FillRectangle(sheen, card.X, card.Y, card.Width, card.Height * 0.5f);
                g.Clip = old;
            }

            using var pen = new Pen(Theme.CardBorder, 1f);
            g.DrawPath(pen, path);
        }

        DrawText(g, "패치노트", _fCardTitle, Theme.AccentLight,
            new Rectangle(card.X + Px(20), card.Y + Px(16), card.Width - Px(40), Px(24)),
            TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.NoPadding);

        using (var line = new Pen(Theme.CardHeaderLine, 1f))
            g.DrawLine(line, card.X + Px(20), card.Y + Px(49), card.Right - Px(20), card.Y + Px(49));

        var body = _notesBody;

        // TextRenderer(GDI) 는 Graphics.SetClip 을 무시하고 넘겨받은 사각형 기준으로만 그려서,
        // 위로 스크롤하면 "패치노트" 제목·카드 위 테두리로 글자가 삐져나갔다.
        // GDI+ 는 SetClip 을 실제로 적용하므로 측정·그리기 모두 GDI+ 로 바꾼다.
        // 측정과 그리기가 같은 StringFormat·같은 폭을 써야 줄바꿈 위치와 높이가 일치한다.
        using var notesFormat = new StringFormat(StringFormatFlags.NoClip)
        {
            Alignment = StringAlignment.Near,
            LineAlignment = StringAlignment.Near,
            Trimming = StringTrimming.None
        };

        var measured = g.MeasureString(_notesText, _fNotes, new SizeF(body.Width, 100000f), notesFormat);
        _notesContentHeight = (int)Math.Ceiling(measured.Height);

        var maxScroll = NotesMaxScroll();
        if (_notesScroll > maxScroll) _notesScroll = maxScroll;
        if (_notesScroll < 0) _notesScroll = 0;

        var saved = g.Save();
        try
        {
            // 카드 안쪽(body) 밖으로는 한 픽셀도 나가지 않게 자른다.
            g.SetClip(body, CombineMode.Intersect);
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

            // NoClip 이라 마지막 줄이 사각형 아래로 조금 넘쳐도 잘리지 않고,
            // 바깥으로 나가는 부분만 위의 클립이 정확히 잘라낸다.
            var layout = new RectangleF(body.X, body.Y - _notesScroll, body.Width,
                Math.Max(_notesContentHeight, body.Height) + Px(12));
            using var notesBrush = new SolidBrush(Color.FromArgb(228, 232, 224, 210));
            g.DrawString(_notesText, _fNotes, notesBrush, layout, notesFormat);
        }
        finally
        {
            g.Restore(saved);
        }

        if (_notesContentHeight > body.Height)
        {
            var track = new RectangleF(card.Right - Px(16), body.Y, Px(4), body.Height);
            using (var trackBrush = new SolidBrush(Color.FromArgb(40, 255, 250, 240)))
            using (var trackPath = Theme.Round(track, 2f))
                g.FillPath(trackBrush, trackPath);

            var ratio = body.Height / (float)_notesContentHeight;
            var thumbH = Math.Max(Px(24), track.Height * ratio);
            var travel = track.Height - thumbH;
            var pos = maxScroll <= 0 ? 0 : _notesScroll / (float)maxScroll;
            var thumb = new RectangleF(track.X, track.Y + travel * pos, track.Width, thumbH);
            using var thumbPath = Theme.Round(thumb, 2f);
            using var thumbBrush = new SolidBrush(Color.FromArgb(140, 240, 214, 170));
            g.FillPath(thumbBrush, thumbPath);
        }
    }

    /// <summary>패치노트를 맨 아래까지 내렸을 때의 스크롤 위치. PaintNotes 에서 GDI+ MeasureString
    /// 으로 잰 높이(_notesContentHeight)를 그대로 써서, 마지막 줄까지(그 아래 여백 6px 포함) 다 읽힌다.</summary>
    private int NotesMaxScroll()
    {
        var over = _notesContentHeight - _notesBody.Height;
        return over <= 0 ? 0 : over + Px(6);
    }

    private void PaintServerBadge(Graphics g)
    {
        var text = _serverChecking
            ? "● 서버 확인 중"
            : _server == null
                ? "● 서버 확인 전"
                : _server.Online
                    ? $"● 온라인 ({_server.OnlinePlayers}/{_server.MaxPlayers})"
                    : "● 오프라인";

        var color = _serverChecking
            ? Theme.Busy
            : _server == null
                ? Theme.TextMuted
                : _server.Online ? Theme.Online : Theme.Offline;

        var rect = _badgeRect;

        // 읽기 쉽게 어두운 알약 배경을 깐다.
        var size = TextRenderer.MeasureText(g, text, _fSmall, new Size(int.MaxValue, int.MaxValue), TextFormatFlags.NoPadding);
        var pillW = size.Width + Px(26);
        var pillH = Math.Max(Px(24), size.Height + Px(10));
        var pill = new Rectangle(rect.Right - pillW, rect.Y + (rect.Height - pillH) / 2, pillW, pillH);
        using (var path = Theme.Round(new RectangleF(pill.X, pill.Y, pill.Width, pill.Height), pill.Height / 2f))
        {
            using var fill = new SolidBrush(Color.FromArgb(132, 8, 9, 12));
            g.FillPath(fill, path);
            using var outline = new Pen(Color.FromArgb(46, 255, 240, 212), 1f);
            g.DrawPath(outline, path);
        }

        if (!string.IsNullOrEmpty(_server?.Error) || (_server is { Source: "local" or "web" } && _server.Online))
        {
            var note = !string.IsNullOrEmpty(_server?.Error) && _server is { Online: false }
                ? _server!.Error!
                : _server!.Source == "local" ? "이 PC에서 확인" : "외부 확인";

            DrawText(g, note, _fVersion, Color.FromArgb(170, 226, 210, 190),
                new Rectangle(pill.X - Px(160), rect.Y, Px(150), rect.Height),
                TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.EndEllipsis,
                shadow: true);
        }

        DrawText(g, text, _fSmall, color,
            pill,
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding, shadow: false);
    }

    private void PaintButtons(Graphics g)
    {
        var busy = _busy || _gameRunning;

        // 설정
        var sr = _settingsRect;
        var sHover = _hover == Hot.Settings && !busy;
        using (var path = Theme.Round(new RectangleF(sr.X + 0.5f, sr.Y + 0.5f, sr.Width - 1f, sr.Height - 1f), Px(12)))
        {
            using (var fill = new SolidBrush(Color.FromArgb(sHover ? 96 : 66, 12, 14, 18)))
                g.FillPath(fill, path);
            using (var pen = new Pen(Color.FromArgb(busy ? 40 : sHover ? 120 : 68, 255, 238, 208), 1f))
                g.DrawPath(pen, path);
        }

        DrawText(g, "설정", _fButton, busy ? Color.FromArgb(120, 220, 212, 196) : Theme.TextPrimary,
            sr, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);

        // 게임 시작
        var pr = _playRect;
        var pHover = _hover == Hot.Play && !busy;
        using (var path = Theme.Round(new RectangleF(pr.X, pr.Y, pr.Width, pr.Height), Px(12)))
        {
            var top = busy ? Color.FromArgb(110, 176, 140, 92) : pHover ? Theme.AccentLight : Theme.Accent;
            var bottom = busy ? Color.FromArgb(100, 132, 98, 60) : Theme.AccentDeep;
            using (var lg = new LinearGradientBrush(
                       new RectangleF(pr.X, pr.Y, pr.Width, Math.Max(pr.Height, 1)), top, bottom,
                       LinearGradientMode.Vertical))
            {
                g.FillPath(lg, path);
            }

            using var outline = new Pen(Color.FromArgb(busy ? 30 : 90, 255, 238, 200), 1.2f);
            g.DrawPath(outline, path);
        }

        var playText = _gameRunning ? "게임 실행 중…"
            : _busy && _progressVisible ? $"준비 중… {Math.Clamp(_progressValue, 0, 100)}%"
            : _busy ? "준비 중…"
            : "게임 시작";

        DrawText(g, playText, _fPlay, busy ? Color.FromArgb(190, 56, 40, 22) : Color.FromArgb(46, 28, 10),
            pr, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }

    private void PaintVersionTag(Graphics g, int h)
    {
        // 왼쪽 아래는 팩 버전이 주인공이다. 설치 기록(.packmeta.json)의 버전을 먼저 쓰고,
        // 아직 설치 전이면 최신 릴리즈(manifest) 버전을 보여준다. 런처 자체 버전은 뒤에 작게 구분해 붙인다.
        var packVersion = !string.IsNullOrWhiteSpace(_state?.Version) ? _state!.Version
            : !string.IsNullOrWhiteSpace(_manifest?.Version) ? _manifest!.Version
            : null;
        var text = packVersion != null
            ? $"v{packVersion}"
            : $"v{PatcherConfig.AppVersion}";
        DrawText(g, text, _fVersion, Color.FromArgb(130, 220, 212, 196),
            new Rectangle(Px(48), h - Px(34), Px(340), Px(20)),
            TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding, shadow: true);
    }

    private void DrawText(Graphics g, string text, Font font, Color color, Rectangle rect,
        TextFormatFlags flags, bool shadow = false)
    {
        if (string.IsNullOrEmpty(text)) return;
        if (shadow)
            TextRenderer.DrawText(g, text, font, new Rectangle(rect.X + 1, rect.Y + 1, rect.Width, rect.Height),
                Color.FromArgb(120, 0, 0, 0), flags);
        TextRenderer.DrawText(g, text, font, rect, color, flags);
    }

    // ─────────────────────────────────────────── 마우스

    private Hot HitTest(Point p)
    {
        if (_playRect.Contains(p)) return Hot.Play;
        if (_settingsRect.Contains(p)) return Hot.Settings;
        if (_logoutRect.Contains(p)) return Hot.Logout;
        if (_minRect.Contains(p)) return Hot.Minimize;
        if (_closeRect.Contains(p)) return Hot.Close;
        if (_badgeRect.Contains(p)) return Hot.Badge;
        if (_notesCard.Contains(p)) return Hot.Notes;
        return Hot.None;
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        var hot = HitTest(e.Location);
        if (hot != _hover)
        {
            _hover = hot;
            Cursor = hot == Hot.None || hot == Hot.Notes ? Cursors.Default : Cursors.Hand;
            Invalidate();
        }
        base.OnMouseMove(e);
    }

    protected override void OnMouseLeave(EventArgs e)
    {
        _hover = Hot.None;
        _pressed = Hot.None;
        Cursor = Cursors.Default;
        Invalidate();
        base.OnMouseLeave(e);
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left)
        {
            var hot = HitTest(e.Location);
            _pressed = hot;
            Invalidate();

            // 제목 띠를 잡고 끌면 창이 움직인다.
            if (hot == Hot.None && e.Y < Px(48))
            {
                ReleaseCapture();
                SendMessage(Handle, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero);
            }
        }
        base.OnMouseDown(e);
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        var hot = HitTest(e.Location);
        var pressed = _pressed;
        _pressed = Hot.None;
        Invalidate();

        if (e.Button == MouseButtons.Left && hot == pressed)
        {
            switch (hot)
            {
                case Hot.Play:
                    BtnPlay_Click(null, EventArgs.Empty);
                    break;
                case Hot.Settings:
                    OpenSettings_Click(null, EventArgs.Empty);
                    break;
                case Hot.Logout:
                    BtnLogout_Click(null, EventArgs.Empty);
                    break;
                case Hot.Minimize:
                    WindowState = FormWindowState.Minimized;
                    break;
                case Hot.Close:
                    Close();
                    break;
                case Hot.Badge:
                    _ = CheckServerAsync();
                    break;
            }
        }

        base.OnMouseUp(e);
    }

    protected override void OnMouseWheel(MouseEventArgs e)
    {
        if (_notesCard.Contains(e.Location))
        {
            var line = _fNotes.Height + Px(3);
            _notesScroll -= e.Delta / 120 * line * 3;
            if (_notesScroll < 0) _notesScroll = 0;
            var max = NotesMaxScroll();
            if (_notesScroll > max) _notesScroll = max;
            Invalidate();
            return;
        }
        base.OnMouseWheel(e);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
        {
            base.WndProc(ref m);
            if ((int)m.Result == 1) // HTCLIENT
            {
                var lp = m.LParam.ToInt32();
                var p = PointToClient(new Point((short)(lp & 0xFFFF), (short)((lp >> 16) & 0xFFFF)));
                var grip = Px(6);
                var left = p.X <= grip;
                var right = p.X >= ClientSize.Width - grip;
                var top = p.Y <= grip;
                var bottom = p.Y >= ClientSize.Height - grip;

                if (left && top) m.Result = (IntPtr)13;
                else if (right && top) m.Result = (IntPtr)14;
                else if (left && bottom) m.Result = (IntPtr)16;
                else if (right && bottom) m.Result = (IntPtr)17;
                else if (left) m.Result = (IntPtr)10;
                else if (right) m.Result = (IntPtr)11;
                else if (top) m.Result = (IntPtr)12;
                else if (bottom) m.Result = (IntPtr)15;
            }
            return;
        }

        base.WndProc(ref m);
    }

    // ─────────────────────────────────────────── 상태 표시

    private void SetStatus(string line, string detail)
    {
        _statusLine = line;
        _detailLine = detail;
        Invalidate();
    }

    private void SetProgress(int value, bool visible)
    {
        _progressValue = Math.Clamp(value, 0, 100);
        _progressVisible = visible;
        Invalidate();
    }

    private void SetNotes(string? text, bool fromFile)
    {
        var normalized = text?.Replace("\r\n", "\n").Replace('\r', '\n').Trim();
        _notesText = string.IsNullOrWhiteSpace(normalized) ? "(패치노트가 없습니다)" : normalized!;
        _notesFromFile = fromFile;
        _notesScroll = 0;
        Invalidate();
    }

    // ─────────────────────────────────────────── 시작

    private async void MainForm_Load(object? sender, EventArgs e)
    {
        AppendLog($"{PatcherConfig.DisplayServerName} 런처 v{PatcherConfig.AppVersion}");
        AppendLog("게임 파일(마인크래프트·NeoForge·자바)은 이 런처가 직접 설치합니다. CurseForge 는 필요 없습니다.");

        _settings = LauncherSettings.Load();
        LoadSession();

        try
        {
            AppPaths.EnsureGameFolder();
        }
        catch (Exception ex)
        {
            AppendLog("[안내] 게임 폴더를 만들지 못했습니다: " + ex.Message);
        }

        UpdateMyVersion();
        _pingTimer.Start();
        _ = CheckServerAsync();

        if (!PatcherConfig.IsConfigured)
        {
            SetStatus("설정이 필요합니다", "PatcherConfig.cs 의 GithubOwner / GithubRepo 를 채워 주세요.");
            return;
        }

        await RefreshReleaseAsync(silent: true);

        if (NeedsPatch() && !_busy && !_gameRunning && !_closing && _release != null && _manifest != null)
            await RunAutoPatchOnLaunchAsync();
    }

    private void UpdateMyVersion()
    {
        _state = LocalState.TryLoad(GameFiles.GameDir);
        Invalidate(); // 왼쪽 아래 팩 버전 태그 갱신
    }

    private void UpdateIdleStatus()
    {
        if (_busy || _gameRunning) return;

        if (_manifest == null)
        {
            SetStatus("최신 버전을 확인하지 못했어요", "인터넷 연결을 확인하고 [설정]에서 [새로고침]을 눌러 주세요.");
            SetProgress(0, false);
            return;
        }

        if (string.IsNullOrWhiteSpace(_manifest.Minecraft))
        {
            SetStatus("팩 정보에 게임 버전이 없습니다", "pack-builder 를 새로 돌려 릴리즈를 만들어 주세요.");
            SetProgress(0, false);
            return;
        }

        if (!GameFiles.IsVanillaInstalled(_manifest.Minecraft))
        {
            SetStatus("처음 실행 · 실행 준비 완료", "[게임 시작]을 누르면 게임 파일(약 1GB)을 설치하고 바로 실행합니다.");
            SetProgress(0, false);
            return;
        }

        if (!string.IsNullOrWhiteSpace(_state?.Version) &&
            string.Equals(_state!.Version, _manifest.Version, StringComparison.OrdinalIgnoreCase))
        {
            SetStatus("최신 버전 · 실행 준비 완료", $"{_manifest.Version} · 마인크래프트 {_manifest.Minecraft}");
            SetProgress(100, false);
            return;
        }

        SetStatus("새 버전이 준비됐어요",
            $"내 버전 {_state?.Version ?? "기록 없음"} → 최신 {_manifest.Version}");
        SetProgress(0, false);
    }

    // ─────────────────────────────────────────── 계정

    private void LoadSession()
    {
        try { _session = MsSessionStore.Load(); }
        catch (Exception) { _session = null; }
        Invalidate();
    }

    private void BtnLogout_Click(object? sender, EventArgs e)
    {
        if (_session == null || _busy || _gameRunning) return;

        if (MessageBox.Show(this,
                "이 컴퓨터에 저장된 로그인 정보를 지웁니다.\n" +
                "다음에 게임을 시작할 때 마이크로소프트 계정으로 다시 로그인합니다.\n\n계속할까요?",
                "로그아웃", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes)
            return;

        MsSessionStore.Delete();
        _session = null;
        Invalidate();
        AppendLog("로그아웃했습니다. 다음 실행 때 마이크로소프트 로그인을 다시 합니다.");
    }

    // ─────────────────────────────────────────── 서버 상태

    private async Task CheckServerAsync()
    {
        // 1.4.28: 자동 접속이 기본 꺼짐이 되어도 서버 상태 배지는 항상 확인한다.
        var address = _settings.EffectiveServerAddress;
        var port = _settings.EffectiveServerPort;

        if (string.IsNullOrWhiteSpace(address))
        {
            _server = null;
            _serverChecking = false;
            Invalidate();
            return;
        }

        var seq = ++_pingSeq;
        _serverChecking = true;
        Invalidate();

        ServerStatus status;
        try
        {
            status = await ServerPing.PingWithFallbackAsync(address, port);
        }
        catch (Exception ex)
        {
            status = new ServerStatus(false, 0, 0, "", "", ex.Message);
        }

        if (_closing || seq != _pingSeq) return;

        _server = status;
        _serverChecking = false;

        var line = status.Online
            ? $"서버 상태: {status.Summary}" + (status.Source == "local" ? " (이 PC)" : status.Source == "web" ? " (외부 확인)" : "")
            : $"서버 상태: 오프라인 ({status.Error})";

        if (line != _lastServerLog)
        {
            _lastServerLog = line;
            AppendLog(line);
        }

        Invalidate();
    }

    // ─────────────────────────────────────────── 최신 버전 확인

    private void SetBusyUi(bool busy)
    {
        _busy = busy;
        if (!busy)
        {
            if (_progressValue >= 100) SetProgress(0, false);
        }
        Invalidate();
    }

    private async Task CheckLatestAsync()
    {
        if (_busy) return;
        SetBusyUi(true);
        SetProgress(0, false);
        try
        {
            await RefreshReleaseAsync(silent: false);
        }
        finally
        {
            SetBusyUi(false);
            UpdateIdleStatus();
        }
    }

    private async Task<bool> RefreshReleaseAsync(bool silent)
    {
        if (!PatcherConfig.IsConfigured) return false;

        if (!silent) SetStatus("최신 버전 확인 중…", "");

        try
        {
            var release = await GithubClient.GetLatestReleaseAsync(CancellationToken.None);
            var manifest = await GithubClient.DownloadManifestAsync(release, CancellationToken.None);

            _release = release;
            _manifest = manifest;

            AppendLog($"최신 릴리즈: {release.TagName} · 파일 {manifest.Count}개 · {PatchRunner.FormatBytes(manifest.TotalBytes)}");
            if ((manifest.Layers?.Count ?? 0) > 0)
                AppendLog("패치 레이어: " + string.Join(" · ", manifest.Layers.Select(l =>
                    $"{l.Name} {PatchRunner.FormatBytes(l.Size)} ({l.Files.Count}개)")));
            if (!string.IsNullOrWhiteSpace(manifest.Minecraft))
                AppendLog($"게임: 마인크래프트 {manifest.Minecraft}" +
                          (manifest.Loader == null || manifest.Loader.NormalizedType == "vanilla"
                              ? ""
                              : $" / {manifest.Loader.NormalizedType} {manifest.Loader.Version}"));

            var custom = await GithubClient.GetCustomPatchNotesAsync(CancellationToken.None);
            SetNotes(custom ?? release.Body, custom != null);

            UpdateMyVersion();

            // 모드팩 패치보다 먼저 런처 자체를 새 버전으로 바꾼다 (필요할 때만).
            if (await TryLauncherUpdateAsync(release, manifest)) return true;

            UpdateIdleStatus();
            return true;
        }
        catch (Exception ex)
        {
            _release = null;
            _manifest = null;
            AppendLog("[오류] " + ex.Message);
            if (!silent) SetStatus("최신 버전을 확인하지 못했어요", "인터넷 연결을 확인해 주세요.");
            SetNotes("패치노트를 불러오지 못했습니다.\n\n" + ex.Message, false);
            return false;
        }
    }

    // ─────────────────────────────────────────── 런처 자가 업데이트

    /// <summary>
    /// manifest.json 의 launcherVersion 이 지금 런처 버전보다 높을 때만 새 exe 를 받아
    /// 교체 스크립트를 띄우고 앱을 닫는다. (같거나 모드팩만 새로 올라온 경우에는 아무것도 하지 않는다)
    /// </summary>
    private async Task<bool> TryLauncherUpdateAsync(ReleaseInfo release, PackManifest manifest)
    {
        if (_closing || _busy || _gameRunning) return false;
        if (!LauncherUpdater.ShouldUpdate(manifest.LauncherVersion)) return false;

        var latest = manifest.LauncherVersion!;
        var total = release.LauncherSize;

        SetStatus("런처 업데이트 내려받는 중…", $"런처 {PatcherConfig.AppVersion} → {latest} · 끝나면 새 런처로 다시 시작합니다.");
        SetProgress(0, total > 0);
        AppendLog($"런처 새 버전 {latest} 발견 → 자동 업데이트를 시작합니다.");

        var progress = new Progress<long>(received =>
        {
            var pct = total > 0 ? (int)Math.Clamp(received * 100L / total, 0, 100) : 0;
            SetProgress(pct, total > 0);
            SetStatus("런처 업데이트 내려받는 중…",
                $"런처 {PatcherConfig.AppVersion} → {latest}" + (total > 0 ? $" · {pct}%" : ""));
        });

        LauncherUpdateResult result;
        try
        {
            result = await LauncherUpdater.RunAsync(release, latest, progress, CancellationToken.None);
        }
        catch (Exception ex)
        {
            result = new LauncherUpdateResult(LauncherUpdateOutcome.Failed, ex.Message);
        }

        if (result.Outcome != LauncherUpdateOutcome.Started)
        {
            AppendLog("[안내] 런처 자동 업데이트를 건너뜁니다: " + result.Message);
            SetProgress(0, false);
            return false;
        }

        AppendLog("새 런처를 받았습니다. 런처를 닫고 교체한 뒤 다시 열겠습니다.");
        SetStatus("런처 업데이트 적용 중…", "잠시 뒤 새 런처가 다시 열립니다.");
        SetProgress(100, true);
        await Task.Delay(700);

        _closing = true;
        Application.Exit();
        return true;
    }

    // ─────────────────────────────────────────── 패치

    private async Task RunAutoPatchOnLaunchAsync()
    {
        if (_busy || _gameRunning || _manifest == null || _release == null) return;

        _cts = new CancellationTokenSource();
        SetBusyUi(true);
        try
        {
            await RunPatchFlowAsync(_cts.Token, fromPlay: true);
        }
        catch (OperationCanceledException)
        {
            AppendLog("자동 패치가 취소되었습니다.");
        }
        catch (Exception ex)
        {
            AppendLog("[자동 패치 오류] " + ex.Message);
        }
        finally
        {
            _cts?.Dispose();
            _cts = null;
            SetBusyUi(false);
            UpdateIdleStatus();
        }
    }

    private async void RunManualPatchAsync()
    {
        if (_busy || _gameRunning) return;

        _cts = new CancellationTokenSource();
        SetBusyUi(true);
        try
        {
            if (_manifest == null) await RefreshReleaseAsync(silent: true);
            if (_manifest == null || _release == null) return;
            await RunPatchFlowAsync(_cts.Token, fromPlay: false);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다. 게임 폴더는 패치 전 상태 그대로입니다.");
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            MessageBox.Show(this, "패치 중 예상하지 못한 문제가 생겼습니다.\n\n" + ex.Message,
                PatcherConfig.DisplayServerName, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally
        {
            _cts?.Dispose();
            _cts = null;
            SetBusyUi(false);
            UpdateIdleStatus();
        }
    }

    private bool NeedsPatch()
    {
        if (_manifest == null) return false;
        // options.txt 일회성 갱신을 아직 안 했으면(팩 버전이 이미 같아도)
        // 한 번은 패치 흐름을 돌려 갱신하게 한다.
        if (_settings.NeedsOptionsReset) return true;
        var state = LocalState.TryLoad(GameFiles.GameDir);
        return string.IsNullOrWhiteSpace(state?.Version) ||
               !string.Equals(state!.Version, _manifest.Version, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>패치 흐름(비교 → 확인 → 다운로드/해시검증/백업 → 적용). 성공하면 true.</summary>
    private async Task<bool> RunPatchFlowAsync(CancellationToken token, bool fromPlay)
    {
        var manifest = _manifest!;
        var release = _release!;
        var gameDir = AppPaths.EnsureGameFolder();
        var stateBefore = LocalState.TryLoad(gameDir);

        // options.txt 일회성 갱신(딱 한 번). v3에서는 인벤토리·앉기 키만 보존하고
        // 나머지 키를 팩 기본 options.txt 와 동일하게 맞춘다.
        if (_settings.NeedsOptionsReset &&
            OptionsReset.TryResetOnce(gameDir, manifest, stateBefore, _settings.OptionsResetVersion, AppendLog))
        {
            _settings.OptionsResetVersion = LauncherSettings.CurrentOptionsResetVersion;
            _settings.Save();
        }

        SetStatus("파일 확인 중…", "내 파일과 최신 버전을 비교하고 있습니다.");
        SetProgress(0, false);

        PatchPlan plan;
        try
        {
            plan = await Task.Run(() => PatchPlanner.Build(gameDir, manifest, stateBefore, AppendLog, token), token);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다.");
            return false;
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            MessageBox.Show(this, "비교 중 문제가 생겼습니다.\n\n" + ex.Message, PatcherConfig.DisplayServerName,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }

        if (!plan.HasWork)
        {
            if (stateBefore == null ||
                !string.Equals(stateBefore.Version, manifest.Version, StringComparison.OrdinalIgnoreCase))
            {
                LocalState.FromPlan(manifest, plan).Save(gameDir);
                UpdateMyVersion();
            }
            AppendLog("바꿀 파일이 없습니다. (" + plan.Summary() + ")");
            if (!fromPlay)
                MessageBox.Show(this, "이미 최신 상태입니다.\n\n" + plan.Summary(), PatcherConfig.DisplayServerName,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            return true;
        }

        // 확인 팝업 없이 바로 패치한다. 직접 고친 파일은 백업 후 덮어쓰고, 목록만 로그에 남긴다.
        if (plan.UserModified.Count > 0)
        {
            var preview = string.Join(", ", plan.UserModified.Take(5));
            if (plan.UserModified.Count > 5)
                preview += $" … 외 {plan.UserModified.Count - 5}개";
            AppendLog($"직접 고친 파일 {plan.UserModified.Count}개를 새 버전으로 덮어씁니다 (백업 후): {preview}");
        }

        var progressReporter = new Progress<PatchProgress>(p =>
        {
            SetProgress(p.Percent, true);
            SetStatus($"업데이트 중 · {p.Stage}", p.Detail);
        });

        try
        {
            var result = await Task.Run(async () =>
                await PatchRunner.RunAsync(gameDir, manifest, release, plan, stateBefore, progressReporter, token));

            if (!string.IsNullOrEmpty(result.LayerSummary))
                AppendLog(result.LayerSummary);
            AppendLog($"패치 완료 → {result.Version} (추가 {result.Added} · 변경 {result.Updated} · 삭제 {result.Deleted} · 그대로 {result.Skipped})");
            AppendLog("백업: " + result.BackupFolder);
            SetProgress(100, true);
            SetStatus("업데이트 완료 · 실행 준비 완료", $"{result.Version} · 추가 {result.Added}개 · 변경 {result.Updated}개 · 삭제 {result.Deleted}개");
            UpdateMyVersion();

            if (!fromPlay)
            {
                var message = new StringBuilder();
                message.AppendLine($"{result.Version} 로 패치를 마쳤습니다.");
                message.AppendLine();
                message.AppendLine($"추가 {result.Added}개 · 변경 {result.Updated}개 · 삭제 {result.Deleted}개");
                message.AppendLine();
                message.AppendLine("문제가 생기면 아래 폴더에 이전 파일이 그대로 있습니다:");
                message.AppendLine(result.BackupFolder);

                MessageBox.Show(this, message.ToString(), PatcherConfig.DisplayServerName,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            }

            return true;
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다. 게임 폴더는 패치 전 상태 그대로입니다.");
            SetStatus("취소됨", "");
            return false;
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            SetStatus("패치 실패", "아래 로그의 마지막 줄을 확인해 주세요.");
            MessageBox.Show(this,
                "패치 중 문제가 생겼습니다.\n\n" + ex.Message +
                "\n\n게임 폴더는 패치 전 상태로 남아 있습니다(백업 폴더 확인).",
                PatcherConfig.DisplayServerName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }
    }

    // ─────────────────────────────────────────── 게임 실행

    private async void BtnPlay_Click(object? sender, EventArgs e)
    {
        if (_busy || _gameRunning) return;

        if (!PatcherConfig.IsConfigured)
        {
            MessageBox.Show(this, "패치 서버 설정이 없어 게임을 실행할 수 없습니다.\nPatcherConfig.cs 의 GithubOwner / GithubRepo 를 채워 주세요.",
                PatcherConfig.DisplayServerName, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        var launched = false;

        SetBusyUi(true);
        SetProgress(0, false);
        SetStatus("파일 확인 중…", "최신 버전을 확인하고 있습니다.");

        try
        {
            await RefreshReleaseAsync(silent: true);

            if (_manifest == null || _release == null)
            {
                var skip = MessageBox.Show(this,
                    "최신 패치 정보를 받지 못했습니다. (인터넷 또는 GitHub 연결 문제)\n\n" +
                    "지금 패치를 건너뛰고 게임만 실행할까요?\n" +
                    "서버에 들어가지 않으면 [설정] → [새로고침]을 누른 뒤 다시 시도해 주세요.",
                    PatcherConfig.DisplayServerName, MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (skip != DialogResult.Yes)
                {
                    SetStatus("버전을 확인하지 못해 실행을 멈췄습니다.", "");
                    return;
                }
            }

            if (_manifest != null && _release != null && NeedsPatch())
            {
                var patched = await RunPatchFlowAsync(token, fromPlay: true);
                if (!patched)
                {
                    if (!token.IsCancellationRequested)
                        SetStatus("패치를 마치지 않아 게임을 실행하지 않았습니다.", "");
                    return;
                }
            }
            else
            {
                AppendLog("패치할 것이 없습니다. 바로 실행합니다.");
            }

            await LaunchGameAsync(token);
            launched = true;
        }
        catch (OperationCanceledException)
        {
            AppendLog("실행을 취소했습니다.");
            SetStatus("취소됨", "");
        }
        catch (GameLaunchException ex)
        {
            FailLaunch(ex.Message);
        }
        catch (MsLoginException ex)
        {
            FailLaunch(ex.Message);
        }
        catch (Exception ex)
        {
            FailLaunch("게임을 실행하지 못했습니다.\n\n" + ex.Message);
        }
        finally
        {
            _cts?.Dispose();
            _cts = null;
            if (!launched)
            {
                SetBusyUi(false);
                UpdateIdleStatus();
            }
        }
    }

    private async Task LaunchGameAsync(CancellationToken token)
    {
        SetStatus("마이크로소프트 로그인 확인 중…", "");
        _session = await AccountService.EnsureSessionAsync(this, AppendLog, token);
        Invalidate();
        token.ThrowIfCancellationRequested();

        SetStatus("게임 준비 중…", "게임 파일과 모드 로더를 확인하는 중…");
        SetProgress(0, false);

        var stageProgress = new Progress<InstallStage>(stage =>
        {
            if (stage.Percent >= 0) SetProgress(stage.Percent, true);
            SetStatus(stage.Stage, stage.Detail);
        });

        var manifest = _manifest
                       ?? throw new GameLaunchException("팩 정보를 읽지 못했습니다. [설정]에서 새로고침한 뒤 다시 시도해 주세요.");

        var ctx = await Task.Run(async () =>
            await GameLauncher.PrepareAsync(manifest, _settings, AppendLog, stageProgress, token), token);
        token.ThrowIfCancellationRequested();

        string? serverIp = null;
        var serverPort = _settings.EffectiveServerPort;
        if (_settings.AutoConnect && !string.IsNullOrWhiteSpace(_settings.EffectiveServerAddress))
            serverIp = _settings.EffectiveServerAddress.Trim();

        SetStatus("게임 실행 중…", serverIp == null ? $"{ctx.VersionName} · 메모리 {ctx.MemoryMb}MB" : $"자동 접속 {serverIp}:{serverPort}");
        SetProgress(100, true);

        var exitMark = Volatile.Read(ref _gameExitCount);
        await GameLauncher.StartAsync(
            ctx,
            _session!,
            serverIp,
            serverPort,
            line => AppendLog("[게임] " + line),
            OnGameExited,
            token);

        if (Volatile.Read(ref _gameExitCount) != exitMark)
        {
            _gameRunning = false;
            SetBusyUi(false);
            SetStatus("게임이 곧바로 종료되었습니다.", "[설정]의 로그를 확인해 주세요.");
            return;
        }

        _gameRunning = true;
        AppendLog("게임을 실행했습니다." + (serverIp == null ? "" : $" ({serverIp}:{serverPort} 자동 접속)"));
        SetStatus("게임 실행 중", "");
        SetProgress(100, false);
        SetBusyUi(false);
        Invalidate();

        if (_settings.HideWhilePlaying)
        {
            AppendLog("게임이 끝나면 이 창이 다시 나타납니다.");
            Hide();
        }
        else
        {
            AppendLog("게임이 끝나면 자동으로 새 버전을 확인합니다.");
        }
    }

    private void FailLaunch(string message)
    {
        var firstLine = message.Split('\n')[0].Trim();
        AppendLog("[오류] " + firstLine);
        SetStatus("게임을 실행하지 못했습니다.", firstLine);
        MessageBox.Show(this, message, PatcherConfig.DisplayServerName, MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }

    private void OnGameExited(ProcessWrapper wrapper)
    {
        int? exitCode = null;
        try { exitCode = wrapper.Process.ExitCode; } catch (Exception) { }
        Interlocked.Increment(ref _gameExitCount);

        if (_closing) return;
        try
        {
            if (IsHandleCreated && InvokeRequired) BeginInvoke(new Action<int?>(AfterGameExit), exitCode);
            else AfterGameExit(exitCode);
        }
        catch (Exception)
        {
            // 창이 닫히는 중이면 무시한다.
        }
    }

    private async void AfterGameExit(int? exitCode)
    {
        try
        {
            _gameRunning = false;
            SetBusyUi(false);

            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();

            AppendLog(exitCode.HasValue ? $"게임이 종료되었습니다 (종료 코드 {exitCode})." : "게임이 종료되었습니다.");

            if (!PatcherConfig.IsConfigured) return;

            SetStatus("새 버전을 확인하는 중…", "");
            var ok = await RefreshReleaseAsync(silent: true);
            if (_closing) return;

            if (ok) UpdateIdleStatus();
            else SetStatus("새 버전을 확인하지 못했어요.", "[설정]에서 새로고침해 주세요.");

            _ = CheckServerAsync();
        }
        catch (Exception ex)
        {
            AppendLog("[안내] 게임 종료 후 확인 중 문제가 생겼습니다: " + ex.Message);
        }
    }

    // ─────────────────────────────────────────── 설정

    private async void OpenSettings_Click(object? sender, EventArgs e)
    {
        if (_busy || _gameRunning) return;

        var my = _state?.Version ?? PatcherConfig.AppVersion;
        var latest = _manifest?.Version ?? "확인 실패";

        using var dialog = new SettingsForm(_settings, my, latest, _logLines.ToArray());
        if (dialog.ShowDialog(this) != DialogResult.OK) return;

        _settings = LauncherSettings.Load();
        AppendLog($"설정을 저장했습니다. (메모리 {_settings.EffectiveRamMb}MB" +
                  (_settings.AutoConnect ? $", 자동 접속 {_settings.EffectiveServerAddress}:{_settings.EffectiveServerPort}" : ", 자동 접속 꺼짐") +
                  (_settings.HideWhilePlaying ? ", 실행 중 창 숨김" : "") + ")");

        _ = CheckServerAsync();

        if (dialog.RequestPatch)
        {
            RunManualPatchAsync();
            return;
        }

        if (dialog.RequestRefresh)
        {
            await CheckLatestAsync();
            return;
        }

        UpdateIdleStatus();
        Invalidate();
    }

    // ─────────────────────────────────────────── 로그

    private void AppendLog(string message)
    {
        _logLines.Add($"[{DateTime.Now:HH:mm:ss}] {message}");
        if (_logLines.Count > 600) _logLines.RemoveRange(0, _logLines.Count - 600);

        if (_closing) return;
        try
        {
            Debug.WriteLine(message);
        }
        catch (Exception)
        {
            // 로그 실패가 실행을 막지 않는다.
        }
    }
}
