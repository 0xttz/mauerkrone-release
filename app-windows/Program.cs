using System.Diagnostics;
using System.Formats.Tar;
using System.IO.Compression;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Mauerkrone;

internal sealed class Fassung
{
    [JsonPropertyName("id")] public string Id { get; set; } = "";
    [JsonPropertyName("zeit")] public string Zeit { get; set; } = "";
    [JsonPropertyName("stand")] public string? Stand { get; set; }
    [JsonPropertyName("commit")] public string? Commit { get; set; }
    [JsonPropertyName("version")] public string? Version { get; set; }
    [JsonPropertyName("neu")] public List<string>? Neu { get; set; }
    [JsonPropertyName("paketUrl")] public string? PaketUrl { get; set; }
    [JsonPropertyName("sha256")] public string? Sha256 { get; set; }
    [JsonPropertyName("groesse")] public long? Groesse { get; set; }
}

internal sealed class Einstellungen
{
    public string? Gut { get; set; }
    public List<string> Schlecht { get; set; } = [];
    public bool Vollbild { get; set; }
}

internal sealed record Spielstand(string Ordner, Fassung Fassung);

internal static class Pfade
{
    public static readonly string Ablage = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Mauerkrone");
    public static readonly string Fassungen = Path.Combine(Ablage, "Fassungen");
    public static readonly string AktuellJson = Path.Combine(Ablage, "aktuell.json");
    public static readonly string MerkerJson = Path.Combine(Ablage, "merker.json");
    public static readonly string Bilder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.MyPictures),
        "Mauerkrone");
    public static readonly string Mitgeliefert = Path.Combine(AppContext.BaseDirectory, "spiel");
    public static readonly string WebViewDaten = Path.Combine(Ablage, "WebView2");

    public static string KanalUrl()
    {
        var env = Environment.GetEnvironmentVariable("MK_RELEASE_KANAL");
        if (!string.IsNullOrWhiteSpace(env)) return env.Trim();
        var file = Path.Combine(AppContext.BaseDirectory, "kanal.txt");
        if (File.Exists(file))
        {
            var txt = File.ReadAllText(file).Trim();
            if (!string.IsNullOrWhiteSpace(txt)) return txt;
        }
        return "https://mauerkrone.lennardkaye.me/kanal/aktuell.json";
    }
}

internal static class Speicher
{
    private static readonly JsonSerializerOptions JsonOpt = new()
    {
        PropertyNameCaseInsensitive = true,
        WriteIndented = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public static T? Lies<T>(string pfad) where T : class
    {
        try
        {
            if (!File.Exists(pfad)) return null;
            return JsonSerializer.Deserialize<T>(File.ReadAllText(pfad), JsonOpt);
        }
        catch { return null; }
    }

    public static void Schreib<T>(string pfad, T wert)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(pfad)!);
        var tmp = pfad + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(wert, JsonOpt), Encoding.UTF8);
        File.Move(tmp, pfad, overwrite: true);
    }

    public static Einstellungen MerkerLaden() => Lies<Einstellungen>(Pfade.MerkerJson) ?? new Einstellungen();
    public static void MerkerSpeichern(Einstellungen e) => Schreib(Pfade.MerkerJson, e);
}

internal static class Holer
{
    private static readonly Regex SichereId = new("^[A-Za-z0-9._-]{3,80}$", RegexOptions.Compiled);
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(10) };
    private static readonly SemaphoreSlim Sperre = new(1, 1);

    public static Spielstand Neueste()
    {
        var alt = Speicher.Lies<Fassung>(Path.Combine(Pfade.Mitgeliefert, "fassung.json"))
                  ?? new Fassung { Id = "mitgeliefert", Zeit = "" };
        var aktuell = Speicher.Lies<Fassung>(Pfade.AktuellJson);
        if (aktuell != null && SichereId.IsMatch(aktuell.Id) && string.CompareOrdinal(aktuell.Zeit, alt.Zeit) >= 0)
        {
            var ordner = Path.Combine(Pfade.Fassungen, aktuell.Id);
            if (File.Exists(Path.Combine(ordner, "index.html")))
                return new Spielstand(ordner, aktuell);
        }
        return new Spielstand(Pfade.Mitgeliefert, alt);
    }

    public static async Task<Fassung?> HoleAsync(string? laufendeId)
    {
        if (!await Sperre.WaitAsync(0)) return null;
        try
        {
            if (!Uri.TryCreate(Pfade.KanalUrl(), UriKind.Absolute, out var kanal)) return null;
            using var jsonCts = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            using var req = new HttpRequestMessage(HttpMethod.Get, kanal);
            req.Headers.CacheControl = new System.Net.Http.Headers.CacheControlHeaderValue { NoCache = true };
            using var resp = await Http.SendAsync(req, jsonCts.Token);
            if (!resp.IsSuccessStatusCode) return null;
            var json = await resp.Content.ReadAsStringAsync(jsonCts.Token);
            var f = JsonSerializer.Deserialize<Fassung>(json, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            if (f == null || !SichereId.IsMatch(f.Id) || string.IsNullOrWhiteSpace(f.PaketUrl) || string.IsNullOrWhiteSpace(f.Sha256))
                return null;
            var erwartet = f.Sha256.Trim().ToLowerInvariant();
            if (erwartet.Length != 64) return null;

            var merker = Speicher.MerkerLaden();
            var kennung = f.Commit ?? f.Id;
            if (merker.Schlecht.Contains(kennung) || merker.Schlecht.Contains(f.Id)) return null;

            var da = Speicher.Lies<Fassung>(Pfade.AktuellJson);
            var alt = Speicher.Lies<Fassung>(Path.Combine(Pfade.Mitgeliefert, "fassung.json"));
            if (da != null && da.Id == f.Id && File.Exists(Path.Combine(Pfade.Fassungen, da.Id, "index.html")))
                return null;
            if (alt != null && !string.IsNullOrEmpty(alt.Zeit) && string.CompareOrdinal(f.Zeit, alt.Zeit) <= 0)
                return null;

            var paketUri = new Uri(kanal, f.PaketUrl);
            Directory.CreateDirectory(Pfade.Fassungen);
            var roh = Path.Combine(Pfade.Fassungen, $".neu-{Environment.ProcessId}");
            var tmpArchiv = Path.Combine(Path.GetTempPath(), $"mauerkrone-{Environment.ProcessId}.tar.gz");
            try
            {
                if (Directory.Exists(roh)) Directory.Delete(roh, true);
                Directory.CreateDirectory(roh);

                using (var packResp = await Http.GetAsync(paketUri, HttpCompletionOption.ResponseHeadersRead))
                {
                    if (!packResp.IsSuccessStatusCode) return null;
                    await using var fs = File.Create(tmpArchiv);
                    await packResp.Content.CopyToAsync(fs);
                }

                string hash;
                await using (var fs = File.OpenRead(tmpArchiv))
                {
                    hash = Convert.ToHexString(await SHA256.HashDataAsync(fs)).ToLowerInvariant();
                }
                if (hash != erwartet) return null;

                var rohVoll = Path.GetFullPath(roh) + Path.DirectorySeparatorChar;
                await using (var fs = File.OpenRead(tmpArchiv))
                await using (var gz = new GZipStream(fs, CompressionMode.Decompress))
                await using (var tar = new TarReader(gz))
                {
                    while (await tar.GetNextEntryAsync() is { } eintrag)
                    {
                        if (eintrag.EntryType is TarEntryType.SymbolicLink or TarEntryType.HardLink)
                            return null;
                        var rel = eintrag.Name.Replace('/', Path.DirectorySeparatorChar).TrimStart(Path.DirectorySeparatorChar);
                        if (string.IsNullOrEmpty(rel) || rel == ".") continue;
                        var zielPfad = Path.GetFullPath(Path.Combine(roh, rel));
                        if (!zielPfad.StartsWith(rohVoll, StringComparison.OrdinalIgnoreCase)) return null;
                        if (eintrag.EntryType == TarEntryType.Directory)
                        {
                            Directory.CreateDirectory(zielPfad);
                        }
                        else if (eintrag.EntryType == TarEntryType.RegularFile)
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(zielPfad)!);
                            await eintrag.ExtractToFileAsync(zielPfad, overwrite: true);
                        }
                    }
                }

                if (!File.Exists(Path.Combine(roh, "index.html"))) return null;
                Speicher.Schreib(Path.Combine(roh, "fassung.json"), f);
                var ziel = Path.Combine(Pfade.Fassungen, f.Id);
                if (Directory.Exists(ziel)) Directory.Delete(ziel, true);
                Directory.Move(roh, ziel);
                Speicher.Schreib(Pfade.AktuellJson, f);
                Aufraeumen(laufendeId, merker.Gut);
                return f;
            }
            finally
            {
                try { if (File.Exists(tmpArchiv)) File.Delete(tmpArchiv); } catch { }
                try { if (Directory.Exists(roh)) Directory.Delete(roh, true); } catch { }
            }
        }
        catch { return null; }
        finally { Sperre.Release(); }
    }

    private static void Aufraeumen(string? laufend, string? gut)
    {
        try
        {
            var alle = Directory.GetDirectories(Pfade.Fassungen)
                .Select(Path.GetFileName)
                .Where(n => n != null && Regex.IsMatch(n, "^\\d{8}-\\d{6}-"))
                .OrderBy(n => n, StringComparer.Ordinal)
                .ToList();
            foreach (var name in alle.SkipLast(3))
            {
                if (name == null || name == laufend || name == gut) continue;
                try { Directory.Delete(Path.Combine(Pfade.Fassungen, name), true); } catch { }
            }
        }
        catch { }
    }
}

internal sealed class Hauptfenster : Form
{
    private const string HOST = "spiel.mauerkrone.lokal";
    private readonly WebView2 web = new() { Dock = DockStyle.Fill };
    private readonly System.Windows.Forms.Timer updateUhr = new() { Interval = 120_000 };
    private readonly System.Windows.Forms.Timer wacheUhr = new() { Interval = 400 };
    private Spielstand stand;
    private string? zuletztGespeichert;
    private string? hinweis;
    private int wacheNr;
    private DateTime wacheStart, wacheZuletzt;
    private string wacheBalken = "";
    private bool vollbild;
    private bool schliesst;
    private FormBorderStyle alterRahmen = FormBorderStyle.Sizable;
    private FormWindowState alterZustand = FormWindowState.Normal;
    private Rectangle alteGrenzen;

    public Hauptfenster()
    {
        stand = Holer.Neueste();
        Text = "Mauerkrone";
        BackColor = Color.FromArgb(21, 17, 13);
        MinimumSize = new Size(1000, 620);
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1440, 900);
        Size = new Size(Math.Min(1680, (int)(area.Width * 0.86)), Math.Min(1000, (int)(area.Height * 0.9)));
        var ico = Path.Combine(AppContext.BaseDirectory, "Mauerkrone.ico");
        if (File.Exists(ico)) Icon = new Icon(ico);
        Controls.Add(web);

        Load += async (_, _) => await StarteWebViewAsync();
        FormClosing += Hauptfenster_FormClosing;
        updateUhr.Tick += async (_, _) =>
        {
            var neu = await Holer.HoleAsync(stand.Fassung.Id);
            if (neu != null)
                await ToastAsync("Eine neue Fassung steht bereit — mit Strg+R wechseln.", 4);
        };
        wacheUhr.Tick += async (_, _) => await PruefeStartAsync();
    }

    private async Task StarteWebViewAsync()
    {
        try
        {
            _ = CoreWebView2Environment.GetAvailableBrowserVersionString();
        }
        catch
        {
            var antwort = MessageBox.Show(
                "Für Mauerkrone wird Microsoft Edge WebView2 benötigt. Möchtest du die offizielle Installationsseite öffnen?",
                "Mauerkrone",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information);
            if (antwort == DialogResult.Yes)
                Process.Start(new ProcessStartInfo("https://developer.microsoft.com/de-de/microsoft-edge/webview2/") { UseShellExecute = true });
            Close();
            return;
        }

        Directory.CreateDirectory(Pfade.WebViewDaten);
        var env = await CoreWebView2Environment.CreateAsync(null, Pfade.WebViewDaten,
            new CoreWebView2EnvironmentOptions("--enable-unsafe-webgpu --force_high_performance_gpu"));
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;

        await core.AddScriptToExecuteOnDocumentCreatedAsync(
            """
            window.__app = true;
            window.__freigabe = true;
            window.__frueh = [];
            addEventListener('error', e => {
              if (__frueh.length < 5) __frueh.push(String(e.message || e.target?.src || e.target?.href || 'Fehler'));
            }, true);
            addEventListener('contextmenu', e => {
              if (!e.target.closest?.('input, textarea')) e.preventDefault();
            });
            addEventListener('keydown', e => {
              if (e.key === 'F11') { e.preventDefault(); window.chrome?.webview?.postMessage('vollbild'); return; }
              if (!e.ctrlKey || e.repeat) return;
              const k = e.key.toLowerCase();
              if (k === 's') { e.preventDefault(); window.chrome?.webview?.postMessage('speichern'); }
              else if (k === 'l') { e.preventDefault(); window.chrome?.webview?.postMessage('laden'); }
              else if (k === 'r') { e.preventDefault(); window.chrome?.webview?.postMessage('update'); }
            }, true);
            """);

        core.WebMessageReceived += (_, e) => BeginInvoke(() => VerarbeiteNachricht(e.TryGetWebMessageAsString()));
        core.NavigationStarting += (_, e) =>
        {
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) && u.Host != HOST && u.Scheme is "http" or "https")
            {
                e.Cancel = true;
                Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
            }
        };
        core.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) && u.Scheme is "http" or "https")
                Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
        };

        core.AddWebResourceRequestedFilter($"https://{HOST}/bauhuette/*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) =>
        {
            var path = new Uri(e.Request.Uri).AbsolutePath;
            if (path.EndsWith("/zeige", StringComparison.Ordinal))
            {
                if (!string.IsNullOrEmpty(zuletztGespeichert) && File.Exists(zuletztGespeichert))
                    Process.Start("explorer.exe", $"/select,\"{zuletztGespeichert}\"");
                var ms = new MemoryStream(Encoding.UTF8.GetBytes("{}"));
                e.Response = core.Environment.CreateWebResourceResponse(ms, 200, "OK", "Content-Type: application/json; charset=utf-8");
                return;
            }
            var leer = new MemoryStream(Encoding.UTF8.GetBytes("nicht da"));
            e.Response = core.Environment.CreateWebResourceResponse(leer, 404, "Not Found", "Content-Type: text/plain; charset=utf-8");
        };

        core.DownloadStarting += (_, e) =>
        {
            Directory.CreateDirectory(Pfade.Bilder);
            var orig = Path.GetFileName(e.ResultFilePath);
            if (string.IsNullOrWhiteSpace(orig)) orig = "Mauerkrone.png";
            var stamm = Path.GetFileNameWithoutExtension(orig);
            var endung = Path.GetExtension(orig);
            var ziel = Path.Combine(Pfade.Bilder, orig);
            int i = 2;
            while (File.Exists(ziel)) { ziel = Path.Combine(Pfade.Bilder, $"{stamm} {i}{endung}"); i++; }
            e.ResultFilePath = ziel;
            e.Handled = true;
            var op = e.DownloadOperation;
            op.StateChanged += async (_, _) =>
            {
                if (op.State == CoreWebView2DownloadState.Completed)
                {
                    zuletztGespeichert = ziel;
                    var nameJson = JsonSerializer.Serialize(Path.GetFileName(ziel));
                    await core.ExecuteScriptAsync($"dispatchEvent(new CustomEvent('gespeichert', {{ detail: {{ name: {nameJson}, ort: 'Bilder/Mauerkrone' }} }}));");
                }
                else if (op.State == CoreWebView2DownloadState.Interrupted)
                {
                    var errJson = JsonSerializer.Serialize(op.InterruptReason.ToString());
                    await core.ExecuteScriptAsync($"dispatchEvent(new CustomEvent('gespeichert', {{ detail: {{ fehler: {errJson} }} }}));");
                }
            };
        };

        core.NavigationCompleted += (_, _) =>
        {
            wacheStart = wacheZuletzt = DateTime.UtcNow;
            wacheBalken = "";
            wacheUhr.Start();
        };

        if (Speicher.MerkerLaden().Vollbild) SetzeVollbild(true);
        LadeStand(stand);
        updateUhr.Start();

        // Im Hintergrund beim Start nach neuer Version schauen (blockiert den Spielstart nicht).
        _ = Task.Run(async () =>
        {
            var neu = await Holer.HoleAsync(stand.Fassung.Id);
            if (neu != null && !IsDisposed)
                BeginInvoke(async () => await ToastAsync("Eine neue Fassung wurde geladen — mit Strg+R wechseln.", 4));
        });
    }

    private void LadeStand(Spielstand s)
    {
        stand = s;
        wacheNr++;
        web.CoreWebView2.SetVirtualHostNameToFolderMapping(
            HOST, s.Ordner, CoreWebView2HostResourceAccessKind.Allow);
        web.CoreWebView2.Navigate($"https://{HOST}/index.html");
    }

    private async void VerarbeiteNachricht(string msg)
    {
        var core = web.CoreWebView2;
        if (core == null) return;
        switch (msg)
        {
            case "vollbild":
                SetzeVollbild(!vollbild);
                break;
            case "speichern":
                await core.ExecuteScriptAsync(
                    "if (window.game?.world && !game.busy && !game.gast && !game.szene) { if (game.quickSave) game.quickSave(); else game.save('quick', 'Schnellspeicher'); }");
                break;
            case "laden":
                await core.ExecuteScriptAsync(
                    "if (window.game && !game.busy && !game.gast && !game.szene) { if (game.quickLoad) game.quickLoad('Strg+L'); else game.load('quick'); }");
                break;
            case "update":
                await ToastAsync("Suche nach Updates …", 3);
                await SichereAsync(weiter: true);
                await Holer.HoleAsync(stand.Fassung.Id);
                var neu = Holer.Neueste();
                if (neu.Fassung.Id != stand.Fassung.Id) LadeStand(neu);
                else await ToastAsync("Du spielst bereits die neueste Fassung.", 2);
                break;
        }
    }

    private void SetzeVollbild(bool an)
    {
        if (an == vollbild) return;
        vollbild = an;
        if (an)
        {
            alterRahmen = FormBorderStyle;
            alterZustand = WindowState;
            alteGrenzen = Bounds;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
        }
        else
        {
            FormBorderStyle = alterRahmen;
            WindowState = alterZustand;
            Bounds = alteGrenzen;
        }
        var m = Speicher.MerkerLaden();
        m.Vollbild = an;
        Speicher.MerkerSpeichern(m);
    }

    private async Task PruefeStartAsync()
    {
        if (web.CoreWebView2 == null) return;
        var nr = wacheNr;
        try
        {
            var raw = await web.CoreWebView2.ExecuteScriptAsync(
                "(() => { const f = window.__frueh || []; return window.__st ? (__st.fehlschlag ? 'x' + __st.fehlschlag : __st.ready ? 'ja' : 'l' + (document.getElementById('vh-balken')?.style.width || '') + (document.getElementById('vh-zeile')?.textContent || '')) : performance.now() > 3000 && f.length ? 'x' + f.join(' | ') : ''; })()");
            if (nr != wacheNr) return;
            var q = JsonSerializer.Deserialize<string>(raw) ?? "";
            if (q == "ja")
            {
                wacheUhr.Stop();
                var m = Speicher.MerkerLaden();
                m.Gut = stand.Fassung.Id;
                Speicher.MerkerSpeichern(m);
                if (!string.IsNullOrEmpty(hinweis))
                {
                    var h = hinweis; hinweis = null;
                    await ToastAsync(h, 4);
                }
            }
            else if (q.StartsWith("x"))
            {
                wacheUhr.Stop();
                Zurueck();
            }
            else
            {
                var jetzt = DateTime.UtcNow;
                var minimiert = WindowState == FormWindowState.Minimized;
                var weiter = q.StartsWith("l") && q != wacheBalken;
                if (weiter || minimiert) { wacheZuletzt = jetzt; wacheBalken = q; }
                if (minimiert) wacheStart = jetzt;
                if ((jetzt - wacheZuletzt).TotalSeconds > 45 || (jetzt - wacheStart).TotalSeconds > 180)
                {
                    wacheUhr.Stop();
                    Zurueck();
                }
            }
        }
        catch { }
    }

    private void Zurueck()
    {
        var m = Speicher.MerkerLaden();
        var kaputt = stand.Fassung;
        if (m.Gut == null || m.Gut == kaputt.Id) return;
        var gutOrdner = Path.Combine(Pfade.Fassungen, m.Gut);
        var gutFassung = Speicher.Lies<Fassung>(Path.Combine(gutOrdner, "fassung.json"));
        if (gutFassung == null || !File.Exists(Path.Combine(gutOrdner, "index.html"))) return;
        m.Schlecht.Add(kaputt.Commit ?? kaputt.Id);
        if (m.Schlecht.Count > 30) m.Schlecht = m.Schlecht.TakeLast(30).ToList();
        Speicher.MerkerSpeichern(m);
        Speicher.Schreib(Pfade.AktuellJson, gutFassung);
        hinweis = "Der neueste Stand ließ sich nicht starten, du spielst weiter die vorige Fassung.";
        LadeStand(new Spielstand(gutOrdner, gutFassung));
    }

    private async Task ToastAsync(string text, int sek)
    {
        if (web.CoreWebView2 == null || IsDisposed) return;
        var tJson = JsonSerializer.Serialize(text);
        try { await web.CoreWebView2.ExecuteScriptAsync($"window.game?.toast?.({tJson}, {sek});"); } catch { }
    }

    private async Task SichereAsync(bool weiter)
    {
        if (web.CoreWebView2 == null) return;
        var w = weiter ? "true" : "false";
        var aufgabe = web.CoreWebView2.ExecuteScriptAsync(
            $"(async () => {{ if (window.game?.world && !game.world.over && await game.save('auto0', 'Beim Beenden') && {w}) sessionStorage.setItem('mk.weiter', 'auto0'); }})()");
        await Task.WhenAny(aufgabe, Task.Delay(2500));
    }

    private async void Hauptfenster_FormClosing(object? sender, FormClosingEventArgs e)
    {
        if (schliesst) return;
        schliesst = true;
        e.Cancel = true;
        updateUhr.Stop();
        wacheUhr.Stop();
        await SichereAsync(weiter: false);
        Close();
    }
}

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Hauptfenster());
    }
}
