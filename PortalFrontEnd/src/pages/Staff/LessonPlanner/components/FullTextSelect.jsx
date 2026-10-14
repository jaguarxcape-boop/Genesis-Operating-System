import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const FullTextSelect = React.forwardRef(function FullTextSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  required = false,
  className = '',
  placeholder = 'Choose an option',
}, forwardedRef) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState({});

  const selectedOption = options.find((option) => option.value === value);
  const listOptions = [{ value: '', label: placeholder }, ...options];

  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) optionRefs.current[activeIndex]?.focus();
  }, [activeIndex, isOpen]);

  const openList = (index = Math.max(listOptions.findIndex((option) => option.value === value), 0)) => {
    if (disabled) return;
    const bounds = rootRef.current?.getBoundingClientRect();
    if (bounds) {
      const menuWidth = Math.min(
        Math.max(bounds.width, 680),
        window.innerWidth - 32,
      );
      const left = Math.max(
        16 - bounds.left,
        Math.min(0, window.innerWidth - 16 - bounds.left - menuWidth),
      );
      setMenuStyle({ left: `${left}px`, width: `${menuWidth}px` });
    }
    setActiveIndex(index);
    setIsOpen(true);
  };

  const selectOption = (option) => {
    if (option.value !== value) onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const moveActiveOption = (direction) => {
    setActiveIndex((current) => (current + direction + listOptions.length) % listOptions.length);
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openList();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (isOpen) setIsOpen(false);
      else openList();
    }
  };

  const handleOptionKeyDown = (event, index) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveActiveOption(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setActiveIndex(event.key === 'Home' ? 0 : listOptions.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectOption(listOptions[index]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  };

  let currentGroup = null;

  return (
    <div className={`full-text-select${isOpen ? ' is-open' : ''}`} ref={rootRef}>
      <button
        ref={(element) => {
          triggerRef.current = element;
          if (typeof forwardedRef === 'function') forwardedRef(element);
          else if (forwardedRef) forwardedRef.current = element;
        }}
        id={id}
        type="button"
        className={`custom-select full-text-select-trigger ${className}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-options`}
        aria-required={required}
        aria-disabled={disabled}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openList())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span>{selectedOption?.label || placeholder}</span>
        <ChevronDown className="full-text-select-arrow" size={15} aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          id={`${id}-options`}
          className="full-text-select-options"
          style={menuStyle}
          role="listbox"
          aria-labelledby={id}
        >
          {listOptions.map((option, index) => {
            const showGroup = option.group && option.group !== currentGroup;
            currentGroup = option.group || currentGroup;
            return (
              <React.Fragment key={option.value}>
                {showGroup && (
                  <div className="full-text-select-group" role="presentation">
                    {option.group}
                  </div>
                )}
                <div
                  ref={(element) => { optionRefs.current[index] = element; }}
                  className="full-text-select-option"
                  role="option"
                  aria-selected={option.value === value}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => selectOption(option)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  {option.label}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
});

export default FullTextSelect;
