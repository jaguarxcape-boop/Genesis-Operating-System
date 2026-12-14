export function getDocumentScale(view, width, height, orientation) {
  const landscape = orientation === 'landscape';
  const paperWidth = landscape ? 1056 : 816;
  const paperHeight = landscape ? 816 : 1056;
  const availableHeight = Math.max(0, height - 96);
  if (!width || !availableHeight) return null;

  const fitWidth = Math.min(1, width / paperWidth);
  const scale = view === 'actual-size'
    ? 1
    : view === 'fit-page'
      ? Math.min(fitWidth, availableHeight / paperHeight)
      : fitWidth;
  return { paperWidth, scale };
}
