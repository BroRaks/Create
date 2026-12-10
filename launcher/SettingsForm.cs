namespace PackPatcher;

/// <summary>
/// 설정 창 — 예전 메인 화면에 있던 게임 폴더·버전·로그·수동 패치를 모두 여기로 모았다.
/// 메모리·자동 접속·창 숨김·자바 경로도 여기서 바꾼다.
/// </summary>
public sealed class SettingsForm : Form
{
    private static readonly Color Back = Color.FromArgb(23, 25, 31);
    private static readonly Color Panel = Color.FromArgb(31, 34, 41);
    private static readonly Color Line = Color.FromArgb(54, 58, 67);
    private static readonly Color TextMain = Color.FromArgb(238, 233, 224);
    private static readonly Color TextSub = Color.FromArgb(168, 163, 154);
    private static readonly Color Accent = Color.FromArgb(232, 174, 98);

    private readonly TrackBar _ram = new();
    private readonly Label _ramValue = new();
    private readonly CheckBox _autoConnect = new();
    private readonly TextBox _serverAddress = new();
    private readonly TextBox _serverPort = new();
    private readonly CheckBox _hideWhilePlaying = new();
    private readonly TextBox _javaPath = new();
    private readonly TextBox _log = new();

    private readonly LauncherSettings _settings;
    private readonly string _myVersion;
    private readonly string _latestVersion;

    /// <summary>저장 뒤 메인 화면에 "새로고침"을 부탁한다.</summary>
    public bool RequestRefresh { get; private set; }

    /// <summary>저장 뒤 메인 화면에 "패치하기"를 부탁한다.</summary>
    public bool RequestPatch { get; private set; }

    public SettingsForm(LauncherSettings current, string myVersion, string latestVersion, IReadOnlyList<string> logLines)
    {
        _settings = current;
        _myVersion = myVersion;
        _latestVersion = latestVersion;

        InitializeUi();
        FillLog(logLines);
        LoadValues();
    }

    private void InitializeUi()
    {
        SuspendLayout();

        Text = "설정";
        ClientSize = new Size(560, 660);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterParent;
        Font = new Font("Malgun Gothic", 9F);
        BackColor = Back;
        ForeColor = TextMain;
        DoubleBuffered = true;

        var y = 18;

        // ── 버전
        SectionTitle("버전", 18, y);
        y += 30;

        var myLabel = new Label
        {
            Text = "내 버전   " + _myVersion,
            Location = new Point(24, y),
            Size = new Size(220, 20),
            ForeColor = TextSub
        };

        var latestLabel = new Label
        {
            Text = "최신 버전   " + _latestVersion,
            Location = new Point(250, y),
            Size = new Size(280, 20),
            ForeColor = TextSub
        };

        y += 30;

        var btnRefresh = MakeButton("새로고침", 24, y, 104, 30);
        btnRefresh.Click += (_, _) =>
        {
            if (!SaveValues()) return;
            RequestRefresh = true;
            DialogResult = DialogResult.OK;
            Close();
        };

        var btnPatch = MakeButton("패치하기", 136, y, 104, 30);
        btnPatch.Click += (_, _) =>
        {
            if (!SaveValues()) return;
            RequestPatch = true;
            DialogResult = DialogResult.OK;
            Close();
        };

        var folder = GameFiles.GameDir;
        var btnFolder = MakeButton("게임 폴더 열기", 248, y, 140, 30);
        btnFolder.Click += (_, _) => OpenFolder(folder);

        y += 40;

        var folderLabel = new Label
        {
            Text = folder,
            Location = new Point(24, y),
            Size = new Size(510, 20),
            ForeColor = Color.FromArgb(140, 136, 128),
            Font = new Font("Consolas", 8.5F),
            AutoEllipsis = true
        };

        y += 34;

        // ── 메모리
        SectionTitle("메모리 (RAM)", 18, y);
        y += 30;

        var totalMb = TotalSystemRamMb();
        var maxSteps = MaxRamMb(totalMb) / 512;

        _ram.Location = new Point(20, y);
        _ram.Size = new Size(376, 45);
        _ram.Minimum = 2; // 1.0 GB (512MB * 2)
        _ram.Maximum = maxSteps;
        _ram.TickFrequency = 2; // 1.0 GB 눈금
        _ram.SmallChange = 1;   // 0.5 GB 단위
        _ram.LargeChange = 2;   // 1.0 GB 단위
        _ram.BackColor = Back;
        var initialSteps = (int)Math.Round(_settings.EffectiveRamMb / 512.0);
        _ram.Value = Math.Clamp(initialSteps, _ram.Minimum, _ram.Maximum);
        _ram.ValueChanged += (_, _) => UpdateRamLabel();

        _ramValue.Location = new Point(402, y + 6);
        _ramValue.Size = new Size(134, 20);
        _ramValue.TextAlign = ContentAlignment.MiddleRight;
        _ramValue.ForeColor = Accent;
        UpdateRamLabel();

        y += 50;

        var pcRamInfo = new Label
        {
            Text = $"이 PC 메모리: {totalMb / 1024.0:0.#} GB  ·  할당 가능 최대: {maxSteps * 0.5:0.#} GB (0.5 GB 단위)",
            Location = new Point(24, y),
            Size = new Size(510, 18),
            ForeColor = Color.FromArgb(148, 144, 136),
            Font = new Font("Malgun Gothic", 8.5F)
        };

        y += 30;

        // ── 서버
        SectionTitle("서버", 18, y);
        y += 30;

        _autoConnect.Text = "게임을 켜면 서버에 자동 접속";
        _autoConnect.Location = new Point(22, y);
        _autoConnect.Size = new Size(280, 24);
        _autoConnect.ForeColor = TextMain;
        _autoConnect.FlatStyle = FlatStyle.Flat;
        _autoConnect.CheckedChanged += (_, _) => UpdateEnabled();

        y += 30;

        _serverAddress.Location = new Point(24, y);
        _serverAddress.Size = new Size(300, 26);
        StyleInput(_serverAddress);

        var colon = new Label
        {
            Text = ":",
            Location = new Point(330, y + 3),
            Size = new Size(10, 20),
            ForeColor = TextSub
        };

        _serverPort.Location = new Point(342, y);
        _serverPort.Size = new Size(80, 26);
        StyleInput(_serverPort);

        y += 38;

        _hideWhilePlaying.Text = "게임이 실행되는 동안 런처 창 숨기기";
        _hideWhilePlaying.Location = new Point(22, y);
        _hideWhilePlaying.Size = new Size(400, 24);
        _hideWhilePlaying.ForeColor = TextMain;
        _hideWhilePlaying.FlatStyle = FlatStyle.Flat;

        y += 36;

        // ── Java
        SectionTitle("Java", 18, y);
        y += 28;

        var javaHint = new Label
        {
            Text = "비우면 자동으로 찾고, 없으면 내려받습니다.",
            Location = new Point(126, y + 2),
            Size = new Size(410, 18),
            ForeColor = Color.FromArgb(128, 124, 116),
            Font = new Font("Malgun Gothic", 8F)
        };

        y += 24;

        _javaPath.Location = new Point(24, y);
        _javaPath.Size = new Size(390, 26);
        StyleInput(_javaPath);

        var btnJava = MakeButton("찾기", 422, y - 1, 56, 28);
        btnJava.Click += (_, _) =>
        {
            using var dialog = new OpenFileDialog
            {
                Title = "자바 실행 파일을 고르세요 (javaw.exe 또는 java.exe)",
                Filter = "자바 실행 파일|javaw.exe;java.exe|모든 파일|*.*"
            };
            if (dialog.ShowDialog(this) == DialogResult.OK) _javaPath.Text = dialog.FileName;
        };

        var btnJavaAuto = MakeButton("자동", 484, y - 1, 56, 28);
        btnJavaAuto.Click += (_, _) => _javaPath.Text = "";

        y += 38;

        // ── 로그
        SectionTitle("로그", 18, y);
        y += 28;

        _log.Multiline = true;
        _log.ReadOnly = true;
        _log.ScrollBars = ScrollBars.Vertical;
        _log.WordWrap = true;
        _log.Location = new Point(24, y);
        _log.Size = new Size(512, 96);
        _log.BackColor = Color.FromArgb(18, 19, 24);
        _log.ForeColor = Color.FromArgb(176, 172, 162);
        _log.BorderStyle = BorderStyle.FixedSingle;
        _log.Font = new Font("Consolas", 8F);

        y += 108;

        // ── 로그 공유 / 저장 / 닫기
        var btnShareLog = MakeButton("로그 공유", 24, y, 104, 34);
        btnShareLog.Click += (_, _) => ShareLogToGitHub();

        var btnSave = MakeButton("저장", 348, y, 92, 34, accent: true);
        btnSave.Click += (_, _) =>
        {
            if (!SaveValues()) return;
            DialogResult = DialogResult.OK;
            Close();
        };

        var btnCancel = MakeButton("닫기", 448, y, 88, 34);
        btnCancel.Click += (_, _) =>
        {
            DialogResult = DialogResult.Cancel;
            Close();
        };

        Controls.AddRange(new Control[]
        {
            myLabel, latestLabel, folderLabel,
            _ram, _ramValue, pcRamInfo, _autoConnect, _serverAddress, colon, _serverPort, _hideWhilePlaying,
            javaHint, _javaPath, btnJava, btnJavaAuto, _log, btnShareLog, btnSave, btnCancel
        });

        AcceptButton = btnSave;
        CancelButton = btnCancel;

        ResumeLayout(false);
    }

    private readonly List<Label> _sectionTitles = new();

    private Label SectionTitle(string text, int x, int y)
    {
        var label = new Label
        {
            Text = text,
            Location = new Point(x, y),
            Size = new Size(500, 20),
            Font = new Font("Malgun Gothic", 10F, FontStyle.Bold),
            ForeColor = Accent
        };
        _sectionTitles.Add(label);
        Controls.Add(label);
        return label;
    }

    private Button MakeButton(string text, int x, int y, int w, int h, bool accent = false)
    {
        var button = new Button
        {
            Text = text,
            Location = new Point(x, y),
            Size = new Size(w, h),
            FlatStyle = FlatStyle.Flat,
            BackColor = accent ? Accent : Panel,
            ForeColor = accent ? Color.FromArgb(43, 26, 8) : TextMain,
            Font = new Font("Malgun Gothic", 9F, accent ? FontStyle.Bold : FontStyle.Regular),
            UseVisualStyleBackColor = false
        };
        button.FlatAppearance.BorderColor = accent ? Color.FromArgb(248, 206, 142) : Line;
        button.FlatAppearance.BorderSize = 1;
        Controls.Add(button);
        return button;
    }

    private static void StyleInput(TextBox box)
    {
        box.BackColor = Color.FromArgb(18, 19, 24);
        box.ForeColor = TextMain;
        box.BorderStyle = BorderStyle.FixedSingle;
    }

    private void FillLog(IReadOnlyList<string> lines)
    {
        var tail = lines.Count > 200 ? lines.Skip(lines.Count - 200) : lines;
        _log.Text = string.Join("\r\n", tail);
        _log.SelectionStart = _log.TextLength;
        _log.ScrollToCaret();
    }

    private void LoadValues()
    {
        _autoConnect.Checked = _settings.AutoConnect;
        _serverAddress.Text = _settings.EffectiveServerAddress;
        _serverPort.Text = _settings.EffectiveServerPort.ToString();
        _hideWhilePlaying.Checked = _settings.HideWhilePlaying;
        _javaPath.Text = _settings.JavaPath ?? "";
        UpdateEnabled();
    }

    private void UpdateEnabled()
    {
        _serverAddress.Enabled = _autoConnect.Checked;
        _serverPort.Enabled = _autoConnect.Checked;
    }

    private void OpenFolder(string path)
    {
        try
        {
            Directory.CreateDirectory(path);
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"\"{path}\"")
            {
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "폴더를 열지 못했습니다.\n" + ex.Message, "설정",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private bool SaveValues()
    {
        var portText = _serverPort.Text.Trim();
        var port = _settings.EffectiveServerPort;
        if (int.TryParse(portText, out var parsed) && parsed > 0 && parsed <= 65535)
        {
            port = parsed;
        }
        else if (!string.IsNullOrWhiteSpace(portText))
        {
            MessageBox.Show(this, "포트는 1~65535 사이 숫자로 적어 주세요.", "설정",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return false;
        }

        _settings.RamMb = _ram.Value * 512;
        _settings.RamCustom = true;
        _settings.AutoConnect = _autoConnect.Checked;
        _settings.ServerAddress = _serverAddress.Text.Trim();
        _settings.ServerPort = port;
        _settings.HideWhilePlaying = _hideWhilePlaying.Checked;
        _settings.JavaPath = string.IsNullOrWhiteSpace(_javaPath.Text) ? null : _javaPath.Text.Trim();
        _settings.Save();
        return true;
    }

    private void UpdateRamLabel()
    {
        var mb = _ram.Value * 512;
        _ramValue.Text = $"{mb / 1024.0:0.0} GB ({mb:N0} MB)";
    }

    private void ShareLogToGitHub()
    {
        try
        {
            var sb = new System.Text.StringBuilder();
            var totalMb = TotalSystemRamMb();
            var allocMb = _ram.Value * 512;
            sb.AppendLine($"- **런처 버전**: `{_myVersion}` (최신 `{_latestVersion}`)");
            sb.AppendLine($"- **PC 메모리**: {totalMb / 1024.0:0.#} GB / **할당**: {allocMb / 1024.0:0.0} GB ({allocMb} MB)");
            sb.AppendLine($"- **서버**: `{_serverAddress.Text.Trim()}:{_serverPort.Text.Trim()}`");
            sb.AppendLine();

            if (!string.IsNullOrWhiteSpace(_log.Text))
            {
                sb.AppendLine("### 런처 로그");
                sb.AppendLine("```text");
                sb.AppendLine(_log.Text.Trim());
                sb.AppendLine("```");
                sb.AppendLine();
            }

            var mcLatest = Path.Combine(GameFiles.GameDir, "logs", "latest.log");
            if (File.Exists(mcLatest))
            {
                var tail = ReadTailLines(mcLatest, 100);
                if (!string.IsNullOrWhiteSpace(tail))
                {
                    sb.AppendLine("### 마인크래프트 latest.log (최근 100줄)");
                    sb.AppendLine("```text");
                    sb.AppendLine(tail);
                    sb.AppendLine("```");
                    sb.AppendLine();
                }
            }

            var kubeClient = Path.Combine(GameFiles.GameDir, "logs", "kubejs", "client.log");
            if (File.Exists(kubeClient))
            {
                var tail = ReadTailLines(kubeClient, 60);
                if (!string.IsNullOrWhiteSpace(tail))
                {
                    sb.AppendLine("### KubeJS client.log (최근 60줄)");
                    sb.AppendLine("```text");
                    sb.AppendLine(tail);
                    sb.AppendLine("```");
                }
            }

            var fullText = sb.ToString();
            var logDir = Path.Combine(AppPaths.LocalFolder, "logs");
            Directory.CreateDirectory(logDir);
            var savedFile = Path.Combine(logDir, $"issue-log-{DateTime.Now:yyyyMMdd-HHmmss}.txt");
            File.WriteAllText(savedFile, fullText);

            Clipboard.SetText(fullText);

            var title = $"[로그 공유] v{_myVersion} ({DateTime.Now:MM-dd HH:mm})";
            var urlBody = fullText.Length <= 4200
                ? fullText
                : fullText[..3800] + "\n...\n\n> 전체 로그는 클립보드에 복사되어 있습니다. 여기에 `Ctrl+V`로 붙여넣어 주세요!";

            var url = $"https://github.com/BroRaks/Create/issues/new?title={Uri.EscapeDataString(title)}&body={Uri.EscapeDataString(urlBody)}";
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true });

            MessageBox.Show(this,
                $"GitHub 이슈 작성 창을 열었고, 전체 로그를 클립보드에 복사했습니다.\n(파일 저장: {savedFile})",
                "로그 공유",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "로그를 공유하는 중 문제가 생겼습니다.\n" + ex.Message, "로그 공유",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static string ReadTailLines(string path, int maxLines)
    {
        try
        {
            using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
            using var sr = new StreamReader(fs);
            var lines = new Queue<string>(maxLines + 1);
            while (sr.ReadLine() is { } line)
            {
                if (lines.Count >= maxLines) lines.Dequeue();
                lines.Enqueue(line);
            }
            return string.Join("\n", lines);
        }
        catch
        {
            return "";
        }
    }

    private static long TotalSystemRamMb()
    {
        long totalMb = 0;
        try
        {
            totalMb = GC.GetGCMemoryInfo().TotalAvailableMemoryBytes / (1024 * 1024);
        }
        catch (Exception) { }

        return totalMb > 0 ? totalMb : 8192;
    }

    private static int MaxRamMb(long totalMb)
    {
        var cap = (int)Math.Min(32768, Math.Max(8192, totalMb * 3 / 4));
        return cap - (cap % 512);
    }
}
