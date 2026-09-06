import React, { useState, useEffect } from 'react';
import { Sparkles, CheckCircle2, Bot } from 'lucide-react';
import './AIRotatingPulseLoader.css';

export default function AIRotatingPulseLoader({
  title = "Genesis AI Neural Analysis",
  subtitle = "Live reasoning and pedagogical synthesis",
  modelName = "Gemini 3.7 Flash",
  steps = [
    "Reading assessment baseline & stanine distributions...",
    "Evaluating core gatekeeper trajectory & velocity...",
    "Synthesizing qualitative guidance via Gemini 3.7 Flash..."
  ],
  stepDurationMs = 1800
}) {
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    if (!steps || steps.length === 0) return;
    const interval = setInterval(() => {
      setCurrentStep((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, stepDurationMs);

    return () => clearInterval(interval);
  }, [steps, stepDurationMs]);

  return (
    <div className="ai-pulse-card" role="status" aria-live="polite">
      <div className="ai-pulse-header">
        <div className="ai-pulse-title-wrap">
          <div className="ai-pulse-avatar">
            <Sparkles size={18} className="ai-pulse-sparkle" />
          </div>
          <div>
            <h4 className="ai-pulse-title">{title}</h4>
            <span className="ai-pulse-subtitle">{subtitle}</span>
          </div>
        </div>
        <div className="ai-model-pill" title="Underlying AI model">
          <Bot size={13} />
          <span>Model: {modelName}</span>
        </div>
      </div>

      <div className="ai-steps-container">
        {steps.map((stepText, idx) => {
          const isDone = idx < currentStep;
          const isActive = idx === currentStep;
          const isPending = idx > currentStep;

          return (
            <div 
              key={idx} 
              className={`ai-step-row ${isActive ? 'active' : ''} ${isDone ? 'completed' : ''} ${isPending ? 'pending' : ''}`}
            >
              <div className="ai-step-indicator">
                {isDone ? (
                  <CheckCircle2 size={16} className="ai-step-check" />
                ) : isActive ? (
                  <div className="ai-step-pulsing-node">
                    <span className="ai-pulse-ring" />
                    <span className="ai-pulse-core" />
                  </div>
                ) : (
                  <div className="ai-step-num">{idx + 1}</div>
                )}
                {idx < steps.length - 1 && (
                  <div className={`ai-step-line ${isDone ? 'completed' : ''}`} />
                )}
              </div>
              <div className="ai-step-text">
                <span className="ai-step-label">{stepText}</span>
                {isActive && <span className="ai-step-status-tag processing">Analyzing</span>}
                {isDone && <span className="ai-step-status-tag done">Verified</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="ai-pulse-progress-track">
        <div 
          className="ai-pulse-progress-bar"
          style={{ width: `${Math.min(100, Math.round(((currentStep + 1) / steps.length) * 100))}%` }}
        />
      </div>
    </div>
  );
}

