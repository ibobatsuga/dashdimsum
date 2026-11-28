# DESIGN — Axentra Frosted Glass Operational System

## Visual Authority
Pinned directly to the user-supplied **Axentra - Sales Management Dashboard** (`1440x1024` artboard):
- **Typography:** `Manrope` (600/700 headings & key metrics, tight `-0.02em` tracking, `tabular-nums`) paired with `Inter` (400/500/600 UI controls, tables, and operational task copy).
- **Canvas & Surfaces (Light Default + Dark Toggle):**
  - Light canvas gradient: `#E8E8E8` → `#D4DAE6` → `#B2C0DB` fixed.
  - Frosted glass containers: `rgba(255, 255, 255, 0.42)` with `backdrop-filter: blur(18px)` and `1px solid rgba(255, 255, 255, 0.72)`, `28px` card radius, `40px` pill radius.
  - Dark mode counterpart: `#111520` → `#171E30` canvas with `rgba(26, 34, 54, 0.68)` frosted surfaces and crisp contrast.
- **Palette:**
  - Ink: `#1E1E1E` · Muted: `#686B73` (≥4.5:1 contrast on frosted surfaces)
  - Primary Royal Blue: `#4D7CE0` (active nav pills, active Muse selector, Action Center master-detail panel)
  - Semantic accents: `#5EC365` (Selesai/Synced), `#F4A261` (Inbox/Menunggu), `#FF669E` (Revisi/Urgent), `#9B87D6` (Media/Drive), AI Refine pill border gradient (`#6B54EB` → `#9A45F7` → `#DD3464`).
- **Signature Layout Elements:**
  - Top floating pill navigation bar (`68px` height) + Left vertical circular icon rail (`56px` buttons + bottom theme switcher).
  - Diagonal-striped pill bar chart with top node markers & floating glass value callout.
  - Vertical stem breakdown indicators with tinted percentage badges and grounded color bars.
  - Inline pill filter bar (`Filter Aktif`) above a two-column **Action Center** featuring a Royal Blue detail container housing crisp white task cards and rounded metadata pills.
