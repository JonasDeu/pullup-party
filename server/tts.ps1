# The announcer's voice, made on this PC: one line per job on stdin, a WAV file per line.
# Job: id <TAB> rate (-10..10) <TAB> wav path <TAB> text as base64 (UTF-8). Answer: OK id / ERR id message.
# Prefers an English male voice. Windows' newer voices (Settings > Time & language > Speech >
# add English (United Kingdom): George) win over the old desktop ones (Zira).
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

$engine = $null
$voiceName = $null

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  [void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
  [void][Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $en = @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like 'en-*' })
  $pick = $null
  foreach ($lang in @('en-GB', 'en-US', 'en-AU', 'en-*')) {
    if (-not $pick) { $pick = $en | Where-Object { $_.Language -like $lang -and $_.Gender -eq 'Male' } | Select-Object -First 1 }
  }
  if ($pick) {
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    } | Select-Object -First 1
    $winrt = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
    $winrt.Voice = $pick
    $engine = 'winrt'
    $voiceName = $pick.DisplayName
  }
} catch { $engine = $null }

if (-not $engine) {
  Add-Type -AssemblyName System.Speech
  $sapi = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voices = @($sapi.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo } | Where-Object { $_.Culture.Name -like 'en-*' })
  $pick = $voices | Where-Object { $_.Gender -eq 'Male' } | Select-Object -First 1
  if (-not $pick) { $pick = $voices | Select-Object -First 1 }
  if (-not $pick) { [Console]::Out.WriteLine('NOVOICE'); exit 2 }
  $sapi.SelectVoice($pick.Name)
  $engine = 'sapi'
  $voiceName = $pick.Name
}

function Await($op, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  [void]$task.Wait(-1)
  $task.Result
}

[Console]::Out.WriteLine("READY $engine|$voiceName")
[Console]::Out.Flush()

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $parts = $line.Split("`t")
  if ($parts.Count -lt 4) { continue }
  $id = $parts[0]
  try {
    $rate = [int]$parts[1]
    $file = $parts[2]
    $text = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($parts[3]))
    $tmp = "$file.tmp"
    if ($engine -eq 'winrt') {
      $winrt.Options.SpeakingRate = [Math]::Max(0.5, [Math]::Min(3.0, 1.0 + $rate * 0.1))
      $stream = Await ($winrt.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
      $size = [uint32]$stream.Size
      $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
      [void](Await ($reader.LoadAsync($size)) ([uint32]))
      $bytes = New-Object byte[] $size
      $reader.ReadBytes($bytes)
      [IO.File]::WriteAllBytes($tmp, $bytes)
      $reader.Dispose()
      $stream.Dispose()
    } else {
      $sapi.Rate = [Math]::Max(-10, [Math]::Min(10, $rate))
      $sapi.SetOutputToWaveFile($tmp)
      $sapi.Speak($text)
      $sapi.SetOutputToNull()
    }
    Move-Item -LiteralPath $tmp -Destination $file -Force
    [Console]::Out.WriteLine("OK $id")
  } catch {
    try { $sapi.SetOutputToNull() } catch { }
    $msg = ($_.Exception.Message -replace '\s+', ' ')
    [Console]::Out.WriteLine("ERR $id $msg")
  }
  [Console]::Out.Flush()
}
