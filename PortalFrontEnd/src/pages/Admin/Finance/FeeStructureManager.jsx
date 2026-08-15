import React, { useEffect, useState, useCallback } from 'react';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  FileText, 
  RefreshCw, 
  AlertCircle, 
  Zap, 
  CheckCircle, 
  ChevronDown, 
  ChevronUp, 
  Layers, 
  DollarSign, 
  Users,
  Calendar,
  Building2,
  GraduationCap,
  Lock
} from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import PremiumModal from '../../../components/Common/PremiumModal';
import NeedHelpPanel from './components/NeedHelpPanel';
import { useTitle } from '../../../hooks/useTitle';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../api/auth/client';
import { getYears, getTerms, getForms, getDepartments } from '../../../api/admin/academics';
import '../AdminCommon.css';

export default function FeeStructureManager() {
  useTitle('Fee Structures');

  const [structures, setStructures] = useState([]);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [years, setYears] = useState([]);
  const [terms, setTerms] = useState([]);
  const [forms, setForms] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter State removed - using hierarchical grouping

  // Expanded Cards Tracker
  const [expandedCards, setExpandedCards] = useState({});
  const [expandedDepartments, setExpandedDepartments] = useState({}); // Track expanded department sections

  // Structure Modal State
  const [showStructureModal, setShowStructureModal] = useState(false);
  const [editingStructure, setEditingStructure] = useState(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Target Mode: 'DEPARTMENT' (default) or 'FORM'
  const [targetMode, setTargetMode] = useState('DEPARTMENT');

  const [structureFormData, setStructureFormData] = useState({
    academic_year: '',
    term: '',
    department: '',
    school_form: '',
    items: []
  });

  // Active session helper
  const activeYear = years.find(y => y.is_active) || years[0];
  const activeTerm = terms.find(t => t.is_active) || terms[0];

  // Charge Generation Modal State
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [targetStructure, setTargetStructure] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [executeLoading, setExecuteLoading] = useState(false);
  const [generateResult, setGenerateResult] = useState(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [strRes, catRes, deptRes, yRes, tRes, fRes] = await Promise.all([
        apiGet('/finance/fee-structures/'),
        apiGet('/finance/fee-categories/'),
        getDepartments(),
        getYears(),
        getTerms(),
        getForms()
      ]);

      setStructures(strRes?.results || (Array.isArray(strRes) ? strRes : []));
      setCategories(catRes?.results || (Array.isArray(catRes) ? catRes : []));
      setDepartments(deptRes?.results || (Array.isArray(deptRes) ? deptRes : []));
      setYears(yRes?.results || (Array.isArray(yRes) ? yRes : []));
      setTerms(tRes?.results || (Array.isArray(tRes) ? tRes : []));
      setForms(fRes?.results || (Array.isArray(fRes) ? fRes : []));
    } catch (err) {
      console.error('Failed to load fee structures data:', err);
      setError(err.message || 'Failed to load fee structures.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleExpand = (id) => {
    setExpandedCards(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Open Create/Edit Structure Modal
  const handleOpenStructureModal = (structure = null) => {
    setFormError(null);
    const currActiveYear = years.find(y => y.is_active) || years[0];
    const currActiveTerm = terms.find(t => t.is_active) || terms[0];

    if (structure) {
      setEditingStructure(structure);
      const isDept = Boolean(structure.department);
      setTargetMode(isDept ? 'DEPARTMENT' : 'FORM');
      setStructureFormData({
        academic_year: structure.academic_year || currActiveYear?.id || '',
        term: structure.term || currActiveTerm?.id || '',
        department: structure.department || '',
        school_form: structure.school_form || '',
        items: (structure.items || []).map(i => ({
          fee_category: i.fee_category,
          amount: i.amount,
          is_mandatory: i.is_mandatory ?? true,
          notes: i.notes || ''
        }))
      });
    } else {
      setEditingStructure(null);
      setTargetMode('DEPARTMENT'); // Department billing is DEFAULT
      setStructureFormData({
        academic_year: currActiveYear?.id || '',
        term: currActiveTerm?.id || '',
        department: departments[0]?.id || '',
        school_form: '',
        items: categories.length > 0 ? [{
          fee_category: categories[0].id,
          amount: '0.00',
          is_mandatory: true,
          notes: ''
        }] : []
      });
    }
    setShowStructureModal(true);
  };

  const handleAddItemRow = () => {
    setStructureFormData(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          fee_category: categories[0]?.id || '',
          amount: '0.00',
          is_mandatory: true,
          notes: ''
        }
      ]
    }));
  };

  const handleRemoveItemRow = (index) => {
    setStructureFormData(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const handleItemChange = (index, field, value) => {
    setStructureFormData(prev => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };
      return { ...prev, items: newItems };
    });
  };

  const handleStructureSubmit = async (e) => {
    e.preventDefault();
    if (!structureFormData.academic_year || !structureFormData.term) {
      setFormError('Active School Academic Year and Term must be active to create fee structures.');
      return;
    }
    if (targetMode === 'DEPARTMENT' && !structureFormData.department) {
      setFormError('Target Academic Department is required.');
      return;
    }
    if (targetMode === 'FORM' && !structureFormData.school_form) {
      setFormError('Target Class / Form is required.');
      return;
    }
    if (structureFormData.items.length === 0) {
      setFormError('At least one fee line item must be included in the fee structure.');
      return;
    }

    const payload = {
      academic_year: structureFormData.academic_year,
      term: structureFormData.term,
      department: targetMode === 'DEPARTMENT' ? structureFormData.department : null,
      school_form: targetMode === 'FORM' ? structureFormData.school_form : null,
      items: structureFormData.items
    };

    setModalSubmitting(true);
    setFormError(null);
    try {
      if (editingStructure) {
        await apiPatch(`/finance/fee-structures/${editingStructure.id}/`, payload);
      } else {
        await apiPost('/finance/fee-structures/', payload);
      }
      setShowStructureModal(false);
      fetchData();
    } catch (err) {
      console.error('Error saving fee structure:', err);
      setFormError(err.message || 'Failed to save fee structure.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleDeleteStructure = async (structure) => {
    const targetName = structure.department_name ? `${structure.department_name} Department` : structure.school_form_name;
    if (!window.confirm(`Are you sure you want to delete the fee structure for ${targetName}?`)) return;
    try {
      await apiDelete(`/finance/fee-structures/${structure.id}/`);
      fetchData();
    } catch (err) {
      alert(err.message || 'Failed to delete fee structure.');
    }
  };

  // Charge Generation Preview & Execution
  const handleOpenGenerateModal = async (structure) => {
    setTargetStructure(structure);
    setPreviewData(null);
    setGenerateResult(null);
    setShowGenerateModal(true);
    setPreviewLoading(true);

    try {
      const res = await apiPost(`/finance/fee-structures/${structure.id}/generate-charges/`, {
        action: 'preview'
      });
      setPreviewData(res);
    } catch (err) {
      console.error('Error fetching charge generation preview:', err);
      setPreviewData({ error: err.message || 'Failed to generate billing preview.' });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExecuteGenerateCharges = async () => {
    if (!targetStructure || !previewData || !previewData.student_ids) return;
    setExecuteLoading(true);
    setGenerationProgress(0);
    setProcessedCount(0);
    setGenerateResult(null);
    
    const studentIds = previewData.student_ids;
    const totalStudents = studentIds.length;
    
    if (totalStudents === 0) {
      setGenerateResult({ message: "No active students found in this target scope." });
      setExecuteLoading(false);
      return;
    }

    const BATCH_SIZE = 2;
    let successCount = 0;

    try {
      for (let i = 0; i < totalStudents; i += BATCH_SIZE) {
        const chunk = studentIds.slice(i, i + BATCH_SIZE);
        const res = await apiPost(`/finance/fee-structures/${targetStructure.id}/generate-charges/`, {
          action: 'execute',
          student_ids: chunk
        });
        
        successCount += (res.charges_created || 0);
        setProcessedCount(Math.min(i + BATCH_SIZE, totalStudents));
        setGenerationProgress(Math.round(((i + BATCH_SIZE) / totalStudents) * 100));
      }
      setGenerateResult({ message: `Successfully created ${successCount} charges across ${totalStudents} students.` });
    } catch (err) {
      console.error('Error executing charge generation:', err);
      alert(err.message || 'Failed to generate student charges. Process halted.');
    } finally {
      setExecuteLoading(false);
    }
  };

  const formatCurrency = (val) => {
    const num = parseFloat(val || 0);
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(num);
  };

  const formatDisplayName = (str) => {
    if (!str) return '';
    return str
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const getDepartmentStructures = (deptId) => {
    return structures.filter(s => {
      if (s.department === deptId) return true;
      if (s.school_form) {
        const form = forms.find(f => f.id === s.school_form);
        if (form && form.department === deptId) return true;
      }
      return false;
    });
  };

  const getOrphanedStructures = () => {
    return structures.filter(s => {
      if (s.department) return false;
      if (s.school_form) {
        const form = forms.find(f => f.id === s.school_form);
        if (form && form.department) return false;
      }
      return true;
    });
  };

  const orphanedStructures = getOrphanedStructures();

  const toggleDepartmentExpand = (deptId) => {
    setExpandedDepartments(prev => ({ ...prev, [deptId]: !prev[deptId] }));
  };

  const renderStructureCard = (s, isDept) => {
    const items = s.items || [];
    const totalAmount = items.reduce((acc, item) => acc + parseFloat(item.amount || 0), 0);
    const isExpanded = expandedCards[s.id];

    return (
      <div className="finance-minimalist-card" key={s.id} style={{ padding: '1rem', overflow: 'hidden', borderLeft: isDept ? '3px solid #00d2ff' : '3px solid #a855f7' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', margin: 0 }}>
                {isDept ? `${formatDisplayName(s.department_name)} Base` : `${s.school_form_name} Override`}
              </h3>
              <span style={{
                padding: '2px 6px',
                borderRadius: '6px',
                fontSize: '0.65rem',
                fontWeight: 700,
                background: isDept ? 'rgba(0, 210, 255, 0.15)' : 'rgba(168, 85, 247, 0.15)',
                color: isDept ? '#00d2ff' : '#a855f7',
                textTransform: 'uppercase',
                letterSpacing: '0.02em'
              }}>
                {isDept ? 'Dept' : 'Class'}
              </span>
            </div>
            <p style={{ fontSize: '0.75rem', color: '#94a3b8', margin: 0 }}>
              {items.length} item{items.length !== 1 ? 's' : ''} configured
            </p>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}>{formatCurrency(totalAmount)}</span>
          </div>
        </div>

        {/* Action Toolbar Row - Compact */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <PremiumButton variant="primary" size="sm" onClick={() => handleOpenGenerateModal(s)} style={{ padding: '4px 10px', fontSize: '0.75rem', minHeight: '28px' }}>
              <Zap size={12} style={{ marginRight: '4px' }} /> Bill
            </PremiumButton>
            <PremiumButton variant="secondary" size="sm" onClick={() => toggleExpand(s.id)} style={{ padding: '4px 10px', fontSize: '0.75rem', minHeight: '28px' }}>
              {isExpanded ? <ChevronUp size={12} style={{ marginRight: '4px' }} /> : <FileText size={12} style={{ marginRight: '4px' }} />}
              {isExpanded ? 'Hide' : 'Items'}
            </PremiumButton>
          </div>
          
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button onClick={() => handleOpenStructureModal(s)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#cbd5e1', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}>
              <Edit2 size={13} />
            </button>
            <button onClick={() => handleDeleteStructure(s)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}>
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Expandable Line Items Table */}
        {isExpanded && (
          <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <table className="premium-table" style={{ width: '100%', fontSize: '0.75rem' }}>
              <thead>
                <tr>
                  <th style={{ padding: '0.5rem 0.25rem' }}>Category</th>
                  <th style={{ padding: '0.5rem 0.25rem' }}>Amount</th>
                  <th style={{ padding: '0.5rem 0.25rem' }}>Type</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600, color: '#fff', padding: '0.5rem 0.25rem' }}>{item.fee_category_name}</td>
                    <td style={{ fontWeight: 600, color: '#34d399', padding: '0.5rem 0.25rem' }}>{formatCurrency(item.amount)}</td>
                    <td style={{ padding: '0.5rem 0.25rem' }}>
                      <span style={{
                        padding: '0.15rem 0.4rem',
                        borderRadius: '999px',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        background: item.is_mandatory ? 'rgba(52, 211, 153, 0.15)' : 'rgba(255, 255, 255, 0.1)',
                        color: item.is_mandatory ? '#34d399' : 'rgba(255, 255, 255, 0.6)'
                      }}>
                        {item.is_mandatory ? 'Mandatory' : 'Optional'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="container-premium finance-settings-page">
      <NeedHelpPanel 
        purpose="Manage termly school fees and itemized charges."
        commonTasks={[
            'Create a new school fee structure for a term.',
            'Edit or delete an existing fee structure.',
            'Generate student bills based on these structures.'
        ]}
        helpfulTip="Fee structures are grouped by Department. Base department billing applies to all students, while class-level overrides apply specific bills to specific forms."
      />

      {/* Header Area */}
      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="admin-title" style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>
            Fee Structures
          </h1>
          <p className="admin-subtitle" style={{ fontSize: '0.85rem' }}>
            Define itemized term billing for the school's active term ({activeTerm?.term || 'Current Term'} {activeYear?.year || ''}).
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', width: '100%', maxWidth: '350px' }}>
          <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" onClick={fetchData} disabled={loading} style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem', justifyContent: 'center' }}>
            <RefreshCw size={14} style={{ marginRight: '0.4rem' }} />
            Refresh
          </button>
          <button type="button" className="finance-minimalist-btn" onClick={() => handleOpenStructureModal(null)} style={{ flex: 2, padding: '0.5rem', fontSize: '0.85rem', justifyContent: 'center' }}>
            <Plus size={14} style={{ marginRight: '0.4rem' }} />
            Create Structure
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.5rem', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* Fee Structure Cards */}
      {loading && structures.length === 0 ? (
        <div className="finance-minimalist-card">
          <div style={{ padding: '3.5rem', textAlign: 'center', opacity: 0.6 }}>
            <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: '0.75rem', color: '#00d2ff' }} />
            <p style={{ margin: 0, fontWeight: 500 }}>Fetching institutional fee structures...</p>
          </div>
        </div>
      ) : structures.length === 0 ? (
        <div className="finance-minimalist-card">
          <div style={{ padding: '3.5rem', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                <div style={{ padding: '1rem', background: 'rgba(0, 210, 255, 0.1)', borderRadius: '50%' }}>
                    <Layers size={48} style={{ color: '#00d2ff' }} />
                </div>
            </div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '1.25rem', color: '#fff' }}>No Fee Structures Found</p>
            <p style={{ margin: '0.5rem auto 1.5rem', fontSize: '0.95rem', color: '#94a3b8', maxWidth: '400px' }}>
              Create your first fee structure before billing students.
            </p>
            <PremiumButton variant="primary" onClick={() => handleOpenStructureModal(null)}>
              <Plus size={16} style={{ marginRight: '0.5rem' }} />
              Create Fee Structure
            </PremiumButton>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
          {departments.map((dept) => {
            const deptStructures = getDepartmentStructures(dept.id);
            if (deptStructures.length === 0) return null;

            const isDeptExpanded = expandedDepartments[dept.id] !== false; // Default to open

            return (
              <div key={dept.id} className="department-grouping" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div 
                  onClick={() => toggleDepartmentExpand(dept.id)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '2px solid rgba(255,255,255,0.1)', cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <Layers size={20} style={{ color: '#cbd5e1' }} />
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc', margin: 0, lineHeight: 1.2 }}>
                      {formatDisplayName(dept.name)} Dept.
                    </h2>
                    <span style={{ fontSize: '0.7rem', color: '#94a3b8', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '12px' }}>
                      {deptStructures.length} Structure{deptStructures.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div>
                    {isDeptExpanded ? <ChevronUp size={20} style={{ color: '#94a3b8' }} /> : <ChevronDown size={20} style={{ color: '#94a3b8' }} />}
                  </div>
                </div>
                
                {isDeptExpanded && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingLeft: '1rem' }}>
                    {deptStructures.map(s => renderStructureCard(s, Boolean(s.department)))}
                  </div>
                )}
              </div>
            );
          })}

          {orphanedStructures.length > 0 && (
            <div className="department-grouping" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '2rem' }}>
              <div 
                onClick={() => toggleDepartmentExpand('orphaned')}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '2px solid rgba(255,255,255,0.1)', cursor: 'pointer' }}
              >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <AlertCircle size={20} style={{ color: '#fbbf24' }} />
                    <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc', margin: 0, lineHeight: 1.2 }}>
                      Other / Unassigned
                    </h2>
                    <span style={{ fontSize: '0.7rem', color: '#94a3b8', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '12px' }}>
                      {orphanedStructures.length} Structure{orphanedStructures.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                <div>
                  {expandedDepartments['orphaned'] !== false ? <ChevronUp size={20} style={{ color: '#94a3b8' }} /> : <ChevronDown size={20} style={{ color: '#94a3b8' }} />}
                </div>
              </div>
              
              {expandedDepartments['orphaned'] !== false && (
                <>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>
                    These class-level fee structures belong to forms that do not map to an existing department.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingLeft: '1rem' }}>
                    {orphanedStructures.map(s => renderStructureCard(s, false))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Structure Create / Edit Modal */}
      {showStructureModal && (
        <PremiumModal
          isOpen={showStructureModal}
          onClose={() => setShowStructureModal(false)}
          title={editingStructure ? 'Edit Fee Structure' : 'Create Fee Structure'}
        >
          <form onSubmit={handleStructureSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {formError && (
              <div style={{ padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                <AlertCircle size={14} />
                {formError}
              </div>
            )}

            {/* Read-Only Active Session Banner (No Dropdowns) */}
            <div style={{
              padding: '0.85rem 1rem',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '0.5rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Calendar size={18} style={{ color: '#e0e0e0' }} />
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', display: 'block', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Bound Academic Period</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#fff' }}>
                    {activeTerm?.term || 'Active Term'} ({activeYear?.year || 'Current Year'})
                  </span>
                </div>
              </div>
              <span style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '999px',
                fontSize: '0.7rem',
                fontWeight: 700,
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#e0e0e0',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}>
                <Lock size={10} /> Active Session Auto-Bound
              </span>
            </div>

            {/* Target Scope Toggle */}
            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Billing Target Mode *</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.25rem' }}>
                <button
                  type="button"
                  onClick={() => setTargetMode('DEPARTMENT')}
                  style={{
                    padding: '0.65rem 1rem',
                    borderRadius: '0.5rem',
                    border: targetMode === 'DEPARTMENT' ? '2px solid #e0e0e0' : '1px solid rgba(255, 255, 255, 0.15)',
                    background: targetMode === 'DEPARTMENT' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                    color: targetMode === 'DEPARTMENT' ? '#ffffff' : '#a0a0a0',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    fontSize: '0.85rem'
                  }}
                >
                  <Building2 size={16} />
                  Department Billing (Default)
                </button>

                <button
                  type="button"
                  onClick={() => setTargetMode('FORM')}
                  style={{
                    padding: '0.65rem 1rem',
                    borderRadius: '0.5rem',
                    border: targetMode === 'FORM' ? '2px solid #e0e0e0' : '1px solid rgba(255, 255, 255, 0.15)',
                    background: targetMode === 'FORM' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                    color: targetMode === 'FORM' ? '#ffffff' : '#a0a0a0',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    fontSize: '0.85rem'
                  }}
                >
                  <GraduationCap size={16} />
                  Specific Class / Form
                </button>
              </div>
            </div>

            {targetMode === 'DEPARTMENT' ? (
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Target Academic Department *</label>
                <select
                  value={structureFormData.department}
                  onChange={(e) => setStructureFormData({ ...structureFormData, department: e.target.value })}
                  className="finance-minimalist-input"
                  required
                >
                  <option value="">Select Department</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Target Form / Class *</label>
                <select
                  value={structureFormData.school_form}
                  onChange={(e) => setStructureFormData({ ...structureFormData, school_form: e.target.value })}
                  className="finance-minimalist-input"
                  required
                >
                  <option value="">Select Form</option>
                  {forms.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Itemized Line Items Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }} style={{ margin: 0 }}>Itemized Fee Line Items</label>
                <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={handleAddItemRow}>
                  <Plus size={12} style={{ marginRight: '0.2rem' }} /> Add Fee Item
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {structureFormData.items.map((item, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 2fr auto', gap: '0.5rem', alignItems: 'center', background: 'rgba(255, 255, 255, 0.03)', padding: '0.5rem', borderRadius: '0.5rem' }}>
                    <select
                      value={item.fee_category}
                      onChange={(e) => handleItemChange(idx, 'fee_category', e.target.value)}
                      className="finance-minimalist-input"
                      required
                    >
                      <option value="">Select Category</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>

                    <input
                      type="number"
                      step="0.01"
                      placeholder="Amount"
                      value={item.amount}
                      onChange={(e) => handleItemChange(idx, 'amount', e.target.value)}
                      className="finance-minimalist-input"
                      required
                    />

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', color: '#fff', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={item.is_mandatory}
                        onChange={(e) => handleItemChange(idx, 'is_mandatory', e.target.checked)}
                        style={{ accentColor: '#10b981' }}
                      />
                      Mandatory
                    </label>

                    <input
                      type="text"
                      placeholder="Notes (optional)"
                      value={item.notes}
                      onChange={(e) => handleItemChange(idx, 'notes', e.target.value)}
                      className="finance-minimalist-input"
                    />

                    <button
                      type="button"
                      onClick={() => handleRemoveItemRow(idx)}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.3rem' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" onClick={() => setShowStructureModal(false)} disabled={modalSubmitting}>
                Cancel
              </button>
              <button type="submit" className="finance-minimalist-btn" disabled={modalSubmitting}>
                {editingStructure ? 'Save Changes' : 'Create Fee Structure'}
              </button>
            </div>
          </form>
        </PremiumModal>
      )}

      {/* Charge Generation Workflow Modal */}
      {showGenerateModal && (
        <PremiumModal
          isOpen={showGenerateModal}
          onClose={() => setShowGenerateModal(false)}
          title="Batch Student Billing Generation"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {previewLoading ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', opacity: 0.6 }}>
                Generating billing preview for target enrolled students...
              </div>
            ) : previewData?.error ? (
              <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.5rem', fontSize: '0.875rem' }}>
                {previewData.error}
              </div>
            ) : generateResult ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', background: 'rgba(52, 211, 153, 0.1)', borderRadius: '0.5rem', border: '1px solid rgba(52, 211, 153, 0.2)' }}>
                <CheckCircle size={40} style={{ color: '#34d399', marginBottom: '0.5rem' }} />
                <h3 style={{ color: '#fff', fontSize: '1.1rem', fontWeight: 600 }}>Billing Completed</h3>
                <p style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: '0.9rem', marginTop: '0.25rem' }}>{generateResult.message}</p>
                <div style={{ marginTop: '1.25rem' }}>
                  <PremiumButton variant="primary" onClick={() => setShowGenerateModal(false)}>
                    Close
                  </PremiumButton>
                </div>
              </div>
            ) : previewData ? (
              <>
                <div style={{ padding: '1rem', background: 'rgba(0, 210, 255, 0.08)', borderRadius: '0.5rem', border: '1px solid rgba(0, 210, 255, 0.2)' }}>
                  <h4 style={{ color: '#00d2ff', fontSize: '0.95rem', fontWeight: 600, margin: '0 0 0.5rem 0' }}>Billing Summary Preview</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
                    <div>Target Scope: <strong style={{ color: '#fff' }}>{formatDisplayName(previewData.form)}</strong></div>
                    <div>Academic Session: <strong style={{ color: '#fff' }}>{previewData.term} ({previewData.academic_year})</strong></div>
                    <div>Total Target Students: <strong style={{ color: '#00d2ff' }}>{previewData.student_count}</strong></div>
                    <div>Itemized Line Items: <strong style={{ color: '#fff' }}>{previewData.total_items}</strong></div>
                    <div style={{ gridColumn: 'span 2', fontSize: '1rem', marginTop: '0.4rem', borderTop: '1px solid rgba(255, 255, 255, 0.1)', paddingTop: '0.4rem' }}>
                      Total Billing Amount: <strong style={{ color: '#34d399' }}>{formatCurrency(previewData.total_charge_amount)}</strong>
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: '0.85rem', color: 'rgba(255, 255, 255, 0.6)', lineHeight: 1.4 }}>
                  Executing this action will create individual student charges on all enrolled accounts in <strong>{formatDisplayName(previewData.form)}</strong>. Existing charges for this period will be preserved.
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <PremiumButton variant="secondary" onClick={() => setShowGenerateModal(false)} disabled={executeLoading}>
                    Cancel
                  </PremiumButton>
                  <PremiumButton variant="primary" onClick={handleExecuteGenerateCharges} loading={executeLoading} disabled={executeLoading}>
                    <Zap size={14} style={{ marginRight: '0.3rem' }} />
                    Confirm & Execute Billing
                  </PremiumButton>
                </div>
                {executeLoading && (
                  <div style={{ marginTop: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.25rem' }}>
                      <span>Processing...</span>
                      <span>{processedCount} / {previewData.student_ids?.length || previewData.student_count}</span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${generationProgress}%`, height: '100%', background: '#34d399', transition: 'width 0.3s ease' }}></div>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </PremiumModal>
      )}
    </div>
  );
}
