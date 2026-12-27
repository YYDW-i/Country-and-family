using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

// This window runs before Electron exists. Keep painting while the worker
// inflates the two large files (the runtime and app.asar) in small chunks.
internal sealed class Portable : Form
{
    readonly Bitmap backdrop = new Bitmap(800, 450);
    readonly Timer timer = new Timer { Interval = 33 };
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly string directory = Path.Combine(Path.GetTempPath(), "Shanhe-" + Guid.NewGuid().ToString("N"));
    volatile int percent;
    volatile bool cancelled;
    bool finished;
    Process game;
    int result = 1;

    static Bitmap LoadArt(string name)
    {
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var image = Image.FromStream(stream)) return new Bitmap(image);
    }

    Portable()
    {
        ClientSize = backdrop.Size;
        // Paint the artwork once. Only the label and progress strip animate.
        using (var g = Graphics.FromImage(backdrop))
        using (var landscape = LoadArt("dawn"))
        using (var title = LoadArt("title"))
        using (var mist = new LinearGradientBrush(new Rectangle(0, 0, 390, 450),
            Color.FromArgb(185, 255, 240, 210), Color.FromArgb(0, 255, 240, 210), 0f)) {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.DrawImage(landscape, ClientRectangle);
            mist.WrapMode = WrapMode.TileFlipX;
            g.FillRectangle(mist, 0, 0, 390, 450);
            g.DrawImage(title, 43, 104, 295, 95);
        }
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        DoubleBuffered = true;
        timer.Tick += delegate {
            Text = Application.ProductName + " · " + percent + "%";
            Invalidate(new Rectangle(40, 240, 310, 60));
        };
        FormClosing += (sender, e) => {
            if (!finished && e.CloseReason == CloseReason.UserClosing) {
                cancelled = true;
                e.Cancel = true;
            }
        };
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.DrawImageUnscaled(backdrop, 0, 0);
        int progress = percent;
        double seconds = clock.Elapsed.TotalSeconds;
        var ink = Color.FromArgb(58, 38, 23);
        var label = progress < 100 ? "正在解压游戏文件" : "正在启动游戏";
        using (var font = new Font("Microsoft YaHei", 16, GraphicsUnit.Pixel))
        using (var brush = new SolidBrush(ink)) {
            g.DrawString(label + new string('.', 1 + (int)(seconds * 3) % 3), font, brush, 48, 248);
            string value = progress + "%";
            g.DrawString(value, font, brush, 338 - g.MeasureString(value, font).Width, 248);
        }
        var track = new Rectangle(50, 282, 285, 6);
        using (var ground = new SolidBrush(Color.FromArgb(67, 46, 31, 21)))
            g.FillRectangle(ground, track);
        int width = track.Width * progress / 100;
        if (width > 0) {
            using (var fill = new LinearGradientBrush(track, Color.FromArgb(115, 34, 19),
                Color.FromArgb(192, 62, 24), 0f))
                g.FillRectangle(fill, track.X, track.Y, width, track.Height);
        }
        // The travelling highlight indicates activity, independent of percentage.
        g.SetClip(track);
        int x = (int)((seconds * 225) % (track.Width + 100)) - 50 + track.X;
        using (var glow = new LinearGradientBrush(new Rectangle(x - 48, track.Y, 96, 6),
            Color.Transparent, Color.FromArgb(252, 210, 110), 0f)) {
            glow.SetBlendTriangularShape(0.5f);
            g.FillRectangle(glow, x - 48, track.Y, 96, 6);
        }
        g.ResetClip();
    }

    void Unpack()
    {
        string root = Path.GetFullPath(directory) + Path.DirectorySeparatorChar;
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("game.zip"))
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Read)) {
            long total = zip.Entries.Sum(entry => entry.Length), written = 0;
            var buffer = new byte[131072];
            foreach (var entry in zip.Entries) {
                string path = Path.GetFullPath(Path.Combine(root, entry.FullName));
                if (!path.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("游戏文件路径无效");
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                if (entry.Name.Length == 0) continue;
                using (var source = entry.Open())
                using (var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write)) {
                    int count;
                    while ((count = source.Read(buffer, 0, buffer.Length)) > 0) {
                        if (cancelled) return;
                        file.Write(buffer, 0, count);
                        written += count;
                        percent = (int)Math.Min(99, 100 * written / total);
                    }
                    if (file.Length != entry.Length) throw new InvalidDataException("游戏文件不完整");
                }
            }
        }
        percent = 100;
    }

#if AUTOMATION
    // Only the test launcher passes Playwright's debugging arguments through.
    static string Quote(string arg)
    {
        return "\"" + Regex.Replace(arg, @"(\\*)(""|$)", m =>
            m.Groups[1].Value + (m.Groups[2].Length == 0 ? "" : "\\") + m.Value) + "\"";
    }
#endif

    protected override async void OnShown(EventArgs args)
    {
        base.OnShown(args);
        timer.Start();
        try {
            await Task.Run((Action)Unpack);
            if (cancelled) return;
            var start = new ProcessStartInfo(Path.Combine(directory, Application.ProductName + ".exe")) {
                UseShellExecute = false,
                WorkingDirectory = directory,
#if AUTOMATION
                Arguments = string.Join(" ", Environment.GetCommandLineArgs().Skip(1).Select(Quote))
#endif
            };
            start.EnvironmentVariables["PORTABLE_EXECUTABLE_FILE"] = Application.ExecutablePath;
            start.EnvironmentVariables["PORTABLE_EXECUTABLE_DIR"] = Application.StartupPath;
            start.EnvironmentVariables["PORTABLE_EXECUTABLE_APP_FILENAME"] = Application.ProductName;
            game = Process.Start(start);
            while (!game.HasExited && game.MainWindowHandle == IntPtr.Zero && !cancelled) {
                await Task.Delay(60);
                game.Refresh();
            }
            if (game.HasExited && game.ExitCode != 0)
                throw new InvalidOperationException("游戏提前退出，错误码 " + game.ExitCode);
        } catch (Exception error) {
            MessageBox.Show(this, "启动失败，请检查可用磁盘空间和游戏文件。\n" + error.Message,
                Application.ProductName, MessageBoxButtons.OK, MessageBoxIcon.Error);
        } finally {
            finished = true;
            timer.Stop();
            Close();
        }
    }

    [STAThread]
    static int Main()
    {
        Application.EnableVisualStyles();
        using (var app = new Portable()) {
            Application.Run(app);
            app.timer.Dispose();
            app.backdrop.Dispose();
            if (app.game != null) {
                using (app.game) {
                    app.game.WaitForExit();
                    app.result = app.game.ExitCode;
                }
            }
            // Chromium's GPU helpers can still hold DLLs after the main window
            // closes. Retry only this launcher's own random directory.
            for (int i = 0; i < 21 && Directory.Exists(app.directory); ++i) {
                try { Directory.Delete(app.directory, true); }
                catch (IOException) { System.Threading.Thread.Sleep(500); }
                catch (UnauthorizedAccessException) { System.Threading.Thread.Sleep(500); }
            }
            return app.result;
        }
    }
}
