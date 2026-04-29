#!/bin/bash

# Deployment script for company Systems to Fly.io

set -e

# Configuration
APP_NAME="company-fly"

echo "🚀 Deploying company Systems to Fly.io..."
echo "App Name: $APP_NAME"

# Ensure we're in the right directory
cd "$(dirname "$0")"

# Add Fly CLI to PATH if not already there
export PATH="/home/company/.fly/bin:$PATH"

# Check if logged in to Fly.io
if ! flyctl auth whoami > /dev/null 2>&1; then
    echo "❌ Not logged in to Fly.io. Please run 'flyctl auth login' first."
    exit 1
fi

# Deploy the application
echo "📦 Building and deploying to Fly.io..."
flyctl deploy --app $APP_NAME

echo "✅ Deployment complete!"
echo "🌐 Your application should be available at:"
echo "https://$APP_NAME.fly.dev"

# Show app status
echo ""
echo "📊 App Status:"
flyctl status --app $APP_NAME