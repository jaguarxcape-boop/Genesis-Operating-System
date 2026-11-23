import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, Check, AlertCircle } from 'lucide-react';
import styles from '../styles/components.module.css';
import tokens from '../styles/tokens.module.css';
import { useCreateConfig } from '../hooks/useAPI';
import Step1IndicatorSelect from './ConfigWizard/Step1IndicatorSelect';
import Step2Parameters from './ConfigWizard/Step2Parameters';
import Step3Review from './ConfigWizard/Step3Review';
import SuccessPage from './ConfigWizard/SuccessPage';
import './ConfigWizard/ConfigWizard.module.css';
import { scrollToElement } from '../utils/scroll';

const STEPS = [
  { number: 1, title: 'Select Indicator', description: 'Choose curriculum indicator' },
  { number: 2, title: 'Set Parameters', description: 'Configure generation options' },
  { number: 3, title: 'Review', description: 'Verify your settings' },
  { number: 4, title: 'Complete', description: 'Ready to generate' },
];

/**
 * ConfigWizard - Multi-step form for creating question generation configurations
 * Follows Genesis OS design system: step-by-step flow with visual progress
 */
export default function ConfigWizard({ onComplete }) {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    indicator: null,
    quantity: 5,
    bloom_level: 4,
    difficulty_level: 'core',
    question_type: 'MC',
  });
  
  const { createConfig, loading, error } = useCreateConfig();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [createdConfigId, setCreatedConfigId] = useState(null);
  const stepContentRef = useRef(null);
  const previousStepRef = useRef(currentStep);

  useEffect(() => {
    if (previousStepRef.current !== currentStep && currentStep < STEPS.length) {
      scrollToElement(stepContentRef.current);
    }
    previousStepRef.current = currentStep;
  }, [currentStep]);

  const handleNext = () => {
    if (currentStep < STEPS.length) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const updateFormData = (updates) => {
    setFormData(prev => ({ ...prev, ...updates }));
  };

  const handleSubmit = async () => {
    if (!formData.indicator) {
      setSubmitError('Please select an indicator');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await createConfig({
        name: formData.name || `Config - ${new Date().toLocaleDateString()}`,
        indicator: formData.indicator.id,
        quantity: formData.quantity,
        bloom_level: formData.bloom_level,
        difficulty_level: formData.difficulty_level,
        question_type: formData.question_type,
      });

      setCreatedConfigId(response.id);
      setCurrentStep(STEPS.length); // Go to success page
      
      if (onComplete) {
        onComplete(response);
      }
    } catch (err) {
      setSubmitError(err.message || 'Failed to create configuration');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`${styles.container} ${tokens.tokens}`}>
      <div className={styles.section}>
        {/* Header with Title */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-2xl)' }}>
            Create Question Generation Config
          </h1>
          <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
            Set up parameters for generating WAEC-standard questions
          </p>
        </div>

        {/* Stepper - Connected Vertical Rail */}
        <div style={{ marginBottom: '48px', display: 'flex', gap: '0' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            {/* Vertical rail connecting steps */}
            <div
              style={{
                position: 'absolute',
                left: '20px',
                top: '44px',
                width: '2px',
                height: `calc(100% - 44px)`,
                background: 'var(--learn-border)',
                zIndex: 0,
              }}
            />

            {/* Steps */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '32px', position: 'relative', zIndex: 1 }}>
              {STEPS.map((step, idx) => (
                <div key={step.number} style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                  {/* Node */}
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      minWidth: '40px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '700',
                      fontSize: 'var(--text-base)',
                      background:
                        currentStep > step.number
                          ? 'var(--status-success)'
                          : currentStep === step.number
                          ? 'linear-gradient(135deg, var(--learn-accent), #0284c7)'
                          : 'rgba(148, 163, 184, 0.3)',
                      color:
                        currentStep >= step.number ? 'white' : 'var(--learn-muted)',
                      boxShadow:
                        currentStep === step.number
                          ? '0 0 16px rgba(56, 189, 248, 0.45)'
                          : 'none',
                      transition: 'all var(--duration-base) var(--ease-out)',
                    }}
                  >
                    {currentStep > step.number ? (
                      <Check size={20} strokeWidth={3} />
                    ) : (
                      step.number
                    )}
                  </div>

                  {/* Step Content */}
                  <div style={{ paddingTop: '4px', flex: 1 }}>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
                      {step.title}
                    </h3>
                    <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Step Content */}
        <div ref={stepContentRef} style={{ marginBottom: '32px', minHeight: '300px', scrollMarginTop: '16px' }}>
          {currentStep === 1 && (
            <Step1IndicatorSelect
              value={formData.indicator}
              onChange={(indicator) => updateFormData({ indicator })}
            />
          )}

          {currentStep === 2 && (
            <Step2Parameters
              quantity={formData.quantity}
              bloom_level={formData.bloom_level}
              difficulty_level={formData.difficulty_level}
              onQuantityChange={(quantity) => updateFormData({ quantity })}
              onBloomChange={(bloom_level) => updateFormData({ bloom_level })}
              onDifficultyChange={(difficulty_level) => updateFormData({ difficulty_level })}
            />
          )}

          {currentStep === 3 && (
            <Step3Review
              indicator={formData.indicator}
              quantity={formData.quantity}
              bloom_level={formData.bloom_level}
              difficulty_level={formData.difficulty_level}
              onEdit={(stepNumber) => setCurrentStep(stepNumber + 1)}
            />
          )}

          {currentStep === STEPS.length && (
            <SuccessPage
              batchId={createdConfigId}
              quantity={formData.quantity}
              indicator={formData.indicator}
              onViewLibrary={() => onComplete && onComplete()}
            />
          )}
        </div>

        {/* Error Alert */}
        {(error || submitError) && (
          <div className={`${styles.alert} ${styles.alert_error}`} style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} style={{ flexShrink: 0 }} />
            <div>
              <strong>Error:</strong> {error?.message || submitError}
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        {currentStep < STEPS.length && (
          <div className={styles.cardFooter}>
            <button
              className={`${styles.button} ${styles.button_secondary}`}
              onClick={handlePrevious}
              disabled={currentStep === 1}
              aria-label="Go to previous step"
            >
              <ChevronLeft size={20} />
              Previous
            </button>

            <div style={{ flex: 1 }} />

            {currentStep === 3 ? (
              <button
                className={`${styles.button} ${styles.button_primary}`}
                onClick={handleSubmit}
                disabled={isSubmitting || !formData.indicator}
                aria-label="Create configuration"
              >
                {isSubmitting ? (
                  <>
                    <div className={styles.loader} style={{ width: '16px', height: '16px' }} />
                    Creating...
                  </>
                ) : (
                  <>
                    Create Config
                    <ChevronRight size={20} />
                  </>
                )}
              </button>
            ) : (
              <button
                className={`${styles.button} ${styles.button_primary}`}
                onClick={handleNext}
                aria-label="Go to next step"
              >
                Next
                <ChevronRight size={20} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
