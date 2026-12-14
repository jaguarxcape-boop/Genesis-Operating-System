# Genesis OS - QuestionProjection Mode Improvement Plan
## Focus: Projection Enhancements for Generated Multiple-Choice Questions

**Component:** PortalFrontEnd/src/pages/Learn/QuestionProjection.jsx

**Current Features:**
- Shows one question at a time from a batch
- Navigation (previous/next buttons + arrow keys)
- Reveal/hide answer toggle (eye icon)
- Question text, options A/B/C/D with explanations
- Question numbering (QUESTION 01 / 10)
- Keyboard navigation (arrow keys only)

**Goal:** Enhance projection mode for classroom display with better readability, accessibility, and teacher controls.

---
## 1. Distance-Optimized Typography

### 1.1 Viewport-Aware Font Scaling
- Calculate font size based on dialog container width
- `clamp(1.25rem, calc(1rem + vw * 0.5), 2rem)` range: 20px-32px
- Base sizes: Question text 1.5rem (24px), Options 1.25rem (20px), Index 1rem (16px)

### 1.2 Line Heights
- Question: 1.3, Options: 1.4, Explanation: 1.5

---
## 2. Contrast & Accessibility Modes

### 2.1 Contrast Profiles (Toggleable)
| Profile | Description | CSS Filter |
|---------|-------------|------------|
| High contrast | Max black/white for low-lumen projectors | `contrast(1.5) brightness(1.1)` |
| Medium contrast | Balanced for typical projectors (default) | None |
| Soft contrast | Reduced glare for IFP glass | `contrast(0.8) saturate(0.9)` |

### 2.2 Color Blindness Modes
| Mode | Target | Filter |
|------|--------|--------|
| Deuteranopia | Red-green color blindness | `saturate(0.5) hue-rotate(-60deg)` |
| Protanopia | Red-green (protype) | `saturate(0.5) hue-rotate(-30deg)` |
| Tritanopia | Blue-yellow color blindness | `saturate(0.5) hue-rotate(15deg)` |
| Normal | Default view | None |

### 2.3 Text Size Adjustment
- Increment: 0.25rem (4px) per press
- Range: 1rem to 2rem (16px to 32px)
- Persistent: Saved to localStorage

---
## 3. Enhanced Projection Controls

### 3.1 Projection Toolbar Buttons
| Button | Function | Shortcut |
|--------|----------|----------|
| A/A+ | Decrease/increase text size | Ctrl+/-
| C | Cycle contrast modes | Ctrl+c |
| A | Toggle color blindness modes | Ctrl+a |
| T | Start/stop timer | Ctrl+t |
| R | Reset to defaults | Ctrl+r |
| M | Mute/unmute chime | Ctrl+m |

### 3.2 Timer Mode (Optional)
- Default: 30-second countdown per question
- Visual: Colored progress bar at top
- Audio: Chime at 0 (muteable)
- Auto-advance when time expires

### 3.3 Question Summary/Map
- Overview mode: Thumbnail grid of all questions
- Jump to question: Click question number to navigate
- Status: Which questions answered/not yet seen

---
## 4. Readability Enhancements

### 4.1 Question Numbering & Progress
- Enhanced progress bar showing % completed
- Current question distinct visual indicator
- Navigable list: Clickable question numbers

### 4.2 Option Formatting
- Large A/B/C/D letter badges
- Subtle option descriptions
- Selection highlight when revealed
- Correct/incorrect: Green checkmark / red X

### 4.3 Explanation Display
- Collapsible section: Hide/show explanation
- Formatted text: Preserve line breaks
- Key points emphasis: Bold important concepts
- Example isolation: Distinct styling for examples

---
## 5. Keyboard Navigation Enhancements

### 5.1 Projection Keyboard Shortcuts
| Key | Action |
|-----|--------|
| Arrows | Navigate between questions |
| Enter | Toggle answer reveal/hide |
| T | Start/stop timer |
| M | Mute/unmute chime |
| Esc | Exit projection mode / close dialog |
| Space | Next question (alternative) |

### 5.2 Focus Management
- Initial focus: Question text when projection opens
- Logical tab order: Question → options → reveal → navigation
- Skip to next: Tab cycles through main elements only
- Reduced motion option: Disable animations if preferred

---
## 6. Visual Design Enhancements

### 6.1 Card Layout Optimization
- Maximum width: 90% of viewport, capped at 800px
- Maximum height: 80vh with scrollable content if needed
- Aspect ratio: Comfortable reading ratio (~3:4)
- Safe margins: 20px minimum from all edges

### 6.2 Progress Visualization
- Top progress bar: Question number / total
- Current question emphasis: Larger badge or distinct color
- Remaining questions: Subtle indication of how many left

### 6.3 Answer Reveal Animation
- Subtle highlight when answer revealed
- Correct answer: Green checkmark animation
- Incorrect answer: Red X animation
- Smooth transition with 0.2s ease

---
## 7. Teacher Customization & Persistence

### 7.1 Projection Settings Profile
- Stored per batch: Theme, contrast mode, font size, timer setting
- Global default: Apply to all new question batches
- Quickload: One-click apply saved settings when opening projection

### 7.2 Saved Preferences
- Text size: Last used increment
- Contrast mode: Last selected profile
- Timer: On/off and duration preference
- Color blindness mode: Last selected if applicable

### 7.3 Profile Management
- Dropdown selector in projection toolbar
- Save current settings as new profile option
- Delete/rename existing profiles
- Export/import settings for sharing with colleagues

---
## 8. Implementation Roadmap

### Phase 1: Foundation (Sprint 1-2)
- [ ] Implement viewport-aware typography system
- [ ] Add contrast mode toggles and CSS custom properties
- [ ] Enhance question number/progress display
- [ ] Add text size adjustment controls

### Phase 2: Accessibility (Sprint 3-4)
- [ ] Implement color blindness mode filters
- [ ] Add keyboard shortcuts for all projection controls
- [ ] Implement timer feature (optional)
- [ ] Focus management improvements

### Phase 3: Teacher Customization (Sprint 5-6)
- [ ] Save projection preferences via localStorage
- [ ] Profile management UI (dropdown in toolbar)
- [ ] Quick-toggle buttons in projection mode
- [ ] Persistence and reset functionality

### Phase 4: Polish & Testing (Sprint 7)
- [ ] Cross-display testing (different projector types)
- [ ] Accessibility compliance testing (WCAG)
- [ ] Teacher usability testing with projected questions
- [ ] Mobile/responsive adaptation if needed

---
## 9. Technical Specifications

### 9.1 New Functions/Utilities
- `useProjectionSettings()` - Hook managing all projection state
- `applyContrastMode(mode)` - CSS class toggle function
- `adjustTextSize(delta)` - Responsive typography adjustment
- `calculateOptimalFontSize(width)` - Viewport-aware calculation

### 9.2 CSS Custom Properties (New)
```css
--qproj-font-size-base     /* Base font size, adaptive */
--qproj-contrast-mode      /* current contrast profile */
--qproj-color-blindness    /* active color blindness filter */
--qproj-text-size-adjust   /* Current text size increment */
--qproj-max-width          /* Maximum card width */
--qproj-progress-percent   /* Question progress percentage */
```

### 9.3 State Management Updates
- Add to existing state: `projectionSettings` object
- Existing states: `index`, `revealed`, `batch`
- New states: `textSize`, `contrastMode`, `colorBlindnessMode`, `timerRunning`, `timerSeconds`

### 9.4 Backward Compatibility
- All new features opt-in via teacher action
- Default settings match current behavior
- Graceful degradation if browser doesn't support CSS custom properties

---
## 10. Expected Outcomes

After implementation, teachers will experience:

1. **Better readability** - Content automatically optimized for projection distance with scalable typography
2. **Increased accessibility** - Color blindness modes and contrast adjustments for diverse learners
3. **Faster navigation** - Keyboard shortcuts and question mapping for efficient projection
4. **Enhanced control** - Timer, text sizing, and contrast modes adjustable during projection
5. **Inclusive classroom** - All students can engage with projected questions regardless of visual abilities
6. **Teacher efficiency** - Saved profiles reduce projection setup time for repeated use

---
*Plan generated for Genesis Operating System QuestionProjection mode enhancement*
```