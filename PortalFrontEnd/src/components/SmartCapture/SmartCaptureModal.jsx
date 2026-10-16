import React, { useState, useRef, useEffect } from 'react';
import { Camera, UploadCloud, X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { apiPost } from '../../api/auth/client';
import { ENDPOINTS } from '../../api/config';
import AILoadingProgress from '../Common/AILoadingProgress';
import './SmartCaptureModal.css'; // We should use inline styles or create this if missing

const ACCEPTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export default function SmartCaptureModal({ isOpen, onClose, onDataExtracted, contextType, criteria, expectedStudents, templateHint, formatGuide }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [extractedData, setExtractedData] = useState(null);
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  const clearPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  };

  const setPreviewUrl = (url) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreview(url);
  };

  // Revoke any lingering preview URL when the modal unmounts
  useEffect(() => () => clearPreview(), []);

  // Reset state when opened
  useEffect(() => {
    if (isOpen) {
      setFile(null);
      clearPreview();
      setLoading(false);
      setError(null);
      setExtractedData(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      if (selectedFile.size > MAX_IMAGE_SIZE) {
        setError('File size exceeds 5MB limit.');
        return;
      }
      if (!ACCEPTED_MIME_TYPES.includes(selectedFile.type)) {
        setError('Unsupported image format. Please upload JPEG, PNG, or WebP.');
        return;
      }
      setFile(selectedFile);
      setPreviewUrl(URL.createObjectURL(selectedFile));
      setError(null);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.size > MAX_IMAGE_SIZE) {
        setError('File size exceeds 5MB limit.');
        return;
      }
      if (!ACCEPTED_MIME_TYPES.includes(droppedFile.type)) {
        setError('Unsupported image format. Please upload JPEG, PNG, or WebP.');
        return;
      }
      setFile(droppedFile);
      setPreviewUrl(URL.createObjectURL(droppedFile));
      setError(null);
    }
  };

  const handleExtract = async () => {
    if (!file) {
      setError('Please select an image first.');
      return;
    }

    setLoading(true);
    setError(null);
    setExtractedData(null);

    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('contextType', contextType || 'unknown');
      formData.append('expectedStudents', JSON.stringify(expectedStudents || []));

      if (criteria) {
        formData.append('criteria', JSON.stringify(criteria));
      }

      // Optional: the explicit sheet layout the teacher was asked to follow.
      // Omit the field entirely when absent so existing callers are unaffected.
      if (templateHint) {
        formData.append('templateHint', templateHint);
      }

      // Use the centralized client: adds the auth header + X-School-ID, applies
      // a generous timeout (Gemini can take a while), handles token refresh,
      // and normalizes error messages.
      const data = await apiPost(ENDPOINTS.VISION_EXTRACT, formData, { timeoutMs: 120000 });

      // Ensure student_id is treated flexibly (strings to numbers if applicable)
      // to match strict equality in the parent components.
      if (!Array.isArray(data)) {
        throw new Error('The extraction service returned an invalid response.');
      }
      const normalizedData = data.map(item => ({
        ...item,
        student_id: isNaN(item.student_id) ? item.student_id : Number(item.student_id)
      }));

      setExtractedData(normalizedData);

    } catch (err) {
      console.error("Extraction error:", err);
      setError(err.message || 'Failed to extract data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  let title = 'Smart Capture';
  if (contextType === 'grades') title = 'Capture Grades';
  if (contextType === 'attendance') title = 'Capture Attendance';
  if (contextType === 'remarks') title = 'Capture Remarks';

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      <div className="modal-content" style={{
        backgroundColor: '#fff', borderRadius: '8px', width: '90%', maxWidth: '500px',
        padding: '24px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', position: 'relative',
        // Keep the panel on-screen when a caller supplies a tall formatGuide.
        maxHeight: '90vh', overflowY: 'auto'
      }}>
        <button 
          onClick={onClose} 
          disabled={loading}
          style={{
            position: 'absolute', top: '16px', right: '16px', 
            background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280'
          }}
        >
          <X size={20} />
        </button>

        <h2 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px', color: '#111827' }}>
          <Camera size={24} style={{ color: '#4f46e5' }} />
          {title}
        </h2>
        
        <p style={{ color: '#4b5563', fontSize: '14px', marginBottom: '24px' }}>
          Upload a photo or screenshot of your written sheet. Our AI will automatically extract the data and map it to your students.
        </p>

        {/* Caller-supplied reminder of the required sheet layout. Kept as a slot so
            this component stays domain-agnostic. Shown only before a file is chosen. */}
        {formatGuide && !preview && !extractedData && (
          <div style={{ marginBottom: '24px' }}>{formatGuide}</div>
        )}

        {!preview && !extractedData ? (
          <div 
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            style={{
              border: '2px dashed #d1d5db', borderRadius: '8px', padding: '40px 20px',
              textAlign: 'center', cursor: 'pointer', backgroundColor: '#f9fafb',
              transition: 'all 0.2s'
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadCloud size={40} style={{ color: '#9ca3af', margin: '0 auto 12px auto' }} />
            <p style={{ margin: '0 0 8px 0', color: '#374151', fontWeight: 500 }}>
              Click or drag and drop an image
            </p>
            <p style={{ margin: 0, color: '#6b7280', fontSize: '12px' }}>
              PNG, JPG, or WebP (max 5MB)
            </p>
          </div>
        ) : preview && !extractedData ? (
          <div>
            {loading ? (
              <AILoadingProgress 
                title="Smart Capture Neural Engine Running"
                subtitle="Analyzing handwriting, extracting scores, and mapping students..."
                maxExpectedSeconds={180}
              />
            ) : (
              <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f3f4f6', display: 'flex', justifyContent: 'center' }}>
                <img src={preview} alt="Preview" style={{ maxHeight: '300px', maxWidth: '100%', objectFit: 'contain' }} />
                <button 
                  onClick={() => { setFile(null); clearPreview(); setError(null); }}
                  style={{
                    position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)',
                    color: 'white', border: 'none', borderRadius: '50%', width: '28px', height: '28px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        ) : extractedData ? (
          <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px', textAlign: 'left' }}>
              <thead style={{ backgroundColor: '#f9fafb', position: 'sticky', top: 0 }}>
                <tr>
                  <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#374151', fontWeight: 600 }}>Student ID</th>
                  {contextType === 'grades' && (
                    <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#374151', fontWeight: 600 }}>Student Name</th>
                  )}
                  {contextType === 'grades' && criteria && criteria.labels ? (
                    Object.keys(criteria.labels).map((key) => (
                      <th key={key} style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#374151', fontWeight: 600 }}>
                        {criteria.labels[key]}
                      </th>
                    ))
                  ) : (
                    <th style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb', color: '#374151', fontWeight: 600 }}>Extracted Value</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {extractedData.map((item, idx) => {
                  let studentName = '-';
                  if (contextType === 'grades' && expectedStudents) {
                    const student = expectedStudents.find(s => String(s.student_id) === String(item.student_id));
                    if (student && student.name) studentName = student.name;
                  }
                  
                  return (
                    <tr key={idx} style={{ borderBottom: '1px solid #e5e7eb' }}>
                      <td style={{ padding: '8px 12px', color: '#111827' }}>{item.student_id}</td>
                      {contextType === 'grades' && (
                        <td style={{ padding: '8px 12px', color: '#6b7280' }}>{studentName}</td>
                      )}
                      {contextType === 'grades' && criteria && criteria.labels ? (
                        Object.keys(criteria.labels).map((key) => (
                          <td key={key} style={{ padding: '8px 12px', color: '#4f46e5', fontWeight: 500 }}>
                            {item[key] !== undefined && item[key] !== null ? item[key] : '-'}
                          </td>
                        ))
                      ) : (
                        <td style={{ padding: '8px 12px', color: '#4f46e5', fontWeight: 500 }}>
                          {item.score !== undefined ? item.score : item.status !== undefined ? item.status : item.remark !== undefined ? item.remark : JSON.stringify(item)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept="image/jpeg, image/png, image/webp" 
          style={{ display: 'none' }} 
        />

        {error && (
          <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '6px', display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '14px' }}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{error}</span>
          </div>
        )}

        <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button 
            onClick={onClose}
            disabled={loading}
            style={{
              padding: '10px 16px', background: 'white', border: '1px solid #d1d5db',
              borderRadius: '6px', color: '#374151', cursor: 'pointer', fontWeight: 500
            }}
          >
            Cancel
          </button>
          {!extractedData ? (
            <button 
              onClick={handleExtract}
              disabled={!file || loading}
              style={{
                padding: '10px 16px', background: '#4f46e5', border: 'none',
                borderRadius: '6px', color: 'white', cursor: (!file || loading) ? 'not-allowed' : 'pointer',
                fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px',
                opacity: (!file || loading) ? 0.7 : 1
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
                  Extracting...
                </>
              ) : (
                'Extract Data'
              )}
            </button>
          ) : (
            <button 
              onClick={() => {
                onDataExtracted(extractedData);
                onClose();
              }}
              style={{
                padding: '10px 16px', background: '#059669', border: 'none',
                borderRadius: '6px', color: 'white', cursor: 'pointer',
                fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px'
              }}
            >
              <CheckCircle size={18} />
              Confirm & Apply
            </button>
          )}
        </div>
        
        {/* Simple inline style for spinner since we can't easily add keyframes inline */}
        <style dangerouslySetInnerHTML={{__html: `
          @keyframes spin { 100% { transform: rotate(360deg); } }
        `}} />
      </div>
    </div>
  );
}
