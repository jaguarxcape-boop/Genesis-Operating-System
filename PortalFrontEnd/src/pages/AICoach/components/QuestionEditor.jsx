import React, { useEffect, useRef, useState } from 'react';
import { X, Save, Trash2, AlertCircle, CheckCircle } from 'lucide-react';
import styles from '../styles/components.module.css';
import { useUpdateQuestion } from '../hooks/useAPI';
import { scrollContainerToTop } from '../utils/scroll';

/**
 * QuestionEditor - Modal for editing question text, options, and answers
 * Includes live validation feedback and quality score display
 */
export default function QuestionEditor({ question, isOpen, onClose, onSave }) {
  const [stem, setStem] = useState(question?.stem || '');
  const [optionA, setOptionA] = useState(question?.option_a || '');
  const [optionB, setOptionB] = useState(question?.option_b || '');
  const [optionC, setOptionC] = useState(question?.option_c || '');
  const [optionD, setOptionD] = useState(question?.option_d || '');
  const [correctAnswer, setCorrectAnswer] = useState(question?.correct_answer || 'A');
  const [explanation, setExplanation] = useState(question?.explanation || '');
  const [errors, setErrors] = useState({});
  const [qualityScore, setQualityScore] = useState(question?.quality_score || 0);
  const [isSaving, setIsSaving] = useState(false);
  const editorContentRef = useRef(null);

  useEffect(() => {
    if (isOpen) scrollContainerToTop(editorContentRef.current);
  }, [isOpen, question?.id]);

  const { updateQuestion } = useUpdateQuestion();

  const validateQuestion = () => {
    const newErrors = {};

    if (!stem || stem.trim().length < 10) {
      newErrors.stem = 'Question must be at least 10 characters';
    }

    const options = [optionA, optionB, optionC, optionD];
    options.forEach((opt, idx) => {
      if (!opt || opt.trim().length < 2) {
        newErrors[`option_${String.fromCharCode(65 + idx)}`] = 'Option cannot be empty';
      }
    });

    // Check for unique options
    if (new Set(options.map(o => o.toLowerCase())).size !== options.length) {
      newErrors.options = 'All options must be unique';
    }

    if (!correctAnswer) {
      newErrors.correctAnswer = 'Please select a correct answer';
    }

    if (!explanation || explanation.trim().length < 10) {
      newErrors.explanation = 'Explanation must be at least 10 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const calculateQualityScore = () => {
    let score = 100;

    // Stem quality
    if (stem.length < 15) score -= 10;
    if (stem.split(' ').length < 3) score -= 15;

    // Option quality
    const options = [optionA, optionB, optionC, optionD];
    const avgLength = options.reduce((sum, opt) => sum + opt.length, 0) / 4;
    const maxLength = Math.max(...options.map(o => o.length));
    const minLength = Math.min(...options.map(o => o.length));

    // Penalize if options are too different in length
    if (maxLength > minLength * 2.5) score -= 15;

    // Option variety check - options shouldn't be too similar
    const uniqueStarts = new Set(options.map(o => o.substring(0, 3).toLowerCase())).size;
    if (uniqueStarts < 3) score -= 10;

    // Explanation quality
    if (explanation.length < 20) score -= 10;
    if (explanation.split(' ').length < 4) score -= 5;

    return Math.max(0, Math.min(100, score));
  };

  const handleSave = async () => {
    if (!validateQuestion()) return;

    setIsSaving(true);
    try {
      const updatedQuestion = {
        id: question.id,
        stem,
        option_a: optionA,
        option_b: optionB,
        option_c: optionC,
        option_d: optionD,
        correct_answer: correctAnswer,
        explanation,
        quality_score: calculateQualityScore(),
      };

      await updateQuestion(updatedQuestion);
      onSave?.(updatedQuestion);
      onClose();
    } catch (error) {
      setErrors({ submit: error.message });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  const quality = calculateQualityScore();
  const qualityColor = quality >= 80 ? '#10b981' : quality >= 60 ? '#f59e0b' : '#ef4444';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: 'var(--learn-bg)',
          borderRadius: '12px',
          width: '90%',
          maxWidth: '800px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 60px -6px rgba(0, 0, 0, 0.2)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '24px',
            borderBottom: '1px solid var(--learn-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 'var(--text-xl)', fontWeight: '700' }}>
            Edit Question
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            aria-label="Close editor"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div
          ref={editorContentRef}
          className={styles.scrollRegion}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '24px',
          }}
        >
          {/* Editor Panel */}
          <div>
            {/* Stem */}
            <div className={styles.formGroup}>
              <label className={styles.label}>Question Stem</label>
              <textarea
                value={stem}
                onChange={(e) => setStem(e.target.value)}
                className={styles.input}
                style={{
                  minHeight: '100px',
                  fontFamily: 'inherit',
                  borderColor: errors.stem ? '#ef4444' : 'var(--learn-border)',
                }}
                placeholder="Enter the question text..."
                aria-label="Question stem"
              />
              {errors.stem && (
                <p style={{ margin: '8px 0 0 0', color: '#ef4444', fontSize: 'var(--text-xs)' }}>
                  {errors.stem}
                </p>
              )}
            </div>

            {/* Options */}
            {['A', 'B', 'C', 'D'].map((letter, idx) => {
              const varName = `option${letter}`;
              const value =
                letter === 'A' ? optionA :
                letter === 'B' ? optionB :
                letter === 'C' ? optionC :
                optionD;

              return (
                <div key={letter} className={styles.formGroup}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <label className={styles.label}>
                        Option {letter}
                      </label>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input
                          type="radio"
                          name="correctAnswer"
                          value={letter}
                          checked={correctAnswer === letter}
                          onChange={(e) => setCorrectAnswer(e.target.value)}
                          style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                          aria-label={`Correct answer is option ${letter}`}
                        />
                        <textarea
                          value={value}
                          onChange={(e) => {
                            if (letter === 'A') setOptionA(e.target.value);
                            else if (letter === 'B') setOptionB(e.target.value);
                            else if (letter === 'C') setOptionC(e.target.value);
                            else setOptionD(e.target.value);
                          }}
                          className={styles.input}
                          style={{
                            flex: 1,
                            minHeight: '60px',
                            fontFamily: 'inherit',
                            borderColor: errors[`option_${letter}`] ? '#ef4444' : 'var(--learn-border)',
                          }}
                          placeholder={`Enter option ${letter}...`}
                          aria-label={`Option ${letter}`}
                        />
                      </div>
                      {errors[`option_${letter}`] && (
                        <p style={{ margin: '8px 0 0 0', color: '#ef4444', fontSize: 'var(--text-xs)' }}>
                          {errors[`option_${letter}`]}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Explanation */}
            <div className={styles.formGroup}>
              <label className={styles.label}>Explanation</label>
              <textarea
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className={styles.input}
                style={{
                  minHeight: '80px',
                  fontFamily: 'inherit',
                  borderColor: errors.explanation ? '#ef4444' : 'var(--learn-border)',
                }}
                placeholder="Why is this the correct answer?..."
                aria-label="Answer explanation"
              />
              {errors.explanation && (
                <p style={{ margin: '8px 0 0 0', color: '#ef4444', fontSize: 'var(--text-xs)' }}>
                  {errors.explanation}
                </p>
              )}
            </div>
          </div>

          {/* Preview Panel */}
          <div>
            {/* Quality Score */}
            <div
              style={{
                padding: '16px',
                background: 'var(--learn-surface-raised)',
                borderRadius: '8px',
                marginBottom: '16px',
                border: '1px solid var(--learn-border)',
              }}
            >
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', fontWeight: '600', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Quality Score
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  marginBottom: '12px',
                }}
              >
                <div
                  style={{
                    width: '80px',
                    height: '80px',
                    borderRadius: '50%',
                    background: 'var(--learn-surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--text-2xl)',
                    fontWeight: '700',
                    color: qualityColor,
                  }}
                >
                  {quality}%
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 'var(--text-sm)',
                      fontWeight: '600',
                      marginBottom: '4px',
                      color: qualityColor,
                    }}
                  >
                    {quality >= 80 ? 'Excellent' : quality >= 60 ? 'Good' : 'Needs Improvement'}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--learn-muted)' }}>
                    Based on clarity, cognitive demand, and option quality
                  </p>
                </div>
              </div>
            </div>

            {/* Preview */}
            <div
              style={{
                padding: '16px',
                background: 'var(--learn-surface-raised)',
                borderRadius: '8px',
                border: '1px solid var(--learn-border)',
              }}
            >
              <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-sm)', fontWeight: '600' }}>
                Preview
              </h4>
              <div style={{ fontSize: 'var(--text-sm)', marginBottom: '16px' }}>
                <p style={{ margin: 0, fontWeight: '600', marginBottom: '12px' }}>
                  {stem || 'Your question appears here...'}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {['A', 'B', 'C', 'D'].map((letter) => {
                    const value =
                      letter === 'A' ? optionA :
                      letter === 'B' ? optionB :
                      letter === 'C' ? optionC :
                      optionD;
                    return (
                      <div key={letter} style={{ display: 'flex', gap: '8px' }}>
                        <div
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '4px',
                            background: correctAnswer === letter ? 'var(--learn-accent)' : 'var(--learn-surface)',
                            color: correctAnswer === letter ? 'white' : 'var(--learn-text)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 'var(--text-xs)',
                            fontWeight: '700',
                          }}
                        >
                          {letter}
                        </div>
                        <div
                          style={{
                            flex: 1,
                            color: value ? 'var(--learn-text)' : 'var(--learn-muted)',
                          }}
                        >
                          {value || `Option ${letter}...`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--learn-border)',
            display: 'flex',
            gap: '12px',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={onClose}
            className={`${styles.button} ${styles.button_secondary}`}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className={`${styles.button} ${styles.button_primary}`}
            disabled={isSaving}
          >
            {isSaving ? (
              <>
                <div className={styles.loader} style={{ width: '16px', height: '16px' }} />
                Saving...
              </>
            ) : (
              <>
                <Save size={18} />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
