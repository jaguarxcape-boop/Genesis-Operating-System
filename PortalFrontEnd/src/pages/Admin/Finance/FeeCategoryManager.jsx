import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  FolderPlus, 
  RefreshCw, 
  AlertCircle,
  Tag,
  Search,
  Layers,
  Check,
  Ban
} from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import PremiumModal from '../../../components/Common/PremiumModal';
import { useTitle } from '../../../hooks/useTitle';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../api/auth/client';
import '../AdminCommon.css';

export default function FeeCategoryManager() {
  useTitle('Fee Categories');

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    display_order: 0,
    is_active: true
  });

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet('/finance/fee-categories/');
      const data = res?.results || (Array.isArray(res) ? res : []);
      setCategories(data);
    } catch (err) {
      console.error('Failed to fetch fee categories:', err);
      setError(err.message || 'Failed to load fee categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Derived Filtered List
  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      const matchesSearch = (cat.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (cat.description || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'ALL' ||
                            (statusFilter === 'ACTIVE' && cat.is_active) ||
                            (statusFilter === 'INACTIVE' && !cat.is_active);
      return matchesSearch && matchesStatus;
    });
  }, [categories, searchTerm, statusFilter]);

  // Summary Metrics
  const stats = useMemo(() => {
    const total = categories.length;
    const active = categories.filter(c => c.is_active).length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [categories]);

  const handleOpenModal = (category = null) => {
    setFormError(null);
    if (category) {
      setEditingCategory(category);
      setFormData({
        name: category.name || '',
        description: category.description || '',
        display_order: category.display_order ?? 0,
        is_active: category.is_active ?? true
      });
    } else {
      setEditingCategory(null);
      setFormData({
        name: '',
        description: '',
        display_order: categories.length + 1,
        is_active: true
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingCategory(null);
    setFormError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Category name is required.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (editingCategory) {
        await apiPatch(`/finance/fee-categories/${editingCategory.id}/`, formData);
      } else {
        await apiPost('/finance/fee-categories/', formData);
      }
      handleCloseModal();
      fetchCategories();
    } catch (err) {
      console.error('Error saving fee category:', err);
      setFormError(err.message || 'Failed to save fee category.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (category) => {
    try {
      await apiPatch(`/finance/fee-categories/${category.id}/`, {
        is_active: !category.is_active
      });
      fetchCategories();
    } catch (err) {
      alert(err.message || 'Failed to update category status.');
    }
  };

  const handleDelete = async (category) => {
    if (!window.confirm(`Are you sure you want to delete the category "${category.name}"?`)) return;
    try {
      await apiDelete(`/finance/fee-categories/${category.id}/`);
      fetchCategories();
    } catch (err) {
      alert(err.message || 'Failed to delete fee category. It may be linked to active fee structures.');
    }
  };

  return (
    <div className="container-premium finance-settings-page">
      {/* Header Section */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">
            Fee Categories
          </h1>
          <p className="admin-subtitle">
            Configure institutional fee buckets (e.g., Tuition, Boarding, ICT, PTA Levy).
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" onClick={fetchCategories} disabled={loading}>
            <RefreshCw size={14} style={{ marginRight: '0.4rem' }} />
            Refresh
          </button>
          <button type="button" className="finance-minimalist-btn" onClick={() => handleOpenModal(null)}>
            <Plus size={14} style={{ marginRight: '0.4rem' }} />
            Add Category
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="admin-grid-3" style={{ marginBottom: '1.5rem' }}>
        <div className="finance-minimalist-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#888888', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Categories
              </p>
              <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#e0e0e0', margin: '0.25rem 0 0' }}>
                {stats.total}
              </h2>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e0e0e0' }}>
              <Layers size={22} />
            </div>
          </div>
        </div>

        <div className="finance-minimalist-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#888888', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Active Buckets
              </p>
              <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#e0e0e0', margin: '0.25rem 0 0' }}>
                {stats.active}
              </h2>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e0e0e0' }}>
              <Check size={22} />
            </div>
          </div>
        </div>

        <div className="finance-minimalist-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <p style={{ fontSize: '0.75rem', fontWeight: 600, color: '#888888', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Inactive / Archived
              </p>
              <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#e0e0e0', margin: '0.25rem 0 0' }}>
                {stats.inactive}
              </h2>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e0e0e0' }}>
              <Ban size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* Control Bar: Search & Status Filters */}
      <div className="finance-minimalist-card" style={{ marginBottom: '1.5rem', padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div className="search-input-wrapper" style={{ flex: '1', minWidth: '260px' }}>
            <Search size={16} className="search-icon-fixed" />
            <input
              type="text"
              placeholder="Search category name or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="finance-minimalist-input"
            />
          </div>

          <div className="filter-group">
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ALL')}
            >
              All ({categories.length})
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'ACTIVE' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ACTIVE')}
            >
              Active ({stats.active})
            </button>
            <button
              type="button"
              className={`filter-pill-btn ${statusFilter === 'INACTIVE' ? 'active' : ''}`}
              onClick={() => setStatusFilter('INACTIVE')}
            >
              Inactive ({stats.inactive})
            </button>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="finance-minimalist-card" style={{ padding: 0, overflow: 'hidden' }}>
        {error && (
          <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderBottom: '1px solid rgba(239, 68, 68, 0.2)', fontSize: '0.875rem' }}>
            {error}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table className="premium-table">
            <thead>
              <tr>
                <th style={{ width: '80px' }}>Order</th>
                <th>Category Name</th>
                <th>Description</th>
                <th style={{ width: '130px' }}>Standing</th>
                <th style={{ textAlign: 'right', width: '180px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && categories.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: '#94a3b8' }}>
                    <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: '0.75rem', color: '#00d2ff' }} />
                    <p style={{ margin: 0, fontWeight: 500 }}>Fetching institutional fee categories...</p>
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', color: '#94a3b8' }}>
                    <FolderPlus size={36} style={{ marginBottom: '0.75rem', opacity: 0.4, color: '#00d2ff' }} />
                    <p style={{ margin: 0, fontWeight: 600, color: '#f8fafc', fontSize: '1rem' }}>No fee categories found</p>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', opacity: 0.7 }}>
                      {searchTerm ? 'Try adjusting your search filters.' : 'Click "Add Category" above to configure your first fee category.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => (
                  <tr key={cat.id}>
                    <td>
                      <span style={{ 
                        padding: '0.2rem 0.55rem', 
                        borderRadius: '6px', 
                        background: 'rgba(255, 255, 255, 0.05)', 
                        border: '1px solid rgba(255, 255, 255, 0.1)', 
                        fontWeight: 700, 
                        fontSize: '0.75rem', 
                        color: '#94a3b8' 
                      }}>
                        #{cat.display_order}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ 
                          width: '34px', 
                          height: '34px', 
                          borderRadius: '8px', 
                          background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)', 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center', 
                          color: '#e0e0e0',
                          flexShrink: 0
                        }}>
                          <Tag size={16} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, color: '#e0e0e0', fontSize: '0.95rem' }}>{cat.name}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: '#cbd5e1', maxWidth: '380px' }}>
                      {cat.description || <span style={{ fontStyle: 'italic', color: '#64748b', fontSize: '0.85rem' }}>No description provided</span>}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(cat)}
                        style={{
                          background: cat.is_active ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                          color: cat.is_active ? '#10b981' : '#f43f5e',
                          border: `1px solid ${cat.is_active ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                          padding: '0.3rem 0.75rem',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {cat.is_active ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {cat.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                        <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => handleOpenModal(cat)}>
                          <Edit2 size={12} style={{ marginRight: '0.3rem' }} />
                          Edit
                        </button>
                        <button type="button" className="finance-minimalist-btn finance-minimalist-btn-danger" style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem' }} onClick={() => handleDelete(cat)}>
                          <Trash2 size={12} style={{ marginRight: '0.3rem' }} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Creation / Edit Modal */}
      {showModal && (
        <PremiumModal
          isOpen={showModal}
          onClose={handleCloseModal}
          title={editingCategory ? 'Edit Fee Category' : 'Create Fee Category'}
        >
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {formError && (
              <div style={{ padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                <AlertCircle size={14} />
                {formError}
              </div>
            )}

            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Category Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Academic Tuition, ICT Lab Fee, PTA Levy"
                className="finance-minimalist-input"
                style={{ width: '100%' }}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Internal notes or ledger description..."
                className="finance-minimalist-input"
                rows={3}
                style={{ resize: 'vertical', width: '100%' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Display Order</label>
                <input
                  type="number"
                  value={formData.display_order}
                  onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })}
                  className="finance-minimalist-input"
                  style={{ width: '100%' }}
                  min="0"
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#e0e0e0', fontSize: '0.9rem', marginBottom: '0.5rem' }}>Active Standing</label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer', marginTop: '0.4rem', color: '#e0e0e0', fontSize: '0.875rem', fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    style={{ width: '1.15rem', height: '1.15rem', accentColor: '#10b981', cursor: 'pointer' }}
                  />
                  <span>Active for Billing</span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.75rem' }}>
              <button type="button" className="finance-minimalist-btn finance-minimalist-btn-outline" onClick={handleCloseModal} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="finance-minimalist-btn" disabled={submitting}>
                {editingCategory ? 'Save Changes' : 'Create Category'}
              </button>
            </div>
          </form>
        </PremiumModal>
      )}
    </div>
  );
}
