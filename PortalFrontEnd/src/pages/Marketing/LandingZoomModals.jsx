import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

const MotionDiv = motion.div;

export default function LandingZoomModals({
  activeVideo,
  onCloseVideo,
  activeImage,
  onCloseImage,
  isZoomed,
  onToggleImageZoom,
}) {
  return (
    <>
{/* VIDEO ZOOM MODAL */}
<AnimatePresence>
  {activeVideo && (
    <MotionDiv
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-overlay product-video-modal-overlay"
      onClick={onCloseVideo}
    >
      <MotionDiv
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        className="product-video-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close product-video-modal-close"
          onClick={onCloseVideo}
          aria-label="Close video preview"
        >
          <X size={24} />
        </button>
        <div className="product-video-modal-frame">
          <video autoPlay muted loop playsInline controls>
            <source src={activeVideo.webm} type="video/webm" />
            <source src={activeVideo.mp4} type="video/mp4" />
          </video>
        </div>
        <div className="product-video-modal-copy">
          <span>{activeVideo.label}</span>
          <h3>{activeVideo.title}</h3>
        </div>
      </MotionDiv>
    </MotionDiv>
  )}
</AnimatePresence>
{/* IMAGE ZOOM MODAL */}
<AnimatePresence>
  {activeImage && (
    <MotionDiv
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="modal-overlay image-zoom-modal-overlay"
      onClick={onCloseImage}
    >
      <MotionDiv
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className={`image-zoom-modal-stage ${isZoomed ? 'image-zoom-modal-stage--zoomed' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close image-zoom-modal-close"
          onClick={onCloseImage}
        >
          <X size={28} />
        </button>
        <img
          src={activeImage}
          alt="Expanded interface view"
          className={`image-zoom-modal-image ${isZoomed ? 'image-zoom-modal-image--zoomed' : ''}`}
          onClick={onToggleImageZoom}
        />
      </MotionDiv>
    </MotionDiv>
  )}
</AnimatePresence>
    </>
  );
}
