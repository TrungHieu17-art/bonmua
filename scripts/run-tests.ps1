param(
    [ValidateSet("all", "frontend", "backend", "build")]
    [string]$Suite = "all"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

function Import-EnvFile([string]$Path) {
    if (-not (Test-Path $Path)) { return }
    Get-Content $Path | ForEach-Object {
        if ($_ -match '^\s*([^#=]+?)=(.*)$') {
            [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), "Process")
        }
    }
}

Import-EnvFile (Join-Path $RepoRoot ".env.test")

function Run-Step([string]$Name, [scriptblock]$Action) {
    Write-Host "`n=== $Name ===" -ForegroundColor Cyan
    & $Action
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed ($LASTEXITCODE): $Name"
    }
}

try {
    if ($Suite -in @("all", "frontend")) {
        Run-Step "Frontend Unit/API Tests (node --test)" {
            node --test tests/*.test.mjs
        }
    }

    if ($Suite -in @("all", "build")) {
        Run-Step "Frontend Production Build Check (vite build)" {
            npm run build
        }
    }

    if ($Suite -in @("all", "backend")) {
        Run-Step "Backend Test Suite (Maven AllTestsSuite / H2 test profile)" {
            Push-Location (Join-Path $RepoRoot "backend")
            try {
                mvn test -Dtest=AllTestsSuite
            } finally {
                Pop-Location
            }
        }
    }

    Write-Host "`nALL AUTOMATED TEST CHECKS PASSED." -ForegroundColor Green
} catch {
    Write-Host "`nTEST FAILURE: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
