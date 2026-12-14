import { useEffect } from 'react';

const CHOICE_SELECTOR = '.public-questions-choice-flash';
const FLASH_DURATION_MS = 100;

function isInViewport(element) {
  if (!element.isConnected) return false;

  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);

  return style.visibility !== 'hidden'
    && style.display !== 'none'
    && rect.width > 0
    && rect.height > 0
    && rect.bottom > 0
    && rect.right > 0
    && rect.top < window.innerHeight
    && rect.left < window.innerWidth;
}

export function useChoiceFlashObserver() {
  useEffect(() => {
    const root = document.querySelector('.learn-app-root');
    if (!root || !('IntersectionObserver' in window)) return undefined;

    const queue = [];
    const pending = new WeakSet();
    const flashed = new WeakSet();
    let isFlashing = false;
    let flashTimer = null;

    const drainQueue = () => {
      if (isFlashing) return;

      while (queue.length > 0) {
        const choice = queue.shift();
        pending.delete(choice);

        if (!isInViewport(choice) || flashed.has(choice)) continue;

        flashed.add(choice);
        isFlashing = true;
        choice.classList.add('is-flashing');
        flashTimer = window.setTimeout(() => {
          choice.classList.remove('is-flashing');
          isFlashing = false;
          drainQueue();
        }, FLASH_DURATION_MS);
        return;
      }
    };

    const compareDocumentOrder = (first, second) => {
      const position = first.compareDocumentPosition(second);
      if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    };

    const intersectionObserver = new IntersectionObserver((entries) => {
      entries
        .filter((entry) => entry.isIntersecting && !flashed.has(entry.target) && !pending.has(entry.target))
        .map((entry) => entry.target)
        .sort(compareDocumentOrder)
        .forEach((choice) => {
          pending.add(choice);
          queue.push(choice);
        });

      queue.sort(compareDocumentOrder);
      drainQueue();
    }, { threshold: 0.2 });

    const observeChoices = (node) => {
      if (!(node instanceof Element)) return;
      if (node.matches(CHOICE_SELECTOR)) intersectionObserver.observe(node);
      node.querySelectorAll(CHOICE_SELECTOR).forEach((choice) => intersectionObserver.observe(choice));
    };

    observeChoices(root);

    const mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(observeChoices));
    });
    mutationObserver.observe(root, { childList: true, subtree: true });

    return () => {
      mutationObserver.disconnect();
      intersectionObserver.disconnect();
      if (flashTimer !== null) window.clearTimeout(flashTimer);
      root.querySelectorAll(`${CHOICE_SELECTOR}.is-flashing`).forEach((choice) => {
        choice.classList.remove('is-flashing');
      });
    };
  }, []);
}
