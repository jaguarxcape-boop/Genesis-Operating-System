#!/bin/bash
# Turso Quick Start Script - Genesis OS
# This script helps set up Turso for GenesisOS

set -e  # Exit on error

echo "=================================="
echo "Turso Setup for St. Francis Portal"
echo "=================================="
echo ""

# Check if turso CLI is installed
if ! command -v turso &> /dev/null; then
    echo "❌ Turso CLI not found. Please install it from:"
    echo "   https://github.com/tursodatabase/turso-cli/releases"
    echo ""
    echo "   macOS/Linux:"
    echo "   curl -sSfL https://get.turso.tech/install.sh | bash"
    echo ""
    echo "   Windows: Download from releases page"
    exit 1
fi

echo "✅ Turso CLI found: $(turso --version)"
echo ""

# Step 1: Check if user is logged in
echo "Checking Turso authentication..."
if turso whoami &> /dev/null; then
    echo "✅ Already authenticated as: $(turso whoami)"
else
    echo "❌ Not authenticated. Running login..."
    turso auth login
fi
echo ""

# Step 2: Create database
DB_NAME="genesis-os"
echo "Creating database: $DB_NAME"

if turso db list | grep -q "$DB_NAME"; then
    echo "⚠️  Database '$DB_NAME' already exists"
    read -p "Use existing database? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Exiting..."
        exit 1
    fi
else
    echo "Creating new database..."
    turso db create "$DB_NAME"
    echo "✅ Database created"
fi
echo ""

# Step 3: Get connection URL
echo "Getting connection details..."
CONNECTION_URL=$(turso db show "$DB_NAME" --json | jq -r '.url')
echo "Connection URL: $CONNECTION_URL"
echo ""

# Step 4: Create auth token
echo "Creating auth token..."
read -p "Enter a name for this token (e.g., 'genesis-os-prod'): " TOKEN_NAME

TOKEN=$(turso db tokens create "$DB_NAME" --name "$TOKEN_NAME" --read-write)
echo "✅ Token created"
echo ""

# Step 5: Show configuration
echo "=================================="
echo "Configuration for .env:"
echo "=================================="
echo ""
echo "TURSO_CONNECTION_URL=$CONNECTION_URL"
echo "TURSO_AUTH_TOKEN=$TOKEN"
echo ""

# Step 6: Save to .env if user wants
read -p "Save to .env.turso.local? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    {
        echo "TURSO_CONNECTION_URL=$CONNECTION_URL"
        echo "TURSO_AUTH_TOKEN=$TOKEN"
    } > .env.turso.local
    echo "✅ Saved to .env.turso.local (GenesisOS)"
    echo ""
    echo "To use these settings:"
    echo "  export \$(cat .env.turso.local)"
fi
echo ""

# Step 7: Test connection with proxy
echo "Setting up local proxy..."
read -p "Start local proxy now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Starting proxy on 127.0.0.1:8765..."
    echo "(Keep this terminal open while running migrations)"
    turso connect "$DB_NAME" --browser=false
fi
