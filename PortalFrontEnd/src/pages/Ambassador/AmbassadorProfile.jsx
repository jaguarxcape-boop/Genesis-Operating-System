import React, { useState, useEffect } from 'react';
import { User, Phone, MapPin, Map, Loader2, Save } from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './Ambassador.css';

const AmbassadorProfile = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const { notify } = usePremiumNotification();
    
    const [formData, setFormData] = useState({
        first_name: '',
        last_name: '',
        phone_number: '',
        region: '',
        location: ''
    });

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const token = sessionStorage.getItem('accessToken');
                const res = await fetch('/api/ambassadors/profile/', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (!res.ok) throw new Error('Failed to fetch profile');
                const data = await res.json();
                setFormData({
                    first_name: data.first_name || '',
                    last_name: data.last_name || '',
                    phone_number: data.phone_number || '',
                    region: data.region || '',
                    location: data.location || ''
                });
            } catch (err) {
                notify('Failed to load profile data.', 'error');
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, [notify]);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const token = sessionStorage.getItem('accessToken');
            const res = await fetch('/api/ambassadors/profile/', {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });
            if (!res.ok) throw new Error('Failed to update profile');
            notify('Profile updated successfully!', 'success');
        } catch (err) {
            notify('Error updating profile.', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="ambassador-loading-container">
                <Loader2 className="ambassador-spinner" size={48} />
            </div>
        );
    }

    return (
        <div className="ambassador-page-container">
            <div className="ambassador-page-header">
                <h1 className="ambassador-page-title">My Profile</h1>
                <p className="ambassador-page-subtitle">Manage your personal and contact information.</p>
            </div>

            <div className="ambassador-card">
                <form onSubmit={handleSubmit} className="ambassador-form">
                    
                    <div className="ambassador-form-grid">
                        <div className="ambassador-form-group">
                            <label className="ambassador-form-label">First Name</label>
                            <div className="ambassador-input-wrapper">
                                <div className="ambassador-input-icon">
                                    <User size={18} />
                                </div>
                                <input
                                    type="text"
                                    name="first_name"
                                    value={formData.first_name}
                                    onChange={handleChange}
                                    className="ambassador-input"
                                    required
                                />
                            </div>
                        </div>
                        <div className="ambassador-form-group">
                            <label className="ambassador-form-label">Last Name</label>
                            <div className="ambassador-input-wrapper">
                                <div className="ambassador-input-icon">
                                    <User size={18} />
                                </div>
                                <input
                                    type="text"
                                    name="last_name"
                                    value={formData.last_name}
                                    onChange={handleChange}
                                    className="ambassador-input"
                                    required
                                />
                            </div>
                        </div>
                    </div>

                    <div className="ambassador-form-group">
                        <label className="ambassador-form-label">Phone Number</label>
                        <div className="ambassador-input-wrapper">
                            <div className="ambassador-input-icon">
                                <Phone size={18} />
                            </div>
                            <input
                                type="text"
                                name="phone_number"
                                value={formData.phone_number}
                                onChange={handleChange}
                                className="ambassador-input"
                                placeholder="+233 55 000 0000"
                            />
                        </div>
                    </div>

                    <div className="ambassador-form-grid">
                        <div className="ambassador-form-group">
                            <label className="ambassador-form-label">Region</label>
                            <div className="ambassador-input-wrapper">
                                <div className="ambassador-input-icon">
                                    <Map size={18} />
                                </div>
                                <select
                                    name="region"
                                    value={formData.region}
                                    onChange={handleChange}
                                    className="ambassador-input ambassador-select"
                                >
                                    <option value="">Select Region</option>
                                    <option value="Greater Accra">Greater Accra</option>
                                    <option value="Ashanti">Ashanti</option>
                                    <option value="Eastern">Eastern</option>
                                    <option value="Central">Central</option>
                                    <option value="Western">Western</option>
                                    <option value="Northern">Northern</option>
                                    <option value="Volta">Volta</option>
                                    <option value="Bono">Bono</option>
                                    <option value="Bono East">Bono East</option>
                                    <option value="Ahafo">Ahafo</option>
                                    <option value="Oti">Oti</option>
                                    <option value="Savannah">Savannah</option>
                                    <option value="North East">North East</option>
                                    <option value="Upper East">Upper East</option>
                                    <option value="Upper West">Upper West</option>
                                </select>
                            </div>
                        </div>
                        <div className="ambassador-form-group">
                            <label className="ambassador-form-label">City / Location</label>
                            <div className="ambassador-input-wrapper">
                                <div className="ambassador-input-icon">
                                    <MapPin size={18} />
                                </div>
                                <input
                                    type="text"
                                    name="location"
                                    value={formData.location}
                                    onChange={handleChange}
                                    className="ambassador-input"
                                    placeholder="e.g. Osu, Accra"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="ambassador-form-footer">
                        <button
                            type="submit"
                            disabled={saving}
                            className="ambassador-btn ambassador-btn-primary"
                        >
                            {saving ? <Loader2 className="ambassador-spinner-small" size={20} /> : <Save size={20} />}
                            {saving ? 'Saving...' : 'Save Profile'}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
};

export default AmbassadorProfile;
