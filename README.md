# NetPulse – Wi-Fi Speed Test & Network Analyzer

![PWA](https://img.shields.io/badge/PWA-installable-7B2CBF) ![No build](https://img.shields.io/badge/build-none-00F5D4) ![License](https://img.shields.io/badge/license-MIT-blue)

A dependency-free Progressive Web App: speed test, network diagnostics, ping tools, Wi-Fi QR sharing and exportable history.

## Features
- **Speed test:** animated SVG gauge, live sparkline, download / upload / ping / jitter, Mbps · MB/s · Kbps
- **Network tab:** Network Information API, public IP / ISP / ASN / location (ipapi.co → ipify fallback), WebRTC local IP, DNS latency, HTTPS / online / WebRTC leak checks
- **Tools:** continuous ping monitor (min/avg/max, packet loss, custom URL), 4K / gaming / video-call ratings, Wi-Fi QR generator
- **History:** localStorage, average comparison, JSON and CSV export, clear
- Dark cyberpunk theme + light mode, bottom nav on mobile, offline app shell

## Run locally
```bash
git clone <your-repo-url> && cd wifi-analyzer
python3 -m http.server 8080   # then open http://localhost:8080
```
Service workers need HTTPS or localhost.

## Deploy on GitHub Pages
Push the files to a repo → **Settings → Pages → Deploy from branch → main / root**.

## Notes
- Tests use Cloudflare's public endpoints (`speed.cloudflare.com`). Browsers cannot read Wi-Fi SSID or signal strength, so those are not shown.
- Ping uses `no-cors` fetch timing, so it measures HTTP round trip, not ICMP.
- Browsers often hide the local IP behind mDNS; the app reports this instead of failing.
- If an IP API is blocked, the app falls back or shows "n/a".
