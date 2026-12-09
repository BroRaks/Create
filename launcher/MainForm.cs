using System.Diagnostics;
using System.Text;
using CmlLib.Core;
using CmlLib.Core.Installers;
using CmlLib.Core.ProcessBuilder;

namespace PackPatcher;

public sealed class MainForm : Form
{
    private readonly ComboBox _instanceCombo = new();
    private readonly Button _btnBrowse = new();
    private readonly Button _btnPatch = new();
    private readonly Button _btnPlay = new();
    private readonly Button _btnFolder = new();
    private readonly Button _btnCurseForge = new();
    private readonly Button _btnRefresh = new();
    private readonly Button _btnSettings = new();
    private readonly Button _btnLogout = new();
    private readonly Label _myVersion = new();
    private readonly Label _latestVersion = new();
    private readonly Label _updateBadge = new();
    private readonly Label _status = new();
    private readonly Label _detail = new();
    private readonly Label _footer = new();
    private readonly Label _accountLabel = new();
    private readonly Label _serverAddressLabel = new();
    private readonly Label _serverState = new();
    private readonly Label _serverMotd = new();
    private readonly LinkLabel _serverRefresh = new();
    private readonly TextBox _notes = new();
    private readonly ProgressBar _progress = new();
    private readonly TextBox _log = new();
    private readonly ToolTip _toolTip = new();

    private ReleaseInfo? _release;
    private PackManifest? _manifest;
    private LocalState? _state;
    private LauncherSettings _settings = new();
    private CancellationTokenSource? _cts;
    private MsSession? _session;
    private bool _busy;
    private bool _populating;
    private bool _gameRunning;
    private bool _closing;
    private int _pingSeq;
    private int _gameExitCount;

    private const int ContentWidth = 460;
    private const int SideX = 500;
    private const int SideWidth = 260;

    public MainForm()
    {
        InitializeUi();

        Load += MainForm_Load;
        FormClosing += (_, _) =>
        {
            _closing = true;
            try { _cts?.Cancel(); } catch (Exception) { }
        };
    }

    // ─────────────────────────────────────────── UI

    private void InitializeUi()
    {
        SuspendLayout();

        Text = PatcherConfig.DisplayServerName + " 패처";
        ClientSize = new Size(800, 724);
        MinimumSize = new Size(816, 764);
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Malgun Gothic", 9F);
        BackColor = Color.FromArgb(250, 250, 252);
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F, 96F);

        var title = new Label
        {
            Text = PatcherConfig.DisplayServerName + " 패처",
            Font = new Font("Malgun Gothic", 15F, FontStyle.Bold),
            ForeColor = Color.FromArgb(30, 32, 40),
            Location = new Point(20, 12),
            Size = new Size(ContentWidth, 30)
        };

        var subtitle = new Label
        {
            Text = "[게임 시작] 한 번이면 버전 확인 → 패치 → 게임 실행까지 됩니다. (관리자 권한 필요 없음)",
            ForeColor = Color.FromArgb(110, 114, 128),
            Location = new Point(20, 44),
            Size = new Size(ContentWidth, 20)
        };

        var instanceGroup = new GroupBox
        {
            Text = "커스포지 인스턴스",
            Location = new Point(20, 72),
            Size = new Size(ContentWidth, 80)
        };

        _instanceCombo.DropDownStyle = ComboBoxStyle.DropDownList;
        _instanceCombo.Location = new Point(12, 24);
        _instanceCombo.Size = new Size(instanceGroup.Width - 164, 26);
        _instanceCombo.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
        _instanceCombo.DropDownWidth = 640;
        _instanceCombo.SelectedIndexChanged += (_, _) =>
        {
            if (_populating) return;
            UpdateMyVersion();
            RememberSelectedInstance();
            UpdateReadyStatus();
            _toolTip.SetToolTip(_instanceCombo, SelectedInstancePath() ?? "");
        };

        _btnBrowse.Text = "다른 폴더…";
        _btnBrowse.Location = new Point(instanceGroup.Width - 144, 23);
        _btnBrowse.Size = new Size(132, 28);
        _btnBrowse.Anchor = AnchorStyles.Top | AnchorStyles.Right;
        _btnBrowse.Click += BtnBrowse_Click;

        instanceGroup.Controls.Add(_instanceCombo);
        instanceGroup.Controls.Add(_btnBrowse);

        var versionGroup = new GroupBox
        {
            Text = "버전",
            Location = new Point(20, 158),
            Size = new Size(ContentWidth, 74)
        };

        _myVersion.Text = "내 버전: -";
        _myVersion.Location = new Point(14, 24);
        _myVersion.Size = new Size(220, 20);

        _latestVersion.Text = "최신 버전: -";
        _latestVersion.Location = new Point(14, 46);
        _latestVersion.Size = new Size(220, 20);

        _updateBadge.Text = "";
        _updateBadge.Visible = false;
        _updateBadge.Font = new Font("Malgun Gothic", 8.5F, FontStyle.Bold);
        _updateBadge.ForeColor = Color.FromArgb(200, 60, 60);
        _updateBadge.TextAlign = ContentAlignment.MiddleRight;
        _updateBadge.Location = new Point(240, 26);
        _updateBadge.Size = new Size(206, 20);

        versionGroup.Controls.Add(_myVersion);
        versionGroup.Controls.Add(_latestVersion);
        versionGroup.Controls.Add(_updateBadge);

        _status.Text = "준비 중…";
        _status.Font = new Font("Malgun Gothic", 9.5F, FontStyle.Bold);
        _status.ForeColor = Color.FromArgb(30, 32, 40);
        _status.Location = new Point(20, 238);
        _status.Size = new Size(ContentWidth, 22);

        _progress.Location = new Point(20, 262);
        _progress.Size = new Size(ContentWidth, 16);
        _progress.Minimum = 0;
        _progress.Maximum = 100;
        _progress.Style = ProgressBarStyle.Continuous;

        _detail.Text = "";
        _detail.ForeColor = Color.FromArgb(110, 114, 128);
        _detail.Location = new Point(20, 282);
        _detail.Size = new Size(ContentWidth, 18);

        _log.Multiline = true;
        _log.ReadOnly = true;
        _log.ScrollBars = ScrollBars.Vertical;
        _log.BackColor = Color.FromArgb(244, 245, 248);
        _log.ForeColor = Color.FromArgb(60, 64, 72);
        _log.Font = new Font("Malgun Gothic", 8.5F);
        _log.Location = new Point(20, 304);
        _log.Size = new Size(ContentWidth, 234);
        _log.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;

        _btnPlay.Text = "게임 시작";
        _btnPlay.Font = new Font("Malgun Gothic", 11.5F, FontStyle.Bold);
        _btnPlay.BackColor = Color.FromArgb(36, 120, 220);
        _btnPlay.ForeColor = Color.White;
        _btnPlay.FlatStyle = FlatStyle.Flat;
        _btnPlay.FlatAppearance.BorderSize = 0;
        _btnPlay.Location = new Point(20, 548);
        _btnPlay.Size = new Size(180, 46);
        _btnPlay.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnPlay.Click += BtnPlay_Click;

        _btnPatch.Text = "패치하기";
        _btnPatch.Location = new Point(208, 552);
        _btnPatch.Size = new Size(120, 38);
        _btnPatch.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnPatch.Click += BtnPatch_Click;

        _btnRefresh.Text = "새로고침";
        _btnRefresh.Location = new Point(336, 552);
        _btnRefresh.Size = new Size(144, 38);
        _btnRefresh.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnRefresh.Click += async (_, _) => await CheckLatestAsync();
        _toolTip.SetToolTip(_btnRefresh, "최신 버전을 다시 확인합니다.");

        _btnFolder.Text = "폴더 열기";
        _btnFolder.Location = new Point(20, 602);
        _btnFolder.Size = new Size(110, 32);
        _btnFolder.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnFolder.Click += BtnFolder_Click;

        _btnCurseForge.Text = "CurseForge 열기";
        _btnCurseForge.Location = new Point(138, 602);
        _btnCurseForge.Size = new Size(130, 32);
        _btnCurseForge.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnCurseForge.Click += BtnCurseForge_Click;

        _btnLogout.Text = "로그아웃";
        _btnLogout.Location = new Point(276, 602);
        _btnLogout.Size = new Size(92, 32);
        _btnLogout.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnLogout.Click += BtnLogout_Click;

        _btnSettings.Text = "설정";
        _btnSettings.Location = new Point(376, 602);
        _btnSettings.Size = new Size(84, 32);
        _btnSettings.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnSettings.Click += BtnSettings_Click;

        _accountLabel.Text = "계정: 로그인 안 됨";
        _accountLabel.ForeColor = Color.FromArgb(110, 114, 128);
        _accountLabel.Location = new Point(20, 640);
        _accountLabel.Size = new Size(ContentWidth, 20);
        _accountLabel.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;

        _footer.Text = "패치는 GitHub(https)에서만 받고, 파일 해시가 틀리면 설치하지 않습니다.\n" +
                       "메모리·자동 접속·창 숨김은 [설정]에서 바꿀 수 있습니다.";
        _footer.ForeColor = Color.FromArgb(140, 144, 156);
        _footer.Font = new Font("Malgun Gothic", 8F);
        _footer.Location = new Point(20, 664);
        _footer.Size = new Size(ContentWidth, 36);
        _footer.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;

        // ── 오른쪽: 서버 상태 + 패치노트
        var serverGroup = new GroupBox
        {
            Text = "서버 상태",
            Location = new Point(SideX, 72),
            Size = new Size(SideWidth, 104)
        };

        _serverAddressLabel.Text = "-";
        _serverAddressLabel.Location = new Point(12, 22);
        _serverAddressLabel.Size = new Size(SideWidth - 80, 18);
        _serverAddressLabel.Font = new Font("Consolas", 8.5F);

        _serverRefresh.Text = "새로고침";
        _serverRefresh.Location = new Point(SideWidth - 68, 22);
        _serverRefresh.Size = new Size(56, 18);
        _serverRefresh.LinkClicked += (_, _) => StartServerPing();

        _serverState.Text = "서버: -";
        _serverState.Font = new Font("Malgun Gothic", 9F, FontStyle.Bold);
        _serverState.Location = new Point(12, 42);
        _serverState.Size = new Size(SideWidth - 24, 20);

        _serverMotd.Text = "";
        _serverMotd.ForeColor = Color.FromArgb(120, 124, 138);
        _serverMotd.Font = new Font("Malgun Gothic", 8F);
        _serverMotd.Location = new Point(12, 64);
        _serverMotd.Size = new Size(SideWidth - 24, 32);

        serverGroup.Controls.Add(_serverAddressLabel);
        serverGroup.Controls.Add(_serverRefresh);
        serverGroup.Controls.Add(_serverState);
        serverGroup.Controls.Add(_serverMotd);

        var notesGroup = new GroupBox
        {
            Text = "패치노트",
            Location = new Point(SideX, 186),
            Size = new Size(SideWidth, 516)
        };

        _notes.Multiline = true;
        _notes.ReadOnly = true;
        _notes.ScrollBars = ScrollBars.Vertical;
        _notes.WordWrap = true;
        _notes.BackColor = Color.FromArgb(248, 249, 251);
        _notes.ForeColor = Color.FromArgb(60, 64, 72);
        _notes.Font = new Font("Malgun Gothic", 8.5F);
        _notes.Location = new Point(10, 22);
        _notes.Size = new Size(SideWidth - 20, 484);
        _notes.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;
        _notes.Text = "최신 버전을 확인하면 여기에 패치노트가 표시됩니다.";

        notesGroup.Controls.Add(_notes);

        Controls.Add(title);
        Controls.Add(subtitle);
        Controls.Add(instanceGroup);
        Controls.Add(versionGroup);
        Controls.Add(_status);
        Controls.Add(_progress);
        Controls.Add(_detail);
        Controls.Add(_log);
        Controls.Add(_btnPlay);
        Controls.Add(_btnPatch);
        Controls.Add(_btnRefresh);
        Controls.Add(_btnFolder);
        Controls.Add(_btnCurseForge);
        Controls.Add(_btnLogout);
        Controls.Add(_btnSettings);
        Controls.Add(_accountLabel);
        Controls.Add(_footer);
        Controls.Add(serverGroup);
        Controls.Add(notesGroup);

        ResumeLayout(false);
    }

    private sealed class InstanceItem
    {
        public InstanceItem(string label, string path)
        {
            Label = label;
            Path = path;
        }

        public string Label { get; }
        public string Path { get; }

        public override string ToString() => Label;
    }

    // ─────────────────────────────────────────── 시작

    private async void MainForm_Load(object? sender, EventArgs e)
    {
        AppendLog($"{PatcherConfig.DisplayServerName} 패처 v1.2");
        AppendLog("패치 전에 CurseForge 를 꺼 두면 파일 잠김 없이 깔끔하게 끝납니다.");

        _settings = LauncherSettings.Load();
        LoadSession();

        var settings = AppSettings.Load();
        RefreshInstanceList(settings.InstancePath);

        StartServerPing();

        if (!PatcherConfig.IsConfigured)
        {
            _status.Text = "설정이 필요합니다: PatcherConfig.cs 의 GithubOwner / GithubRepo";
            _latestVersion.Text = "최신 버전: -";
            _btnPatch.Enabled = false;
            _btnPlay.Enabled = false;
            AppendLog("[안내] launcher/PatcherConfig.cs 위쪽 두 줄을 본인 GitHub 아이디/저장소로 바꾸고 다시 빌드해 주세요.");
            return;
        }

        // 창이 뜨자마자 조용히 최신 버전을 확인한다.
        await RefreshReleaseAsync(silent: true);
    }

    private void RefreshInstanceList(string? savedPath)
    {
        _populating = true;
        _instanceCombo.Items.Clear();

        var found = InstanceFinder.FindAll();
        foreach (var instance in found)
            _instanceCombo.Items.Add(new InstanceItem($"{instance.Name}   ({instance.Path})", instance.Path));

        if (!string.IsNullOrWhiteSpace(savedPath) && Directory.Exists(savedPath))
        {
            var savedIsListed = found.Any(f => string.Equals(Path.GetFullPath(f.Path), Path.GetFullPath(savedPath), StringComparison.OrdinalIgnoreCase));
            if (!savedIsListed)
                _instanceCombo.Items.Add(new InstanceItem($"(직접 고른 폴더)   {savedPath}", savedPath));
        }

        if (_instanceCombo.Items.Count > 0)
        {
            var index = 0;
            if (!string.IsNullOrWhiteSpace(savedPath))
            {
                for (var i = 0; i < _instanceCombo.Items.Count; i++)
                {
                    if (_instanceCombo.Items[i] is InstanceItem item &&
                        string.Equals(Path.GetFullPath(item.Path), Path.GetFullPath(savedPath), StringComparison.OrdinalIgnoreCase))
                    {
                        index = i;
                        break;
                    }
                }
            }
            else if (!string.IsNullOrWhiteSpace(PatcherConfig.SuggestedInstanceName))
            {
                // 설정에 적어 둔 인스턴스 이름과 같은 폴더를 먼저 골라 준다
                for (var i = 0; i < _instanceCombo.Items.Count; i++)
                {
                    if (_instanceCombo.Items[i] is InstanceItem item &&
                        string.Equals(Path.GetFileName(item.Path.TrimEnd(Path.DirectorySeparatorChar)), PatcherConfig.SuggestedInstanceName.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        index = i;
                        break;
                    }
                }
            }
            _instanceCombo.SelectedIndex = index;
        }

        _populating = false;

        UpdateMyVersion();
        RememberSelectedInstance();

        if (_instanceCombo.Items.Count == 0)
        {
            _status.Text = "커스포지 인스턴스를 찾지 못했습니다. [다른 폴더…] 로 직접 골라 주세요.";
            AppendLog("[안내] 보통 C:\\Users\\<이름>\\curseforge\\minecraft\\Instances 안에 인스턴스 폴더가 있습니다.");
        }
        else
        {
            AppendLog($"인스턴스 {_instanceCombo.Items.Count}개를 찾았습니다.");
        }
    }

    private string? SelectedInstancePath()
    {
        if (_instanceCombo.SelectedItem is InstanceItem item && Directory.Exists(item.Path))
            return item.Path;
        return null;
    }

    private void UpdateMyVersion()
    {
        var dir = SelectedInstancePath();
        if (dir == null)
        {
            _state = null;
            _myVersion.Text = "내 버전: -";
            UpdateUpdateBadge();
            return;
        }

        _state = LocalState.TryLoad(dir);
        _myVersion.Text = "내 버전: " + (string.IsNullOrWhiteSpace(_state?.Version) ? "기록 없음" : _state!.Version);
        UpdateUpdateBadge();
    }

    private void UpdateReadyStatus()
    {
        if (!PatcherConfig.IsConfigured || _manifest == null) return;
        if (SelectedInstancePath() == null)
        {
            _status.Text = "인스턴스 폴더를 먼저 골라 주세요.";
            return;
        }
        if (_busy || _gameRunning) return;

        if (!string.IsNullOrWhiteSpace(_state?.Version) &&
            string.Equals(_state!.Version, _manifest.Version, StringComparison.OrdinalIgnoreCase))
            _status.Text = "이미 최신 버전입니다. 그래도 [패치하기] 로 파일을 다시 맞출 수 있어요.";
        else
            _status.Text = "패치할 준비가 됐습니다. [게임 시작]을 누르면 패치 후 바로 실행합니다.";
    }

    private void UpdateUpdateBadge()
    {
        var mine = _state?.Version;
        var latest = _manifest?.Version;
        var hasNew = !string.IsNullOrWhiteSpace(latest) &&
                     (string.IsNullOrWhiteSpace(mine) || !string.Equals(mine, latest, StringComparison.OrdinalIgnoreCase));
        _updateBadge.Visible = hasNew;
        _updateBadge.Text = hasNew ? "● 새 업데이트" : "";
    }

    private void RememberSelectedInstance()
    {
        var dir = SelectedInstancePath();
        if (dir == null) return;
        var settings = AppSettings.Load();
        settings.InstancePath = dir;
        settings.Save();
    }

    // ─────────────────────────────────────────── 계정

    private void LoadSession()
    {
        _session = MsSessionStore.Load();
        UpdateAccountLabel();
    }

    private void UpdateAccountLabel()
    {
        if (_session == null)
            _accountLabel.Text = "계정: 로그인 안 됨 (게임 시작을 누르면 로그인합니다)";
        else if (_session.IsUsable)
            _accountLabel.Text = $"계정: {_session.Username}  ·  저장됨";
        else
            _accountLabel.Text = $"계정: {_session.Username}  ·  로그인 만료 (다음에 자동 갱신)";

        _btnLogout.Enabled = _session != null && !_busy && !_gameRunning;
    }

    private void BtnLogout_Click(object? sender, EventArgs e)
    {
        if (MessageBox.Show(this,
                "이 컴퓨터에 저장된 로그인 정보를 지웁니다.\n" +
                "다음에 게임을 시작할 때 마이크로소프트 계정으로 다시 로그인합니다.\n\n계속할까요?",
                "로그아웃", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes)
            return;

        MsSessionStore.Delete();
        _session = null;
        UpdateAccountLabel();
        AppendLog("로그아웃했습니다. 다음 실행 때 마이크로소프트 로그인을 다시 합니다.");
    }

    // ─────────────────────────────────────────── 서버 상태

    private async void StartServerPing()
    {
        var seq = ++_pingSeq;
        var address = _settings.AutoConnect ? _settings.EffectiveServerAddress : "";
        var port = _settings.EffectiveServerPort;

        if (string.IsNullOrWhiteSpace(address))
        {
            _serverAddressLabel.Text = "자동 접속 꺼짐";
            _serverState.Text = "서버: -";
            _serverState.ForeColor = Color.FromArgb(110, 114, 128);
            _serverMotd.Text = "";
            return;
        }

        _serverAddressLabel.Text = $"{address}:{port}";
        _serverState.Text = "서버: 확인 중…";
        _serverState.ForeColor = Color.FromArgb(110, 114, 128);
        _serverMotd.Text = "";

        ServerStatus status;
        try
        {
            status = await ServerPing.PingAsync(address, port, 2000);
        }
        catch (Exception ex)
        {
            status = new ServerStatus(false, 0, 0, "", "", ex.Message);
        }

        if (_closing || seq != _pingSeq) return;

        if (status.Online)
        {
            _serverState.Text = $"서버: 온라인 ({status.OnlinePlayers}/{status.MaxPlayers})";
            _serverState.ForeColor = Color.FromArgb(24, 128, 60);
            _serverMotd.Text = Shorten(status.Motd, 70);
        }
        else
        {
            _serverState.Text = "서버: 확인 불가";
            _serverState.ForeColor = Color.FromArgb(160, 116, 40);
            _serverMotd.Text = "";
        }
    }

    private static string Shorten(string? text, int max)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var clean = text.Replace("\r", " ").Replace("\n", " ").Trim();
        return clean.Length <= max ? clean : clean.Substring(0, max) + "…";
    }

    // ─────────────────────────────────────────── 최신 버전 확인

    private void SetBusy(bool busy, string? statusText = null, bool allowCancel = false)
    {
        _busy = busy;
        _btnPatch.Enabled = (!busy || allowCancel) && !_gameRunning;
        _btnPatch.Text = busy && allowCancel ? "취소" : "패치하기";
        _btnBrowse.Enabled = !busy && !_gameRunning;
        _btnRefresh.Enabled = !busy && !_gameRunning;
        _btnSettings.Enabled = !busy && !_gameRunning;
        _instanceCombo.Enabled = !busy && !_gameRunning;
        _btnPlay.Enabled = !busy && !_gameRunning;
        _btnLogout.Enabled = !busy && !_gameRunning && _session != null;

        if (!busy)
        {
            _btnPatch.Text = "패치하기";
            if (_progress.Value >= 100 && !_gameRunning) _progress.Value = 0;
            _btnPlay.Text = _gameRunning ? "게임 실행 중…" : "게임 시작";
        }

        if (statusText != null) _status.Text = statusText;
        Application.DoEvents();
    }

    private async Task CheckLatestAsync()
    {
        if (!PatcherConfig.IsConfigured) return;

        SetBusy(true, "최신 버전 확인 중…");
        _progress.Value = 0;
        try
        {
            await RefreshReleaseAsync(silent: false);
        }
        finally
        {
            SetBusy(false);
        }
    }

    /// <summary>최신 릴리즈를 조회해 버전·패치노트를 채운다. silent 면 상태 문구를 건드리지 않는다.</summary>
    private async Task<bool> RefreshReleaseAsync(bool silent)
    {
        if (!PatcherConfig.IsConfigured) return false;

        try
        {
            if (!silent)
            {
                _btnRefresh.Enabled = false;
                _status.Text = "최신 버전 확인 중…";
            }

            var release = await GithubClient.GetLatestReleaseAsync(CancellationToken.None);
            var manifest = await GithubClient.DownloadManifestAsync(release, CancellationToken.None);

            _release = release;
            _manifest = manifest;

            _latestVersion.Text = "최신 버전: " + manifest.Version;
            AppendLog($"최신 릴리즈: {release.TagName} · 파일 {manifest.Count}개 · {PatchRunner.FormatBytes(manifest.TotalBytes)}");
            if (!string.IsNullOrWhiteSpace(release.PublishedAt))
                AppendLog($"올라온 시각: {release.PublishedAt}");

            ShowNotes(release);
            UpdateMyVersion();
            UpdateReadyStatus();
            return true;
        }
        catch (Exception ex)
        {
            _release = null;
            _manifest = null;
            _latestVersion.Text = "최신 버전: 확인 실패";
            if (silent)
            {
                AppendLog("[안내] 최신 버전을 확인하지 못했습니다: " + ex.Message);
            }
            else
            {
                _status.Text = "최신 버전을 확인하지 못했어요.";
                AppendLog("[오류] " + ex.Message);
            }
            UpdateUpdateBadge();
            return false;
        }
        finally
        {
            if (!silent) _btnRefresh.Enabled = !_busy;
        }
    }

    private void ShowNotes(ReleaseInfo release)
    {
        if (_closing) return;
        var body = string.IsNullOrWhiteSpace(release.Body) ? "(패치노트가 없습니다)" : release.Body.Trim();
        _notes.Text = body.Replace("\r\n", "\n").Replace("\n", "\r\n");
        _notes.SelectionStart = 0;
        _notes.SelectionLength = 0;
        _notes.ScrollToCaret();
    }

    // ─────────────────────────────────────────── 패치

    private async void BtnPatch_Click(object? sender, EventArgs e)
    {
        if (_cts != null)
        {
            AppendLog("취소를 요청했습니다. 잠시만 기다려 주세요…");
            _cts.Cancel();
            return;
        }

        if (_busy || _gameRunning) return;

        if (_manifest == null || _release == null)
        {
            await CheckLatestAsync();
            if (_manifest == null) return;
        }

        var instanceDir = SelectedInstancePath();
        if (instanceDir == null)
        {
            MessageBox.Show(this, "커스포지 인스턴스 폴더를 먼저 골라 주세요.", PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        _cts = new CancellationTokenSource();
        try
        {
            await RunPatchFlowAsync(instanceDir, _cts.Token, fromPlay: false);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다. 인스턴스는 패치 전 상태 그대로입니다.");
            _status.Text = "취소됨";
            _detail.Text = "";
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            MessageBox.Show(this, "패치 중 예상하지 못한 문제가 생겼습니다.\n\n" + ex.Message,
                PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally
        {
            _cts?.Dispose();
            _cts = null;
            SetBusy(false);
        }
    }

    /// <summary>패치 흐름 그대로(비교 → 확인 → 다운로드/해시검증/백업 → 적용). 성공하면 true.</summary>
    private async Task<bool> RunPatchFlowAsync(string instanceDir, CancellationToken token, bool fromPlay)
    {
        var manifest = _manifest!;
        var release = _release!;
        var stateBefore = LocalState.TryLoad(instanceDir);

        SetBusy(true, "내 파일과 비교하는 중…", allowCancel: true);
        _progress.Value = 0;
        _detail.Text = "로컬 파일 해시를 확인하고 있습니다.";

        PatchPlan plan;
        try
        {
            plan = await Task.Run(() => PatchPlanner.Build(instanceDir, manifest, stateBefore, AppendLog, token), token);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다.");
            _detail.Text = "";
            return false;
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            MessageBox.Show(this, "비교 중 문제가 생겼습니다.\n\n" + ex.Message, PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }

        if (!plan.HasWork)
        {
            AppendLog("바꿀 파일이 없습니다. (" + plan.Summary() + ")");
            _status.Text = "이미 최신 상태입니다.";
            _detail.Text = "받을 파일도, 지울 파일도 없습니다.";
            if (!fromPlay)
                MessageBox.Show(this, "이미 최신 상태입니다.\n\n" + plan.Summary(), PatcherConfig.DisplayServerName + " 패처",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            return true;
        }

        var confirm = BuildConfirmText(instanceDir, manifest, plan);
        if (MessageBox.Show(this, confirm, "패치할까요?", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
        {
            AppendLog("사용자가 패치를 취소했습니다.");
            _detail.Text = "";
            return false;
        }

        var progressReporter = new Progress<PatchProgress>(p =>
        {
            _progress.Value = Math.Clamp(p.Percent, 0, 100);
            _status.Text = p.Stage;
            _detail.Text = p.Detail;
        });

        try
        {
            var result = await Task.Run(async () =>
                await PatchRunner.RunAsync(instanceDir, manifest, release, plan, stateBefore, progressReporter, token));

            AppendLog($"패치 완료 → {result.Version} (추가 {result.Added} · 변경 {result.Updated} · 삭제 {result.Deleted} · 그대로 {result.Skipped})");
            AppendLog("백업: " + result.BackupFolder);
            _status.Text = "패치 완료";
            _detail.Text = $"{result.Version} · 추가 {result.Added}개 · 변경 {result.Updated}개 · 삭제 {result.Deleted}개";
            UpdateMyVersion();
            UpdateReadyStatus();

            if (!fromPlay)
            {
                var message = new StringBuilder();
                message.AppendLine($"{result.Version} 로 패치를 마쳤습니다.");
                message.AppendLine();
                message.AppendLine($"추가 {result.Added}개 · 변경 {result.Updated}개 · 삭제 {result.Deleted}개");
                message.AppendLine();
                message.AppendLine("문제가 생기면 아래 폴더에 이전 파일이 그대로 있습니다:");
                message.AppendLine(result.BackupFolder);
                message.AppendLine();
                message.AppendLine("이제 [게임 시작] 으로 바로 게임을 켤 수 있습니다.");

                MessageBox.Show(this, message.ToString(), PatcherConfig.DisplayServerName + " 패처",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
            }

            return true;
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다. 인스턴스는 패치 전 상태 그대로입니다.");
            _status.Text = "취소됨";
            _detail.Text = "";
            return false;
        }
        catch (Exception ex)
        {
            var failedStage = _status.Text;
            AppendLog("[오류] " + ex.Message);
            _status.Text = "패치 실패";
            _detail.Text = "아래 로그의 마지막 줄을 확인해 주세요.";
            MessageBox.Show(this,
                $"패치 중 문제가 생겼습니다. (단계: {failedStage})\n\n" + ex.Message +
                "\n\n인스턴스는 패치 전 상태로 남아 있습니다(백업 폴더 확인).",
                PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return false;
        }
    }

    private static string BuildConfirmText(string instanceDir, PackManifest manifest, PatchPlan plan)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"인스턴스: {instanceDir}");
        sb.AppendLine();
        sb.AppendLine($"새 버전: {manifest.Version}");
        sb.AppendLine(plan.Summary());
        sb.AppendLine($"내려받을 용량: {PatchRunner.FormatBytes(plan.DownloadBytes)}");
        if (plan.DeleteCount > 0)
            sb.AppendLine($"정리할 용량: {PatchRunner.FormatBytes(plan.DeleteBytes)}");
        sb.AppendLine();
        sb.AppendLine("바뀌는 파일은 _patcher_backup 폴더에 먼저 복사해 둡니다.");

        if (plan.UserModified.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine($"※ 직접 고친 파일 {plan.UserModified.Count}개도 새 버전으로 덮어씁니다:");
            foreach (var path in plan.UserModified.Take(5)) sb.AppendLine("   · " + path);
            if (plan.UserModified.Count > 5) sb.AppendLine($"   … 외 {plan.UserModified.Count - 5}개");
        }

        sb.AppendLine();
        sb.Append("계속할까요?");
        return sb.ToString();
    }

    // ─────────────────────────────────────────── 게임 실행

    private bool NeedsPatch(string instanceDir)
    {
        if (_manifest == null) return false;
        var state = LocalState.TryLoad(instanceDir);
        return string.IsNullOrWhiteSpace(state?.Version) ||
               !string.Equals(state!.Version, _manifest.Version, StringComparison.OrdinalIgnoreCase);
    }

    private async void BtnPlay_Click(object? sender, EventArgs e)
    {
        if (_busy || _gameRunning) return;

        var instanceDir = SelectedInstancePath();
        if (instanceDir == null)
        {
            MessageBox.Show(this, "커스포지 인스턴스 폴더를 먼저 골라 주세요.", PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        if (!PatcherConfig.IsConfigured)
        {
            MessageBox.Show(this, "패치 서버 설정이 없어 게임을 실행할 수 없습니다.\nPatcherConfig.cs 의 GithubOwner / GithubRepo 를 채워 주세요.",
                PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        _cts = new CancellationTokenSource();
        var token = _cts.Token;
        var launched = false;

        SetBusy(true, "버전 확인 중…", allowCancel: true);
        _progress.Value = 0;
        _detail.Text = "";

        try
        {
            // ① 최신 버전 확인
            _status.Text = "버전 확인 중…";
            await RefreshReleaseAsync(silent: true);

            if (_manifest == null || _release == null)
            {
                var skip = MessageBox.Show(this,
                    "최신 패치 정보를 받지 못했습니다. (인터넷 또는 GitHub 연결 문제)\n\n" +
                    "지금 패치를 건너뛰고 게임만 실행할까요?\n" +
                    "서버에 들어가지 않으면 [새로고침]을 누른 뒤 다시 시도해 주세요.",
                    PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (skip != DialogResult.Yes)
                {
                    _status.Text = "버전을 확인하지 못해 실행을 멈췄습니다.";
                    return;
                }
            }

            // ② 필요하면 패치
            if (_manifest != null && _release != null && NeedsPatch(instanceDir))
            {
                _status.Text = "패치가 필요합니다. 패치 중…";
                var patched = await RunPatchFlowAsync(instanceDir, token, fromPlay: true);
                if (!patched)
                {
                    if (!token.IsCancellationRequested)
                        _status.Text = "패치를 마치지 않아 게임을 실행하지 않았습니다.";
                    return;
                }
            }
            else
            {
                AppendLog("패치할 것이 없습니다. 바로 실행합니다.");
            }

            // ③ 실행
            await LaunchGameAsync(instanceDir, token);
            launched = true;
        }
        catch (OperationCanceledException)
        {
            AppendLog("실행을 취소했습니다.");
            _status.Text = "취소됨";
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
            if (!launched) SetBusy(false);
        }
    }

    private async Task LaunchGameAsync(string instanceDir, CancellationToken token)
    {
        _status.Text = "게임 준비 중…";
        _detail.Text = "인스턴스와 공용 파일을 확인하는 중…";

        var javaProgress = new Progress<long>(value =>
        {
            _progress.Value = Math.Clamp((int)value, 0, 100);
        });

        var ctx = await Task.Run(async () => await GameLauncher.PrepareAsync(instanceDir, _settings, AppendLog, javaProgress, token), token);
        token.ThrowIfCancellationRequested();

        _progress.Value = 0;
        _detail.Text = "";

        // 로그인
        _status.Text = "마이크로소프트 로그인 확인 중…";
        _session = await AccountService.EnsureSessionAsync(this, AppendLog, token);
        UpdateAccountLabel();
        token.ThrowIfCancellationRequested();

        // 파일 검증/다운로드
        _status.Text = "게임 파일 확인 중…";
        var fileProgress = new Progress<InstallerProgressChangedEventArgs>(p =>
        {
            if (p.TotalTasks <= 0) return;
            var percent = (int)(p.ProgressedTasks * 100L / p.TotalTasks);
            _progress.Value = Math.Clamp(percent, 0, 100);
            _status.Text = $"게임 파일 확인 중… {p.ProgressedTasks}/{p.TotalTasks}";
            _detail.Text = p.Name ?? "";
        });

        var byteProgress = new Progress<ByteProgress>(b =>
        {
            if (b.TotalBytes <= 0) return;
            _detail.Text = $"{PatchRunner.FormatBytes(b.ProgressedBytes)} / {PatchRunner.FormatBytes(b.TotalBytes)} ({b.ToRatio() * 100:0}%)";
        });

        await GameLauncher.InstallAsync(ctx, fileProgress, byteProgress, token);
        token.ThrowIfCancellationRequested();

        // 서버 자동 접속
        string? serverIp = null;
        var serverPort = _settings.EffectiveServerPort;
        if (_settings.AutoConnect && !string.IsNullOrWhiteSpace(_settings.EffectiveServerAddress))
            serverIp = _settings.EffectiveServerAddress.Trim();

        // 실행
        _status.Text = "게임 실행 중…";
        _progress.Value = 100;
        _detail.Text = serverIp == null ? $"{ctx.VersionName} · 메모리 {ctx.MemoryMb}MB" : $"자동 접속 {serverIp}:{serverPort}";

        var exitMark = Volatile.Read(ref _gameExitCount);
        await GameLauncher.StartAsync(
            ctx,
            _session!,
            serverIp,
            serverPort,
            line => AppendLog("[게임] " + line),
            OnGameExited,
            token);

        // 실행하자마자 끝나 버린 경우(자바 오류 등)에는 창을 숨기지 않고 상태만 되돌린다.
        if (Volatile.Read(ref _gameExitCount) != exitMark)
        {
            _gameRunning = false;
            SetBusy(false);
            _btnPlay.Text = "게임 시작";
            _status.Text = "게임이 곧바로 종료되었습니다. 아래 로그를 확인해 주세요.";
            return;
        }

        _gameRunning = true;
        AppendLog("게임을 실행했습니다." + (serverIp == null ? "" : $" ({serverIp}:{serverPort} 자동 접속)"));
        _status.Text = "게임 실행 중";
        SetBusy(false);
        _btnPlay.Text = "게임 실행 중…";
        _btnPlay.Enabled = false;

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
        _status.Text = "게임을 실행하지 못했습니다.";
        _detail.Text = "";
        MessageBox.Show(this, message, PatcherConfig.DisplayServerName + " 패처",
            MessageBoxButtons.OK, MessageBoxIcon.Warning);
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
            SetBusy(false);
            _btnPlay.Text = "게임 시작";

            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();

            AppendLog(exitCode.HasValue ? $"게임이 종료되었습니다 (종료 코드 {exitCode})." : "게임이 종료되었습니다.");

            if (!PatcherConfig.IsConfigured) return;

            // 게임을 켜거나 끄면 버전을 다시 확인한다. (파일은 건드리지 않는다)
            _status.Text = "새 버전을 확인하는 중…";
            var instanceDir = SelectedInstancePath();
            var ok = await RefreshReleaseAsync(silent: true);
            if (_closing) return;

            if (ok && _manifest != null && instanceDir != null && NeedsPatch(instanceDir))
            {
                _status.Text = "새 버전이 있어요 — [패치하기]를 눌러 최신으로 맞춰 주세요.";
                _detail.Text = $"내 버전 {_state?.Version ?? "기록 없음"} → 최신 {_manifest.Version}";
                AppendLog($"[안내] 새 버전이 있습니다: {_manifest.Version}. [패치하기]를 눌러 주세요.");
            }
            else if (ok)
            {
                _status.Text = "최신 버전입니다. 바로 다시 시작할 수 있어요.";
                _detail.Text = "";
            }
            else
            {
                _status.Text = "새 버전을 확인하지 못했어요. [새로고침]을 눌러 주세요.";
                _detail.Text = "";
            }
        }
        catch (Exception ex)
        {
            AppendLog("[안내] 게임 종료 후 확인 중 문제가 생겼습니다: " + ex.Message);
        }
    }

    // ─────────────────────────────────────────── 설정

    private void BtnSettings_Click(object? sender, EventArgs e)
    {
        var suggestedRam = 0;
        var dir = SelectedInstancePath();
        if (dir != null)
        {
            try { suggestedRam = InstanceInfo.Load(dir).AllocatedMemoryMb; }
            catch (Exception) { suggestedRam = 0; }
        }

        using var dialog = new SettingsForm(_settings, suggestedRam);
        if (dialog.ShowDialog(this) != DialogResult.OK) return;

        _settings = LauncherSettings.Load();
        AppendLog($"설정을 저장했습니다. (메모리 {_settings.EffectiveRamMb}MB" +
                  (_settings.AutoConnect ? $", 자동 접속 {_settings.EffectiveServerAddress}:{_settings.EffectiveServerPort}" : ", 자동 접속 꺼짐") +
                  (_settings.HideWhilePlaying ? ", 실행 중 창 숨김" : "") + ")");
        StartServerPing();
    }

    // ─────────────────────────────────────────── 버튼들

    private void BtnBrowse_Click(object? sender, EventArgs e)
    {
        using var dialog = new FolderBrowserDialog
        {
            Description = "커스포지 인스턴스 폴더를 고르세요 (예: ...\\curseforge\\minecraft\\Instances\\내서버)",
            UseDescriptionForTitle = true,
            ShowNewFolderButton = false
        };

        var current = SelectedInstancePath();
        if (current != null) dialog.SelectedPath = current;

        if (dialog.ShowDialog(this) != DialogResult.OK) return;

        var path = dialog.SelectedPath;
        if (!InstanceFinder.LooksLikeInstance(path))
        {
            var answer = MessageBox.Show(this,
                "이 폴더에는 mods 폴더나 minecraftinstance.json 이 없습니다.\n" +
                "그래도 이 폴더를 인스턴스로 쓸까요?\n\n" + path,
                PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (answer != DialogResult.Yes) return;
        }

        _populating = true;
        _instanceCombo.Items.Add(new InstanceItem($"(직접 고른 폴더)   {path}", path));
        _instanceCombo.SelectedIndex = _instanceCombo.Items.Count - 1;
        _populating = false;

        AppendLog("인스턴스 폴더를 골랐습니다: " + path);
        UpdateMyVersion();
        RememberSelectedInstance();
        UpdateReadyStatus();
    }

    private void BtnFolder_Click(object? sender, EventArgs e)
    {
        var dir = SelectedInstancePath();
        if (dir == null)
        {
            MessageBox.Show(this, "인스턴스 폴더를 먼저 골라 주세요.", PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        try
        {
            Process.Start(new ProcessStartInfo("explorer.exe", $"\"{dir}\"") { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "폴더를 열지 못했습니다.\n" + ex.Message, PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private void BtnCurseForge_Click(object? sender, EventArgs e)
    {
        // 1) curseforge:// 프로토콜이 등록되어 있으면 그걸로 실행
        try
        {
            Process.Start(new ProcessStartInfo("curseforge://") { UseShellExecute = true });
            AppendLog("CurseForge 를 실행했습니다.");
            return;
        }
        catch (Exception)
        {
            // 등록이 안 되어 있으면 아래로
        }

        // 2) 설치된 CurseForge.exe 찾기
        foreach (var candidate in CurseForgeCandidates())
        {
            try
            {
                if (!File.Exists(candidate)) continue;
                Process.Start(new ProcessStartInfo(candidate) { UseShellExecute = true });
                AppendLog("CurseForge 를 실행했습니다: " + candidate);
                return;
            }
            catch (Exception)
            {
                // 다음 후보로
            }
        }

        // 3) 마지막 수단: 웹사이트
        try
        {
            Process.Start(new ProcessStartInfo("https://www.curseforge.com/minecraft") { UseShellExecute = true });
            AppendLog("CurseForge 를 찾지 못해 웹사이트를 열었습니다. 설치되어 있다면 직접 실행해 주세요.");
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "CurseForge 를 열지 못했습니다. 직접 실행해 주세요.\n" + ex.Message,
                PatcherConfig.DisplayServerName + " 패처", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }

    private static IEnumerable<string> CurseForgeCandidates()
    {
        var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        var programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);

        if (!string.IsNullOrEmpty(localAppData))
        {
            yield return Path.Combine(localAppData, "Programs", "CurseForge", "CurseForge.exe");
            yield return Path.Combine(localAppData, "CurseForge", "CurseForge.exe");
            yield return Path.Combine(localAppData, "Overwolf", "CurseForge", "CurseForge.exe");
            yield return Path.Combine(localAppData, "Programs", "Overwolf", "CurseForge", "CurseForge.exe");
        }

        if (!string.IsNullOrEmpty(programFiles))
            yield return Path.Combine(programFiles, "CurseForge", "CurseForge.exe");

        if (!string.IsNullOrEmpty(programFilesX86))
        {
            yield return Path.Combine(programFilesX86, "CurseForge", "CurseForge.exe");
            yield return Path.Combine(programFilesX86, "Overwolf", "CurseForge", "CurseForge.exe");
        }
    }

    // ─────────────────────────────────────────── 로그

    private void AppendLog(string message)
    {
        if (_closing) return;

        if (InvokeRequired)
        {
            try { BeginInvoke(new Action<string>(AppendLog), message); }
            catch (Exception) { /* 창이 닫히는 중 */ }
            return;
        }

        _log.AppendText($"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}");
    }
}
