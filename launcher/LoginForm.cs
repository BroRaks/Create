using System.Diagnostics;

namespace PackPatcher;

/// <summary>
/// 마이크로소프트 디바이스 코드 로그인 창.
/// 코드를 크게 보여 주고, 브라우저를 열어 주고, 로그인이 끝날 때까지 기다린다.
/// </summary>
public sealed class LoginForm : Form
{
    private readonly Label _code = new();
    private readonly LinkLabel _uri = new();
    private readonly Label _status = new();
    private readonly Button _btnBrowser = new();
    private readonly Button _btnCopy = new();
    private readonly Button _btnRetry = new();
    private readonly Button _btnCancel = new();

    private CancellationTokenSource? _cts;
    private DeviceCodeInfo? _info;

    public MsSession? Session { get; private set; }

    public LoginForm()
    {
        InitializeUi();
        Shown += async (_, _) => await StartAttemptAsync();
        FormClosing += (_, _) =>
        {
            try { _cts?.Cancel(); } catch (Exception) { }
        };
    }

    private void InitializeUi()
    {
        SuspendLayout();

        Text = "마이크로소프트 로그인";
        ClientSize = new Size(480, 330);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        StartPosition = FormStartPosition.CenterParent;
        Font = new Font("Malgun Gothic", 9F);
        BackColor = Color.FromArgb(250, 250, 252);

        var title = new Label
        {
            Text = "마이크로소프트 계정으로 로그인",
            Font = new Font("Malgun Gothic", 12F, FontStyle.Bold),
            Location = new Point(20, 16),
            Size = new Size(440, 26)
        };

        var guide = new Label
        {
            Text = "아래 코드를 복사한 뒤, 열린 브라우저 페이지에 붙여 넣으세요.\n" +
                   "코드 입력이 끝나면 이 창이 자동으로 닫힙니다.",
            ForeColor = Color.FromArgb(90, 94, 108),
            Location = new Point(20, 46),
            Size = new Size(440, 36)
        };

        _code.Text = "·······";
        _code.Font = new Font("Consolas", 26F, FontStyle.Bold);
        _code.ForeColor = Color.FromArgb(24, 90, 188);
        _code.TextAlign = ContentAlignment.MiddleCenter;
        _code.BackColor = Color.White;
        _code.BorderStyle = BorderStyle.FixedSingle;
        _code.Location = new Point(20, 88);
        _code.Size = new Size(440, 62);

        _uri.Text = "https://microsoft.com/devicelogin";
        _uri.Font = new Font("Malgun Gothic", 9F);
        _uri.Location = new Point(20, 158);
        _uri.Size = new Size(440, 20);
        _uri.LinkClicked += (_, _) => OpenBrowser();

        _btnBrowser.Text = "브라우저 열기";
        _btnBrowser.Location = new Point(20, 186);
        _btnBrowser.Size = new Size(130, 32);
        _btnBrowser.Click += (_, _) => OpenBrowser();

        _btnCopy.Text = "코드 복사";
        _btnCopy.Location = new Point(158, 186);
        _btnCopy.Size = new Size(110, 32);
        _btnCopy.Click += (_, _) => CopyCode();

        _btnRetry.Text = "다시 시도";
        _btnRetry.Location = new Point(276, 186);
        _btnRetry.Size = new Size(90, 32);
        _btnRetry.Visible = false;
        _btnRetry.Click += async (_, _) => await StartAttemptAsync();

        _btnCancel.Text = "취소";
        _btnCancel.Location = new Point(374, 186);
        _btnCancel.Size = new Size(86, 32);
        _btnCancel.Click += (_, _) =>
        {
            DialogResult = DialogResult.Cancel;
            Close();
        };

        _status.Text = "로그인 코드를 받는 중…";
        _status.ForeColor = Color.FromArgb(90, 94, 108);
        _status.Location = new Point(20, 228);
        _status.Size = new Size(440, 82);

        Controls.Add(title);
        Controls.Add(guide);
        Controls.Add(_code);
        Controls.Add(_uri);
        Controls.Add(_btnBrowser);
        Controls.Add(_btnCopy);
        Controls.Add(_btnRetry);
        Controls.Add(_btnCancel);
        Controls.Add(_status);

        ResumeLayout(false);
    }

    private async Task StartAttemptAsync()
    {
        try
        {
            _cts?.Cancel();
            _cts?.Dispose();
        }
        catch (Exception) { }
        _cts = new CancellationTokenSource();
        var ct = _cts.Token;

        _btnRetry.Visible = false;
        _code.Text = "·······";
        _status.ForeColor = Color.FromArgb(90, 94, 108);
        _status.Text = "로그인 코드를 받는 중…";

        try
        {
            _info = await MicrosoftLogin.RequestDeviceCodeAsync(ct);
            if (IsDisposed) return;

            _code.Text = FormatCode(_info.UserCode);
            _uri.Text = _info.VerificationUri;
            _status.Text = "브라우저에서 위 코드를 입력해 주세요.";
            CopyCode();
            OpenBrowser();

            var tokens = await MicrosoftLogin.WaitForTokenAsync(_info, m => { if (!IsDisposed) _status.Text = m; }, ct);
            if (IsDisposed) return;

            _status.Text = "로그인 확인 중… (Xbox → 마인크래프트)";
            var session = await MicrosoftLogin.SignInAsync(tokens, ct);
            if (IsDisposed) return;

            Session = session;
            MsSessionStore.Save(session);
            DialogResult = DialogResult.OK;
            Close();
        }
        catch (OperationCanceledException)
        {
            // 창을 닫았거나 취소했다.
        }
        catch (MsLoginException ex)
        {
            if (IsDisposed) return;
            _status.ForeColor = Color.FromArgb(180, 40, 40);
            _status.Text = ex.Message;
            _btnRetry.Visible = true;
            _btnRetry.Text = "다시 시도";
        }
        catch (Exception ex)
        {
            if (IsDisposed) return;
            _status.ForeColor = Color.FromArgb(180, 40, 40);
            _status.Text = "로그인 중 문제가 생겼습니다.\n" + ex.Message;
            _btnRetry.Visible = true;
        }
    }

    private static string FormatCode(string userCode)
    {
        var code = (userCode ?? "").Trim().ToUpperInvariant();
        if (code.Length == 9) return code.Substring(0, 4) + "-" + code.Substring(4);
        return code;
    }

    private void CopyCode()
    {
        if (_info == null) return;
        try { Clipboard.SetText(_info.UserCode); } catch (Exception) { }
    }

    private void OpenBrowser()
    {
        var url = _info?.VerificationUri ?? _uri.Text;
        if (string.IsNullOrWhiteSpace(url)) return;
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception)
        {
            try { Process.Start(new ProcessStartInfo("https://microsoft.com/devicelogin") { UseShellExecute = true }); }
            catch (Exception) { }
        }
    }
}
