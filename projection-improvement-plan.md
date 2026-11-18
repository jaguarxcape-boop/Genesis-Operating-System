# Genesis OS - Projection Mode Improvement Plan
## Focus: Content Adaptation & Accessibility

**Date:** 2024
**Component:** SmartboardPresenter.jsx & SmartboardPresenter.css
**Target:** Enhanced projection experience for classroom displays, projectors, and Interactive Flat Panels (IFPs)

---

## Overview

This plan addresses the need to improve the projection mode in Genesis OS after a lesson plan is generated, specifically focusing on **content adaptation** (optimizing how lesson content appears when projected) and **accessibility** (ensuring all students can read and engage with projected content).

The current SmartboardPresenter supports 3 themes (dark/light/contrast) and basic navigation, but lacks robust content optimization and accessibility features for diverse projection environments and student needs.

---
## 1. Distance-Optimized Typography System

### 1.1 Viewport-Aware Font Scaling
- **Implementation:** CSS custom properties calculated via JavaScript on mount and resize
- **Formula:** `font-size = clamp(min-size, calc(1rem + vw * scale_factor), max-size)`
- **Scale factor:** Based on projected display diagonal size and viewing distance

### 1.2 Readability Breakpoints
| Display Size | Typical Distance | Base Font Size | Max Line Length |
|-------------|-----------------|----------------|-----------------|
| 55" IFP | 3-4 meters | 1.25rem (20px) | 45 characters |
| 75" IFP | 4-5 meters | 1.5rem (24px) | 50 characters |
| Standard projector | 5-8 meters | 1.75rem (28px) | 55 characters |
| Large auditorium | 8-10 meters | 2rem (32px) | 60 characters |

### 1.3 Line Height Optimization
- Default: `1.35` for body text
- Headings: `1.15` for tight scanning
- Captions/small text: `1.5` for legibility

---
## 2. Simplified Content Rendering for Projection

### 2.1 HTML Sanitization & Simplification
- **Existing:** `richHtmlToPlainText` function already strips raw `<p>` tags
- **Enhancement:** Add `projectHtmlToPresentable()` that:
  - Converts complex tables to simplified text format
  - Handles image markup: `![alt text]` or decorative indicators
  - Removes nested `<div>` structures
  - Ensures `<li>` items render as clean bullet points

### 2.2 Table-to-Text Conversion
```jsx
// Example: Complex HTML table → Projection-friendly text
const convertTableForProjection = (tableHtml) => {
  // Parse rows, convert to: "Row 1: cell1, cell2 | Row 2: cell3, cell4"
  // Highlight header row distinctly
};
```

### 2.3 Image Handling
- **Decorative images:** Display as subtle background accents only
- **Informational images:** Show alt-text summary below image placeholder
- **Size constraint:** Max-width: `100%` with `height: auto`; no image exceeds 600px width
- **Lazy loading:** All images load progressively with placeholder gradients

### 2.4 Code Block Formatting
- Monospace font for code/examples
- Line numbers optional (teacher toggle)
- Syntax highlighting simplified (no background fill to save contrast)

---
## 3. Color Contrast & Accessibility Modes

### 3.1 Enhanced Contrast Theme (WCAG AA/AAA Compliant)
- **Current:** Basic dark/light/contrast themes
- **Enhanced:** Preset contrast profiles:
  - **High Contrast (Projector):** Maximum black/white ratio for low-lumen projectors
  - **Medium Contrast:** Balanced for typical classroom projectors (3000+ lumens)
  - **Soft Contrast:** Reduced glare for IFPs with glass surface

### 3.2 Color Blindness Modes (Toggleable During Projection)
| Mode | Target | CSS Filter Approach |
|------|--------|---------------------|
| Deuteranopia | Red-green color blindness | `filter: saturate(0.5) hue-rotate(-60deg);` |
| Protanopia | Red-green color blindness (protype) | `filter: saturate(0.5) hue-rotate(-30deg);` |
| Tritanopia | Blue-yellow color blindness | `filter: saturate(0.5) hue-rotate(15deg);` |
| Normal | Default view | No filter |

### 3.3 Color Temperature Control
- **Warm mode:** Reduced blue light for evening classes/projectors with high blue emission
- **Cool mode:** Enhanced blue contrast for daylight-lit classrooms
- **Neutral mode:** Balanced for most projection environments

### 3.4 Text Weight & Spacing Scale
```css
--text-weight: 400 | 500 | 600; /* Regular | Medium | Bold for headings */
--letter-spacing: tighter | normal | wider;
--word-spacing: compact | normal | open;
```

---
## 4. Readability Enhancements

### 4.1 Line Length Optimization
- **Maximum 65 characters per line** for projected text
- **Automatic wrapping** based on display width calculation
- **Hyphenation support** for long words at line breaks

### 4.2 Paragraph Breaking Strategy
- Sentences kept together when possible
- Forced line breaks after ~40-50 characters in narrow columns
- Visual separation between distinct ideas/steps

### 4.3 Key Point Emphasis
- **Subtle bolding** for key terms (not all-caps which reduces readability)
- **Contrast-colored accents** (current: `#f59e0b`/yellow) for highlights
- **Numbered steps** with step badges for procedures/processes

---
## 5. Dynamic Content Scaling

### 5.1 Viewport-Aware Reflow
```javascript
useEffect(() => {
  const updateProjectionSettings = () => {
    if (!isProjecting) return;
    
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspectRatio = width / height;
    
    // Set CSS vars based on viewport
    document.documentElement.style.setProperty(
      '--sb-slide-width',
      `${Math.min(width * 0.9, 1920)}px`
    );
    document.documentElement.style.setProperty(
      '--sb-slide-max-chars',
      calculateMaxChars(width)
    );
  };
  
  window.addEventListener('resize', updateProjectionSettings);
  updateProjectionSettings();
}, [isProjecting]);
```

### 5.2 Margin & Padding Optimization
- **Safe margins** based on projector overscan compensation (typically 5-10% on each side)
- **Dynamic gutter** between slide columns (if multi-column layout)
- **Edge protection:** Critical content stays within `min(20px, 2vw)` from edges

### 5.3 Aspect Ratio Handling
- **16:9 default** (current standard)
- **4:3 fallback** for older projectors
- **Portrait mode** for tall IFPs/narrow spaces
- **Auto-detect** and apply appropriate ratio with minimal distortion

---
## 6. Accessibility Controls During Projection

### 6.1 Keyboard-Accessible Modality Switching
- **+`/` `-` keys:** Increase/decrease text size during projection
- **`c` key:** Cycle contrast modes (low/medium/high)
- **`b` key:** Toggle blank screen (black/white)
- **`h` key:** Toggle color blindness modes
- **`r` key:** Reset to default projection settings

### 6.2 Text Size Adjustment
- **Increment:** `0.25rem` (4px) per press
- **Range:** `1rem` to `2.5rem` (16px to 40px)
- **Persistent:** Settings saved to localStorage per lesson
- **Visual feedback:** Subtle toast notification showing current size

### 6.3 Focus Management
- **Skip links** for screen readers (hidden visually but available)
- **Focus outlines** on interactive elements during projection
- **Reduced motion option** for teachers who prefer no animations

---
## 7. Teacher Customization & Persistence

### 7.1 Projection Profile Per Lesson
- **Stored per lesson plan:** Theme, contrast mode, font size, text scaling
- **Global default:** Apply to all new lessons unless overridden
- **Quickload:** One-click apply saved settings when opening projection

### 7.2 Mode Quick-Toggles (Bottom Dock During Projection)
| Toggle | Shortcut | Effect |
|--------|----------|--------|
| Text + | `Ctrl`/`+` | Increase text size |
| Text - | `Ctrl`/`-` | Decrease text size |
| Contrast | `Ctrl`+`c` | Cycle contrast modes |
| Accessibility | `Ctrl`+`a` | Toggle color blindness modes |
| Reset | `Ctrl`+`r` | Reset all projection settings |

### 7.3 Profile Management UI
- Modal or side panel accessible from presenter view
- Dropdown to select saved profiles
- "Save current settings as new profile" option
- Delete/rename existing profiles

---
## 8. Implementation Roadmap

### Phase 1: Foundation (Sprint 1-2)
- [ ] Implement viewport-aware typography system
- [ ] Enhance `richHtmlToPlainText` → `projectHtmlToPresentable`
- [ ] Add basic table-to-text conversion
- [ ] Create CSS custom properties for scaling

### Phase 2: Accessibility (Sprint 3-4)
- [ ] Implement color blindness mode toggles
- [ ] Add contrast profile presets
- [ ] Keyboard shortcuts for modality switching
- [ ] Text size adjustment controls

### Phase 3: Teacher Customization (Sprint 5-6)
- [ ] Save projection preferences per lesson
- [ ] Profile management UI
- [ ] Quick-toggle dock integration
- [ ] Persistence via localStorage

### Phase 4: Polish & Testing (Sprint 7)
- [ ] Cross-projector testing (different lumen outputs)
- [ ] Accessibility compliance testing (WCAG)
- [ ] Teacher usability testing
- [ ] Mobile/touch adaptation

---
## 9. Technical Specifications

### 9.1 New Functions/Utilities
- `useProjectionSettings()` - Hook managing all projection state
- `projectContent(content)` - Content transformation pipeline
- `applyContrastMode(mode)` - CSS class toggle
- `adjustTextSize(delta)` - Responsive typography adjustment

### 9.2 CSS Custom Properties (New)
```css
--sb-font-size-base       /* Base font size, adaptive */
--sb-font-size-scale      /* Scale factor for projection distance */
--sb-line-height-base     /* Default line height */
--sb-max-line-length      /* Max characters per line */
--sb-contrast-mode        /* current contrast profile */
--sb-color-blindness-mode /* active color blindness filter */
--sb-text-size-adjust     /* Current text size increment */
```

### 9.3 State Management Updates
- Add to existing state: `projectionSettings` object
- Existing states to preserve: `theme`, `currentSlide`, `revealedAnswers`, etc.
- New states: `textSize`, `contrastMode`, `colorBlindnessMode`, `projectionDistance`

### 9.4 Backward Compatibility
- All new features opt-in via teacher action
- Default settings match current behavior
- Graceful degradation if browser doesn't support CSS custom properties

---
## 10. Expected Outcomes

After implementation, teachers will experience:

1. **Better readability** - Content automatically optimized for projection distance
2. **Increased accessibility** - Color blindness modes and contrast adjustments for diverse learners
3. **Faster setup** - Saved profiles reduce projection preparation time
4. **Inclusive classroom** - All students can engage with projected content regardless of visual abilities
5. **Flexible environments** - Works across projectors, IFPs, and varying lighting conditions

---
*Plan generated for Genesis Operating System projection mode enhancement*