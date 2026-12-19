# Czytnik statystyk FC 24: gdy po meczu przeglądasz statystyki, odczytuje je z ekranu (sam albo na klawisz F9) i podaje aplikacji (index.html).
# Tylko patrzy na ekran: niczego nie klika, nie wysyła klawiszy i nie zagląda do pamięci gry. Z plików gry czyta tylko zapis kariery.
# Uruchomienie: dwuklik na czytnik.cmd. Koniec: zamknij okno.
param(
  [string]$Proces = 'FC24',
  [string]$Folder = (Join-Path $PSScriptRoot 'zrzuty'),
  [string]$Zrodlo = '',      # zamiast z ekranu weź gotowe zrzuty .jpg z tego folderu (np. ze Steama); oryginały zostają
  [string]$Zapisy = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'FC 24\settings'),
  [int]$Port = 8724,
  [ConsoleKey]$Klawisz = 'F9',   # zrzut na żądanie, działa tylko w oknie gry
  [string]$Raz = ''          # do testów: zapisz odczyt do tego pliku i zakończ
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Runtime.WindowsRuntime, System.Web.Extensions
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Collections.Concurrent; using System.Threading; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Ekran {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr H; public uint Co; public IntPtr A, B; public uint Czas; public POINT P; }
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG m, IntPtr h, uint a, uint b, uint usun);
  [DllImport("user32.dll")] static extern uint MsgWaitForMultipleObjects(uint n, IntPtr h, bool all, uint ms, uint co);
  public const int W = 160, H = 90;
  static byte[] ostatni;
  public static void Start() { SetProcessDPIAware(); }
  public static int AktywnyPid() { uint p; GetWindowThreadProcessId(GetForegroundWindow(), out p); return (int)p; }
  public static Bitmap Zrzut() {
    IntPtr h = GetForegroundWindow(); RECT r; POINT p = new POINT();
    if (h == IntPtr.Zero || !GetClientRect(h, out r) || r.R < 800 || r.B < 450) return null;
    ClientToScreen(h, ref p);
    Bitmap b = new Bitmap(r.R, r.B, PixelFormat.Format24bppRgb);
    using (Graphics g = Graphics.FromImage(b)) g.CopyFromScreen(p.X, p.Y, 0, 0, b.Size);
    return b;
  }
  // Klawisz: osobny wątek robi zrzut od razu, nawet gdy poprzedni ekran jest jeszcze czytany. Klawisz jest zajęty tylko, gdy gra jest na wierzchu.
  public class Zlapany { public Bitmap Obraz; public long Czas; }
  public static volatile int[] Gra = new int[0];
  public static volatile bool Zajety;
  static readonly ConcurrentQueue<Zlapany> kolejka = new ConcurrentQueue<Zlapany>();
  public static Zlapany Wez() { Zlapany z; return kolejka.TryDequeue(out z) ? z : null; }
  public static void Nasluch(int vk) {
    Thread t = new Thread(() => {
      bool mam = false; MSG m;
      while (true) {
        bool gra = Array.IndexOf(Gra, AktywnyPid()) >= 0;
        if (gra && !mam) { mam = RegisterHotKey(IntPtr.Zero, 1, 0x4000, (uint)vk); Zajety = !mam; }
        else if (!gra && mam) { UnregisterHotKey(IntPtr.Zero, 1); mam = false; }
        MsgWaitForMultipleObjects(0, IntPtr.Zero, false, 300, 0x4FF);
        while (PeekMessage(out m, IntPtr.Zero, 0, 0, 1)) {
          if (m.Co != 0x312 || Array.IndexOf(Gra, AktywnyPid()) < 0) continue;
          Bitmap b = null; try { b = Zrzut(); } catch { }   // np. gra właśnie przełącza tryb ekranu
          if (b == null) { Console.Beep(400, 250); continue; }
          kolejka.Enqueue(new Zlapany { Obraz = b, Czas = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds });
          Console.Beep(1600, 60);
        }
      }
    });
    t.IsBackground = true; t.Start();
  }
  static byte[] Piksele(Bitmap b, out int stride) {
    BitmapData d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
    byte[] raw = new byte[d.Stride * b.Height]; Marshal.Copy(d.Scan0, raw, 0, raw.Length); stride = d.Stride; b.UnlockBits(d); return raw;
  }
  // Odcisk = ile jasnych pikseli (napisy) jest w każdym polu siatki, w promilach. Tło gry powoli się porusza, ale jest przyciemnione, więc nie przeszkadza.
  public static byte[] Odcisk(Bitmap b) {
    int s; byte[] p = Piksele(b, out s); int[] n = new int[W * H]; byte[] o = new byte[W * H];
    for (int y = 0; y < b.Height; y++) for (int x = 0, i = y * s, gy = y * H / b.Height * W; x < b.Width; x++, i += 3) if (p[i] > 200 && p[i + 1] > 200 && p[i + 2] > 200) n[gy + x * W / b.Width]++;
    double cell = (double)b.Width * b.Height / (W * H);
    for (int i = 0; i < n.Length; i++) o[i] = (byte)Math.Min(255, n[i] * 255 / cell);
    return o;
  }
  public static int Zmiany(byte[] a, byte[] b) { if (a == null || b == null) return W * H; int n = 0; for (int i = 0; i < a.Length; i++) if (Math.Abs(a[i] - b[i]) > 12) n++; return n; }
  // Pamiętamy tylko ostatni ekran: stojący obraz czytamy raz, a powrót na wcześniejszy ekran czyta go od nowa.
  public static bool Znany(byte[] o) { return Zmiany(ostatni, o) == 0; }
  public static void Zapamietaj(byte[] o) { ostatni = o; }
  public static bool Czarny(Bitmap b) { for (int y = 5; y < b.Height; y += 40) for (int x = 5; x < b.Width; x += 40) { Color c = b.GetPixel(x, y); if (c.R + c.G + c.B > 24) return false; } return true; }
  // Cały obraz w wysokości 1080, w formacie dla OCR.
  public static byte[] DoOcr(Bitmap src, out int ow, out int oh) {
    oh = 1080; ow = 1080 * src.Width / src.Height;
    using (Bitmap b = new Bitmap(ow, oh, PixelFormat.Format32bppArgb)) {
      using (Graphics g = Graphics.FromImage(b)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.DrawImage(src, 0, 0, ow, oh); }
      BitmapData d = b.LockBits(new Rectangle(0, 0, ow, oh), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      byte[] p = new byte[ow * oh * 4]; Marshal.Copy(d.Scan0, p, 0, p.Length); b.UnlockBits(d);
      return p;
    }
  }
  public static void Zapisz(Bitmap b, string plik) {
    ImageCodecInfo jpg = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
    using (EncoderParameters p = new EncoderParameters(1)) { p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 95L); b.Save(plik, jpg, p); }
  }
}
'@
[Ekran]::Start()

# ---------- rozpoznawanie tekstu (wbudowane w Windows) ----------
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod([Windows.Media.Ocr.OcrResult])
$ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $ocr) { Write-Host 'W Windows brakuje rozpoznawania tekstu (Ustawienia > Czas i język > Język > polski > Opcje).' -ForegroundColor Red; exit 1 }
function ConvertTo-JsonText([string]$t) { $json.Serialize($t) }
function Join-Screens { '[' + (($ekrany | ForEach-Object { $_.json }) -join ',') + ']' }
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer; $json.MaxJsonLength = 100MB

# Zwraca linie tekstu: "x,y,szerokość,wysokość,tekst" w układzie 1920x1080, każda w osobnym wierszu.
function Read-Text($bmp) {
  $ow = 0; $oh = 0
  $bytes = [Ekran]::DoOcr($bmp, [ref]$ow, [ref]$oh)
  $buf = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer($bytes)
  $sb = [Windows.Graphics.Imaging.SoftwareBitmap]::CreateCopyFromBuffer($buf, [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, $ow, $oh)
  try { $t = $asTask.Invoke($null, @($ocr.RecognizeAsync($sb))); $null = $t.Wait(-1); $r = $t.Result } finally { $sb.Dispose() }
  $out = foreach ($l in $r.Lines) {
    $ws = @($l.Words); $a = $ws[0].BoundingRect; $b = $ws[-1].BoundingRect
    '{0},{1},{2},{3},{4}' -f [int]$a.X, [int]$a.Y, [int]($b.X + $b.Width - $a.X), [int]$a.Height, $l.Text
  }
  $out -join "`n"
}
function Read-Screen($bmp) {
  $linie = Read-Text $bmp
  $kto = if ($linie -match 'Analiza wyst') { 'gracz' } elseif ($linie -match 'Wydarzenia' -and $linie -match '\d+:\d\d') { 'druzyna' } else { return $null }
  '"kto":"{0}","linie":{1}' -f $kto, (ConvertTo-JsonText $linie)
}

# ---------- sesja ----------
$sesja = Join-Path $Folder (Get-Date -Format 'yyyyMMdd-HHmmss')
$null = New-Item -ItemType Directory -Force $sesja
$ekrany = New-Object System.Collections.ArrayList; $script:nr = 0
function Add-Screen($bmp, $czas, $skad) {
  $r = Read-Screen $bmp
  if (-not $r) { return $false }
  $script:nr++; $id = '{0:000}' -f $script:nr
  $plik = Join-Path $sesja ($id + '.jpg')
  if ($skad) { Copy-Item -LiteralPath $skad -Destination $plik } else { [Ekran]::Zapisz($bmp, $plik) }
  $null = $ekrany.Add([pscustomobject]@{ id = $id; json = '{"id":"' + $id + '","t":' + $czas + ',' + $r + '}' })
  return $true
}
function Get-Now { [int64]([DateTime]::UtcNow - [DateTime]'1970-01-01').TotalMilliseconds }
if ($Zrodlo) {
  foreach ($f in Get-ChildItem -LiteralPath $Zrodlo -Filter *.jpg | Sort-Object Name) {
    $b = New-Object System.Drawing.Bitmap $f.FullName
    try { if (-not (Add-Screen $b ([int64]($f.LastWriteTimeUtc - [DateTime]'1970-01-01').TotalMilliseconds) $f.FullName)) { Write-Host "  pominięty (to nie statystyki): $($f.Name)" } } finally { $b.Dispose() }
  }
  Write-Host "Odczytane zrzuty: $($ekrany.Count)"
}
if ($Raz) { [IO.File]::WriteAllText($Raz, '{"ekrany":' + (Join-Screens) + '}'); exit 0 }

# Zrzuty, których nie zdążyliśmy zapisać poprzednim razem (np. ktoś zamknął okno), wracają do kolejki.
foreach ($d in Get-ChildItem -LiteralPath $Folder -Directory | Where-Object { $_.FullName -ne $sesja -and $_.Name -match '^\d{8}-\d{6}$' }) {
  foreach ($f in Get-ChildItem -LiteralPath $d.FullName -Filter *.jpg | Sort-Object Name) {
    $b = New-Object System.Drawing.Bitmap $f.FullName
    try { $ok = Add-Screen $b ([int64]($f.LastWriteTimeUtc - [DateTime]'1970-01-01').TotalMilliseconds) $f.FullName } finally { $b.Dispose() }
    if ($ok) { Remove-Item -LiteralPath $f.FullName }
  }
  if (-not (Get-ChildItem -LiteralPath $d.FullName)) { Remove-Item -LiteralPath $d.FullName }
}

# ---------- rozmowa z aplikacją: tylko ten komputer i tylko z kluczem, który zna aplikacja (zrzuty\czytnik.js) ----------
$klucz = [Guid]::NewGuid().ToString('N'); $kluczPlik = Join-Path $Folder 'czytnik.js'
$http = New-Object System.Net.HttpListener; $http.Prefixes.Add("http://localhost:$Port/")
try { $http.Start() } catch { Write-Host "Czytnik już działa w innym oknie (port $Port jest zajęty)." -ForegroundColor Red; exit 1 }
[IO.File]::WriteAllText($kluczPlik, "window.CZYTNIK = { url: 'http://localhost:$Port/', klucz: '$klucz' };")
function Get-Save { Get-ChildItem -LiteralPath $Zapisy -Filter 'ManagerCareer*' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }
function Remove-Screens($ids) {
  foreach ($e in @($ekrany | Where-Object { $ids -contains $_.id })) {
    Remove-Item -LiteralPath (Join-Path $sesja ($e.id + '.jpg')) -ErrorAction SilentlyContinue; $ekrany.Remove($e)
  }
}
function Send-Reply($ctx) {
  $q = $ctx.Request; $a = $ctx.Response; $a.Headers.Add('Access-Control-Allow-Origin', '*'); $a.Headers.Add('Cache-Control', 'no-store')
  $dane = [byte[]]@(); $a.ContentType = 'application/json; charset=utf-8'
  try {
    if ($q.QueryString['k'] -cne $klucz) { $a.StatusCode = 403 }
    elseif ($q.Url.AbsolutePath -eq '/stan') {
      $s = Get-Save
      $dane = [Text.Encoding]::UTF8.GetBytes('{"ekrany":' + (Join-Screens) + ',"zapis":' + (ConvertTo-JsonText $(if ($s) { $s.Name + ' ' + $s.LastWriteTimeUtc.Ticks })) + '}')
    }
    elseif ($q.Url.AbsolutePath -match '^/obraz/(\d{3,})$' -and ($ekrany | Where-Object { $_.id -eq $Matches[1] })) { $a.ContentType = 'image/jpeg'; $dane = [IO.File]::ReadAllBytes((Join-Path $sesja ($Matches[1] + '.jpg'))) }
    elseif ($q.Url.AbsolutePath -eq '/zapis' -and ($s = Get-Save)) {
      $a.ContentType = 'application/octet-stream'
      $f = New-Object IO.FileStream $s.FullName, 'Open', 'Read', 'ReadWrite'
      try { $dane = New-Object byte[] $f.Length; $null = $f.Read($dane, 0, $dane.Length) } finally { $f.Dispose() }
    }
    elseif ($q.Url.AbsolutePath -eq '/usun' -and $q.HttpMethod -eq 'POST') {
      $sr = New-Object IO.StreamReader $q.InputStream; $ids = $sr.ReadToEnd() -split ','
      $ile = $ekrany.Count; Remove-Screens $ids; Write-Host "  Mecz zapisany w aplikacji - skasowane zrzuty: $($ile - $ekrany.Count)" -ForegroundColor Green
      $dane = [Text.Encoding]::UTF8.GetBytes('{"ok":true}')
    }
    else { $a.StatusCode = 404 }
    $a.ContentLength64 = $dane.Length; $a.OutputStream.Write($dane, 0, $dane.Length)
  } catch { Write-Host "  (aplikacja przerwała połączenie: $($_.Exception.Message))" -ForegroundColor DarkGray } finally { try { $a.Close() } catch {} }
}

# ---------- pętla ----------
Write-Host 'Czytnik działa. Przeglądaj statystyki normalnie, bez przewijania.' -ForegroundColor Green
Write-Host "  Sam:         zatrzymaj się na ekranie około sekundy - krótki dźwięk oznacza odczytany ekran."
Write-Host "  Na klawisz:  wciśnij $Klawisz w grze - wyższy dźwięk oznacza zrobiony zrzut, możesz od razu iść dalej."
Write-Host "  Niski, długi dźwięk po ${Klawisz}: na tym zrzucie nie widać statystyk."
Write-Host 'Potem otwórz aplikację (index.html) i kliknij "Zapisz mecz". To okno zostaw otwarte.'
[Ekran]::Nasluch([int]$Klawisz); $zajety = $false
$prev = $null; $ruch = 0; $czarne = 0; $zad = $http.GetContextAsync(); $nast = [DateTime]::MinValue
try {
  while ($true) {
    if ($zad.Wait(60)) { $ctx = $zad.Result; $zad = $http.GetContextAsync(); Send-Reply $ctx; continue }   # najpierw aplikacja, potem ekran
    if ($z = [Ekran]::Wez()) {   # zrzut z klawisza
      try {
        [Ekran]::Zapamietaj([Ekran]::Odcisk($z.Obraz))   # żeby tryb automatyczny nie czytał tego samego drugi raz
        if (Add-Screen $z.Obraz $z.Czas $null) { Write-Host "  $($ekrany.Count). odczytany ekran ($Klawisz)" }
        else { Write-Host "  $Klawisz - na tym ekranie nie widzę statystyk, pomijam" -ForegroundColor Yellow; [Console]::Beep(400, 250) }
      } finally { $z.Obraz.Dispose() }
      continue
    }
    if ([Ekran]::Zajety -and -not $zajety) { $zajety = $true; Write-Host "Klawisz $Klawisz zajmuje inny program, więc działa tylko tryb automatyczny. Inny klawisz: czytnik.cmd -Klawisz F8" -ForegroundColor Yellow }
    if ([DateTime]::Now -lt $nast) { continue }
    $nast = [DateTime]::Now.AddMilliseconds(250)
    $gra = Get-Process -Name $Proces -ErrorAction SilentlyContinue
    [Ekran]::Gra = [int[]]@($gra | ForEach-Object { $_.Id })
    if (-not $gra -or @($gra.Id) -notcontains [Ekran]::AktywnyPid()) { $prev = $null; $nast = [DateTime]::Now.AddMilliseconds(1000); continue }
    $b = [Ekran]::Zrzut(); if (-not $b) { continue }
    try {
      if ([Ekran]::Czarny($b)) { if (++$czarne -eq 20) { Write-Host 'Widzę tylko czarny ekran - przełącz grę na tryb okna bez ramek.' -ForegroundColor Yellow }; continue }
      $czarne = 0; $o = [Ekran]::Odcisk($b); $zm = [Ekran]::Zmiany($prev, $o); $prev = $o
      if ($zm -gt 0) { $ruch++; if ($ruch -ge 8) { $nast = [DateTime]::Now.AddMilliseconds(1200) }; continue }   # coś się rusza: animacja albo gra na boisku
      $ruch = 0
      if ([Ekran]::Znany($o)) { continue }
      [Ekran]::Zapamietaj($o)
      if (Add-Screen $b (Get-Now) $null) { Write-Host "  $($ekrany.Count). odczytany ekran"; [Console]::Beep(1200, 60) }
    } finally { $b.Dispose() }
  }
} finally {
  $http.Stop(); Remove-Item -LiteralPath $kluczPlik -ErrorAction SilentlyContinue
  if ($ekrany.Count -eq 0) { Remove-Item -LiteralPath $sesja -ErrorAction SilentlyContinue }
}
