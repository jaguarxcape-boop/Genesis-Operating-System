import { CalendarDays, Check, GraduationCap, Layers } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import '../../../../styles/shared-components.css';

const MATERIAL_TYPE_OPTIONS = [
  { id: 'lesson_plan', Icon: CalendarDays, iconClass: 'icon--indigo', title: 'Weekly Lesson Plan', description: 'Plan a week of lessons with activities and ways to check learning.' },
  { id: 'learner_notes', Icon: GraduationCap, iconClass: 'icon--emerald', title: 'Study Notes', description: 'Clear, structured study notes aligned to NaCCA indicators for class prep and revision.' },
  { id: 'coverage_plan', Icon: Layers, iconClass: 'icon--purple', title: 'Indicator-Based Lesson', description: 'The AI weighs your performance indicators and plans one lesson or a short sequence. Curriculum exemplars do not set the lesson count.' },
];

export default function Step1MaterialType({
  docType,
  handleDocTypeChange,
  goToStep,
}) {
  const optionsRef = useRef([]);
  const carouselRef = useRef(null);
  const scrollFrameRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);
  const suppressClickUntilRef = useRef(0);
  const carouselInteractedRef = useRef(false);
  const settleTimerRef = useRef(null);
  const [activeCardIndex, setActiveCardIndex] = useState(() =>
    Math.max(0, MATERIAL_TYPE_OPTIONS.findIndex(({ id }) => id === docType))
  );

  const scrollToCard = useCallback((index) => {
    const carousel = carouselRef.current;
    const card = optionsRef.current[index];
    if (!carousel || !card) return;
    carousel.scrollTo({ left: card.offsetLeft, behavior: 'smooth' });
  }, []);

  const handlePointerDown = (event) => {
    if (!window.matchMedia('(max-width: 560px)').matches) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const carousel = carouselRef.current;
    if (!carousel) return;
    carouselInteractedRef.current = true;
    suppressClickRef.current = false;
    dragRef.current = {
      startX: event.clientX,
      scrollLeft: carousel.scrollLeft,
      pointerType: event.pointerType,
      didDrag: false,
    };
    if (event.pointerType === 'mouse') {
      carousel.setPointerCapture(event.pointerId);
      carousel.classList.add('is-dragging');
    }
  };

  const handlePointerMove = (event) => {
    const carousel = carouselRef.current;
    if (!carousel || !dragRef.current) return;
    const distance = event.clientX - dragRef.current.startX;
    if (Math.abs(distance) > 4) suppressClickRef.current = true;
    dragRef.current.didDrag = true;
    if (dragRef.current.pointerType === 'mouse') {
      carousel.scrollLeft = dragRef.current.scrollLeft - distance;
    }
  };

  const handlePointerUp = (event) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    const drag = dragRef.current;
    if (dragRef.current) {
      dragRef.current = null;
      carousel.classList.remove('is-dragging');
      if (carousel.hasPointerCapture(event.pointerId)) carousel.releasePointerCapture(event.pointerId);
    }
    if (!drag?.didDrag) {
      carouselInteractedRef.current = false;
      return;
    }
    suppressClickRef.current = true;
    suppressClickUntilRef.current = Date.now() + 350;
    if (carouselInteractedRef.current) {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = window.setTimeout(() => {
        const cards = optionsRef.current.filter(Boolean);
        const carouselCenter = carousel.scrollLeft + (carousel.clientWidth / 2);
        let closestIndex = 0;
        let closestDistance = Number.POSITIVE_INFINITY;
        cards.forEach((card, index) => {
          const cardCenter = card.offsetLeft + (card.offsetWidth / 2);
          const distance = Math.abs(carouselCenter - cardCenter);
          if (distance < closestDistance) {
            closestDistance = distance;
            closestIndex = index;
          }
        });
        handleDocTypeChange(MATERIAL_TYPE_OPTIONS[closestIndex].id);
        carouselInteractedRef.current = false;
      }, 120);
    }
  };

  const handlePointerCancel = () => {
    const carousel = carouselRef.current;
    dragRef.current = null;
    carouselInteractedRef.current = false;
    if (carousel) carousel.classList.remove('is-dragging');
  };

  useEffect(() => {
    const selectedIndex = MATERIAL_TYPE_OPTIONS.findIndex(({ id }) => id === docType);
    if (selectedIndex >= 0) {
      const frame = requestAnimationFrame(() => {
        setActiveCardIndex(selectedIndex);
        scrollToCard(selectedIndex);
      });
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [docType, scrollToCard]);

  useEffect(() => () => {
    if (scrollFrameRef.current) cancelAnimationFrame(scrollFrameRef.current);
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
  }, []);

  const handleCarouselScroll = () => {
    if (scrollFrameRef.current) cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = requestAnimationFrame(() => {
      const carousel = carouselRef.current;
      if (!carousel) return;
      const cards = optionsRef.current.filter(Boolean);
      if (!cards.length) return;
      const carouselCenter = carousel.scrollLeft + (carousel.clientWidth / 2);
      let closestIndex = 0;
      let closestDistance = Number.POSITIVE_INFINITY;
      cards.forEach((card, index) => {
        const cardCenter = card.offsetLeft + (card.offsetWidth / 2);
        const distance = Math.abs(carouselCenter - cardCenter);
        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = index;
        }
      });
      setActiveCardIndex(closestIndex);
    });
  };

  const handleCardKeyDown = (event, index) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = MATERIAL_TYPE_OPTIONS.length - 1;
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown')     nextIndex = (index + 1) % MATERIAL_TYPE_OPTIONS.length;
    else nextIndex = (index - 1 + MATERIAL_TYPE_OPTIONS.length) % MATERIAL_TYPE_OPTIONS.length;
    optionsRef.current[nextIndex]?.focus();
    handleDocTypeChange(MATERIAL_TYPE_OPTIONS[nextIndex].id);
    scrollToCard(nextIndex);
  };

  return (
    <div className="wizard-step-container material-type-step">
      <div className="step-section-heading">
        
        <h2 className="step-section-title">What do you want to create?</h2>
        <p className="step-section-desc">Choose a material type to get started. You can pick your class and curriculum settings next.</p>
      </div>

      <div
        ref={carouselRef}
        className="experience-types-grid material-type-carousel"
        role="radiogroup"
        aria-label="Material types"
        onScroll={handleCarouselScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {MATERIAL_TYPE_OPTIONS.map(({ id, Icon, iconClass, title, description }, index) => {
          const selected = docType === id;
          return (
            <button
              key={id}
              ref={(element) => { optionsRef.current[index] = element; }}
              type="button"
              className={`experience-type-card card--compact card--${id.replace('_', '-')} ${selected ? 'is-active card--selected' : ''}`}
              role="radio"
              aria-checked={selected}
              aria-label={title}
              tabIndex={selected || (!docType && index === 0) ? 0 : -1}
              onClick={() => {
                if (!suppressClickRef.current && Date.now() >= suppressClickUntilRef.current) {
                  handleDocTypeChange(id);
                }
              }}
              onKeyDown={(event) => handleCardKeyDown(event, index)}
              onDoubleClick={() => goToStep(2)}
            >
              <span className="card-top-row">
                <span className="card-top-identity">
                  <span className={`experience-type-icon ${iconClass}`}><Icon size={22} aria-hidden="true" /></span>
                  <span className="card-heading-copy">
                    <span className="card-heading-line">
                      <span className="experience-type-title">{title}</span>
                    </span>
                  </span>
                </span>
              </span>
              <span className="card-radio-indicator" aria-hidden="true">{selected && <Check size={13} strokeWidth={3} />}</span>
              <span className="card-main-row">
                <span className="card-copy-block">
                  <span className="experience-type-title card-desktop-title">{title}</span>
                  <span className="experience-type-desc">{description}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="material-type-carousel-controls" aria-label="Material type carousel controls">
        {MATERIAL_TYPE_OPTIONS.map(({ id, title }, index) => (
          <button
            key={id}
            type="button"
            className={`material-type-carousel-dot${index === activeCardIndex ? ' is-active' : ''}`}
            aria-label={`Show ${title}`}
            aria-current={index === activeCardIndex ? 'true' : undefined}
            onClick={() => {
              setActiveCardIndex(index);
              scrollToCard(index);
              handleDocTypeChange(MATERIAL_TYPE_OPTIONS[index].id);
            }}
          />
        ))}
      </div>

      <p className="selector-hint" role="status">
        {docType ? 'You can change this later.' : 'Choose a material type to continue.'}
      </p>
      {docType && (
        <button
          type="button"
          className="material-type-mobile-continue"
          onClick={() => goToStep(2)}
        >
          Continue
        </button>
      )}
    </div>
  );
}
