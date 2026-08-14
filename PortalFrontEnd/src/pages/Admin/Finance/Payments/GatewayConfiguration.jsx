import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../../hooks/useAuth';
import { apiGet, apiPost, apiPatch, apiDelete } from '../../../../api/auth/client';
import { Settings, Shield, Plus, Edit2, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import '../../AdminFinance.css';
import useTenantStore from '../../../../store/tenantStore';
import './Payments.css';

export default function GatewayConfiguration() {
  const { user } = useAuth();
  const { school } = useTenantStore();
  const [gateways, setGateways] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    provider: 'GENESIS_MANAGED',
    is_active: false,
    is_default: false,
    publicKey: '',
    secretKey: ''
  });

  const providers = [
    { id: 'GENESIS_MANAGED', name: 'Genesis Managed Payments' },
    { id: 'PAYSTACK', name: 'Paystack' },
    { id: 'HUBTEL', name: 'Hubtel' }
  ];

  useEffect(() => {
    fetchGateways();
  }, []);

  const fetchGateways = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/finance/payment-gateways/');
      setGateways(res.results || res.data || (Array.isArray(res) ? res : []));
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load gateways');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        provider: formData.provider,
        is_active: formData.is_active,
        is_default: formData.is_default,
        config: {
          public_key: formData.publicKey,
          secret_key: formData.secretKey
        }
      };

      if (editingId) {
        await apiPatch(`/finance/payment-gateways/${editingId}/`, payload);
      } else {
        await apiPost('/finance/payment-gateways/', payload);
      }
      
      setShowModal(false);
      setEditingId(null);
      fetchGateways();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save gateway');
    }
  };

  const openModal = (gateway = null) => {
    setError('');
    if (gateway) {
      setEditingId(gateway.id);
      setFormData({
        provider: gateway.provider,
        is_active: gateway.is_active,
        is_default: gateway.is_default,
        publicKey: '',
        secretKey: ''
      });
    } else {
      setEditingId(null);
      setFormData({
        provider: 'PAYSTACK',
        is_active: true,
        is_default: false,
        publicKey: '',
        secretKey: ''
      });
    }
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this gateway configuration?")) return;
    try {
      await apiDelete(`/finance/payment-gateways/${id}/`);
      fetchGateways();
    } catch (err) {
      setError('Failed to delete gateway');
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-400">Loading configurations...</div>;

  return (
    <div className="gateway-dashboard">
      <div className="gateway-header">
        <div>
          <h1 className="gateway-header-title">
            <Settings className="text-indigo-400" /> Gateway Configuration
          </h1>
          <p className="gateway-header-subtitle">Manage payment providers and API credentials for {school?.name}</p>
        </div>
        <button onClick={() => openModal()} className="btn-primary">
          <Plus size={16} /> Add Gateway
        </button>
      </div>

      {error && (
        <div className="error-alert">
          <AlertCircle size={18} /> {error}
        </div>
      )}

      <div className="gateway-grid">
        {gateways.map(gw => (
          <div key={gw.id} className={`gateway-card ${gw.is_default ? 'is-default' : ''}`}>
            <div className="gateway-card-body">
              <div className="gateway-card-header">
                <div className="gateway-icon">
                  <Shield size={20} />
                </div>
                <div>
                  <h3 className="gateway-title">{providers.find(p => p.id === gw.provider)?.name || gw.provider}</h3>
                  <div className="gateway-status">
                    <span className={gw.is_active ? 'badge-active' : 'badge-inactive'}>
                      {gw.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {gw.is_default && <span className="badge-default">Default</span>}
                  </div>
                </div>
              </div>
              
              <div className="gateway-config-status">
                <span>Configuration:</span>
                <span className={gw.has_config ? 'config-secure' : 'config-missing'}>
                  {gw.has_config ? <><CheckCircle2 size={14}/> Securely Stored</> : <><AlertCircle size={14}/> Missing</>}
                </span>
              </div>
            </div>
            <div className="gateway-card-footer">
              <button onClick={() => openModal(gw)} className="gateway-action-btn edit">
                <Edit2 size={16} />
              </button>
              <button onClick={() => handleDelete(gw.id)} className="gateway-action-btn delete">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        
        {gateways.length === 0 && (
          <div className="empty-state">
            No payment gateways configured. Click "Add Gateway" to set up BYOG or enable Genesis Managed Payments.
          </div>
        )}
      </div>

      {showModal && (
        <div className="gateway-modal-overlay">
          <div className="gateway-modal">
            <div className="gateway-modal-header">
              <h2>{editingId ? 'Edit Gateway' : 'Add Gateway'}</h2>
              <button onClick={() => setShowModal(false)} className="gateway-close-btn">&times;</button>
            </div>
            
            <form onSubmit={handleSubmit} className="gateway-form">
              <div className="form-group">
                <label>Provider</label>
                <select 
                  value={formData.provider} 
                  onChange={e => setFormData({...formData, provider: e.target.value})}
                  className="form-control"
                  disabled={!!editingId}
                >
                  {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>

              {formData.provider !== 'GENESIS_MANAGED' && (
                <>
                  <div className="form-group">
                    <label>Public Key</label>
                    <input 
                      type="text" 
                      value={formData.publicKey} 
                      onChange={e => setFormData({...formData, publicKey: e.target.value})}
                      placeholder={editingId ? "Leave blank to keep existing" : "pk_..."}
                      className="form-control"
                    />
                  </div>
                  <div className="form-group">
                    <label>Secret Key</label>
                    <input 
                      type="password" 
                      value={formData.secretKey} 
                      onChange={e => setFormData({...formData, secretKey: e.target.value})}
                      placeholder={editingId ? "Leave blank to keep existing" : "sk_..."}
                      className="form-control"
                    />
                  </div>
                </>
              )}

              <div className="checkbox-group">
                <label className="checkbox-label">
                  <input 
                    type="checkbox" 
                    checked={formData.is_active} 
                    onChange={e => setFormData({...formData, is_active: e.target.checked})}
                  />
                  <span>Active</span>
                </label>
                <label className="checkbox-label">
                  <input 
                    type="checkbox" 
                    checked={formData.is_default} 
                    onChange={e => setFormData({...formData, is_default: e.target.checked})}
                  />
                  <span>Make Default</span>
                </label>
              </div>

              <div className="gateway-form-actions">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Save Configuration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
