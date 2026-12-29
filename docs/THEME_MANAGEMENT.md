# VMCH Theme Management System

## Overview
The VMCH Internal Administration & Automation System supports **60 curated three-colour institutional palettes** across **10 categories**, each compatible with **Light**, **Dark**, and **System** display modes (**180 total combinations**).

## Categories (6 Palettes Each)
1. **Superhero**: Crimson Sentinel, Solar Guardian, Violet Vigil, Emerald Titan, Steel Falcon, Thunder Crown
2. **Midnight**: Night Signal, Carbon Gold, Black Orchid, After Hours, Moon Glass, Blue Ember
3. **Professional**: VMCH Classic, Boardroom, Executive Wine, Harbour, Charcoal, Ivy Hall
4. **Medical & Clinical**: Surgical Teal, White Coat, Pulse, Sterling, Pharmacy, Iris Care
5. **Nature**: Pine Trail, Monsoon, Wild Berry, Olive Grove, Terracotta, Rainforest
6. **Ocean**: Reef, Deep Current, Lagoon, Sailcloth, Tide Pool, Coral Bay
7. **Cyber & Neon**: Laser Lime, Neon Circuit, Pixel Rush, Arc Voltage, Ultraviolet, Ion Storm
8. **Cinema**: Film Noir, Golden Hour, Velvet Stage, Silver Screen, Desert Chase, Twilight
9. **Soft & Pastel**: Rosewater, Lavender Mist, Peach Tea, Mint Cream, Powder Blue, Lilac Sky
10. **Heritage**: Royal Sapphire, Mysore Silk, Temple Copper, Peacock, Indigo Loom, Maroon Gold

## Three-Colour Architecture
Every palette in `frontend/src/components/ui/palettes.json` and `frontend/src/app/themes.css` defines:
- **Primary (`--vm-primary`)**: Main action buttons, active navigation, selected tabs, chart primary bars, important headings.
- **Secondary (`--vm-base` / `--vm-soft`)**: Navigation bar, header/footer accents, dark-mode canvas & elevated card surfaces.
- **Accent (`--vm-accent` / `--vm-bright` / `--vm-link`)**: Selected borders, focus rings, active indicators, hover highlights, chart secondary bars.

## Persistence & Isolation
- Guest/pre-hydration fallback uses `localStorage` (`vmch-palette`) and an inline `<script>` in `layout.tsx` to prevent theme flashing.
- Authenticated users persist `{ palette, mode }` per user via `/api/v1/preferences/ui_appearance/`.
- Invalid palette IDs automatically fall back to `vmch-classic`.
- Logging out resets the active palette so one user's theme never leaks to another user on the same browser.

## Adding Future Themes
1. Add the 8-token colour entry (`primary, base, accent, bright, link, tint, soft, canvas`) to `frontend/src/components/ui/palettes.json`.
2. Add the matching `html[data-vmch="<id>"]` rule in `frontend/src/app/themes.css`.
3. Run `python3 scripts/verify_themes_contrast.py` to validate WCAG 2.2 AA contrast across Light, Dark, and System modes.
