import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { User, Phone, MapPin, Map, Loader2, Save } from 'lucide-react';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { useSound } from '../../hooks/useSound';
import {
    Button,
    Card,
    CardContent,
    Input,
    PageHeader,
    Skeleton,
} from '../../components/ui';
import { pageTransition } from '../../motion/presets';

const AmbassadorProfile = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const { notify } = usePremiumNotification();
    const { play } = useSound();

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
            play('success');
            notify('Profile updated successfully!', 'success');
        } catch (err) {
            play('error');
            notify('Error updating profile.', 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6">
                <Skeleton className="h-16 w-64 rounded-xl" />
                <Skeleton className="h-80 w-full rounded-xl" />
            </div>
        );
    }

    return (
        <motion.div
            {...pageTransition}
            className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6"
        >
            <PageHeader
                title="My Profile"
                description="Manage your personal and contact information."
                icon={User}
            />

            <Card>
                <CardContent className="p-6">
                    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-[var(--color-text)]">First Name</label>
                                <div className="relative">
                                    <User
                                        size={16}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                                    />
                                    <Input
                                        type="text"
                                        name="first_name"
                                        value={formData.first_name}
                                        onChange={handleChange}
                                        className="pl-9"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-[var(--color-text)]">Last Name</label>
                                <div className="relative">
                                    <User
                                        size={16}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                                    />
                                    <Input
                                        type="text"
                                        name="last_name"
                                        value={formData.last_name}
                                        onChange={handleChange}
                                        className="pl-9"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs font-semibold text-[var(--color-text)]">Phone Number</label>
                            <div className="relative">
                                <Phone
                                    size={16}
                                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                                />
                                <Input
                                    type="text"
                                    name="phone_number"
                                    value={formData.phone_number}
                                    onChange={handleChange}
                                    className="pl-9"
                                    placeholder="+233 55 000 0000"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-[var(--color-text)]">Region</label>
                                <div className="relative">
                                    <Map
                                        size={16}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                                    />
                                    <select
                                        name="region"
                                        value={formData.region}
                                        onChange={handleChange}
                                        className="flex h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] pl-9 pr-3 text-sm text-[var(--color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40"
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
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-[var(--color-text)]">City / Location</label>
                                <div className="relative">
                                    <MapPin
                                        size={16}
                                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                                    />
                                    <Input
                                        type="text"
                                        name="location"
                                        value={formData.location}
                                        onChange={handleChange}
                                        className="pl-9"
                                        placeholder="e.g. Osu, Accra"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
                            <Button type="submit" variant="primary" disabled={saving} className="gap-2">
                                {saving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
                                <span>{saving ? 'Saving...' : 'Save Profile'}</span>
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </motion.div>
    );
};

export default AmbassadorProfile;
