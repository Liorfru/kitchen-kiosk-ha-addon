# Kitchen Kiosk Dashboard — Home Assistant Add-on

A lightweight, touch-first Home Assistant Add-on built for an older **Samsung Galaxy Tab A7** kitchen kiosk:

- **Auto-connected Home Assistant controls** (lights, brightness sliders, AC/climate °C, switches, covers, scenes, sensors, and calendars via HA Supervisor API — zero manual token needed).
- **Instagram Reels & Web Recipes Hub**: embedded Reel player alongside big-text ingredients & steps, Hebrew/English caption parser, 1-tap cooking timers from steps, servings scaler, and a phone-to-tablet QR quick-add page (`/quick-add`).
- **Real-time `shopping-list-android` sync**: 100% compatible with your Firebase Firestore schema (`groups/{groupCode}/items`, `groups/{groupCode}/catalog`, 3 tabs with 6h / 24h auto-timers, and 1-tap send from recipes).
- **Metric (°C, g, ml), 24H clock**, Open-Meteo weather, multi-timers, baking cups-to-grams converter, family calendar + fridge notes, and burn-in-safe dimmed screensaver.

## Installation in Home Assistant (No Manual Docker Needed)

### Method 1 — Install via GitHub Add-on Repository (Recommended)
1. Push this repository to GitHub (e.g., `https://github.com/Liorfru/kitchen-kiosk-ha-addon`).
2. In Home Assistant, go to **Settings → Add-ons → Add-on Store → ⋮ (top right) → Repositories**.
3. Paste the repository URL and click **Add**.
4. Find **Kitchen Kiosk Dashboard**, click **Install**, enter your `shopping_group_code` in **Configuration**, and click **Start**.

### Method 2 — Local Add-on Folder
Copy the `kitchen-kiosk/` folder into your Home Assistant `/addons/kitchen-kiosk/` directory, reload the Add-on Store, and click **Install**.

## Local Development

```bash
cd kitchen-kiosk
npm install --include=dev
npm run build
npm start
```
