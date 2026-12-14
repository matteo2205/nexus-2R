Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Write-Host "Compilazione backend Maven..." -ForegroundColor Cyan
mvn compile

$cpFile = Join-Path $PSScriptRoot ".classpath.tmp"
try {
    mvn -q dependency:build-classpath "-Dmdep.outputFile=$cpFile"
    $deps = (Get-Content -Raw $cpFile).Trim()
} finally {
    if (Test-Path $cpFile) {
        Remove-Item $cpFile -Force
    }
}

$classesDir = Join-Path $PSScriptRoot "target\classes"
$classpath = "$classesDir;$deps"

Write-Host "Avvio com.simulator.Main..." -ForegroundColor Green
java -cp $classpath com.simulator.Main