# Turso Quick Start Script for Windows - Genesis OS
# This script helps set up Turso for GenesisOS

Write-Host "==================================" -ForegroundColor Green
Write-Host "Turso Setup for St. Francis Portal" -ForegroundColor Green
Write-Host "==================================" -ForegroundColor Green
Write-Host ""

# Check if turso CLI is installed
$tursoCmd = Get-Command turso -ErrorAction SilentlyContinue
if (-not $tursoCmd) {
    Write-Host "❌ Turso CLI not found. Please install it from:" -ForegroundColor Red
    Write-Host "   https://github.com/tursodatabase/turso-cli/releases" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   For Windows:" -ForegroundColor Yellow
    Write-Host "   1. Download turso_windows_x86_64.zip from releases" -ForegroundColor Yellow
    Write-Host "   2. Extract to C:\Program Files\turso\" -ForegroundColor Yellow
    Write-Host "   3. Add to PATH environment variable" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Turso CLI found" -ForegroundColor Green
Write-Host ""

# Step 1: Check if user is logged in
Write-Host "Checking Turso authentication..."
$whoami = & turso whoami 2>$null
if ($?) {
    Write-Host "✅ Already authenticated as: $whoami" -ForegroundColor Green
} else {
    Write-Host "❌ Not authenticated. Running login..." -ForegroundColor Red
    & turso auth login
}
Write-Host ""

# Step 2: Create database
$dbName = "genesis-os"
Write-Host "Creating database: $dbName"

$dbExists = & turso db list 2>$null | Select-String $dbName
if ($dbExists) {
    Write-Host "⚠️  Database '$dbName' already exists" -ForegroundColor Yellow
    $response = Read-Host "Use existing database? (y/n)"
    if ($response -ne "y") {
        Write-Host "Exiting..."
        exit 1
    }
} else {
    Write-Host "Creating new database..."
    & turso db create $dbName
    Write-Host "✅ Database created" -ForegroundColor Green
}
Write-Host ""

# Step 3: Get connection URL
Write-Host "Getting connection details..."
$dbShow = & turso db show $dbName --json | ConvertFrom-Json
$connectionUrl = $dbShow.url
Write-Host "Connection URL: $connectionUrl" -ForegroundColor Cyan
Write-Host ""

# Step 4: Create auth token
Write-Host "Creating auth token..."
$tokenName = Read-Host "Enter a name for this token (e.g., 'genesis-os-prod')"

$token = & turso db tokens create $dbName --name $tokenName --read-write
Write-Host "✅ Token created" -ForegroundColor Green
Write-Host ""

# Step 5: Show configuration
Write-Host "==================================" -ForegroundColor Green
Write-Host "Configuration for .env:" -ForegroundColor Green
Write-Host "==================================" -ForegroundColor Green
Write-Host ""
Write-Host "TURSO_CONNECTION_URL=$connectionUrl" -ForegroundColor Cyan
Write-Host "TURSO_AUTH_TOKEN=$token" -ForegroundColor Cyan
Write-Host ""

# Step 6: Save to .env if user wants
$saveResponse = Read-Host "Save to .env.turso.local? (y/n)"
if ($saveResponse -eq "y") {
    $envContent = @"
TURSO_CONNECTION_URL=$connectionUrl
TURSO_AUTH_TOKEN=$token
"@
    $envContent | Out-File -FilePath ".env.turso.local" -Encoding utf8
    Write-Host "✅ Saved to .env.turso.local (GenesisOS)" -ForegroundColor Green
    Write-Host ""
    Write-Host "To use these settings:" -ForegroundColor Yellow
    Write-Host "  1. Copy content from .env.turso.local" -ForegroundColor Yellow
    Write-Host "  2. Add to your .env file" -ForegroundColor Yellow
}
Write-Host ""

# Step 7: Test connection with proxy
Write-Host "Setting up local proxy..." -ForegroundColor Green
$proxyResponse = Read-Host "Start local proxy now? (y/n)"
if ($proxyResponse -eq "y") {
    Write-Host "Starting proxy on 127.0.0.1:8765..." -ForegroundColor Cyan
    Write-Host "(Keep this terminal open while running migrations)" -ForegroundColor Yellow
    Write-Host "This will allow GenesisOS to connect to Turso" -ForegroundColor Yellow
    & turso connect $dbName --browser=false
}
