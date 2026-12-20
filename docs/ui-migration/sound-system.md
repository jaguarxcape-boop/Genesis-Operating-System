# Sound Design System — Genesis OS

## 1. Current State

Genesis OS already has a strong foundation in `src/utils/soundEngine.js` (482 lines) and `src/hooks/useSound.js` (92 lines):
- 100% Web Audio API synthesized (zero network/asset latency, offline-ready).
- Built-in `DynamicsCompressorNode` preventing clipping.
- Persists `genesis_sound_muted` and `genesis_sound_volume` (`0.0 – 1.0`) in `localStorage`.
- Supports 12 cues: `click`, `tap`, `navigate`, `select`, `generate`, `success`, `error`, `copy`, `toggle`, `delete`, `duo_correct`, `duo_incorrect`.
- **Gap**: Currently used in only **17 files** (mostly `Learn` and `LessonPlanner`). Not wired into shared UI primitives (`Button`, `Dialog`, `Switch`, `Tabs`, `Toast`), no category-level controls, and no global Sound Settings UI in `Navbar` / `Profile`.

---

## 2. Target Sound Architecture

Enhance `soundEngine.js` and `useSound.js` (without adding Howler.js) to support:

### Sound Categories & Granular Preferences
Persisted under `genesis_sound_prefs` in `localStorage`:
- `enabled` (boolean, master mute/unmute)
- `volume` (number `0.0 – 1.0`, default `0.5` for subtle UI, `0.85` for classroom/Learn mode)
- `categories`:
  - `ui`: micro-clicks, toggles, selections, navigation (`click`, `tap`, `toggle`, `select`, `navigate`)
  - `feedback`: `success`, `error`, `copy`, `delete`
  - `notifications`: incoming toast / system alerts (`notify`)
  - `learning`: AI generation & practice chimes (`generate`, `duo_correct`, `duo_incorrect`)

### Browser Autoplay & Accessibility Compliance
- Lazy-initialize `AudioContext` only on first user gesture (`pointerdown` / `keydown`) so Chrome/Safari autoplay policies never log warnings.
- Respect `prefers-reduced-motion` / sensory preferences by suppressing ambient navigation cues when reduced motion is active, while keeping explicit action feedback (like `duo_correct`) controllable by the user.

### Integration Points
1. **Shared Primitives**: Opt-in `sound="click"` (or `sound={false}`) prop on `Button`, `Switch`, `Tabs`, `Select`.
2. **Notification Provider**: `notify(msg, 'success' | 'error' | 'warning')` triggers `feedback` / `notifications` sound subtly.
3. **Navbar / User Menu**: Compact Sound Mute & Volume popover accessible on every authenticated route.
