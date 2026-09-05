import React, { useState } from 'react';
import { useAdjustmentStore } from '../../../../store/adjustmentStore';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, AlertCircle } from 'lucide-react';
import '../../AdminFinance.css';
import PremiumButton from '../../../../components/Common/PremiumButton';
import { useTitle } from '../../../../hooks/useTitle';
import { PATHS } from '../../../../routes/paths';
import './Adjustments.css';


const CreateAdjustment = () => {
    useTitle('Create Adjustment');
    const { requestAdjustment, loading } = useAdjustmentStore();
    const navigate = useNavigate();
    const [error, setError] = useState(null);

    const [formData, setFormData] = useState({
        student_profile_id: '',
        adjustment_type: 'FIXED_AMOUNT',
        amount: '',
        percentage: '',
        reason: ''
    });

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);

        if (!formData.student_profile_id) {
            setError('Please provide a student profile ID.');
            return;
        }
        if (!formData.reason) {
            setError('Please provide a reason for the adjustment.');
            return;
        }

        const payload = { ...formData };
        if (payload.amount === '') payload.amount = null;
        if (payload.percentage === '') payload.percentage = null;

        try {
            const res = await requestAdjustment(payload);
            if (res && !res.success) {
                setError(res.error || 'Failed to create adjustment.');
                return;
            }
            navigate(PATHS.ADMIN.FINANCE_ADJUSTMENTS);
        } catch (err) {
            setError(err.message || 'Failed to create adjustment.');
        }
    };

    return (
        <div className="container-premium">
            <div className="admin-header">
                <div>
                    <h1 className="admin-title u-text-white">Create Financial Adjustment</h1>
                    <p className="admin-subtitle">Submit a new scholarship, discount, or waiver request.</p>
                </div>
                <PremiumButton variant="secondary" size="sm" onClick={() => navigate(PATHS.ADMIN.FINANCE_ADJUSTMENTS)}>
                    <ArrowLeft size={14} style={{ marginRight: '0.5rem' }} />
                    Back to Adjustments
                </PremiumButton>
            </div>

            <div className="finance-minimalist-card">
                <form onSubmit={handleSubmit} className="finance-settings-form">
                    {error && (
                        <div className="adjustment-alert error">
                            <AlertCircle size={14} />
                            {error}
                        </div>
                    )}

                    <div className="finance-settings-form-group">
                        <label className="finance-settings-form-label">Student Account Number</label>
                        <input
                            type="text"
                            name="student_profile_id"
                            value={formData.student_profile_id}
                            onChange={handleChange}
                            placeholder="e.g., FIN-2026-000001"
                            className="finance-minimalist-input"
                            required
                        />
                    </div>

                    <div className="finance-settings-form-group">
                        <label className="finance-settings-form-label">Adjustment Type</label>
                        <select
                            name="adjustment_type"
                            value={formData.adjustment_type}
                            onChange={handleChange}
                            className="finance-minimalist-input"
                        >
                            <option value="FIXED_AMOUNT">Fixed Amount Discount</option>
                            <option value="PERCENTAGE">Percentage Discount</option>
                            <option value="SCHOLARSHIP">Scholarship</option>
                            <option value="STAFF_WARD">Staff Ward Concession</option>
                            <option value="COMPASSION">Compassion / Hardship</option>
                            <option value="WAIVER">Fee Waiver</option>
                            <option value="PROMOTIONAL">Promotional Discount</option>
                            <option value="CREDIT">Financial Credit</option>
                            <option value="ADMIN">Administrative Adjustment</option>
                        </select>
                    </div>

                    {formData.adjustment_type === 'PERCENTAGE' ? (
                        <div className="finance-settings-form-group">
                            <label className="finance-settings-form-label">Percentage (%)</label>
                            <input
                                type="number"
                                name="percentage"
                                value={formData.percentage}
                                onChange={handleChange}
                                placeholder="e.g., 25"
                                className="finance-minimalist-input"
                                min="0"
                                max="100"
                            />
                        </div>
                    ) : (
                        <div className="finance-settings-form-group">
                            <label className="finance-settings-form-label">Amount (GH₵)</label>
                            <input
                                type="number"
                                name="amount"
                                value={formData.amount}
                                onChange={handleChange}
                                placeholder="e.g., 500.00"
                                className="finance-minimalist-input"
                                min="0"
                                step="0.01"
                            />
                        </div>
                    )}

                    <div className="finance-settings-form-group">
                        <label className="finance-settings-form-label">Reason / Justification</label>
                        <textarea
                            name="reason"
                            value={formData.reason}
                            onChange={handleChange}
                            placeholder="Provide the reason for this adjustment..."
                            className="finance-minimalist-input"
                            rows={4}
                            required
                        />
                    </div>

                    <PremiumButton
                        type="submit"
                        variant="primary"
                        fullWidth
                        loading={loading}
                        disabled={loading}
                    >
                        <Save size={14} style={{ marginRight: '0.5rem' }} />
                        Submit Adjustment Request
                    </PremiumButton>
                </form>
            </div>
        </div>
    );
};

export default CreateAdjustment;
