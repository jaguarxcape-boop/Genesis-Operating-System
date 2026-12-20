import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { UserCircle, Shield, Key, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiPatch } from '../../api/auth/client';
import { useSound } from '../../hooks/useSound';
import {
    Button,
    Card,
    CardContent,
    Input,
    PageHeader,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

const SalesProfile = () => {
    const { user, fetchUserProfile } = useAuth();
    const { play } = useSound();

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
        if (status.type) setStatus({ type: null, message: '' });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (formData.password && formData.password !== formData.confirm_password) {
            play('error');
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

            play('success');
            setStatus({ type: 'success', message: 'Profile updated successfully!' });
            setFormData(prev => ({ ...prev, password: '', confirm_password: '' }));

            await fetchUserProfile();
        } catch (error) {
            console.error('Profile update error:', error);
            play('error');
            setStatus({ type: 'error', message: error.message || 'An unexpected error occurred. Please try again.' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6"
        >
            <PageHeader
                title="My Profile"
                description="Manage your account details and security."
                icon={UserCircle}
            />

            <Card>
                <CardContent className="p-6">
                    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
                        <section className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-6">
                            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-text)]">
                                <UserCircle size={18} className="text-[var(--color-primary)]" />
                                <span>Personal Information</span>
                            </h2>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">First Name</label>
                                    <Input
                                        type="text"
                                        name="first_name"
                                        value={formData.first_name}
                                        onChange={handleChange}
                                        required
                                        disabled={isSaving}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">Last Name</label>
                                    <Input
                                        type="text"
                                        name="last_name"
                                        value={formData.last_name}
                                        onChange={handleChange}
                                        required
                                        disabled={isSaving}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5 sm:col-span-2">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">Email Address</label>
                                    <Input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        disabled={isSaving}
                                    />
                                </div>
                            </div>
                        </section>

                        <section className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-6">
                            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-text)]">
                                <Shield size={18} className="text-[var(--color-primary)]" />
                                <span>System Access</span>
                            </h2>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">Username Handle</label>
                                    <Input type="text" value={user?.username_handle || ''} disabled />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">Role Clearance</label>
                                    <Input type="text" value={user?.role || ''} disabled />
                                </div>
                            </div>
                        </section>

                        <section className="flex flex-col gap-4">
                            <h2 className="flex items-center gap-2 text-base font-semibold text-[var(--color-text)]">
                                <Key size={18} className="text-[var(--color-primary)]" />
                                <span>Security</span>
                            </h2>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">New Password</label>
                                    <Input
                                        type="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder="Leave blank to keep current"
                                        disabled={isSaving}
                                    />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-xs font-semibold text-[var(--color-text)]">Confirm New Password</label>
                                    <Input
                                        type="password"
                                        name="confirm_password"
                                        value={formData.confirm_password}
                                        onChange={handleChange}
                                        placeholder="Confirm new password"
                                        disabled={isSaving}
                                    />
                                </div>
                            </div>
                        </section>

                        <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
                            <Button type="submit" variant="primary" disabled={isSaving} className="gap-2">
                                <Save size={16} />
                                <span>{isSaving ? 'Saving Changes...' : 'Save Changes'}</span>
                            </Button>
                        </div>

                        {status.type && (
                            <div
                                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                                    status.type === 'success'
                                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                }`}
                            >
                                {status.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                                <span>{status.message}</span>
                            </div>
                        )}
                    </form>
                </CardContent>
            </Card>
        </motion.div>
    );
};

export default SalesProfile;
