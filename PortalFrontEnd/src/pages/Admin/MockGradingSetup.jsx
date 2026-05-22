import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Plus, 
  Trash2, 
  Edit2, 
  Save, 
  X, 
  RefreshCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  FolderOpen
} from 'lucide-react';
import examApi from '../../api/admin/exams';
import PremiumButton from '../../components/Common/PremiumButton';

const BECE_PRESETS = [
  { grade_label: '1', min_score: 80, max_score: 100, remark: 'Excellent' },
  { grade_label: '2', min_score: 70, max_score: 79.99, remark: 'Very Good' },
  { grade_label: '3', min_score: 60, max_score: 69.99, remark: 'Good' },
  { grade_label: '4', min_score: 55, max_score: 59.99, remark: 'High Average' },
  { grade_label: '5', min_score: 50, max_score: 54.99, remark: 'Average' },
  { grade_label: '6', min_score: 45, max_score: 49.99, remark: 'Low Average' },
  { grade_label: '7', min_score: 40, max_score: 44.99, remark: 'Pass' },
  { grade_label: '8', min_score: 35, max_score: 39.99, remark: 'Weak Pass' },
  { grade_label: '9', min_score: 0, max_score: 34.99, remark: 'Fail' },
];

export default function MockGradingSetup() {
  const [systems, setSystems] = useState([]);
  const [selectedSystem, setSelectedSystem] = useState(null);
  const [scales, setScales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [systemFormData, setSystemFormData] = useState({ id: null, name: '', description: '' });
  const [scaleFormData, setScaleFormData] = useState({ id: null, grade_label: '', min_score: '', max_score: '', remark: '' });

  useEffect(() => {
    loadSystems();
  }, []);

  useEffect(() => {
    if (selectedSystem) loadScales(selectedSystem.id);
  }, [selectedSystem]);

  const loadSystems = async () => {
    try {
      setLoading(true);
      const res = await examApi.getGradingSystems();
      setSystems(Array.isArray(res) ? res : (res.results || []));
    } catch (err) {
      setError('Failed to load grading systems.');
    } finally {
      setLoading(false);
    }
  };

  const loadScales = async (systemId) => {
    try {
      const res = await examApi.getGradingScales(systemId);
      setScales(Array.isArray(res) ? res : (res.results || []));
    } catch (err) {
      setError('Failed to load boundaries.');
    }
  };

  const handleSaveSystem = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (systemFormData.id) {
        await examApi.updateGradingSystem(systemFormData.id, systemFormData);
        setSuccess('System updated!');
      } else {
        await examApi.createGradingSystem(systemFormData);
        setSuccess('System created!');
      }
      setSystemFormData({ id: null, name: '', description: '' });
      loadSystems();
    } catch (err) {
      setError('Failed to save system.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveScale = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...scaleFormData, system: selectedSystem.id };
      if (scaleFormData.id) {
        await examApi.updateGradingScale(scaleFormData.id, payload);
      } else {
        await examApi.createGradingScale(payload);
      }
      setScaleFormData({ id: null, grade_label: '', min_score: '', max_score: '', remark: '' });
      loadScales(selectedSystem.id);
      setSuccess('Boundary saved!');
    } catch (err) {
      setError('Failed to save boundary.');
    } finally {
      setSaving(false);
    }
  };

  const applyPresets = async () => {
    setSaving(true);
    try {
      for (const preset of BECE_PRESETS) {
        await examApi.createGradingScale({ ...preset, system: selectedSystem.id });
      }
      loadScales(selectedSystem.id);
      setSuccess('BECE presets applied!');
    } catch (err) {
      setError('Failed to apply presets.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSystem = async (id, e) => {
    e.stopPropagation(); // Prevent entering the system view
    if (!window.confirm('Delete this grading scheme? All associated boundaries will be lost.')) return;
    try {
      await examApi.deleteGradingSystem(id);
      loadSystems();
      setSuccess('Scheme deleted.');
    } catch (err) {
      setError('Failed to delete scheme.');
    }
  };

  const handleEditSystem = (system, e) => {
    e.stopPropagation();
    setSystemFormData({ id: system.id, name: system.name, description: system.description });
  };

  if (loading && !selectedSystem) {
    return <div className="admin-loading"><Loader2 className="spinner" size={40} /><p>Loading systems...</p></div>;
  }

  // --- SYSTEM VIEW ---
  if (!selectedSystem) {
    return (
      <div className="grading-scale-container">
        <div className="scale-list-section">
          <h2>Grading Schemes</h2>
          <p className="mgb-md">Create and manage different grading categories for various exam types like BECE, WASSCE, or internal mocks.</p>
          
          {success && (
            <div className="notification success">
              <CheckCircle2 size={20} />
              <span>{success}</span>
            </div>
          )}

          <div className="scale-list">
            {systems.map(s => (
              <div key={s.id} className="scale-card" onClick={() => setSelectedSystem(s)}>
                <div className="grade-info">
                  <div className="grade-badge">
                    <FolderOpen size={24} />
                  </div>
                  <div className="range-info">
                    <h4>{s.name}</h4>
                    <p>{s.scale_count} Boundaries Configured</p>
                  </div>
                </div>
                <div className="actions">
                  <button className="btn-icon" title="Edit Category" onClick={(e) => handleEditSystem(s, e)}>
                    <Edit2 size={18} />
                  </button>
                  <button className="btn-icon delete" title="Delete Category" onClick={(e) => handleDeleteSystem(s.id, e)}>
                    <Trash2 size={18} />
                  </button>
                  <div className="mgl-md">
                    <ChevronRight size={24} color="rgba(255,255,255,0.2)" />
                  </div>
                </div>
              </div>
            ))}

            {systems.length === 0 && (
               <div className="empty-state">
                  <FolderOpen size={64} />
                  <h3>No Grading Schemes</h3>
                  <p>Define your first grading category to start managing mock results.</p>
               </div>
            )}
          </div>
        </div>

        <div className="scale-form-panel">
          <h3>
            <Plus size={24} />
            {systemFormData.id ? 'Refine Category' : 'New Category'}
          </h3>
          <form onSubmit={handleSaveSystem}>
            <div className="form-group">
              <label>Scheme Name</label>
              <input 
                value={systemFormData.name} 
                onChange={e => setSystemFormData({...systemFormData, name: e.target.value})} 
                required 
                placeholder="e.g. BECE Standard 9-Point" 
              />
            </div>
            <div className="form-group">
              <label>Description (Optional)</label>
              <input 
                value={systemFormData.description} 
                onChange={e => setSystemFormData({...systemFormData, description: e.target.value})} 
                placeholder="Briefly describe the purpose of this scale" 
              />
            </div>
            <PremiumButton variant="primary" type="submit" loading={saving} fullWidth>
               {systemFormData.id ? 'Update System' : 'Create System'}
            </PremiumButton>
            {systemFormData.id && (
               <button 
                type="button" 
                className="btn-cancel full-width mgt-sm" 
                onClick={() => setSystemFormData({ id: null, name: '', description: '' })}
               >
                  Discard Changes
               </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  // --- DETAIL VIEW ---
  return (
    <div className="grading-scale-container">
      <div className="scale-list-section">
        <button className="btn-cancel mgb-md" onClick={() => setSelectedSystem(null)}>
          &larr; Back to Categories
        </button>
        <h3>Boundaries for: {selectedSystem.name}</h3>
        <div className="scale-list mgt-md">
          {scales.map(scale => (
            <div key={scale.id} className="scale-card">
              <div className="grade-info">
                <div className="grade-badge">{scale.grade_label}</div>
                <div className="range-info">
                  <h4>{scale.min_score}% - {scale.max_score}%</h4>
                  <p>{scale.remark || 'No Remark'}</p>
                </div>
              </div>
              <div className="actions">
                <button className="btn-icon" onClick={() => setScaleFormData(scale)}><Edit2 size={16} /></button>
                <button className="btn-icon delete" onClick={() => examApi.deleteGradingScale(scale.id).then(() => loadScales(selectedSystem.id))}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="scale-form-panel glass">
        <h3><Plus size={20} /> {scaleFormData.id ? 'Edit Grade' : 'Add Grade'}</h3>
        <form onSubmit={handleSaveScale}>
          <div className="form-group">
            <label>Grade Label</label>
            <input value={scaleFormData.grade_label} onChange={e => setScaleFormData({...scaleFormData, grade_label: e.target.value})} required placeholder="1" />
          </div>
          <div className="range-inputs">
            <div className="form-group"><label>Min %</label><input type="number" step="0.01" value={scaleFormData.min_score} onChange={e => setScaleFormData({...scaleFormData, min_score: e.target.value})} required /></div>
            <div className="form-group"><label>Max %</label><input type="number" step="0.01" value={scaleFormData.max_score} onChange={e => setScaleFormData({...scaleFormData, max_score: e.target.value})} required /></div>
          </div>
          <div className="form-group"><label>Remark</label><input value={scaleFormData.remark} onChange={e => setScaleFormData({...scaleFormData, remark: e.target.value})} /></div>
          <PremiumButton variant="primary" type="submit" loading={saving} fullWidth>Save Boundary</PremiumButton>
        </form>
        <div className="preset-actions">
          <button className="btn-preset" onClick={applyPresets} disabled={saving}><RefreshCcw size={16} /> Load BECE Presets</button>
        </div>
      </div>
    </div>
  );
}
