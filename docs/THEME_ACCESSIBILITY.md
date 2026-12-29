# Theme Accessibility & Border Standards

## WCAG 2.2 AA Targets
- **Normal text**: minimum **4.5:1** contrast ratio across all 180 palette + display-mode combinations.
- **Large text, UI borders & focus rings**: minimum **3.0:1** contrast ratio.
- **Reduced motion**: `@media (prefers-reduced-motion: reduce)` disables non-essential transitions and animations.

## Semantic Tokens (`globals.css` & `themes.css`)
- Surfaces: `--background`, `--surface`, `--surface-elevated`, `--surface-muted`
- Borders: `--border-subtle`, `--border-default`, `--border-strong`, `--border-hover`, `--border-active`, `--border-focus`
- Text: `--text-primary`, `--text-secondary`, `--text-muted`
- Palette: `--primary`, `--secondary`, `--accent`

## Border Standards
- Cards, inputs, selects, textareas, dropdowns, modals, tabs, and navigation containers use crisp `1px` themed borders (`--vm-edge`).
- Selected cards and active theme tiles use `2px` accent outlines (`--vm-mark`).
- Tables render visible outer boundaries plus horizontal row and vertical column separators.
- All screen theme rules are scoped inside `@media screen` so `@media print`, A4 declarations, and Excel/PDF exports remain unaffected.

## Contrast Verification
Run:
```bash
python3 scripts/verify_themes_contrast.py
```
This validates all 60 palettes × 3 modes (`180` combinations) for button text, body text, secondary text, link/bright accents, and border contrast.
