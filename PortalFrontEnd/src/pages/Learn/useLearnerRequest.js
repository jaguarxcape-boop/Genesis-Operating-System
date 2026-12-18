import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const SLOW_THRESHOLD_MS = 15000;
const DEFAULT_TIMEOUT_MS = 30000;

export default function useLearnerRequest() {
  const active = useRef(null);
  const cooldownTimer = useRef(null);
  const [pending, setPending] = useState(null);
  const [cooldown, setCooldown] = useState(false);

  const finish = useCallback((controller) => {
    if (active.current?.controller !== controller) return;
    clearTimeout(active.current.slowTimer);
    clearTimeout(active.current.timeoutTimer);
    active.current = null;
    setPending(null);
  }, []);

  const cancel = useCallback(() => {
    active.current?.controller.abort();
  }, []);

  function begin(kind, choices, { onTimeout, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    if (active.current || cooldown) return null;
    const controller = new AbortController();
    const slowTimer = setTimeout(() => {
      if (active.current?.controller === controller) {
        setPending((current) => current && { ...current, slow: true });
      }
    }, SLOW_THRESHOLD_MS);
    const timeoutTimer = setTimeout(() => {
      if (active.current?.controller !== controller) return;
      finish(controller);
      controller.abort();
      onTimeout?.();
    }, timeoutMs);
    active.current = { controller, slowTimer, timeoutTimer };
    controller.signal.addEventListener('abort', () => finish(controller), { once: true });
    setPending({ kind, choices, slow: false });
    return controller;
  }

  function isCurrent(controller) {
    return active.current?.controller === controller && !controller.signal.aborted;
  }

  function applyCooldown(error) {
    if (!error?.retryAfterMs) return;
    clearTimeout(cooldownTimer.current);
    setCooldown(true);
    cooldownTimer.current = setTimeout(() => setCooldown(false), error.retryAfterMs);
  }

  useLayoutEffect(() => () => {
    const request = active.current;
    active.current = null;
    if (request) {
      clearTimeout(request.slowTimer);
      clearTimeout(request.timeoutTimer);
      request.controller.abort();
    }
    clearTimeout(cooldownTimer.current);
  }, []);

  return { pending, cooldown, begin, isCurrent, finish, cancel, applyCooldown };
}
