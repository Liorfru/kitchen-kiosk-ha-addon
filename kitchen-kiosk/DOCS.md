# Kitchen Kiosk Dashboard — Home Assistant Add-on

A lightweight, touch-first kitchen dashboard designed for a wall-mounted **Samsung Galaxy Tab A7 (2000×1200 landscape)** running Fully Kiosk Browser.

## Auto-Connected to Home Assistant

Because this runs natively as a Home Assistant Add-on (`homeassistant_api: true`), it **automatically connects** to your Home Assistant lights, climate/AC (°C), switches, blinds, scenes, sensors, and calendars via the Supervisor API — **no Long-Lived Access Token required**.

## Configuration Options

In **Home Assistant → Settings → Add-ons → Kitchen Kiosk Dashboard → Configuration**:

| Option | Description |
| --- | --- |
| `shopping_group_code` | Your family Group Code from `shopping-list-android` (e.g., `SHOP-4829`) for instant real-time Firestore sync between phones and the kitchen tablet. |
| `weather_city` | City name displayed on the dashboard (default: `Tel Aviv`). |
| `weather_lat` / `weather_lon` | Coordinates for Open-Meteo metric weather (°C). |
| `screensaver_idle_minutes` | Minutes of inactivity before the dimmed night clock activates (automatically paused while cooking). |

All settings (plus recipes and fridge notes) are saved permanently in Home Assistant's `/data` directory and included in HA backups.

## Connecting Your Samsung Galaxy Tab A7

1. Open **Fully Kiosk Browser** (or Chrome) on the Tab A7.
2. Point **Start URL** to:
   `http://<your-homeassistant-ip>:3080`
   *(Using direct port `3080` keeps the tablet running 24/7 without Home Assistant login timeouts. You can also open it anytime from the HA sidebar via **Kitchen Kiosk**.)*
3. Lock orientation to **Landscape** and enable **Keep Screen On**.

## Sending Instagram Reels from Your Wife's Phone

1. Tap **שלח מהטלפון (QR)** inside the **מתכונים** tab, or open:
   `http://<your-homeassistant-ip>:3080/quick-add`
2. Bookmark it on her phone's home screen.
3. Paste any Instagram Reel link + optional caption and tap **שלח למסך המטבח** — it appears immediately on the tablet.
