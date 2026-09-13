import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { UserCircle, Shield, Key, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiPatch } from '../../api/auth/client';
import './SalesProfile.css';

const SalesProfile = () => {
    const { user, fetchUserProfile } = useAuth();
    
    const [formData, setFormData] = useState({
        first_name: '',
        last_name: '',
        email: '',
        password: '',
        confirm_password: ''
    });

    const [status, setStatus] = useState({ type: null, message: '' });
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (user) {
            setFormData(prev => ({
                ...prev,
                first_name: user.first_name || '',
                last_name: user.last_name || '',
                email: user.email || '',
            }));
        }
    }, [user]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        // Clear status on typing
        if (status.type) setStatus({ type: null, message: '' });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (formData.password && formData.password !== formData.confirm_password) {
            setStatus({ type: 'error', message: 'Passwords do not match.' });
            return;
        }

        setIsSaving(true);
        setStatus({ type: null, message: '' });

        try {
            const payload = {
                first_name: formData.first_name,
                last_name: formData.last_name,
                email: formData.email,
            };

            if (formData.password) {
                payload.password = formData.password;
            }

            await apiPatch('/marketing/internal/profile/', payload);

            setStatus({ type: 'success', message: 'Profile updated successfully!' });
            setFormData(prev => ({ ...prev, password: '', confirm_password: '' }));
            
            // Refresh global user state
            await fetchUserProfile();
            
        } catch (error) {
            console.error('Profile update error:', error);
            setStatus({ type: 'error', message: error.message || 'An unexpected error occurred. Please try again.' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="sales-profile-container">
            <div className="sales-profile-header">
                <h1>My Profile</h1>
                <p>Manage your account details and security.</p>
            </div>

            <div className="sales-profile-card">
                <form onSubmit={handleSubmit}>
                    <div className="sales-profile-section">
                        <h2><UserCircle size={20} /> Personal Information</h2>
                        <div className="sales-form-grid">
                            <div className="sales-form-group">
                                <label>First Name</label>
                                <input 
                                    type="text" 
                                    name="first_name" 
                                    value={formData.first_name}
                                    onChange={handleChange}
                                    required
                                    disabled={isSaving}
                                />
                            </div>
                            <div className="sales-form-group">
                                <label>Last Name</label>
                                <input 
                                    type="text" 
                                    name="last_name" 
                                    value={formData.last_name}
                                    onChange={handleChange}
                                    required
                                    disabled={isSaving}
                                />
                            </div>
                            <div className="sales-form-group full-width">
                                <label>Email Address</label>
                                <input 
                                    type="email" 
                                    name="email" 
                                    value={formData.email}
                                    onChange={handleChange}
                                    disabled={isSaving}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="sales-profile-section">
                        <h2><Shield size={20} /> System Access</h2>
                        <div className="sales-form-grid">
                            <div className="sales-form-group">
                                <label>Username Handle</label>
                                <input type="text" value={user?.username_handle || ''} disabled />
                            </div>
                            <div className="sales-form-group">
                                <label>Role Clearance</label>
                                <input type="text" value={user?.role || ''} disabled />
                            </div>
                        </div>
                    </div>

                    <div className="sales-profile-section" style={{ borderBottom: 'none', marginBottom: 0 }}>
                        <h2><Key size={20} /> Security</h2>
                        <div className="sales-form-grid">
                            <div className="sales-form-group">
                                <label>New Password</label>
                                <input 
                                    type="password" 
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Leave blank to keep current"
                                    disabled={isSaving}
                                />
                            </div>
                            <div className="sales-form-group">
                                <label>Confirm New Password</label>
                                <input 
                                    type="password" 
                                    name="confirm_password"
                                    value={formData.confirm_password}
                                    onChange={handleChange}
                                    placeholder="Confirm new password"
                                    disabled={isSaving}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="sales-profile-actions">
                        <button type="submit" className="sales-btn-primary sales-btn-inline" disabled={isSaving}>
                            <Save size={18} />
                            {isSaving ? 'Saving Changes...' : 'Save Changes'}
                        </button>
                    </div>

                    {status.type && (
                        <div className={`sales-profile-message ${status.type}`} style={{ marginTop: '1.5rem', marginBottom: 0 }}>
                            {status.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                            {status.message}
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
};

export default SalesProfile;
