import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  LoaderCircle,
  RefreshCw,
  Trash2,
  Upload,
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

function SourceImagePreview({ file, filename }) {
  const imageRef = useRef(null);

  useEffect(() => {
    if (!file || !imageRef.current) return undefined;
    const objectUrl = URL.createObjectURL(file);
    imageRef.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return <img ref={imageRef} alt={`Uploaded source: ${filename}`} loading="lazy" />;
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
  const removingSourceRef = useRef(false);
  const isBusy = isExtracting || retryingIndex !== null || isRemovingSource;
  const activeSource = sourceItems[activeSourceIndex];
  const selectedImages = selectedFiles.filter((file) => IMAGE_EXTENSIONS.test(file.name));
  const selectedImage = selectedImages[selectedImageIndex];

  useEffect(() => {
    let cancelled = false;
    if (!draftId || !sourceItems.some((source) => (
      source.sourceId &&
      !source.file &&
      IMAGE_EXTENSIONS.test(source.filename || '')
    ))) {
      return undefined;
    }

    getLessonPlanDraftImages(draftId)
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
  }, [draftId, sourceItems]);

  const handleFileSelection = (event) => {
    const files = Array.from(event.target.files || []);
    setSelectedFiles(files);
    setSelectedImageIndex(0);
    setError('');
    setErrorAction(null);
    setStatusMessage('');

    const invalidFile = files.find((file) => !ACCEPTED_EXTENSIONS.test(file.name));
    if (invalidFile) {
      setError(`${invalidFile.name} is not a supported file. Choose PDF, DOCX, JPG, or PNG.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      setSelectedFiles([]);
      event.target.value = '';
      return;
    }
    const documentCount = files.filter((file) => !IMAGE_EXTENSIONS.test(file.name)).length;
    if (documentCount > MAX_DOCUMENTS) {
      setError(`Choose no more than ${MAX_DOCUMENTS} PDF or DOCX documents.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      setSelectedFiles([]);
      event.target.value = '';
      return;
    }
    const imageCount = files.filter((file) => IMAGE_EXTENSIONS.test(file.name)).length;
    if (imageCount > MAX_IMAGES) {
      setError(`Choose no more than ${MAX_IMAGES} JPG or PNG images.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      setSelectedFiles([]);
      event.target.value = '';
      return;
    }
    const oversizedFile = files.find((file) => file.size > MAX_FILE_BYTES);
    if (oversizedFile) {
      setError(`${oversizedFile.name} is larger than the 10 MB limit.`);
      setErrorAction({ label: 'Choose files', onClick: () => fileInputRef.current?.click() });
      setSelectedFiles([]);
      event.target.value = '';
    }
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
    try {
      await Promise.all(imageSources.map(async (source) => {
        await saveLessonPlanDraftImage(draftId, source.sourceId, source.file);
        savedImageFilesRef.current.set(source.sourceId, source.file);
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
      if (draftId && sourceToRemove.sourceId && IMAGE_EXTENSIONS.test(sourceToRemove.filename || '')) {
        await deleteLessonPlanDraftImages(draftId, [sourceToRemove.sourceId]);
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
    if (draftId && sourceIds.length) {
      deleteLessonPlanDraftImages(draftId, sourceIds).catch((storageError) => {
        setError(
          storageError?.message ||
          'Could not remove uploaded images from this browser.',
        );
        setErrorAction({
          label: 'Retry cleanup',
          onClick: () => {
            deleteLessonPlanDraftImages(draftId, sourceIds)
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
    <section className="source-upload-panel" aria-label="Upload source files">
      <div className="source-upload-controls">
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
        <label className="source-upload-picker" htmlFor={`${inputPrefix}-files`}>
          <Upload size={17} aria-hidden="true" />
          <span>Choose files</span>
        </label>
        <p id={`${inputPrefix}-help`} className="source-upload-help">
          {MAX_DOCUMENTS} PDF/DOCX · {MAX_IMAGES} JPG/PNG · 10 MB max each
        </p>
      </div>

      {selectedFiles.length > 0 && (
        <div className="source-upload-selection-preview">
          {selectedImage && (
            <>
              <div className="source-upload-image-frame">
                <SourceImagePreview file={selectedImage} filename={selectedImage.name} />
              </div>
              {selectedImages.length > 1 && (
                <div className="source-upload-slide-nav">
                  <button
                    type="button"
                    className="source-upload-slide-arrow"
                    onClick={() => setSelectedImageIndex((index) => Math.max(0, index - 1))}
                    disabled={selectedImageIndex === 0 || isBusy}
                    aria-label="Previous image"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <span aria-live="polite">{selectedImageIndex + 1} of {selectedImages.length}</span>
                  <button
                    type="button"
                    className="source-upload-slide-arrow"
                    onClick={() => setSelectedImageIndex((index) => Math.min(selectedImages.length - 1, index + 1))}
                    disabled={selectedImageIndex >= selectedImages.length - 1 || isBusy}
                    aria-label="Next image"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
          <div className="source-upload-selected-files">
            <strong>Selected files</strong>
            <ul>
              {selectedFiles.map((file, index) => (
                <li key={`${file.name}-${file.lastModified}-${file.size}-${index}`}>
                  <span>{file.name}</span>
                  <button
                    type="button"
                    className="source-upload-remove"
                    onClick={() => handleRemoveSelectedFile(index)}
                    disabled={isBusy}
                    aria-label={`Remove ${file.name} from selected files`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </li>
              ))}
            </ul>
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

                  <div className={`source-upload-slide-content${activeSource.kind === 'image' ? ' has-image' : ''}`}>
                    {activeSource.kind === 'image' && (
                      <div className="source-upload-image-frame">
                        {activeSource.file
                          ? <SourceImagePreview file={activeSource.file} filename={activeSource.filename} />
                          : <div className="source-upload-image-missing">
                            The image file is not saved with this draft. Your extracted text is saved; re-upload the image to view or retry it.
                          </div>}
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
    </section>
  );
}
