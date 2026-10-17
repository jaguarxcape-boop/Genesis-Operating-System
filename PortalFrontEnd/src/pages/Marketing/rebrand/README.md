# Landing page rebrand — white + blue

Two-file override layer. **Prototype scope: Hero, Nav, Footer.**

## How to look at it

| URL | Palette |
|---|---|
| `/` (no param) | **A — "Crisp Institutional"**: white canvas, existing brand blue `#1a5490`. This is the default. |
| `/?brand=b` | **B — "Electric"**: white canvas, vivid blue `#2563eb`. |
| `/?brand=classic` | The original warm/cream design, completely untouched. |

Both palettes live in `tokens.css` — **edit values there and nowhere else.**

## Why it is built this way

`LandingPage.css` is a facade over seven part files, and every facade has a
`.pre-split.bak` snapshot next to it. `scripts/css-splits/verify-css-split.mjs` asserts the
parts still reproduce that snapshot **byte-for-byte** and that the facade
contains **nothing but** the manifest's `@import` lines. So:

- **Do not edit `LandingPage/parts/*.css`** — that invalidates the parity proof.
- **Do not add an `@import` to the facade** — the verifier checks the import list
  matches the manifest exactly.
- The rebrand is therefore an override layer imported from `LandingPage.jsx`
  *after* `LandingPage.css`. Delete the two imports and the original returns.

### The trick that keeps it small
`warm-minimal.css` already declares a de-facto token set on
`.marketing-container` — `--warm-bg/-panel/-panel-soft/-ink/-muted/-border`,
`--kente-gold`, `--clay`, `--leaf` — which dozens of rules across the other
parts consume via `var()`. `tokens.css` remaps those nine names onto the new
palette, so most of the page follows with **zero** part-file edits. That also
covers the one `!important` rule in that file (link hovers read `var(--clay)`),
so there is no `!important` arms race.

`skin.css` then only repaints values that are genuinely hardcoded.

## Scoping rule

Every rule in `skin.css` is prefixed:

```
.marketing-container:is(.is-brand-a, .is-brand-b) …
```

That is specificity `(0,3,0)` — it beats the parts' `(0,1,0)` regardless of
import order, and beats their breakpoint rules too (media queries add no
specificity). With neither class present (`?brand=classic`) none of it matches.

## Design decisions taken (all reversible in one place)

| Decision | Where | Revert to |
|---|---|---|
| Primary button is **brand blue**, was near-black `#0f172a` | `skin.css` `.btn-primary` | remove the two `.btn-primary` blocks |
| The 9px **kente stripe** under the hero (clay→gold→leaf→black) became a blue ramp | `skin.css` `.story-hero::after` | `linear-gradient(90deg, #b85c38, #c78a1b, #2f6f4e, #211a12)` |
| Hero trust ticks were semantic **green**; now blue, to hold a strict two-colour page | `skin.css` `.hero-trust-tick .tick-icon` | `color: #10b981` |
| Warm/cream surfaces → white / pale blue | `tokens.css` `--warm-*` remap | delete the remap block |
| Gold/clay/leaf triad → blue ramp | `tokens.css` `--kente-gold/--clay/--leaf` | `#c78a1b` / `#b85c38` / `#2f6f4e` |

## NOT yet converted (deliberately)

`skin.css` only covers Hero / Nav / Footer. Everything below is still on the old
palette and is the work remaining for a full rebrand:

1. **`PricingSection.jsx` — 28 inline hex/rgba.** The hottest file; needs its
   state colours converted to modifier classes.
2. **`StatsSection.jsx` (11), `LandingPageSections.jsx` (14)**, and the
   `AmbassadorAnnouncement` block inside it (a dark navy band with cyan/indigo
   glows — a competing accent family).
3. **`AiCapabilitiesStrip`, `AgentWorkflowSection`, `FinalCtaSection`,
   `ProductStorySection`, `ProductVideoSection`, `LeadershipSection`,
   `SecuritySection`** — mostly cool slate already, so they survive on white,
   but their hardcoded `#0ea5e9` / `#3b82f6` accents should become tokens.
4. **`cinematic.css`, `storytelling.css`, `story-led.css` remainder** — ~120
   hardcoded values across sections past the hero.
5. **Footer is intentionally LEFT LIGHT.** `MarketingFooter.jsx` carries inline
   `#0f172a` / `#64748b` / `#0284c7`. A dark-navy footer would make those
   illegible, so the dark-anchor option needs those inline styles converted to
   classes first.
6. **`LegalDocumentPage.css` (30 hex) / `PrivacyPolicy`** — decide whether they
   follow the rebrand.

## Known contrast risks to check before shipping

Measured WCAG ratios against white for the shipped palette (the rebrand's own
pairs were verified separately — all 17 pass AA):

| Shipped value | On white | Verdict |
|---|---|---|
| `#94a3b8` (muted slate, used 9×) | **2.56:1** | FAIL — needs ≥ 4.5:1 for body text |
| `#c78a1b` (kente gold) | **2.97:1** | FAIL |
| `#fcd34d` (gold light) | under 3:1 | FAIL |
| `#b85c38` (clay) | 4.54:1 | PASS (only just) |

So the real offenders are the **muted slate** and the **golds**, not the clay.
Both palettes in `tokens.css` replace `#94a3b8` with a `--rb-ink-muted` that
clears 5:1, and retire the golds into the blue ramp — which is why the remaining
section pass is mostly a matter of pointing them at tokens rather than redesign.
