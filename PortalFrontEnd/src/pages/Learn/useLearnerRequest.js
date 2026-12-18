import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export default function useLearnerRequest() {
  const active = useRef(null);
  const cooldownTimer = useRef(null);
  const [pending, setPending] = useState(null);
  const [cooldown, setCooldown] = useState(false);

  const finish = useCallback((controller) => {
    if (active.current?.controller !== controller) return;
    clearTimeout(active.current.timer);
    active.current = null;
    setPending(null);
  }, []);

  const cancel = useCallback(() => {
    active.current?.controller.abort();
  }, []);

  function begin(kind, choices) {
    if (active.current || cooldown) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (active.current?.controller === controller) {
        setPending((current) => current && { ...current, slow: true });
      }
    }, 15000);
    active.current = { controller, timer };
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
      clearTimeout(request.timer);
      request.controller.abort();
    }
    clearTimeout(cooldownTimer.current);
  }, []);

  return { pending, cooldown, begin, isCurrent, finish, cancel, applyCooldown };
}
