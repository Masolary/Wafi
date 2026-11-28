#!/usr/bin/env bash
set -e

python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Install Playwright's Chromium (skipped in cloud/CI environments that pre-install it)
if [ "${SKIP_PLAYWRIGHT_INSTALL:-0}" != "1" ]; then
    playwright install chromium
fi

echo ""
echo "Setup complete. Run the downloader with:"
echo "  source venv/bin/activate"
echo "  python3 main.py"
