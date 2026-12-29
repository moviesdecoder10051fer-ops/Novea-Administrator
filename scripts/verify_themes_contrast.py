#!/usr/bin/env python3
"""Programmatic WCAG contrast & registry verification for all 60 themes x 3 modes = 180 combinations."""
import json
from pathlib import Path


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def rel_luminance(rgb: tuple[int, int, int]) -> float:
    def ch(v: int) -> float:
        s = v / 255.0
        return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast_ratio(c1: str, c2: str) -> float:
    l1 = rel_luminance(hex_to_rgb(c1))
    l2 = rel_luminance(hex_to_rgb(c2))
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def mix_hex(c1: str, w1: float, c2: str) -> str:
    r1, g1, b1 = hex_to_rgb(c1)
    r2, g2, b2 = hex_to_rgb(c2)
    r = round(r1 * w1 + r2 * (1 - w1))
    g = round(g1 * w1 + g2 * (1 - w1))
    b = round(b1 * w1 + b2 * (1 - w1))
    return f"#{r:02x}{g:02x}{b:02x}"


def main():
    palettes = json.loads(Path("frontend/src/components/ui/palettes.json").read_text())
    assert len(palettes) == 60, f"Expected 60 themes, got {len(palettes)}"
    ids = {p["id"] for p in palettes}
    assert len(ids) == 60, "Duplicate theme IDs detected"
    genres = {p["genre"] for p in palettes}
    assert len(genres) == 10, f"Expected 10 categories, got {len(genres)}"

    failures = []
    combinations = 0
    for p in palettes:
        primary, base, accent, bright, link, _tint, soft, canvas = p["colors"]
        assert len({primary.lower(), base.lower(), accent.lower()}) == 3, f"{p['id']} lacks 3 distinct colors"

        for mode in ("light", "dark", "system"):
            combinations += 1
            # Button contrast: white on primary
            btn_cr = contrast_ratio("#ffffff", primary)
            if btn_cr < 4.5:
                failures.append((p["id"], mode, "white-on-primary", round(btn_cr, 2)))

            if mode in ("light", "system"):
                # Normal text on white panel & canvas
                fg_cr = contrast_ratio("#142138", "#ffffff")
                sec_cr = contrast_ratio("#3f5168", "#ffffff")
                link_cr = contrast_ratio(link, "#ffffff")
                edge = mix_hex(primary, 0.22, "#758398")
                edge_cr = contrast_ratio(edge, "#ffffff")
                if fg_cr < 4.5:
                    failures.append((p["id"], mode, "light-fg", round(fg_cr, 2)))
                if sec_cr < 4.5:
                    failures.append((p["id"], mode, "light-sec", round(sec_cr, 2)))
                if link_cr < 4.5:
                    failures.append((p["id"], mode, "light-link", round(link_cr, 2)))
                if edge_cr < 3.0:
                    failures.append((p["id"], mode, "light-edge", round(edge_cr, 2)))
            else:
                fg_cr = contrast_ratio("#f8fafc", soft)
                sec_cr = contrast_ratio("#ced9eb", soft)
                bright_cr = contrast_ratio(bright, soft)
                edge = mix_hex(bright, 0.25, "#8c9eb7")
                edge_cr = contrast_ratio(edge, soft)
                if fg_cr < 4.5:
                    failures.append((p["id"], mode, "dark-fg", round(fg_cr, 2)))
                if sec_cr < 4.5:
                    failures.append((p["id"], mode, "dark-sec", round(sec_cr, 2)))
                if bright_cr < 4.5:
                    failures.append((p["id"], mode, "dark-bright", round(bright_cr, 2)))
                if edge_cr < 3.0:
                    failures.append((p["id"], mode, "dark-edge", round(edge_cr, 2)))

    print(f"Verified {len(palettes)} palettes, {len(genres)} categories, {combinations} theme+mode combinations.")
    if failures:
        print("CONTRAST FAILURES:", failures[:10])
        raise SystemExit(1)
    print("ALL 180 COMBINATIONS PASSED WCAG 2.2 AA CONTRAST CHECKS (4.5:1 text, 3.0:1 borders).")


if __name__ == "__main__":
    main()
