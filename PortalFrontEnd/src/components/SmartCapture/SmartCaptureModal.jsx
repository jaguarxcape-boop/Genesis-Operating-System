import React, { useState, useRef, useEffect } from 'react';
import { Camera, UploadCloud, X, Loader2, Wand2, AlertCircle, Video } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import './SmartCaptureModal.css';

export default function SmartCaptureModal({ isOpen, onClose, onDataExtracted, contextType, expectedStudents, criteria }) {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [extractedData, setExtractedData] = useState(null);
  
  // Camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  
  const fileInputRef = useRef(null);
  const authStore = useAuthStore();
  const token = authStore?.accessToken;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  // Stop camera when closing
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
    }
    // Cleanup on unmount to prevent camera memory leak
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      streamRef.current = stream;
      setIsCameraActive(true);
      setError(null);
    } catch (err) {
      setError('Unable to access camera. Please check permissions or use file upload.');
      console.error('Camera access error:', err);
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      // Downscale massive 4K/12MP mobile photos
      const MAX_WIDTH = 1920;
      const MAX_HEIGHT = 1080;
      let width = video.videoWidth;
      let height = video.videoHeight;
      
      if (width > height) {
        if (width > MAX_WIDTH) {
          height = Math.round(height * (MAX_WIDTH / width));
          width = MAX_WIDTH;
        }
      } else {
        if (height > MAX_HEIGHT) {
          width = Math.round(width * (MAX_HEIGHT / height));
          height = MAX_HEIGHT;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, width, height);
      
      const dataUrl = canvas.toDataURL('image/jpeg', 0.6); // 60% quality is sufficient for OCR
      setImage(dataUrl);
      stopCamera();
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleExtract = async () => {
    if (!image) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/vision/extract-data/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          image: image.split(',')[1],
          context_type: contextType,
          expected_students: expectedStudents,
          criteria: criteria
        })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to extract data');
      
      setExtractedData(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setImage(null);
      setError(null);
      setExtractedData(null);
      stopCamera();
      onClose();
    }
  };

  return (
    <div className="smart-capture-overlay" onClick={handleClose}>
      <div className="smart-capture-modal" onClick={e => e.stopPropagation()}>
        <div className="smart-capture-header">
          <div className="smart-capture-title">
            <Wand2 size={24} />
            <h3>AI Smart Capture</h3>
          </div>
          <button 
            className="smart-capture-close-btn"
            onClick={handleClose}
            disabled={loading}
          >
            <X size={24} />
          </button>
        </div>
        
        <div className="smart-capture-body">
          {extractedData ? (
            <div className="smart-capture-preview-table-container" style={{ maxHeight: '400px', overflowY: 'auto' }}>
              <p className="smart-capture-desc" style={{ marginBottom: '16px', fontWeight: 'bold' }}>
                Review extracted data:
              </p>
              <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                <thead style={{ borderBottom: '2px solid #334155', color: '#94a3b8' }}>
                  <tr>
                    <th style={{ padding: '8px' }}>Student Name</th>
                    <th style={{ padding: '8px' }}>Extracted Value</th>
                  </tr>
                </thead>
                <tbody>
                  {extractedData.length === 0 ? (
                    <tr><td colSpan="2" style={{ padding: '16px', textAlign: 'center', color: '#94a3b8' }}>No data was found in this image.</td></tr>
                  ) : (
                    extractedData.map((row, idx) => {
                      const student = expectedStudents.find(s => s.student_id === row.student_id);
                      
                      let val = '';
                      if (contextType === 'attendance') {
                        val = row.status;
                      } else if (contextType === 'remarks') {
                        val = row.remark;
                      } else if (contextType === 'grades') {
                        const parts = [];
                        const labels = criteria?.labels || {};
                        Object.keys(row).forEach(k => {
                          if (k !== 'student_id' && k !== 'score') {
                            const label = labels[k] || k.replace('_', ' ');
                            parts.push(`${label}: ${row[k]}`);
                          }
                        });
                        // Fallback in case backend still returned 'score'
                        if (parts.length === 0 && row.score !== undefined) {
                          parts.push(`Score: ${row.score}`);
                        }
                        val = parts.join(' | ');
                      }

                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #334155' }}>
                          <td style={{ padding: '10px 8px', fontWeight: '500', color: '#f8fafc' }}>{student ? student.name : `Unknown (ID: ${row.student_id})`}</td>
                          <td style={{ padding: '10px 8px', fontWeight: 'bold', color: '#60a5fa' }}>{val}</td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <p className="smart-capture-desc">
            Upload or snap a photo of your handwritten or printed sheet. The AI will automatically extract the {contextType} and map them to your students.
          </p>

          <div className="smart-capture-tips" style={{ backgroundColor: 'rgba(59, 130, 246, 0.1)', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
            <strong style={{ display: 'block', marginBottom: '6px', color: '#60a5fa', fontSize: '0.9rem' }}>Tips for Success:</strong>
            <ul style={{ margin: 0, paddingLeft: '20px', color: '#94a3b8', fontSize: '0.85rem', lineHeight: '1.4' }}>
              {contextType === 'attendance' && (
                <>
                  <li>Ensure both <strong>Student Names</strong> and <strong>Status Columns (Present/Absent/Late)</strong> are clearly visible.</li>
                  <li>Avoid cutting off the edges of the table.</li>
                </>
              )}
              {contextType === 'grades' && (
                <>
                  <li>Ensure the <strong>Student Names</strong> and the <strong>Numeric Scores</strong> are clearly visible.</li>
                  <li>Try to include the column headers (e.g., "Test 1", "Exams") in the shot.</li>
                </>
              )}
              {contextType === 'remarks' && (
                <>
                  <li>Ensure the <strong>Student Names</strong> and the <strong>Handwritten Remarks</strong> are clearly legible.</li>
                </>
              )}
            </ul>
          </div>

          {!image && !isCameraActive ? (
            <div className="smart-capture-options">
              <div 
                className="smart-capture-dropzone"
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadCloud size={40} className="text-gray-400" style={{ color: '#94a3b8' }} />
                <h4>Upload Image</h4>
                <p>Supports JPG, PNG</p>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileSelect}
                  accept="image/*"
                  hidden
                />
              </div>
              <div 
                className="smart-capture-dropzone"
                onClick={startCamera}
              >
                <Camera size={40} className="text-gray-400" style={{ color: '#94a3b8' }} />
                <h4>Live Camera</h4>
                <p>Take photo directly</p>
              </div>
            </div>
          ) : isCameraActive ? (
            <div className="smart-capture-preview">
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                muted
                style={{ width: '100%', maxHeight: '50vh', objectFit: 'cover' }}
              />
              <canvas ref={canvasRef} style={{ display: 'none' }} />
              <div className="smart-capture-camera-controls">
                <button 
                  className="smart-btn-cancel" 
                  onClick={stopCamera}
                  style={{ backgroundColor: 'rgba(0,0,0,0.5)', color: 'white' }}
                >
                  Cancel
                </button>
                <button 
                  className="smart-btn-extract"
                  onClick={capturePhoto}
                >
                  <Camera size={16} /> Snap Photo
                </button>
              </div>
            </div>
          ) : (
            <div className="smart-capture-preview">
              <img src={image} alt="Preview" />
              <button 
                className="smart-capture-clear-btn"
                onClick={() => setImage(null)}
                disabled={loading}
                title="Remove image"
              >
                <X size={16} />
              </button>
              
              {loading && (
                <div className="smart-capture-loading-overlay">
                  <Loader2 size={32} className="spinner" />
                  <p className="smart-capture-loading-text">Extracting data...</p>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="smart-capture-error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          </>
          )}
        </div>

        <div className="smart-capture-footer">
          {extractedData ? (
            <>
              <button 
                className="smart-btn-cancel" 
                onClick={() => setExtractedData(null)}
              >
                Discard
              </button>
              <button 
                className="smart-btn-extract"
                onClick={() => {
                  onDataExtracted(extractedData);
                  setImage(null);
                  setExtractedData(null);
                  onClose();
                }}
              >
                Accept & Apply
              </button>
            </>
          ) : (
            <>
              <button 
                className="smart-btn-cancel" 
                onClick={handleClose}
                disabled={loading}
              >
                Cancel
              </button>
              <button 
                className="smart-btn-extract"
                onClick={handleExtract}
                disabled={!image || loading}
              >
                {loading ? <Loader2 size={16} className="spinner" /> : <Wand2 size={16} />}
                {loading ? 'Processing...' : 'Extract Data'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
