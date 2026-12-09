namespace PackPatcher;

/// <summary>저장된 로그인을 최대한 재사용하고, 필요하면 로그인 창을 띄운다.</summary>
public static class AccountService
{
    public static async Task<MsSession> EnsureSessionAsync(IWin32Window owner, Action<string> log, CancellationToken ct)
    {
        var saved = MsSessionStore.Load();
        if (saved != null)
        {
            if (saved.IsUsable)
            {
                log($"저장된 로그인을 씁니다: {saved.Username}");
                return saved;
            }

            if (!string.IsNullOrWhiteSpace(saved.RefreshToken))
            {
                try
                {
                    log("저장된 로그인 정보를 갱신하는 중…");
                    var tokens = await MicrosoftLogin.RefreshAsync(saved.RefreshToken!, ct);
                    var session = await MicrosoftLogin.SignInAsync(tokens, ct);
                    MsSessionStore.Save(session);
                    log($"로그인 갱신 완료: {session.Username}");
                    return session;
                }
                catch (OperationCanceledException)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    log("[안내] 자동 로그인에 실패해 다시 로그인합니다. (" + FirstLine(ex.Message) + ")");
                }
            }
        }

        log("마이크로소프트 로그인 창을 엽니다.");
        using var form = new LoginForm(log);
        var result = form.ShowDialog(owner);
        if (result != DialogResult.OK || form.Session == null)
        {
            var message = string.IsNullOrWhiteSpace(form.FailureMessage)
                ? "로그인이 취소되었습니다."
                : form.FailureMessage!;
            throw new GameLaunchException(message);
        }

        log($"로그인 완료: {form.Session.Username}");
        return form.Session;
    }

    private static string FirstLine(string text)
    {
        var idx = text.IndexOf('\n');
        return (idx > 0 ? text.Substring(0, idx) : text).Trim();
    }
}
