# Локальный сервер ЭлектроШколы.
# Обслуживает файлы сайта и дописывает результаты теста в quiz-results.json.
# Запускается двойным щелчком по «Запустить сайт.cmd».

param(
  [int]$Port = 8000,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"

try {
  [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding -ArgumentList $false
} catch {
  # если консоль не принимает UTF-8, сообщения всё равно не должны мешать работе
}

$Root = $PSScriptRoot
if (-not $Root) {
  $Root = Split-Path -Parent $MyInvocation.MyCommand.Path
}
$Root = [System.IO.Path]::GetFullPath($Root)
$ResultsFile = Join-Path $Root "quiz-results.json"
$Utf8 = New-Object System.Text.UTF8Encoding -ArgumentList $false

$Mime = @{
  ".html"  = "text/html; charset=utf-8"
  ".htm"   = "text/html; charset=utf-8"
  ".css"   = "text/css; charset=utf-8"
  ".js"    = "application/javascript; charset=utf-8"
  ".mjs"   = "application/javascript; charset=utf-8"
  ".json"  = "application/json; charset=utf-8"
  ".svg"   = "image/svg+xml"
  ".png"   = "image/png"
  ".jpg"   = "image/jpeg"
  ".jpeg"  = "image/jpeg"
  ".gif"   = "image/gif"
  ".webp"  = "image/webp"
  ".ico"   = "image/x-icon"
  ".woff"  = "font/woff"
  ".woff2" = "font/woff2"
  ".ttf"   = "font/ttf"
  ".txt"   = "text/plain; charset=utf-8"
  ".md"    = "text/plain; charset=utf-8"
  ".docx"  = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ".xlsx"  = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ".pdf"   = "application/pdf"
}

function Send-Bytes {
  param(
    [System.IO.Stream]$Stream,
    [int]$Status,
    [string]$Reason,
    [string]$ContentType,
    [byte[]]$Body,
    [string]$ExtraHeaders = ""
  )

  if ($null -eq $Body) {
    $Body = New-Object byte[] 0
  }

  $head = "HTTP/1.1 $Status $Reason`r`n" +
          "Content-Type: $ContentType`r`n" +
          "Content-Length: $($Body.Length)`r`n" +
          "Cache-Control: no-store`r`n" +
          "Connection: close`r`n" +
          $ExtraHeaders + "`r`n"
  $headBytes = $Utf8.GetBytes($head)
  $Stream.Write($headBytes, 0, $headBytes.Length)
  if ($Body.Length -gt 0) {
    $Stream.Write($Body, 0, $Body.Length)
  }
  $Stream.Flush()
}

function Send-Text {
  param(
    [System.IO.Stream]$Stream,
    [int]$Status,
    [string]$Reason,
    [string]$Text,
    [string]$ContentType = "text/plain; charset=utf-8",
    [string]$ExtraHeaders = ""
  )

  if ($null -eq $Text) {
    $Text = ""
  }
  Send-Bytes -Stream $Stream -Status $Status -Reason $Reason -ContentType $ContentType -Body $Utf8.GetBytes($Text) -ExtraHeaders $ExtraHeaders
}

function Read-Request {
  param([System.IO.Stream]$Stream)

  $headerBytes = New-Object System.Collections.Generic.List[byte]
  $one = New-Object byte[] 1

  while ($headerBytes.Count -lt 65536) {
    $read = $Stream.Read($one, 0, 1)
    if ($read -le 0) {
      return $null
    }
    $headerBytes.Add($one[0])
    $count = $headerBytes.Count
    if ($count -ge 4 -and
        $headerBytes[$count - 4] -eq 13 -and
        $headerBytes[$count - 3] -eq 10 -and
        $headerBytes[$count - 2] -eq 13 -and
        $headerBytes[$count - 1] -eq 10) {
      break
    }
  }

  if ($headerBytes.Count -ge 65536) {
    return $null
  }

  $headText = $Utf8.GetString($headerBytes.ToArray())
  $lines = $headText -split "`r`n"
  if ($lines.Count -lt 1 -or [string]::IsNullOrWhiteSpace($lines[0])) {
    return $null
  }

  $requestLine = $lines[0] -split " "
  if ($requestLine.Count -lt 2) {
    return $null
  }

  $headers = @{}
  for ($i = 1; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    if ([string]::IsNullOrWhiteSpace($line)) {
      continue
    }
    $colon = $line.IndexOf(":")
    if ($colon -gt 0) {
      $name = $line.Substring(0, $colon).Trim().ToLowerInvariant()
      $value = $line.Substring($colon + 1).Trim()
      $headers[$name] = $value
    }
  }

  $length = 0
  if ($headers.ContainsKey("content-length")) {
    [void][int]::TryParse($headers["content-length"], [ref]$length)
  }
  if ($length -lt 0) {
    $length = 0
  }
  if ($length -gt 10485760) {
    return $null
  }

  $body = New-Object byte[] $length
  $offset = 0
  while ($offset -lt $length) {
    $read = $Stream.Read($body, $offset, $length - $offset)
    if ($read -le 0) {
      break
    }
    $offset += $read
  }
  if ($offset -lt $length) {
    return $null
  }

  return @{
    Method = $requestLine[0].ToUpperInvariant()
    Target = $requestLine[1]
    Headers = $headers
    Body = $body
  }
}

function Read-Results {
  if (-not (Test-Path -LiteralPath $ResultsFile -PathType Leaf)) {
    return @()
  }

  try {
    $raw = [System.IO.File]::ReadAllText($ResultsFile, $Utf8)
    if ([string]::IsNullOrWhiteSpace($raw)) {
      return @()
    }
    $parsed = $raw | ConvertFrom-Json
    if ($null -eq $parsed) {
      return @()
    }
    return @($parsed)
  } catch {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $backup = Join-Path $Root ("quiz-results.corrupt-" + $stamp + ".json")
    try {
      Move-Item -LiteralPath $ResultsFile -Destination $backup -Force
      Write-Host ("  [!] Файл quiz-results.json повреждён. Сохранена копия: " + (Split-Path -Leaf $backup)) -ForegroundColor Yellow
    } catch {
      Write-Host "  [!] Не удалось прочитать quiz-results.json." -ForegroundColor Yellow
    }
    return @()
  }
}

function Write-Results {
  param([object[]]$Items)

  $list = @($Items)
  if ($list.Count -eq 0) {
    $json = "[]"
  } else {
    $json = ConvertTo-Json -InputObject $list -Depth 20
  }

  $temp = Join-Path $Root ("quiz-results.tmp-" + [guid]::NewGuid().ToString("N") + ".json")
  [System.IO.File]::WriteAllText($temp, $json, $Utf8)
  Move-Item -LiteralPath $temp -Destination $ResultsFile -Force
}

function Handle-SaveResult {
  param(
    [System.IO.Stream]$Stream,
    [hashtable]$Request
  )

  if ($Request.Body.Length -eq 0) {
    Send-Text -Stream $Stream -Status 400 -Reason "Bad Request" -Text '{"ok":false,"error":"Пустое тело запроса"}'
    return
  }

  try {
    $text = $Utf8.GetString($Request.Body)
    $data = $text | ConvertFrom-Json
  } catch {
    Send-Text -Stream $Stream -Status 400 -Reason "Bad Request" -Text '{"ok":false,"error":"Некорректный JSON"}'
    return
  }

  if ($null -eq $data -or $data -is [array]) {
    Send-Text -Stream $Stream -Status 400 -Reason "Bad Request" -Text '{"ok":false,"error":"Ожидается объект попытки"}'
    return
  }

  $student = ""
  if ($null -ne $data.student) {
    $student = ([string]$data.student).Trim()
  }

  if ($null -eq $data.id -or $null -eq $data.score -or $null -eq $data.total -or [string]::IsNullOrWhiteSpace($student)) {
    Send-Text -Stream $Stream -Status 400 -Reason "Bad Request" -Text '{"ok":false,"error":"В попытке нет id, student, score или total"}'
    return
  }

  $data | Add-Member -NotePropertyName "receivedAt" -NotePropertyValue ((Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")) -Force

  try {
    $items = @(Read-Results)
    $duplicate = $false
    foreach ($item in $items) {
      if ($null -ne $item.id -and [string]$item.id -eq [string]$data.id) {
        $duplicate = $true
        break
      }
    }

    if (-not $duplicate) {
      $items += $data
      Write-Results -Items $items
      $group = ""
      if ($null -ne $data.group) {
        $group = [string]$data.group
      }
      Write-Host ("  + " + $student + " (" + $group + "): " + $data.score + " из " + $data.total) -ForegroundColor Green
    }

    $response = @{
      ok = $true
      duplicate = $duplicate
      count = $items.Count
      file = $ResultsFile
    } | ConvertTo-Json -Compress

    Send-Text -Stream $Stream -Status 200 -Reason "OK" -Text $response -ContentType "application/json; charset=utf-8"
  } catch {
    Write-Host ("  [!] Не удалось записать результат: " + $_.Exception.Message) -ForegroundColor Red
    Send-Text -Stream $Stream -Status 500 -Reason "Internal Server Error" -Text '{"ok":false,"error":"Не удалось записать quiz-results.json"}'
  }
}

function Handle-Static {
  param(
    [System.IO.Stream]$Stream,
    [hashtable]$Request
  )

  if ($Request.Method -ne "GET" -and $Request.Method -ne "HEAD") {
    Send-Text -Stream $Stream -Status 405 -Reason "Method Not Allowed" -Text "Метод не поддерживается." -ExtraHeaders "Allow: GET, HEAD`r`n"
    return
  }

  $target = $Request.Target
  $question = $target.IndexOf("?")
  if ($question -ge 0) {
    $target = $target.Substring(0, $question)
  }
  $hash = $target.IndexOf("#")
  if ($hash -ge 0) {
    $target = $target.Substring(0, $hash)
  }

  try {
    $target = [System.Uri]::UnescapeDataString($target)
  } catch {
    # оставляем как есть
  }

  $target = $target -replace "\\", "/"
  if ([string]::IsNullOrEmpty($target) -or $target -eq "/") {
    $target = "/index.html"
  }

  $relative = $target.TrimStart("/")
  $extension = [System.IO.Path]::GetExtension($relative).ToLowerInvariant()
  $blockedExtensions = @(".ps1", ".cmd", ".bat", ".lnk")
  if ($blockedExtensions -contains $extension -or $relative -match "(^|/)\.git(/|$)") {
    Send-Text -Stream $Stream -Status 403 -Reason "Forbidden" -Text "Доступ запрещён."
    return
  }

  $relativeSystem = $relative -replace "/", [System.IO.Path]::DirectorySeparatorChar
  $full = [System.IO.Path]::GetFullPath((Join-Path $Root $relativeSystem))
  $rootPrefix = $Root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar

  if (-not $full.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    Send-Text -Stream $Stream -Status 403 -Reason "Forbidden" -Text "Доступ запрещён."
    return
  }

  if (Test-Path -LiteralPath $full -PathType Container) {
    $full = Join-Path $full "index.html"
  }

  if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
    $notFound = "<!DOCTYPE html><html lang='ru'><meta charset='utf-8'><title>Страница не найдена</title>" +
      "<body style='font-family:system-ui,sans-serif;padding:40px;line-height:1.5'>" +
      "<h1>404 — страница не найдена</h1><p><a href='/'>Вернуться на главную</a></p></body></html>"
    Send-Text -Stream $Stream -Status 404 -Reason "Not Found" -Text $notFound -ContentType "text/html; charset=utf-8"
    return
  }

  $contentType = "application/octet-stream"
  if ($Mime.ContainsKey($extension)) {
    $contentType = $Mime[$extension]
  }

  $bytes = [System.IO.File]::ReadAllBytes($full)
  if ($Request.Method -eq "HEAD") {
    $head = "HTTP/1.1 200 OK`r`n" +
            "Content-Type: $contentType`r`n" +
            "Content-Length: $($bytes.Length)`r`n" +
            "Cache-Control: no-store`r`n" +
            "Connection: close`r`n`r`n"
    $headBytes = $Utf8.GetBytes($head)
    $Stream.Write($headBytes, 0, $headBytes.Length)
    $Stream.Flush()
    return
  }

  Send-Bytes -Stream $Stream -Status 200 -Reason "OK" -ContentType $contentType -Body $bytes
}

function Get-PathOnly {
  param([string]$Target)

  $path = $Target
  $question = $path.IndexOf("?")
  if ($question -ge 0) {
    $path = $path.Substring(0, $question)
  }
  try {
    $path = [System.Uri]::UnescapeDataString($path)
  } catch {
    # оставляем как есть
  }
  return $path
}

$listener = $null
$actualPort = 0

foreach ($candidate in ($Port..($Port + 9))) {
  $candidateListener = $null
  try {
    $candidateListener = New-Object System.Net.Sockets.TcpListener -ArgumentList ([System.Net.IPAddress]::Loopback), $candidate
    $candidateListener.Start()
    $listener = $candidateListener
    $actualPort = $candidate
    break
  } catch {
    if ($null -ne $candidateListener) {
      try { $candidateListener.Stop() } catch { }
    }
  }
}

if ($null -eq $listener) {
  Write-Host ""
  Write-Host ("Не удалось запустить сервер: порты " + $Port + "-" + ($Port + 9) + " заняты.") -ForegroundColor Red
  Write-Host "Закройте другое окно сервера и попробуйте снова."
  Write-Host ""
  exit 1
}

$siteUrl = "http://127.0.0.1:" + $actualPort + "/"

Write-Host ""
Write-Host "  ЭлектроШкола — локальный сервер" -ForegroundColor Cyan
Write-Host ("  Сайт:  " + $siteUrl)
Write-Host ("  Папка: " + $Root)
Write-Host "  Результаты теста: quiz-results.json"
Write-Host ""
Write-Host "  Каждый пройденный тест автоматически дописывается в этот файл."
Write-Host "  Не закрывайте окно, пока работаете с сайтом. Остановка — Ctrl+C."
Write-Host ""

if (-not $NoBrowser) {
  try {
    Start-Process $siteUrl
  } catch {
    Write-Host ("  Откройте сайт вручную: " + $siteUrl) -ForegroundColor Yellow
  }
}

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    $client.ReceiveTimeout = 10000
    $client.SendTimeout = 10000
    $stream = $client.GetStream()

    try {
      $request = Read-Request -Stream $stream
      if ($null -eq $request) {
        continue
      }

      $path = Get-PathOnly -Target $request.Target

      if ($path -match "^/api/results/?$") {
        if ($request.Method -eq "POST") {
          Handle-SaveResult -Stream $stream -Request $request
        } elseif ($request.Method -eq "GET") {
          $items = @(Read-Results)
          if ($items.Count -eq 0) {
            $json = "[]"
          } else {
            $json = ConvertTo-Json -InputObject $items -Depth 20
          }
          Send-Text -Stream $stream -Status 200 -Reason "OK" -Text $json -ContentType "application/json; charset=utf-8"
        } else {
          Send-Text -Stream $stream -Status 405 -Reason "Method Not Allowed" -Text "Метод не поддерживается." -ExtraHeaders "Allow: GET, POST`r`n"
        }
      } elseif ($path -match "^/api/status/?$") {
        $count = @(Read-Results).Count
        $status = @{
          ok = $true
          file = $ResultsFile
          count = $count
        } | ConvertTo-Json -Compress
        Send-Text -Stream $stream -Status 200 -Reason "OK" -Text $status -ContentType "application/json; charset=utf-8"
      } else {
        Handle-Static -Stream $stream -Request $request
      }
    } catch {
      try {
        Send-Text -Stream $stream -Status 500 -Reason "Internal Server Error" -Text "Ошибка сервера."
      } catch {
        # соединение уже могло закрыться
      }
      Write-Host ("  [!] " + $_.Exception.Message) -ForegroundColor DarkYellow
    } finally {
      try { $stream.Close() } catch { }
      try { $client.Close() } catch { }
    }
  }
} finally {
  try { $listener.Stop() } catch { }
}
