namespace PackPatcher;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);

        Application.ThreadException += (_, e) =>
            MessageBox.Show(
                "예상하지 못한 문제가 생겼습니다.\n\n" + e.Exception.Message,
                PatcherConfig.DisplayServerName + " 패처",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);

        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
        {
            if (e.ExceptionObject is Exception ex)
            {
                MessageBox.Show(
                    "예상하지 못한 문제가 생겼습니다.\n\n" + ex.Message,
                    PatcherConfig.DisplayServerName + " 패처",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        };

        Application.Run(new MainForm());
    }
}
