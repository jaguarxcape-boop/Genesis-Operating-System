import React from 'react';
import { Loader2 } from 'lucide-react';
import './AILoadingProgress.css';

export default function AILoadingProgress({ 
  title = "Preparing suggestions...", 
  subtitle = "The system is reviewing the available records. Please wait a moment."
}) {
  return (
    <div className="ai-loading-container">
      <div className="ai-loading-header">
        <div className="ai-pulse-icon-wrapper" aria-hidden="true">
          <Loader2 className="ai-sparkle-icon spinner-step" size={22} />
        </div>
        <div>
          <h3 className="ai-loading-title">{title}</h3>
          <p className="ai-loading-subtitle">{subtitle}</p>
        </div>
      </div>

      <div className="ai-progress-track">
        <div className="ai-progress-fill" />
      </div>
      <div className="ai-loading-note">
        <p>Generated remarks will appear as editable drafts for your review.</p>
      </div>
    </div>
  );
}
