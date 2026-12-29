"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { useAppearance } from "@/components/providers/AppProviders";
import {
  CATEGORY_LABELS,
  DEFAULT_PALETTE_ID,
  PALETTES,
  PALETTE_MAP,
  THEME_CATEGORIES,
} from "@/lib/theme";

export default function PalettePicker({ inline = false }: { inline?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { paletteId, setPalette } = useAppearance();
  const [genre, setGenre] = useState("All");
  const [query, setQuery] = useState("");

  const selected = PALETTE_MAP.get(paletteId) || PALETTE_MAP.get(DEFAULT_PALETTE_ID) || PALETTES[0];

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PALETTES.filter((t) => {
      const matchGenre = genre === "All" || genre === t.genre;
      if (!matchGenre) return false;
      if (!q) return true;
      const catLabel = CATEGORY_LABELS[t.genre] || t.genre;
      return `${t.name} ${t.genre} ${catLabel}`.toLowerCase().includes(q);
    });
  }, [genre, query]);

  const panel = (
    <section className="vm-gallery" aria-label="Colour themes">
      <div className="vm-line">
        <div>
          <h3>Colour Themes · {PALETTES.length}</h3>
          <p aria-live="polite">
            Active: <strong>{selected.name}</strong> ({CATEGORY_LABELS[selected.genre] || selected.genre}) · Click any theme to apply immediately.
          </p>
        </div>
        <button
          type="button"
          data-testid="restore-classic-btn"
          onClick={() => {
            setPalette(DEFAULT_PALETTE_ID);
            setGenre("All");
            setQuery("");
          }}
        >
          Restore VMCH Classic
        </button>
        {!inline && (
          <button type="button" onClick={() => ref.current?.close()}>
            Done
          </button>
        )}
      </div>

      <div className="vm-line">
        <input
          type="search"
          placeholder="Search themes by name or category..."
          aria-label="Search themes"
          data-testid="theme-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span aria-live="polite" data-testid="theme-result-count">
          {list.length} of {PALETTES.length}
        </span>
      </div>

      <div className="vm-genres" role="group" aria-label="Theme categories">
        {THEME_CATEGORIES.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={genre === g}
            onClick={() => {
              setGenre(g);
              setQuery("");
            }}
          >
            {CATEGORY_LABELS[g] || g}
          </button>
        ))}
      </div>

      <div className="vm-tiles" data-testid="theme-tiles-grid">
        {list.map((t) => {
          const [primary, secondary, accent] = t.colors;
          const isSelected = paletteId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-theme-id={t.id}
              aria-pressed={isSelected}
              onClick={() => setPalette(t.id)}
            >
              <span className="vm-trio" aria-hidden="true">
                <i style={{ backgroundColor: primary }} />
                <i style={{ backgroundColor: secondary }} />
                <i style={{ backgroundColor: accent }} />
              </span>

              <span
                className="vm-mini-ui"
                aria-hidden="true"
                style={{ backgroundColor: t.colors[7] || "#f8fafc" }}
              >
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    height: 10,
                    borderRadius: 3,
                    padding: "0 4px",
                    backgroundColor: secondary,
                    borderBottom: `2px solid ${accent}`,
                  }}
                >
                  <span style={{ width: 16, height: 3, borderRadius: 2, backgroundColor: "#ffffffcc" }} />
                  <span style={{ width: 6, height: 3, borderRadius: 2, backgroundColor: accent }} />
                </span>
                <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <span
                    style={{
                      flex: 1,
                      height: 8,
                      borderRadius: 3,
                      backgroundColor: "#ffffff",
                      border: `1px solid ${primary}40`,
                    }}
                  />
                  <span
                    style={{
                      width: 18,
                      height: 8,
                      borderRadius: 3,
                      backgroundColor: primary,
                    }}
                  />
                </span>
              </span>

              <span className="vm-name">
                <span>{t.name}</span>
                {isSelected && <Check size={16} aria-hidden="true" />}
              </span>
              <small>{CATEGORY_LABELS[t.genre] || t.genre}</small>
            </button>
          );
        })}
      </div>

      {!list.length && <p className="mt-3">No matching themes found. Choose All Themes to clear the search.</p>}
    </section>
  );

  if (inline) return panel;

  return (
    <>
      <button
        className="vm-open"
        type="button"
        aria-label="Choose colour theme"
        data-testid="login-palette-trigger"
        onClick={() => ref.current?.showModal()}
      >
        <Palette size={17} />
        <span className="hidden sm:inline">60 themes</span>
      </button>
      <dialog ref={ref} className="vm-picker" aria-label="Select a colour theme">
        {panel}
      </dialog>
    </>
  );
}
