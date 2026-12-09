namespace PackPatcher;

/// <summary>메모리·자동 접속·창 숨김·자바 경로를 바꾸는 설정 창.</summary>
public sealed class SettingsForm : Form
{
    private readonly TrackBar _ram = new();
    private readonly Label _ramValue = new();
    private readonly CheckBox _autoConnect = new();
    private readonly TextBox _serverAddress = new();
    private readonly TextBox _serverPort = new();
    private readonly CheckBox _hideWhilePlaying = new();
    private readonly TextBox _javaPath = new();
    private readonly Button _btnJavaBrowse = new();
    private readonly Button _btnJavaAuto = new();
    private readonly TextBox _gameFolder = new();
    private readonly Button _btnOpenGameFolder = new();
    private readonly Button _btnSave = new();
    private readonly Button _btnCancel = new();

    private readonly LauncherSettings _settings;

    public LauncherSettings Result => _settings;

    public SettingsForm(LauncherSettings current)
    {
        _settings = current;
        InitializeUi();
        LoadValues();
    }

    private void InitializeUi()
    {
        SuspendLayout();

        Text = "설정";
        ClientSize = new Size(470, 438);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterParent;
        Font = new Font("Malgun Gothic", 9F);
        BackColor = Color.FromArgb(250, 250, 252);

        var ramTitle = new Label
        {
            Text = "메모리 (RAM)",
            Font = new Font("Malgun Gothic", 9F, FontStyle.Bold),
            Location = new Point(20, 18),
            Size = new Size(120, 20)
        };

        _ram.Location = new Point(20, 42);
        _ram.Size = new Size(340, 45);
        _ram.Minimum = 1024;
        _ram.Maximum = MaxRamMb();
        _ram.TickFrequency = 512;
        _ram.SmallChange = 512;
        _ram.LargeChange = 1024;
        var initialRam = _settings.EffectiveRamMb;
        _ram.Value = Math.Clamp(Nearest(initialRam, 512), _ram.Minimum, _ram.Maximum);
        _ram.ValueChanged += (_, _) => _ramValue.Text = $"{_ram.Value:N0} MB";

        _ramValue.Text = $"{_ram.Value:N0} MB";
        _ramValue.Location = new Point(366, 48);
        _ramValue.Size = new Size(84, 20);
        _ramValue.TextAlign = ContentAlignment.MiddleRight;

        var ramHint = new Label
        {
            Text = "(모드를 많이 넣었으면 6~8GB, 보통 4GB면 충분합니다)",
            ForeColor = Color.FromArgb(120, 124, 138),
            Font = new Font("Malgun Gothic", 8F),
            Location = new Point(20, 88),
            Size = new Size(430, 18)
        };

        _autoConnect.Text = "게임 시작 시 서버 자동 접속";
        _autoConnect.Location = new Point(20, 116);
        _autoConnect.Size = new Size(240, 22);
        _autoConnect.CheckedChanged += (_, _) => UpdateEnabled();

        _serverAddress.Location = new Point(40, 144);
        _serverAddress.Size = new Size(230, 24);
        _serverPort.Location = new Point(278, 144);
        _serverPort.Size = new Size(70, 24);

        var colon = new Label
        {
            Text = ":",
            Location = new Point(264, 148),
            Size = new Size(12, 20)
        };

        _hideWhilePlaying.Text = "게임이 실행되는 동안 패처 창 숨기기";
        _hideWhilePlaying.Location = new Point(20, 182);
        _hideWhilePlaying.Size = new Size(420, 22);

        var javaTitle = new Label
        {
            Text = "Java 경로 (비우면 자동으로 찾고, 없으면 내려받습니다)",
            Location = new Point(20, 216),
            Size = new Size(430, 20)
        };

        _javaPath.Location = new Point(20, 240);
        _javaPath.Size = new Size(300, 24);
        _javaPath.Text = _settings.JavaPath ?? "";

        _btnJavaBrowse.Text = "찾아보기";
        _btnJavaBrowse.Location = new Point(326, 239);
        _btnJavaBrowse.Size = new Size(70, 26);
        _btnJavaBrowse.Click += BtnJavaBrowse_Click;

        _btnJavaAuto.Text = "자동";
        _btnJavaAuto.Location = new Point(400, 239);
        _btnJavaAuto.Size = new Size(50, 26);
        _btnJavaAuto.Click += (_, _) => _javaPath.Text = "";

        var folderTitle = new Label
        {
            Text = "게임 폴더 (모드팩 패치와 게임 파일이 이 안에 설치됩니다)",
            Location = new Point(20, 276),
            Size = new Size(430, 20)
        };

        _gameFolder.ReadOnly = true;
        _gameFolder.BackColor = Color.FromArgb(244, 245, 248);
        _gameFolder.Location = new Point(20, 300);
        _gameFolder.Size = new Size(340, 24);
        _gameFolder.Text = GameFiles.GameDir;

        _btnOpenGameFolder.Text = "열기";
        _btnOpenGameFolder.Location = new Point(366, 299);
        _btnOpenGameFolder.Size = new Size(84, 26);
        _btnOpenGameFolder.Click += BtnOpenGameFolder_Click;

        _btnSave.Text = "저장";
        _btnSave.Font = new Font("Malgun Gothic", 9.5F, FontStyle.Bold);
        _btnSave.Location = new Point(250, 382);
        _btnSave.Size = new Size(96, 36);
        _btnSave.DialogResult = DialogResult.None;
        _btnSave.Click += BtnSave_Click;

        _btnCancel.Text = "취소";
        _btnCancel.Location = new Point(354, 382);
        _btnCancel.Size = new Size(96, 36);
        _btnCancel.DialogResult = DialogResult.Cancel;

        Controls.Add(ramTitle);
        Controls.Add(_ram);
        Controls.Add(_ramValue);
        Controls.Add(ramHint);
        Controls.Add(_autoConnect);
        Controls.Add(_serverAddress);
        Controls.Add(colon);
        Controls.Add(_serverPort);
        Controls.Add(_hideWhilePlaying);
        Controls.Add(javaTitle);
        Controls.Add(_javaPath);
        Controls.Add(_btnJavaBrowse);
        Controls.Add(_btnJavaAuto);
        Controls.Add(folderTitle);
        Controls.Add(_gameFolder);
        Controls.Add(_btnOpenGameFolder);
        Controls.Add(_btnSave);
        Controls.Add(_btnCancel);

        AcceptButton = _btnSave;
        CancelButton = _btnCancel;

        ResumeLayout(false);
    }

    private void LoadValues()
    {
        _autoConnect.Checked = _settings.AutoConnect;
        _serverAddress.Text = _settings.EffectiveServerAddress;
        _serverPort.Text = _settings.EffectiveServerPort.ToString();
        _hideWhilePlaying.Checked = _settings.HideWhilePlaying;
        UpdateEnabled();
    }

    private void UpdateEnabled()
    {
        _serverAddress.Enabled = _autoConnect.Checked;
        _serverPort.Enabled = _autoConnect.Checked;
    }

    private void BtnJavaBrowse_Click(object? sender, EventArgs e)
    {
        using var dialog = new OpenFileDialog
        {
            Title = "자바 실행 파일을 고르세요 (java.exe 또는 javaw.exe)",
            Filter = "자바 실행 파일|javaw.exe;java.exe|모든 파일|*.*"
        };
        if (!string.IsNullOrWhiteSpace(_javaPath.Text) && Directory.Exists(_javaPath.Text))
            dialog.InitialDirectory = _javaPath.Text;
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        _javaPath.Text = dialog.FileName;
    }

    private void BtnOpenGameFolder_Click(object? sender, EventArgs e)
    {
        try
        {
            var dir = GameFiles.GameDir;
            Directory.CreateDirectory(dir);
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"\"{dir}\"") { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "폴더를 열지 못했습니다.\n" + ex.Message, "설정",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private void BtnSave_Click(object? sender, EventArgs e)
    {
        var portText = _serverPort.Text.Trim();
        var port = _settings.EffectiveServerPort;
        if (int.TryParse(portText, out var parsed) && parsed > 0 && parsed <= 65535)
            port = parsed;
        else if (!string.IsNullOrWhiteSpace(portText))
        {
            MessageBox.Show(this, "포트는 1~65535 사이 숫자로 적어 주세요.", "설정",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        _settings.RamMb = Nearest(_ram.Value, 512);
        _settings.RamCustom = true;
        _settings.AutoConnect = _autoConnect.Checked;
        _settings.ServerAddress = _serverAddress.Text.Trim();
        _settings.ServerPort = port;
        _settings.HideWhilePlaying = _hideWhilePlaying.Checked;
        _settings.JavaPath = string.IsNullOrWhiteSpace(_javaPath.Text) ? null : _javaPath.Text.Trim();
        _settings.Save();

        DialogResult = DialogResult.OK;
        Close();
    }

    private static int Nearest(int value, int step) => (int)Math.Round(value / (double)step) * step;

    private static int MaxRamMb()
    {
        long totalMb = 0;
        try
        {
            totalMb = GC.GetGCMemoryInfo().TotalAvailableMemoryBytes / (1024 * 1024);
        }
        catch (Exception) { }

        if (totalMb <= 0) totalMb = 8192;
        var cap = (int)Math.Min(32768, Math.Max(4096, totalMb * 3 / 4));
        return cap - (cap % 512);
    }
}
