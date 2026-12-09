using System.Diagnostics;
using System.Text;

namespace PackPatcher;

public sealed class MainForm : Form
{
    private readonly ComboBox _instanceCombo = new();
    private readonly Button _btnBrowse = new();
    private readonly Button _btnPatch = new();
    private readonly Button _btnFolder = new();
    private readonly Button _btnCurseForge = new();
    private readonly Button _btnRefresh = new();
    private readonly Label _myVersion = new();
    private readonly Label _latestVersion = new();
    private readonly Label _status = new();
    private readonly Label _detail = new();
    private readonly Label _footer = new();
    private readonly ProgressBar _progress = new();
    private readonly TextBox _log = new();
    private readonly ToolTip _toolTip = new();

    private ReleaseInfo? _release;
    private PackManifest? _manifest;
    private LocalState? _state;
    private CancellationTokenSource? _cts;
    private bool _busy;
    private bool _populating;

    private const int ContentWidth = 660;

    public MainForm()
    {
        InitializeUi();

        Load += MainForm_Load;
        FormClosing += (_, _) => _cts?.Cancel();
    }

    // ─────────────────────────────────────────── UI

    private void InitializeUi()
    {
        SuspendLayout();

        Text = PatcherConfig.DisplayServerName + " 패처";
        ClientSize = new Size(700, 600);
        MinimumSize = new Size(716, 640);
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
            Location = new Point(20, 14),
            Size = new Size(ContentWidth, 32),
            Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
        };

        var subtitle = new Label
        {
            Text = "패치하기 한 번이면 모드팩이 최신 버전으로 맞춰집니다. (관리자 권한 필요 없음)",
            ForeColor = Color.FromArgb(110, 114, 128),
            Location = new Point(20, 46),
            Size = new Size(ContentWidth, 20),
            Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
        };

        var instanceGroup = new GroupBox
        {
            Text = "커스포지 인스턴스",
            Location = new Point(20, 74),
            Size = new Size(ContentWidth, 82),
            Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
        };

        _instanceCombo.DropDownStyle = ComboBoxStyle.DropDownList;
        _instanceCombo.Location = new Point(12, 26);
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
        _btnBrowse.Location = new Point(instanceGroup.Width - 144, 25);
        _btnBrowse.Size = new Size(132, 28);
        _btnBrowse.Anchor = AnchorStyles.Top | AnchorStyles.Right;
        _btnBrowse.Click += BtnBrowse_Click;

        instanceGroup.Controls.Add(_instanceCombo);
        instanceGroup.Controls.Add(_btnBrowse);

        var versionGroup = new GroupBox
        {
            Text = "버전",
            Location = new Point(20, 164),
            Size = new Size(ContentWidth, 64),
            Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
        };

        _myVersion.Text = "내 버전: -";
        _myVersion.Location = new Point(14, 26);
        _myVersion.Size = new Size(310, 22);

        _latestVersion.Text = "최신 버전: -";
        _latestVersion.Location = new Point(330, 26);
        _latestVersion.Size = new Size(310, 22);

        versionGroup.Controls.Add(_myVersion);
        versionGroup.Controls.Add(_latestVersion);

        _status.Text = "준비 중…";
        _status.Font = new Font("Malgun Gothic", 9.5F, FontStyle.Bold);
        _status.ForeColor = Color.FromArgb(30, 32, 40);
        _status.Location = new Point(20, 238);
        _status.Size = new Size(ContentWidth, 22);
        _status.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;

        _progress.Location = new Point(20, 262);
        _progress.Size = new Size(ContentWidth, 20);
        _progress.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
        _progress.Minimum = 0;
        _progress.Maximum = 100;
        _progress.Style = ProgressBarStyle.Continuous;

        _detail.Text = "";
        _detail.ForeColor = Color.FromArgb(110, 114, 128);
        _detail.Location = new Point(20, 286);
        _detail.Size = new Size(ContentWidth, 18);
        _detail.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;

        _log.Multiline = true;
        _log.ReadOnly = true;
        _log.ScrollBars = ScrollBars.Vertical;
        _log.BackColor = Color.FromArgb(244, 245, 248);
        _log.ForeColor = Color.FromArgb(60, 64, 72);
        _log.Font = new Font("Malgun Gothic", 8.5F);
        _log.Location = new Point(20, 308);
        _log.Size = new Size(ContentWidth, 180);
        _log.Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;

        _btnPatch.Text = "패치하기";
        _btnPatch.Font = new Font("Malgun Gothic", 11F, FontStyle.Bold);
        _btnPatch.Location = new Point(20, 502);
        _btnPatch.Size = new Size(160, 44);
        _btnPatch.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnPatch.Click += BtnPatch_Click;

        _btnFolder.Text = "폴더 열기";
        _btnFolder.Location = new Point(192, 508);
        _btnFolder.Size = new Size(140, 36);
        _btnFolder.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnFolder.Click += BtnFolder_Click;

        _btnCurseForge.Text = "CurseForge 열기";
        _btnCurseForge.Location = new Point(344, 508);
        _btnCurseForge.Size = new Size(150, 36);
        _btnCurseForge.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnCurseForge.Click += BtnCurseForge_Click;

        _btnRefresh.Text = "최신 버전 새로고침";
        _btnRefresh.Location = new Point(506, 508);
        _btnRefresh.Size = new Size(174, 36);
        _btnRefresh.Anchor = AnchorStyles.Bottom | AnchorStyles.Left;
        _btnRefresh.Click += async (_, _) => await CheckLatestAsync();

        _footer.Text = "다운로드는 GitHub(https)에서만 받고, 파일 해시가 틀리면 설치하지 않습니다.\n" +
                       "Java·메모리 설정은 CurseForge 에서 바꿔 주세요.";
        _footer.ForeColor = Color.FromArgb(140, 144, 156);
        _footer.Font = new Font("Malgun Gothic", 8F);
        _footer.Location = new Point(20, 556);
        _footer.Size = new Size(ContentWidth, 36);
        _footer.Anchor = AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right;

        Controls.Add(title);
        Controls.Add(subtitle);
        Controls.Add(instanceGroup);
        Controls.Add(versionGroup);
        Controls.Add(_status);
        Controls.Add(_progress);
        Controls.Add(_detail);
        Controls.Add(_log);
        Controls.Add(_btnPatch);
        Controls.Add(_btnFolder);
        Controls.Add(_btnCurseForge);
        Controls.Add(_btnRefresh);
        Controls.Add(_footer);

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
        AppendLog($"{PatcherConfig.DisplayServerName} 패처 v1.0");
        AppendLog("패치 전에 CurseForge 를 꺼 두면 파일 잠김 없이 깔끔하게 끝납니다.");

        var settings = AppSettings.Load();
        RefreshInstanceList(settings.InstancePath);

        if (!PatcherConfig.IsConfigured)
        {
            _status.Text = "설정이 필요합니다: PatcherConfig.cs 의 GithubOwner / GithubRepo";
            _latestVersion.Text = "최신 버전: -";
            _btnPatch.Enabled = false;
            AppendLog("[안내] launcher/PatcherConfig.cs 위쪽 두 줄을 본인 GitHub 아이디/저장소로 바꾸고 다시 빌드해 주세요.");
            return;
        }

        await CheckLatestAsync();
    }

    private void RefreshInstanceList(string? savedPath)
    {
        _populating = true;
        _instanceCombo.Items.Clear();

        var found = InstanceFinder.FindAll();
        foreach (var instance in found)
            _instanceCombo.Items.Add(new InstanceItem($"{instance.Name}   ({instance.Path})", instance.Path));

        var savedIsListed = false;
        if (!string.IsNullOrWhiteSpace(savedPath) && Directory.Exists(savedPath))
        {
            savedIsListed = found.Any(f => string.Equals(Path.GetFullPath(f.Path), Path.GetFullPath(savedPath), StringComparison.OrdinalIgnoreCase));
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
            return;
        }

        _state = LocalState.TryLoad(dir);
        _myVersion.Text = "내 버전: " + (string.IsNullOrWhiteSpace(_state?.Version) ? "기록 없음" : _state!.Version);
    }

    private void UpdateReadyStatus()
    {
        if (!PatcherConfig.IsConfigured || _manifest == null) return;
        if (SelectedInstancePath() == null)
        {
            _status.Text = "인스턴스 폴더를 먼저 골라 주세요.";
            return;
        }

        if (!string.IsNullOrWhiteSpace(_state?.Version) &&
            string.Equals(_state!.Version, _manifest.Version, StringComparison.OrdinalIgnoreCase))
            _status.Text = "이미 최신 버전입니다. 그래도 [패치하기] 로 파일을 다시 맞출 수 있어요.";
        else
            _status.Text = "패치할 준비가 됐습니다.";
    }

    private void RememberSelectedInstance()
    {
        var dir = SelectedInstancePath();
        if (dir == null) return;
        var settings = AppSettings.Load();
        settings.InstancePath = dir;
        settings.Save();
    }

    // ─────────────────────────────────────────── 최신 버전 확인

    private void SetBusy(bool busy, string? statusText = null, bool allowCancel = false)
    {
        _busy = busy;
        _btnPatch.Enabled = !busy || allowCancel;
        _btnPatch.Text = busy && allowCancel ? "취소" : "패치하기";
        _btnBrowse.Enabled = !busy;
        _btnRefresh.Enabled = !busy;
        _instanceCombo.Enabled = !busy;

        if (!busy)
        {
            _btnPatch.Text = "패치하기";
            if (_progress.Value >= 100) _progress.Value = 0;
        }

        if (statusText != null) _status.Text = statusText;
        Application.DoEvents();
    }

    private async Task CheckLatestAsync()
    {
        if (!PatcherConfig.IsConfigured) return;

        SetBusy(true, "최신 버전 확인 중…", allowCancel: false);
        _progress.Value = 0;
        try
        {
            _release = await GithubClient.GetLatestReleaseAsync(CancellationToken.None);
            _manifest = await GithubClient.DownloadManifestAsync(_release, CancellationToken.None);

            _latestVersion.Text = "최신 버전: " + _manifest.Version;
            AppendLog($"최신 릴리즈: {_release.TagName} · 파일 {_manifest.Count}개 · {PatchRunner.FormatBytes(_manifest.TotalBytes)}");
            if (!string.IsNullOrWhiteSpace(_release.PublishedAt))
                AppendLog($"올라온 시각: {_release.PublishedAt}");

            UpdateMyVersion();
            UpdateReadyStatus();
        }
        catch (Exception ex)
        {
            _release = null;
            _manifest = null;
            _latestVersion.Text = "최신 버전: 확인 실패";
            _status.Text = "최신 버전을 확인하지 못했어요.";
            AppendLog("[오류] " + ex.Message);
        }
        finally
        {
            SetBusy(false);
        }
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

        var manifest = _manifest!;
        var release = _release!;
        var stateBefore = LocalState.TryLoad(instanceDir);

        _cts = new CancellationTokenSource();
        var token = _cts.Token;

        PatchPlan plan;
        SetBusy(true, "내 파일과 비교하는 중…", allowCancel: true);
        _progress.Value = 0;
        _detail.Text = "로컬 파일 해시를 확인하고 있습니다.";
        try
        {
            plan = await Task.Run(() => PatchPlanner.Build(instanceDir, manifest, stateBefore, AppendLog, token), token);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다.");
            _detail.Text = "";
            _cts.Dispose();
            _cts = null;
            SetBusy(false, "대기 중");
            return;
        }
        catch (Exception ex)
        {
            AppendLog("[오류] " + ex.Message);
            MessageBox.Show(this, "비교 중 문제가 생겼습니다.\n\n" + ex.Message, PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            _cts.Dispose();
            _cts = null;
            SetBusy(false, "대기 중");
            return;
        }

        if (!plan.HasWork)
        {
            AppendLog("바꿀 파일이 없습니다. (" + plan.Summary() + ")");
            _status.Text = "이미 최신 상태입니다.";
            _detail.Text = "받을 파일도, 지울 파일도 없습니다.";
            _cts.Dispose();
            _cts = null;
            SetBusy(false);
            MessageBox.Show(this, "이미 최신 상태입니다.\n\n" + plan.Summary(), PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        var confirm = BuildConfirmText(instanceDir, manifest, plan);
        if (MessageBox.Show(this, confirm, "패치할까요?", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK)
        {
            AppendLog("사용자가 패치를 취소했습니다.");
            _detail.Text = "";
            _cts.Dispose();
            _cts = null;
            SetBusy(false, "대기 중");
            return;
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

            var message = new StringBuilder();
            message.AppendLine($"{result.Version} 로 패치를 마쳤습니다.");
            message.AppendLine();
            message.AppendLine($"추가 {result.Added}개 · 변경 {result.Updated}개 · 삭제 {result.Deleted}개");
            message.AppendLine();
            message.AppendLine("문제가 생기면 아래 폴더에 이전 파일이 그대로 있습니다:");
            message.AppendLine(result.BackupFolder);
            message.AppendLine();
            message.AppendLine("이제 [CurseForge 열기] 로 게임을 실행해 주세요.");

            MessageBox.Show(this, message.ToString(), PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
        catch (OperationCanceledException)
        {
            AppendLog("취소했습니다. 인스턴스는 패치 전 상태 그대로입니다.");
            _status.Text = "취소됨";
            _detail.Text = "";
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
        }
        finally
        {
            _cts?.Dispose();
            _cts = null;
            SetBusy(false);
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
        if (InvokeRequired)
        {
            try { BeginInvoke(new Action<string>(AppendLog), message); }
            catch (Exception) { /* 창이 닫히는 중 */ }
            return;
        }

        _log.AppendText($"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}");
    }
}
