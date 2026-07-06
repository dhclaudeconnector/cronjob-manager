---
name: Precision Infrastructure System
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#424656'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#727687'
  outline-variant: '#c2c6d8'
  surface-tint: '#0054d6'
  primary: '#0050cb'
  on-primary: '#ffffff'
  primary-container: '#0066ff'
  on-primary-container: '#f8f7ff'
  inverse-primary: '#b3c5ff'
  secondary: '#505f76'
  on-secondary: '#ffffff'
  secondary-container: '#d0e1fb'
  on-secondary-container: '#54647a'
  tertiary: '#a33200'
  on-tertiary: '#ffffff'
  tertiary-container: '#cc4204'
  on-tertiary-container: '#fff6f4'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae1ff'
  primary-fixed-dim: '#b3c5ff'
  on-primary-fixed: '#001849'
  on-primary-fixed-variant: '#003fa4'
  secondary-fixed: '#d3e4fe'
  secondary-fixed-dim: '#b7c8e1'
  on-secondary-fixed: '#0b1c30'
  on-secondary-fixed-variant: '#38485d'
  tertiary-fixed: '#ffdbd0'
  tertiary-fixed-dim: '#ffb59d'
  on-tertiary-fixed: '#390c00'
  on-tertiary-fixed-variant: '#832600'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  h1:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  h2:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: -0.01em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  body-xs:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '400'
    lineHeight: 14px
  code:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-caps:
    fontFamily: Inter
    fontSize: 10px
    fontWeight: '700'
    lineHeight: 12px
    letterSpacing: 0.05em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  container-padding: 16px
  gutter: 8px
  row-height-sm: 32px
  row-height-md: 40px
---

## Brand & Style
This design system is engineered for technical operators managing complex cronjob architectures and cloud resources. The brand personality is systematic, high-fidelity, and utilitarian. It prioritizes information density and clarity over aesthetic flair, ensuring that large datasets remain legible and actionable.

The visual style is **Corporate / Modern** with a lean toward **Minimalism**. It utilizes a "density-first" philosophy where whitespace is treated as a functional separator rather than a decorative element. The interface should evoke a sense of total control, reliability, and technical precision, catering to DevOps engineers and system administrators who require a "heads-up display" experience.

## Colors
The palette is optimized for clarity in a high-density environment, primarily utilizing a **Light Mode** foundation to ensure maximum legibility for long-duration monitoring sessions.

**Light Mode (Default):** 
- Background: `#faf8ff`
- Surface: `#ffffff`
- Borders: `#c2c6d8` (Outline-variant)
- Primary Action: `#0066ff` (Fidelity-based Seed)

**Dark Mode:**
- Background: `#0f172a` (Neutral anchor)
- Surface: `#1e293b`
- Borders: `#334155`
- Primary Action: `#3b82f6`

**Semantic Indicators:**
- **Success:** Emerald 500. Used for "Completed" or "Active" job states.
- **Error:** Red 500. Used for "Failed" jobs or "Critical" resource alerts.
- **Warning:** Amber 500. Used for "Pending," "Throttled," or "Degraded" states.

## Typography
The system uses **Inter** for its neutral tone and high legibility at small scales. For technical data—such as Cron expressions, Resource IDs, and CLI snippets—**JetBrains Mono** is utilized to ensure character-level distinction (e.g., `0` vs `O`).

To support high density, the base body size is set to 13px. Tight line heights are maintained to ensure that more rows of data are visible on screen without requiring excessive scrolling. For labels and metadata, a bold uppercase style is used to create visual hierarchy within cramped layouts.

## Layout & Spacing
The layout follows a **Fluid Grid** model with high-density spacing. 

**Structure:**
- **Sidebar:** Fixed width (240px collapsed to 64px) for navigation.
- **Content Area:** Fluid width with a max-width container of 1600px to prevent excessive line lengths on ultra-wide monitors.
- **Grid:** 12-column system with 8px gutters.

**Density Rules:**
- Use an 8px (2-unit) vertical rhythm for general layout components.
- Use a 4px (1-unit) rhythm for internal component padding (e.g., button internals, input fields).
- Tables should utilize a 32px row height to maximize data visibility while maintaining clickable targets.

## Elevation & Depth
Depth is established primarily through **Tonal Layers** and **Low-contrast Outlines** rather than heavy shadows. This maintains the "flat" professional feel and reduces visual noise in dense tables.

- **Level 0 (Background):** Base page color (`#faf8ff`).
- **Level 1 (Card/Surface):** White (Light) / Slate 800 (Dark) with a 1px border.
- **Level 2 (Popovers/Modals):** Slight elevation using a 4px blur, 10% opacity black shadow to separate floating elements from the grid.
- **Interactive:** Hover states on rows and buttons use a subtle background tint change (Surface-container) rather than an elevation lift.

## Shapes
The system uses a **Soft** (4px) corner radius. This provides a modern feel without the "playfulness" of highly rounded or pill-shaped designs. 

- **Standard Elements:** 4px (Buttons, Input Fields, Cards).
- **Status Badges:** 2px (Subtle rounding for a more technical, "tag-like" appearance).
- **Selection Indicators:** 0px (Hard edges for sidebar active states and focus rings to emphasize precision).

## Components

**Data Tables:**
The core of the system. Rows are 32px high. Use mono-spaced fonts for numerical columns (CPU, RAM, Latency). Success/Failure indicators should be small (8px) dots or subtle text highlights rather than large blocks of color.

**Buttons:**
Compact sizing (28px - 32px height). Primary actions use solid Blue (`#0066ff`); secondary actions use a ghost style with a subtle border.

**Status Badges (Tags):**
Small, low-profile badges. Use a light background tint with dark text in Light mode, and a high-contrast vibrant border with dimmed text in Dark mode.

**Form Controls:**
Labels should be positioned above the input or left-aligned in a compact column. Use "Floating Labels" or internal placeholders to save vertical space. Focus states must use a high-contrast 2px ring.

**Side Navigation:**
Dark-themed by default (even in Light mode) to provide a constant anchor. Uses 16px icons with 12px labels.

**Status-Rich Cards:**
Used for high-level resource overviews. Must include a sparkline for 24-hour resource trends and a clear "Pulse" indicator for live job status.