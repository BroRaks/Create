using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PackPatcher;

/// <summary>
/// 앱 안에 뜨는 마이크로소프트 로그인 창.
/// WebView2(엣지 엔진)로 login.live.com 로그인 페이지를 열고, 로그인이 끝나 돌아온
/// 주소(oauth20_desktop.srf?code=…)의 code 를 가로채 마인크래프트 세션까지 받아 온다.
/// 브라우저 창은 열지 않는다.
/// </summary>
public sealed class LoginForm : Form
{
    private const string RuntimeDownloadUrl = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

    private readonly WebView2 _web = new();
    private readonly Label _title = new();
    private readonly Label _guide = new();
    private readonly Label _status = new();
    private readonly Button _btnRetry = new();
    private readonly Button _btnCancel = new();
    private readonly Button _btnRuntime = new();
    private readonly Action<string>? _log;

    private CancellationTokenSource? _cts;
    private CoreWebView2Environment? _env;
    private bool _wired;
    private bool _captured;
    private bool _runtimeMissing;
    private bool _done;

    public MsSession? Session { get; private set; }

    /// <summary>창이 실패로 닫혔을 때 부모 창에 그대로 보여 줄 안내.</summary>
    public string? FailureMessage { get; private set; }

    public LoginForm(Action<string>? log = null)
    {
        _log = log;
        InitializeUi();
        Shown += async (_, _) => await StartAsync();
        FormClosing += (_, _) => CancelWork();
    }

    private static Color TextColor => Color.FromArgb(90, 94, 108);
    private static Color ErrorColor => Color.FromArgb(180, 40, 40);

    private void InitializeUi()
    {
        SuspendLayout();

        Text = "마이크로소프트 로그인";
        ClientSize = new Size(520, 680);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.CenterParent;
        Font = new Font("Malgun Gothic", 9F);
        BackColor = Color.FromArgb(250, 250, 252);

        _title.Text = "마이크로소프트 계정으로 로그인";
        _title.Font = new Font("Malgun Gothic", 12F, FontStyle.Bold);
        _title.Location = new Point(16, 14);
        _title.Size = new Size(488, 26);

        _guide.Text = "아래 창에서 마이크로소프트 계정으로 로그인해 주세요. 로그인을 마치면 이 창이 저절로 닫히고 게임 준비가 이어집니다.";
        _guide.ForeColor = TextColor;
        _guide.Location = new Point(16, 42);
        _guide.Size = new Size(488, 32);

        _web.Location = new Point(16, 78);
        _web.Size = new Size(488, 492);
        _web.TabIndex = 0;

        _status.Text = "로그인 창을 준비하는 중…";
        _status.ForeColor = TextColor;
        _status.Location = new Point(16, 576);
        _status.Size = new Size(488, 58);

        _btnRuntime.Text = "런타임 설치 페이지 열기";
        _btnRuntime.Location = new Point(16, 640);
        _btnRuntime.Size = new Size(176, 32);
        _btnRuntime.Visible = false;
        _btnRuntime.Click += (_, _) => OpenInBrowser(RuntimeDownloadUrl);

        _btnRetry.Text = "다시 로그인";
        _btnRetry.Location = new Point(276, 640);
        _btnRetry.Size = new Size(110, 32);
        _btnRetry.Visible = false;
        _btnRetry.Click += async (_, _) => await StartAsync();

        _btnCancel.Text = "취소";
        _btnCancel.Location = new Point(394, 640);
        _btnCancel.Size = new Size(110, 32);
        _btnCancel.Click += (_, _) =>
        {
            DialogResult = DialogResult.Cancel;
            Close();
        };

        Controls.Add(_title);
        Controls.Add(_guide);
        Controls.Add(_web);
        Controls.Add(_status);
        Controls.Add(_btnRuntime);
        Controls.Add(_btnRetry);
        Controls.Add(_btnCancel);

        AcceptButton = null;
        ResumeLayout(false);
    }

    // ─────────────────────────────────────── 시작 · 재시도

    private async Task StartAsync()
    {
        if (_runtimeMissing || _done) return;

        CancelWork();
        _cts = new CancellationTokenSource();

        _captured = false;
        _btnRetry.Visible = false;
        _btnRuntime.Visible = false;
        _web.Visible = true;
        _status.ForeColor = TextColor;
        _status.Text = "마이크로소프트 로그인 페이지를 불러오는 중…";

        try
        {
            await EnsureWebViewAsync();
            if (IsDisposed || _done) return;

            _web.CoreWebView2.Navigate(MicrosoftLogin.AuthorizationUrl);
            _log?.Invoke("앱 안의 로그인 창에서 마이크로소프트 로그인을 시작합니다.");
        }
        catch (WebView2RuntimeNotFoundException ex)
        {
            ShowRuntimeMissing(ex);
        }
        catch (OperationCanceledException)
        {
            // 창을 닫았다.
        }
        catch (Exception ex)
        {
            ShowRetryable("로그인 창을 열지 못했습니다.\n" + FirstLine(ex.Message));
            _log?.Invoke("[안내] 로그인 창을 열지 못했습니다: " + FirstLine(ex.Message));
        }
    }

    private async Task EnsureWebViewAsync()
    {
        _env ??= await GetEnvironmentAsync();
        _web.DefaultBackgroundColor = Color.White;
        await _web.EnsureCoreWebView2Async(_env);

        if (_wired) return;
        _wired = true;

        var core = _web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.IsZoomControlEnabled = false;

        core.NavigationStarting += OnNavigationStarting;
        core.NavigationCompleted += OnNavigationCompleted;
        core.NewWindowRequested += OnNewWindowRequested;
        core.ProcessFailed += OnProcessFailed;
        core.WindowCloseRequested += (_, _) => Close();
        core.DownloadStarting += (_, e) => e.Cancel = true;
    }

    // ─────────────────────────────────────── 로그인 페이지

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (_done || !MicrosoftLogin.IsRedirectUrl(e.Uri)) return;

        // oauth20_desktop.srf 로 넘어가기 전에 막고 code 만 가져온다.
        e.Cancel = true;
        if (_captured) return;

        var code = MicrosoftLogin.CodeFromRedirect(e.Uri);
        if (!string.IsNullOrWhiteSpace(code))
        {
            _captured = true;
            _ = CompleteLoginAsync(code!);
            return;
        }

        var (error, description) = MicrosoftLogin.ErrorFromRedirect(e.Uri);
        if (!string.IsNullOrWhiteSpace(error))
        {
            _captured = true;
            ShowRetryable("마이크로소프트 로그인이 완료되지 않았습니다.\n" + ErrorText(error!, description));
        }
    }

    private void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (_done || _captured) return;

        if (e.IsSuccess)
        {
            _status.ForeColor = TextColor;
            _status.Text = "마이크로소프트 계정으로 로그인해 주세요. 로그인을 마치면 창이 저절로 닫힙니다.";
            return;
        }

        ShowRetryable("로그인 페이지를 불러오지 못했습니다. (" + e.WebErrorStatus + ")\n[다시 로그인]을 눌러 주세요.");
    }

    private async Task CompleteLoginAsync(string code)
    {
        CancelWork();
        _cts = new CancellationTokenSource();
        var ct = _cts.Token;

        _btnRetry.Visible = false;
        _status.ForeColor = TextColor;
        _status.Text = "로그인 확인 중… (Xbox → 마인크래프트)";
        _log?.Invoke("마이크로소프트 로그인을 확인했습니다. 마인크래프트 계정을 확인하는 중…");

        try
        {
            var tokens = await MicrosoftLogin.ExchangeCodeAsync(code, ct);
            if (IsDisposed || _done) return;

            var session = await MicrosoftLogin.SignInAsync(tokens, ct);
            if (IsDisposed || _done) return;

            MsSessionStore.Save(session);
            Session = session;
            _log?.Invoke($"로그인 완료: {session.Username}");

            _done = true;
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
            _captured = false;
            ShowRetryable(ex.Message);
        }
        catch (Exception ex)
        {
            if (IsDisposed) return;
            _captured = false;
            ShowRetryable("로그인 중 문제가 생겼습니다.\n" + FirstLine(ex.Message));
        }
    }

    /// <summary>로그인 도중 새 창을 요청하면(다른 계정 추가·도움말 등) 앱 안의 작은 창으로 연다.</summary>
    private void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        if (_done)
        {
            e.Handled = true;
            return;
        }

        var popup = new Form
        {
            Text = "마이크로소프트 로그인",
            ClientSize = new Size(470, 620),
            StartPosition = FormStartPosition.CenterParent,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
            ShowInTaskbar = false,
            Font = Font
        };
        var view = new WebView2 { Dock = DockStyle.Fill };
        popup.Controls.Add(view);

        var deferral = e.GetDeferral();
        e.Handled = true;

        popup.Shown += async (_, _) =>
        {
            try
            {
                _env ??= await GetEnvironmentAsync();
                await view.EnsureCoreWebView2Async(_env);

                var core = view.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.NavigationStarting += OnNavigationStarting;
                core.NewWindowRequested += OnNewWindowRequested;
                core.WindowCloseRequested += (_, _) => popup.Close();
                core.DownloadStarting += (_, args) => args.Cancel = true;

                e.NewWindow = core;
            }
            catch (Exception ex)
            {
                _log?.Invoke("[안내] 로그인 중 새 창을 열지 못했습니다: " + FirstLine(ex.Message));
            }
            finally
            {
                deferral.Complete();
            }
        };

        popup.FormClosed += (_, _) => popup.Dispose();
        popup.Show(this);
    }

    private void OnProcessFailed(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        if (_done) return;
        ShowRetryable("로그인 창에 문제가 생겼습니다. (" + e.ProcessFailedKind + ")\n[다시 로그인]을 눌러 주세요.");
    }

    // ─────────────────────────────────────── 상태 표시

    private void ShowRetryable(string message)
    {
        if (IsDisposed) return;
        _status.ForeColor = ErrorColor;
        _status.Text = message;
        _btnRetry.Visible = true;
    }

    private void ShowRuntimeMissing(Exception ex)
    {
        _runtimeMissing = true;
        _web.Visible = false;
        _btnRetry.Visible = false;
        _btnRuntime.Visible = true;
        _status.ForeColor = ErrorColor;
        _status.Text = "이 PC에는 마이크로소프트 로그인에 쓰는 'WebView2 런타임'이 없습니다.\n" +
                       "[런타임 설치 페이지 열기]에서 설치한 뒤 런처를 다시 실행해 주세요.\n" +
                       "(설치 파일: Microsoft Edge WebView2 Runtime)";
        FailureMessage = "WebView2 런타임이 없어 로그인 창을 열지 못했습니다.\n" +
                         "설치 페이지: " + RuntimeDownloadUrl;
        _log?.Invoke("[안내] WebView2 런타임이 없어 로그인 창을 열지 못했습니다: " + FirstLine(ex.Message));
    }

    private void CancelWork()
    {
        try
        {
            _cts?.Cancel();
            _cts?.Dispose();
        }
        catch (Exception) { }
        _cts = null;
    }

    private void OpenInBrowser(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch (Exception ex)
        {
            _log?.Invoke("[안내] 브라우저를 열지 못했습니다: " + FirstLine(ex.Message));
        }
    }

    // WebView2 환경은 사용자 데이터 폴더마다 하나만 만들어 앱이 켜져 있는 동안 계속 쓴다.
    // (로그아웃 뒤 다시 로그인할 때 같은 폴더로 환경을 새로 만들면 "폴더가 이미 사용 중" 오류가 난다.)
    private static readonly object EnvGate = new();
    private static Task<CoreWebView2Environment>? _sharedEnv;

    private static Task<CoreWebView2Environment> GetEnvironmentAsync()
    {
        lock (EnvGate)
        {
            if (_sharedEnv == null || _sharedEnv.IsFaulted || _sharedEnv.IsCanceled)
                _sharedEnv = CoreWebView2Environment.CreateAsync(null, WebViewDataFolder());
            return _sharedEnv;
        }
    }

    private static string WebViewDataFolder()
    {
        var folder = Path.Combine(LauncherSettings.FolderPath, "webview2");
        try
        {
            Directory.CreateDirectory(folder);
            return folder;
        }
        catch (Exception)
        {
            var fallback = Path.Combine(Path.GetTempPath(), AppPaths.FolderName + "-webview2");
            try { Directory.CreateDirectory(fallback); } catch (Exception) { }
            return fallback;
        }
    }

    private static string ErrorText(string error, string? description)
    {
        var text = string.IsNullOrWhiteSpace(description) ? error : error + ": " + description;
        return error switch
        {
            "access_denied" => "로그인을 취소했습니다. [다시 로그인]을 눌러 주세요.",
            "server_error" or "temporarily_unavailable" => "마이크로소프트 로그인 서버에 일시적인 문제가 있습니다.\n잠시 뒤 [다시 로그인]을 눌러 주세요.",
            _ => text
        };
    }

    private static string FirstLine(string text)
    {
        var idx = text.IndexOf('\n');
        return (idx > 0 ? text.Substring(0, idx) : text).Trim();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            CancelWork();
            try { _web.Dispose(); } catch (Exception) { }
        }
        base.Dispose(disposing);
    }
}
