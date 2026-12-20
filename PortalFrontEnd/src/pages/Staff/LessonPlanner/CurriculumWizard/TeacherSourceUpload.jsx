import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  FileText,
  LoaderCircle,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import NetlifyErrorBar from '../components/NetlifyErrorBar';
import { extractLessonSourceMaterial } from '../../../../api/lessonPlanRequests';
import {
  deleteLessonPlanDraftImages,
  getLessonPlanDraftImages,
  saveLessonPlanDraftImage,
} from '../../../../utils/lessonPlanDraftStorage';
import './styles/teacher-source-upload.css';

const MAX_DOCUMENTS = 2;
const MAX_IMAGES = 20;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARACTERS = 100_000;
const ACCEPTED_EXTENSIONS = /\.(pdf|docx|jpe?g|png)$/i;
const IMAGE_EXTENSIONS = /\.(jpe?g|png)$/i;

function createSourceId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `source-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function SourceImagePreview({ file, filename, enableMagnifier = false, enableTouchZoom = false }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loupe, setLoupe] = useState(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const imgRef = useRef(null);
  const lastTapRef = useRef(0);

  useEffect(() => {
    if (!(file instanceof Blob)) {
      setObjectUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    setZoomLevel(1);
  }, [objectUrl]);

  if (!objectUrl) return null;

  const zoom = 2.5;
  const lensSize = 156;

  const handleMouseMove = (event) => {
    if (!enableMagnifier || zoomLevel > 1 || !imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(Math.max(0, event.clientX - rect.left), rect.width);
    const y = Math.min(Math.max(0, event.clientY - rect.top), rect.height);
    setLoupe({
      x,
      y,
      width: rect.width,
      height: rect.height,
    });
  };

  const handleTouchEnd = (event) => {
    if (!enableTouchZoom || event.changedTouches?.length !== 1) return;
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setZoomLevel((current) => (current > 1 ? 1 : 2.5));
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  };

  return (
    <>
      <div
        className={`source-upload-image-stage${enableMagnifier && zoomLevel === 1 ? ' has-magnifier' : ''}${zoomLevel > 1 ? ' is-zoomed' : ''}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setLoupe(null)}
        onTouchEnd={handleTouchEnd}
      >
        <img
          ref={imgRef}
          src={objectUrl}
          alt={`Uploaded source: ${filename}`}
          style={zoomLevel > 1 ? { transform: `scale(${zoomLevel})`, transformOrigin: 'top center' } : undefined}
        />
        {enableMagnifier && zoomLevel === 1 && loupe && (
          <div
            className="source-upload-magnifier-lens"
            aria-hidden="true"
            style={{
              width: `${lensSize}px`,
              height: `${lensSize}px`,
              left: `${loupe.x - lensSize / 2}px`,
              top: `${loupe.y - lensSize / 2}px`,
              backgroundImage: `url("${objectUrl}")`,
              backgroundSize: `${loupe.width * zoom}px ${loupe.height * zoom}px`,
              backgroundPosition: `${-(loupe.x * zoom - lensSize / 2)}px ${-(loupe.y * zoom - lensSize / 2)}px`,
            }}
          />
        )}
      </div>
      {enableTouchZoom && (
        <div className="source-upload-zoom-bar" role="group" aria-label="Image zoom controls">
          <button
            type="button"
            className="source-upload-zoom-btn"
            onClick={() => setZoomLevel((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            disabled={zoomLevel <= 1}
            aria-label="Zoom out"
          >
            <ZoomOut size={16} aria-hidden="true" />
          </button>
          <span className="source-upload-zoom-level" aria-live="polite">{Math.round(zoomLevel * 100)}%</span>
          <button
            type="button"
            className="source-upload-zoom-btn"
            onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            disabled={zoomLevel >= 3}
            aria-label="Zoom in"
          >
            <ZoomIn size={16} aria-hidden="true" />
          </button>
          {zoomLevel > 1 && (
            <button
              type="button"
              className="source-upload-zoom-btn"
              onClick={() => setZoomLevel(1)}
              aria-label="Reset zoom"
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      <a
        href={objectUrl}
        download={filename || 'uploaded-image'}
        className="source-upload-image-download"
        aria-label={`Download ${filename || 'image'}`}
        title={`Download ${filename || 'image'}`}
      >
        <Download size={16} aria-hidden="true" />
        <span>Download</span>
      </a>
    </>
  );
}

function buildCombinedContent(sources, contentKey = 'content') {
  return sources
    .filter((source) => source.status === 'success' && source[contentKey]?.trim())
    .map((source) => `[${source.filename}]\n${source[contentKey]}`)
    .join('\n\n')
    .trim();
}

function createPreview(sources) {
  return {
    files: sources
      .filter((source) => source.status === 'success')
      .map((source) => source.filename),
    sources,
    content: buildCombinedContent(sources),
    totalCharacters: buildCombinedContent(sources, 'extractedContent').length,
  };
}

function getRequestError(requestError) {
  return requestError?.data?.error ||
    requestError?.message ||
    'Could not read the selected file. Please retry.';
}

function getAvailableTextLength(sources, activeIndex) {
  const activeSource = sources[activeIndex];
  const otherSources = sources.filter((source, index) => (
    index !== activeIndex &&
    source.status === 'success' &&
    source.content?.trim()
  ));
  const otherContentLength = otherSources.reduce(
    (total, source) => total + `[${source.filename}]\n${source.content}`.length,
    0,
  ) + Math.max(0, otherSources.length - 1) * 2;
  const separatorLength = otherSources.length ? 2 * otherSources.length : 0;
  const sourceLabelLength = `[${activeSource.filename}]\n`.length;
  return Math.max(
    0,
    MAX_EXTRACTED_CHARACTERS - otherContentLength - separatorLength - sourceLabelLength,
  );
}

export default function TeacherSourceUpload({
  draftId,
  isPublic,
  preview,
  onPreviewChange,
}) {
  const inputPrefix = `lesson-source-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fileInputRef = useRef(null);
  const replacementInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [retryingIndex, setRetryingIndex] = useState(null);
  const [isRemovingSource, setIsRemovingSource] = useState(false);
  const [replacementTargetIndex, setReplacementTargetIndex] = useState(null);
  const [activeSourceIndex, setActiveSourceIndex] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const dragDepthRef = useRef(0);
  const lightboxCloseRef = useRef(null);
  const lastFocusedBeforeLightboxRef = useRef(null);
  const touchSwipeRef = useRef(null);
  const [error, setError] = useState('');
  const [errorAction, setErrorAction] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const sourceItems = useMemo(
    () => (Array.isArray(preview?.sources) ? preview.sources : []),
    [preview?.sources],
  );
  const sourceItemsRef = useRef(sourceItems);
  sourceItemsRef.current = sourceItems;
  const onPreviewChangeRef = useRef(onPreviewChange);
  onPreviewChangeRef.current = onPreviewChange;
  const savedImageFilesRef = useRef(new Map());
  const storageDraftId = draftId || 'public-lesson-source';
  const removingSourceRef = useRef(false);
  const isBusy = isExtracting || retryingIndex !== null || isRemovingSource;
  const activeSource = sourceItems[activeSourceIndex];
  const activeSourceFile = activeSource
    ? (activeSource.file || (activeSource.sourceId ? savedImageFilesRef.current.get(activeSource.sourceId) : null))
    : null;
  const selectedImages = selectedFiles.filter((file) => IMAGE_EXTENSIONS.test(file.name));
  const selectedImage = selectedImages[selectedImageIndex];

  useEffect(() => {
    if (!lightboxImage) {
      if (lastFocusedBeforeLightboxRef.current instanceof HTMLElement) {
        lastFocusedBeforeLightboxRef.current.focus();
        lastFocusedBeforeLightboxRef.current = null;
      }
      return undefined;
    }
    if (!lastFocusedBeforeLightboxRef.current) {
      lastFocusedBeforeLightboxRef.current = document.activeElement;
    }
    const focusTimer = window.requestAnimationFrame(() => {
      lightboxCloseRef.current?.focus();
    });
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setLightboxImage(null);
      } else if (event.key === 'ArrowLeft' && lightboxImage.images?.length > 1) {
        setLightboxImage((current) => (current ? { ...current, index: Math.max(0, current.index - 1) } : null));
      } else if (event.key === 'ArrowRight' && lightboxImage.images?.length > 1) {
        setLightboxImage((current) => (current
          ? { ...current, index: Math.min(current.images.length - 1, current.index + 1) }
          : null));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxImage]);

  const handleSwipeTouchStart = (event) => {
    if (event.touches?.length !== 1) return;
    touchSwipeRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  };

  const handleSwipeTouchEnd = (event, onPrev, onNext) => {
    const start = touchSwipeRef.current;
    touchSwipeRef.current = null;
    if (!start || event.changedTouches?.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0) onPrev?.();
      else onNext?.();
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!sourceItems.some((source) => (
      source.sourceId &&
      !source.file &&
      !savedImageFilesRef.current.has(source.sourceId) &&
      IMAGE_EXTENSIONS.test(source.filename || '')
    ))) {
      return undefined;
    }

    getLessonPlanDraftImages(storageDraftId)
      .then((images) => {
        if (cancelled) return;
        const filesBySourceId = new Map(
          images.map((image) => [image.source_id, image.file]),
        );
        filesBySourceId.forEach((file, sourceId) => {
          savedImageFilesRef.current.set(sourceId, file);
        });
        const restoredSources = sourceItemsRef.current.map((source) => ({
          ...source,
          ...(source.sourceId && filesBySourceId.has(source.sourceId)
            ? { file: filesBySourceId.get(source.sourceId) }
            : {}),
        }));
        if (restoredSources.some((source, index) => source.file !== sourceItemsRef.current[index].file)) {
          sourceItemsRef.current = restoredSources;
          onPreviewChangeRef.current(createPreview(restoredSources));
        }
      })
      .catch((storageError) => {
        if (!cancelled) {
          setError(storageError?.message || 'Could not restore uploaded images from this browser.');
          setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
        }
      });

    return () => { cancelled = true; };
  }, [storageDraftId, sourceItems]);

  const processIncomingFiles = (incomingFiles, { append = false } = {}) => {
    const validIncoming = Array.from(incomingFiles || []);
    if (!validIncoming.length) return;

    setError('');
    setErrorAction(null);
    setStatusMessage('');

    const invalidFile = validIncoming.find((file) => !ACCEPTED_EXTENSIONS.test(file.name));
    if (invalidFile) {
      setError(`${invalidFile.name} is not a supported file. Choose PDF, DOCX, JPG, or PNG.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      return;
    }
    const oversizedFile = validIncoming.find((file) => file.size > MAX_FILE_BYTES);
    if (oversizedFile) {
      setError(`${oversizedFile.name} is larger than the 10 MB limit.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      return;
    }

    const baseFiles = append ? selectedFiles : [];
    const seen = new Set(baseFiles.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
    const merged = [...baseFiles];
    validIncoming.forEach((f) => {
      const key = `${f.name}:${f.size}:${f.lastModified}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(f);
      }
    });

    const documentCount = merged.filter((file) => !IMAGE_EXTENSIONS.test(file.name)).length;
    if (documentCount > MAX_DOCUMENTS) {
      setError(`Choose no more than ${MAX_DOCUMENTS} PDF or DOCX documents.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      return;
    }
    const imageCount = merged.filter((file) => IMAGE_EXTENSIONS.test(file.name)).length;
    if (imageCount > MAX_IMAGES) {
      setError(`Choose no more than ${MAX_IMAGES} JPG or PNG images.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      return;
    }

    setSelectedFiles(merged);
    const firstNewImageIdx = merged.findIndex((f) => IMAGE_EXTENSIONS.test(f.name));
    setSelectedImageIndex(firstNewImageIdx >= 0 ? 0 : 0);
  };

  const handleFileSelection = (event) => {
    const files = Array.from(event.target.files || []);
    processIncomingFiles(files, { append: selectedFiles.length > 0 });
    event.target.value = '';
  };

  const handleDragEnter = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (isBusy) return;
    dragDepthRef.current += 1;
    setIsDraggingOver(true);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (isBusy) return;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingOver(false);
    if (isBusy) return;
    const droppedFiles = Array.from(event.dataTransfer?.files || []);
    processIncomingFiles(droppedFiles, { append: selectedFiles.length > 0 });
  };

  const handleRemoveSelectedFile = (fileIndex) => {
    const file = selectedFiles[fileIndex];
    if (!file || isBusy) return;

    const removedImageIndex = IMAGE_EXTENSIONS.test(file.name)
      ? selectedFiles.slice(0, fileIndex).filter((selectedFile) => IMAGE_EXTENSIONS.test(selectedFile.name)).length
      : null;
    const remainingFiles = selectedFiles.filter((_, index) => index !== fileIndex);
    const remainingImageCount = remainingFiles.filter((selectedFile) => IMAGE_EXTENSIONS.test(selectedFile.name)).length;

    if (removedImageIndex !== null) {
      setSelectedImageIndex((currentIndex) => Math.min(
        currentIndex > removedImageIndex ? currentIndex - 1 : currentIndex,
        Math.max(0, remainingImageCount - 1),
      ));
    }
    setSelectedFiles(remainingFiles);
    setError('');
    setErrorAction(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const commitSources = async (sources) => {
    const imageSources = sources.filter(
      (source) => (
        source.sourceId &&
        source.file &&
        IMAGE_EXTENSIONS.test(source.filename || '') &&
        savedImageFilesRef.current.get(source.sourceId) !== source.file
      ),
    );
    imageSources.forEach((source) => {
      savedImageFilesRef.current.set(source.sourceId, source.file);
    });
    try {
      await Promise.all(imageSources.map(async (source) => {
        await saveLessonPlanDraftImage(storageDraftId, source.sourceId, source.file);
      }));
    } catch (storageError) {
      setError(
        storageError?.message ||
        'Could not save an uploaded image in this browser. Keep the image available to re-upload if needed.',
      );
      setErrorAction({
        label: 'Retry saving source',
        onClick: () => commitSources(sources),
      });
      sourceItemsRef.current = sources;
      onPreviewChange(createPreview(sources));
      return false;
    }
    sourceItemsRef.current = sources;
    onPreviewChange(createPreview(sources));
    return true;
  };

  const handleExtract = async () => {
    if (!selectedFiles.length || isBusy) return;
    setIsExtracting(true);
    setError('');
    setErrorAction(null);
    setStatusMessage('Reading your source files...');
    try {
      const result = await extractLessonSourceMaterial(selectedFiles, { isPublic });
      if (!Array.isArray(result.sources)) {
        throw new Error('The extraction service did not return per-file results. Please retry.');
      }
      const sources = result.sources.map((source) => {
        const file = selectedFiles[source.index];
        if (!file) {
          throw new Error('The extraction service returned an unknown source file. Please retry.');
        }
        return {
          ...source,
          sourceId: createSourceId(),
          file,
          extractedContent: source.content || '',
        };
      });
      const imagesSaved = await commitSources(sources);
      setActiveSourceIndex(0);
      setSelectedFiles([]);
      setStatusMessage(
        imagesSaved ? '' : 'Extracted text is saved, but an uploaded image could not be retained for retry after refresh.',
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (requestError) {
      setError(getRequestError(requestError));
      setErrorAction({ label: 'Retry extraction', onClick: handleExtract });
      setStatusMessage('');
    } finally {
      setIsExtracting(false);
    }
  };

  const retrySource = async (index, replacementFile = null) => {
    const originalSource = sourceItemsRef.current[index];
    if (!originalSource || isBusy) return;
    const file = replacementFile || originalSource.file;
    if (!file) {
      setError('The original image is no longer available. Choose a replacement image to continue.');
      setErrorAction({
        label: 'Choose replacement',
        onClick: () => {
          setReplacementTargetIndex(index);
          replacementInputRef.current?.click();
        },
      });
      return;
    }

    setRetryingIndex(index);
    setError('');
    setErrorAction(null);
    setStatusMessage(replacementFile ? 'Reading the replacement image...' : 'Retrying this image...');
    try {
      const result = await extractLessonSourceMaterial([file], { isPublic });
      const extractedSource = result.sources?.[0];
      if (!extractedSource) {
        throw new Error('The extraction service did not return a result for this image.');
      }

      let updatedSource = {
        ...originalSource,
        ...extractedSource,
        index: originalSource.index,
        sourceId: originalSource.sourceId || createSourceId(),
        file,
        extractedContent: extractedSource.content || '',
      };
      let updatedSources = sourceItemsRef.current.map((source, sourceIndex) => (
        sourceIndex === index ? updatedSource : source
      ));
      if (
        updatedSource.status === 'success' &&
        buildCombinedContent(updatedSources).length > MAX_EXTRACTED_CHARACTERS
      ) {
        updatedSource = {
          ...updatedSource,
          status: 'failed',
          content: '',
          extractedContent: '',
          error: `This image was read, but adding its text would exceed the ${MAX_EXTRACTED_CHARACTERS.toLocaleString()}-character limit. Shorten other source text, then retry.`,
        };
        updatedSources = sourceItemsRef.current.map((source, sourceIndex) => (
          sourceIndex === index ? updatedSource : source
        ));
      }
      const imageSaved = await commitSources(updatedSources);
      setStatusMessage(
        imageSaved && updatedSource.status === 'success'
          ? `${updatedSource.filename} was read successfully.`
          : imageSaved
            ? `${updatedSource.filename} still needs attention.`
            : `${updatedSource.filename} was read, but its image could not be retained for retry.`,
      );
    } catch (requestError) {
      const failureMessage = getRequestError(requestError);
      const updatedSources = sourceItemsRef.current.map((source, sourceIndex) => (
        sourceIndex === index
          ? {
            ...source,
            file: replacementFile || source.file,
            status: 'failed',
            error: failureMessage,
          }
          : source
      ));
      void commitSources(updatedSources);
      setStatusMessage(`${originalSource.filename} still needs attention.`);
    } finally {
      setRetryingIndex(null);
    }
  };

  const handleReplacementSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || replacementTargetIndex === null) return;
    const targetIndex = replacementTargetIndex;
    setReplacementTargetIndex(null);

    if (!IMAGE_EXTENSIONS.test(file.name)) {
      setError('Choose a JPG or PNG image as the replacement.');
      setErrorAction({
        label: 'Choose replacement',
        onClick: () => {
          setReplacementTargetIndex(targetIndex);
          replacementInputRef.current?.click();
        },
      });
      return;
    }
    if (file.size === 0) {
      setError(`${file.name} is empty.`);
      setErrorAction({
        label: 'Choose replacement',
        onClick: () => {
          setReplacementTargetIndex(targetIndex);
          replacementInputRef.current?.click();
        },
      });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`${file.name} is larger than the 10 MB limit.`);
      setErrorAction({
        label: 'Choose replacement',
        onClick: () => {
          setReplacementTargetIndex(targetIndex);
          replacementInputRef.current?.click();
        },
      });
      return;
    }
    void retrySource(targetIndex, file);
  };

  const handleSourceTextChange = (index, value) => {
    const updatedSources = sourceItems.map((source, sourceIndex) => (
      sourceIndex === index ? { ...source, content: value } : source
    ));
    commitSources(updatedSources);
  };

  const handleRemoveSource = async (sourceToRemove) => {
    const findSourceIndex = (sources) => sources.findIndex((source) => (
      sourceToRemove.sourceId
        ? source.sourceId === sourceToRemove.sourceId
        : source.index === sourceToRemove.index && source.filename === sourceToRemove.filename
    ));
    const sourceIndex = findSourceIndex(sourceItemsRef.current);
    if (sourceIndex < 0 || isBusy || removingSourceRef.current) return;

    removingSourceRef.current = true;
    setIsRemovingSource(true);
    setError('');
    setErrorAction(null);
    setStatusMessage(`Removing ${sourceToRemove.filename}...`);

    try {
      if (sourceToRemove.sourceId && IMAGE_EXTENSIONS.test(sourceToRemove.filename || '')) {
        await deleteLessonPlanDraftImages(storageDraftId, [sourceToRemove.sourceId]);
      }

      const currentSources = sourceItemsRef.current;
      const currentIndex = findSourceIndex(currentSources);
      if (currentIndex < 0) return;

      const remainingSources = currentSources.filter((_, index) => index !== currentIndex);
      sourceItemsRef.current = remainingSources;
      if (sourceToRemove.sourceId) {
        savedImageFilesRef.current.delete(sourceToRemove.sourceId);
      }
      onPreviewChange(remainingSources.length ? createPreview(remainingSources) : null);
      setActiveSourceIndex((activeIndex) => {
        if (remainingSources.length === 0) return 0;
        if (activeIndex > currentIndex) return activeIndex - 1;
        if (activeIndex === currentIndex) return Math.min(currentIndex, remainingSources.length - 1);
        return activeIndex;
      });
      setStatusMessage(`${sourceToRemove.filename} was removed.`);
    } catch (storageError) {
      setError(storageError?.message || `Could not delete ${sourceToRemove.filename}. Please retry.`);
      setErrorAction({
        label: 'Retry deletion',
        onClick: () => handleRemoveSource(sourceToRemove),
      });
      setStatusMessage('');
    } finally {
      removingSourceRef.current = false;
      setIsRemovingSource(false);
    }
  };

  const handleClear = () => {
    if (isBusy) return;
    const sourceIds = sourceItemsRef.current
      .map((source) => source.sourceId)
      .filter(Boolean);
    onPreviewChange(null);
    savedImageFilesRef.current.clear();
    if (sourceIds.length) {
      deleteLessonPlanDraftImages(storageDraftId, sourceIds).catch((storageError) => {
        setError(
          storageError?.message ||
          'Could not remove uploaded images from this browser.',
        );
        setErrorAction({
          label: 'Retry cleanup',
          onClick: () => {
            deleteLessonPlanDraftImages(storageDraftId, sourceIds)
              .then(() => setError(''))
              .catch((retryError) => {
                setError(
                  retryError?.message ||
                  'Could not remove uploaded images from this browser.',
                );
              });
          },
        });
      });
    }
    setSelectedFiles([]);
    setActiveSourceIndex(0);
    setError('');
    setErrorAction(null);
    setStatusMessage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (replacementInputRef.current) replacementInputRef.current.value = '';
  };

  return (
    <section
      className={`source-upload-panel${isDraggingOver ? ' is-drag-over' : ''}`}
      aria-label="Upload source files"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div
        className={`source-upload-dropzone${isDraggingOver ? ' is-drag-over' : ''}`}
        onClick={(event) => {
          if (isBusy) return;
          if (event.target.closest('label, button')) return;
          fileInputRef.current?.click();
        }}
      >
        <input
          ref={fileInputRef}
          id={`${inputPrefix}-files`}
          className="source-upload-input"
          type="file"
          accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
          multiple
          onChange={handleFileSelection}
          disabled={isBusy}
          aria-describedby={`${inputPrefix}-help`}
        />
        <div className="source-upload-dropzone-icon" aria-hidden="true">
          <Upload size={22} />
        </div>
        <div className="source-upload-dropzone-copy">
          <strong>{isDraggingOver ? 'Drop files here to upload' : 'Drag & drop files here, or browse'}</strong>
          <p id={`${inputPrefix}-help`} className="source-upload-help">
            Up to {MAX_DOCUMENTS} PDF/DOCX and {MAX_IMAGES} JPG/PNG images · 10 MB max each
          </p>
        </div>
        <label className="source-upload-picker" htmlFor={`${inputPrefix}-files`}>
          <Upload size={16} aria-hidden="true" />
          <span>Choose files</span>
        </label>
      </div>

      {selectedFiles.length > 0 && (
        <div className="source-upload-selection-preview">
          <div className="source-upload-thumb-grid" aria-label="Selected files preview">
            {selectedFiles.map((file, index) => {
              const isImg = IMAGE_EXTENSIONS.test(file.name);
              const imgIndex = isImg
                ? selectedFiles.slice(0, index).filter((f) => IMAGE_EXTENSIONS.test(f.name)).length
                : -1;
              return (
                <div
                  key={`${file.name}-${file.lastModified}-${file.size}-${index}`}
                  className={`source-upload-thumb-card${isImg && imgIndex === selectedImageIndex ? ' is-active' : ''}`}
                  onClick={() => {
                    if (isImg) {
                      const targetIdx = imgIndex >= 0 ? imgIndex : 0;
                      setSelectedImageIndex(targetIdx);
                      setLightboxImage({ images: selectedImages, index: targetIdx });
                    }
                  }}
                >
                  {isImg ? (
                    <div className="source-upload-thumb-img">
                      <SourceImagePreview file={file} filename={file.name} />
                      <button
                        type="button"
                        className="source-upload-thumb-expand"
                        onClick={(event) => {
                          event.stopPropagation();
                          const targetIdx = imgIndex >= 0 ? imgIndex : 0;
                          setSelectedImageIndex(targetIdx);
                          setLightboxImage({ images: selectedImages, index: targetIdx });
                        }}
                        title="Pop up image"
                        aria-label={`Pop up ${file.name}`}
                      >
                        <Maximize2 size={12} aria-hidden="true" />
                        <span>Pop up</span>
                      </button>
                    </div>
                  ) : (
                    <div className="source-upload-thumb-doc">
                      <FileText size={24} aria-hidden="true" />
                    </div>
                  )}
                  <span className="source-upload-thumb-name" title={file.name}>{file.name}</span>
                  <button
                    type="button"
                    className="source-upload-thumb-remove"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleRemoveSelectedFile(index);
                    }}
                    disabled={isBusy}
                    aria-label={`Remove ${file.name} from selected files`}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="source-upload-action"
            onClick={handleExtract}
            disabled={isBusy}
          >
            {isExtracting ? <LoaderCircle size={16} className="source-upload-spinner" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
            {isExtracting ? 'Reading files...' : 'Extract text'}
          </button>
        </div>
      )}

      {statusMessage && <p className="source-upload-status" role="status" aria-live="polite">{statusMessage}</p>}
      {error && (
        <NetlifyErrorBar
          inline
          error={error}
          primaryAction={errorAction || { label: 'Choose files', onClick: () => fileInputRef.current?.click() }}
          onDismiss={() => setError('')}
        />
      )}
      {preview && (
        <div className="source-upload-preview">
          <div className="source-upload-preview-heading">
            <div>
              <strong>Review extracted content</strong>
            </div>
            <button type="button" className="source-upload-clear" onClick={handleClear} disabled={isBusy}>
              <Trash2 size={15} aria-hidden="true" />
              <span>Remove</span>
            </button>
          </div>

          {sourceItems.length > 0 ? (
            <>
              {activeSource && (
                <article className="source-upload-slide" aria-label={`Preview of ${activeSource.filename}`}>
                  <div className="source-upload-slide-heading">
                    <div className="source-upload-slide-title">
                      {activeSource.kind === 'image'
                        ? <FileImage size={18} aria-hidden="true" />
                        : <FileText size={18} aria-hidden="true" />}
                      <strong>{activeSource.filename}</strong>
                    </div>
                    <div className="source-upload-slide-actions">
                      <span className={`source-upload-source-status is-${activeSource.status}`}>
                        {activeSource.status === 'success' ? 'Read successfully' : 'Needs attention'}
                      </span>
                      <button
                        type="button"
                        className="source-upload-remove"
                        onClick={() => handleRemoveSource(activeSource)}
                        disabled={isBusy}
                        aria-label={`Delete ${activeSource.filename}`}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        <span>Delete file</span>
                      </button>
                    </div>
                  </div>

                  <div className={`source-upload-slide-content${(activeSource.kind === 'image' || IMAGE_EXTENSIONS.test(activeSource.filename || '')) ? ' has-image' : ''}`}>
                    {(activeSource.kind === 'image' || IMAGE_EXTENSIONS.test(activeSource.filename || '')) && (
                      <div
                        className="source-upload-image-frame"
                        onTouchStart={handleSwipeTouchStart}
                        onTouchEnd={(event) => handleSwipeTouchEnd(
                          event,
                          () => setActiveSourceIndex((index) => Math.max(0, index - 1)),
                          () => setActiveSourceIndex((index) => Math.min(sourceItems.length - 1, index + 1)),
                        )}
                      >
                        {sourceItems.length > 1 && (
                          <button
                            type="button"
                            className="source-upload-carousel-btn is-prev"
                            onClick={() => setActiveSourceIndex((index) => Math.max(0, index - 1))}
                            disabled={activeSourceIndex === 0 || isBusy}
                            aria-label="Previous source"
                          >
                            <ChevronLeft size={20} aria-hidden="true" />
                          </button>
                        )}
                        {activeSourceFile
                          ? <SourceImagePreview file={activeSourceFile} filename={activeSource.filename} enableMagnifier />
                          : <div className="source-upload-image-missing">
                            The image file is not saved with this draft. Your extracted text is saved; re-upload the image to view or retry it.
                          </div>}
                        {sourceItems.length > 1 && (
                          <button
                            type="button"
                            className="source-upload-carousel-btn is-next"
                            onClick={() => setActiveSourceIndex((index) => Math.min(sourceItems.length - 1, index + 1))}
                            disabled={activeSourceIndex >= sourceItems.length - 1 || isBusy}
                            aria-label="Next source"
                          >
                            <ChevronRight size={20} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                    <div className="source-upload-extracted-content">
                      {activeSource.status === 'success' ? (
                        <>
                          <label htmlFor={`${inputPrefix}-text-${activeSource.index}`}>Extracted text</label>
                          <textarea
                            id={`${inputPrefix}-text-${activeSource.index}`}
                            value={activeSource.content}
                            maxLength={getAvailableTextLength(sourceItems, activeSourceIndex)}
                            rows={10}
                            onChange={(event) => handleSourceTextChange(activeSourceIndex, event.target.value)}
                            disabled={isBusy}
                          />
                          <span className="source-upload-item-count">
                            {activeSource.content.length.toLocaleString()} characters from this source
                          </span>
                        </>
                      ) : (
                        <div className="source-upload-failed-content">
                          <div>
                            <strong>We kept processing the other files.</strong>
                            <NetlifyErrorBar
                              inline
                              error={activeSource.error || 'This image could not be read. Retry it or choose a replacement image.'}
                              primaryAction={{
                                label: 'Retry image',
                                onClick: () => void retrySource(activeSourceIndex),
                                disabled: isBusy || !activeSource.file,
                              }}
                            />
                            <div className="source-upload-retry-actions">
                              <button
                                type="button"
                                className="source-upload-replace"
                                onClick={() => {
                                  setReplacementTargetIndex(activeSourceIndex);
                                  replacementInputRef.current?.click();
                                }}
                                disabled={isBusy}
                              >
                                <Upload size={16} aria-hidden="true" />
                                Replace image
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              )}

              <div className="source-upload-slide-nav">
                <button
                  type="button"
                  className="source-upload-slide-arrow"
                  onClick={() => setActiveSourceIndex((index) => Math.max(0, index - 1))}
                  disabled={activeSourceIndex === 0 || isBusy}
                  aria-label="Previous source"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span aria-live="polite">Source {activeSourceIndex + 1} of {sourceItems.length}</span>
                <button
                  type="button"
                  className="source-upload-slide-arrow"
                  onClick={() => setActiveSourceIndex((index) => Math.min(sourceItems.length - 1, index + 1))}
                  disabled={activeSourceIndex >= sourceItems.length - 1 || isBusy}
                  aria-label="Next source"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="source-upload-slide-tabs" aria-label="Choose a source to preview">
                {sourceItems.map((source, index) => (
                  <button
                    key={`${source.index}-${source.filename}`}
                    type="button"
                    className={`source-upload-slide-tab${index === activeSourceIndex ? ' is-active' : ''}${source.status === 'failed' ? ' is-failed' : ''}`}
                    onClick={() => setActiveSourceIndex(index)}
                    aria-label={`Source ${index + 1}: ${source.filename}, ${source.status}`}
                    aria-current={index === activeSourceIndex ? 'step' : undefined}
                    disabled={isBusy}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="source-upload-preview-legacy">
              <label htmlFor={`${inputPrefix}-preview`}>Extracted text</label>
              <textarea
                id={`${inputPrefix}-preview`}
                value={preview.content}
                maxLength={MAX_EXTRACTED_CHARACTERS}
                rows={7}
                onChange={(event) => onPreviewChange({
                  ...preview,
                  content: event.target.value,
                })}
              />
            </div>
          )}

          <div className="source-upload-preview-footer">
            <span>{preview.content.length.toLocaleString()} / {MAX_EXTRACTED_CHARACTERS.toLocaleString()} characters</span>
          </div>
        </div>
      )}

      <input
        ref={replacementInputRef}
        className="source-upload-input"
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        onChange={handleReplacementSelection}
        aria-label="Choose a replacement image"
      />
      {lightboxImage && (() => {
        const activeList = lightboxImage.images?.length ? lightboxImage.images : [];
        const activeIdx = Math.min(Math.max(0, lightboxImage.index || 0), Math.max(0, activeList.length - 1));
        const activeFile = activeList[activeIdx] || lightboxImage.file;
        const activeName = activeFile?.name || lightboxImage.filename || 'Image preview';
        const hasMultiple = activeList.length > 1;
        return createPortal(
          <div
            className="source-upload-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${activeName}`}
            onClick={() => setLightboxImage(null)}
          >
            <div className="source-upload-lightbox-dialog" onClick={(event) => event.stopPropagation()}>
              <header className="source-upload-lightbox-header">
                <div className="source-upload-lightbox-title">
                  <strong>{activeName}</strong>
                  {activeList.length > 0 && (
                    <span className="source-upload-lightbox-count" aria-live="polite">
                      {activeIdx + 1} of {activeList.length}
                    </span>
                  )}
                </div>
                <button
                  ref={lightboxCloseRef}
                  type="button"
                  className="source-upload-lightbox-close"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close image preview"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </header>
              <div
                className="source-upload-lightbox-body"
                onTouchStart={handleSwipeTouchStart}
                onTouchEnd={(event) => {
                  if (!hasMultiple) return;
                  handleSwipeTouchEnd(
                    event,
                    () => setLightboxImage((current) => (current ? { ...current, index: Math.max(0, current.index - 1) } : null)),
                    () => setLightboxImage((current) => (current ? { ...current, index: Math.min(current.images.length - 1, current.index + 1) } : null)),
                  );
                }}
              >
                {hasMultiple && (
                  <button
                    type="button"
                    className="source-upload-lightbox-nav source-upload-lightbox-prev"
                    onClick={() => setLightboxImage((current) => (current ? { ...current, index: Math.max(0, current.index - 1) } : null))}
                    disabled={activeIdx === 0}
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={22} aria-hidden="true" />
                  </button>
                )}
                <SourceImagePreview file={activeFile} filename={activeName} enableMagnifier enableTouchZoom />
                {hasMultiple && (
                  <button
                    type="button"
                    className="source-upload-lightbox-nav source-upload-lightbox-next"
                    onClick={() => setLightboxImage((current) => (current ? { ...current, index: Math.min(current.images.length - 1, current.index + 1) } : null))}
                    disabled={activeIdx >= activeList.length - 1}
                    aria-label="Next image"
                  >
                    <ChevronRight size={22} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        );
      })()}
    </section>
  );
}
