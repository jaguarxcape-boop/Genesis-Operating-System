const TAP_DISTANCE = 10;

export function listenForLearnerTaps(target, onTap) {
  let start = null;
  const capture = { capture: true };
  const down = (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest?.(':disabled, [aria-disabled="true"], [inert]')) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const move = (event) => {
    if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_DISTANCE) start = null;
  };
  const up = (event) => {
    if (!start || start.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    start = null;
    if (distance <= TAP_DISTANCE) onTap();
  };
  const cancel = () => { start = null; };
  target.addEventListener('pointerdown', down, capture);
  target.addEventListener('pointermove', move, capture);
  target.addEventListener('pointerup', up, capture);
  target.addEventListener('pointercancel', cancel, capture);
  return () => {
    target.removeEventListener('pointerdown', down, capture);
    target.removeEventListener('pointermove', move, capture);
    target.removeEventListener('pointerup', up, capture);
    target.removeEventListener('pointercancel', cancel, capture);
  };
}
