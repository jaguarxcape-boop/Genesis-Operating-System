import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, Briefcase, Camera, History, Pencil, User } from 'lucide-react';
import { teacherGetProfile, teacherUpdateProfile } from '../../api/staff/teacher';
import { PATHS } from '../../routes/paths';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/Tabs';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/Dialog';
import { fadeSlideUp } from '../../motion/presets';

function ProfileRow({ label, value }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
      <span className="text-fg-muted">{label}</span>
      <span className="font-medium text-fg-primary">{value}</span>
    </div>
  );
}

export default function StaffProfile() {
  const { notify } = usePremiumNotification();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('personal');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({});
  const [photoPreview, setPhotoPreview] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const navigate = useNavigate();

  const activeCriteria = profile?.grading_criteria;
  const criteriaLabels = activeCriteria?.labels || {};

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const profileData = await teacherGetProfile();
        setProfile(profileData);
        setFormData({ ...profileData, current_password: '' });
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleInputChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const submissionData = { ...formData };
      if (selectedFile) {
        submissionData.profile_picture = selectedFile;
      }

      await teacherUpdateProfile(submissionData);
      const { current_password, ...persistedFormData } = formData;
      void current_password;

      setProfile((prev) => ({
        ...prev,
        ...persistedFormData,
        photo_url: photoPreview || prev.photo_url,
      }));

      setFormData((prev) => ({ ...prev, current_password: '' }));
      setSelectedFile(null);
      setIsModalOpen(false);
      notify('Profile updated successfully!', 'success');
    } catch (err) {
      notify(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Error loading profile"
          description={error || 'Unable to retrieve staff profile.'}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim();
  const initials = `${profile.first_name?.[0] || ''}${profile.last_name?.[0] || ''}` || 'S';

  return (
    <motion.main
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-5xl space-y-6"
    >
      <PageHeader
        eyebrow={`Staff · ${profile.department || 'Faculty'}`}
        title={fullName || profile.username}
        description={`${profile.employee_id || '—'} · ${profile.email || ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setIsModalOpen(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Details</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(PATHS.STAFF.AUDIT_LOG)}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Audit Log</span>
            </Button>
          </div>
        }
      />

      {/* Profile Identity Banner */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-5 p-6">
          <div className="relative h-20 w-20 shrink-0">
            {photoPreview || profile.photo_url ? (
              <img
                src={photoPreview || profile.photo_url}
                alt={fullName}
                className="h-full w-full rounded-2xl border border-border-subtle object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-2xl border border-border-subtle bg-accent-soft font-display text-2xl font-bold text-accent">
                {initials}
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              aria-label="Update profile photo"
              className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface-raised text-fg-primary shadow-sm transition-colors hover:bg-accent hover:text-fg-inverse"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">{profile.employee_id}</Badge>
              {profile.hire_date && (
                <Badge variant="default">
                  Since {new Date(profile.hire_date).getFullYear()}
                </Badge>
              )}
            </div>
            <p className="text-sm text-fg-muted">{profile.email}</p>
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="personal">
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Personal Info</span>
          </TabsTrigger>
          <TabsTrigger value="work">
            <Briefcase className="h-4 w-4" aria-hidden="true" />
            <span>Work Details</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <Card>
            <CardContent className="space-y-3 p-6">
              <h2 className="font-display text-base font-semibold text-fg-primary">
                Identity Information
              </h2>
              <div className="divide-y divide-border-subtle">
                <ProfileRow
                  label="Full Name"
                  value={`${profile.first_name || ''} ${profile.other_names || ''} ${
                    profile.last_name || ''
                  }`.trim()}
                />
                <ProfileRow label="Username" value={profile.username} />
                <ProfileRow label="Official Email" value={profile.email} />
                <ProfileRow
                  label="Primary Phone"
                  value={profile.phone_number || 'Not Provided'}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="work">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardContent className="space-y-3 p-6">
                <h2 className="font-display text-base font-semibold text-fg-primary">
                  Employment Details
                </h2>
                <div className="divide-y divide-border-subtle">
                  <ProfileRow label="Employee ID" value={profile.employee_id} />
                  <ProfileRow label="Department" value={profile.department} />
                  {profile.hire_date && (
                    <ProfileRow
                      label="Hired"
                      value={new Date(profile.hire_date).toLocaleDateString()}
                    />
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 p-6">
                <h2 className="font-display text-base font-semibold text-fg-primary">
                  Active Grading System
                </h2>
                <div className="divide-y divide-border-subtle">
                  <ProfileRow
                    label="Scheme"
                    value={activeCriteria?.name || 'Standard Scheme'}
                  />
                  {profile.active_term && (
                    <ProfileRow
                      label="Term"
                      value={`${profile.active_term.term} ${
                        profile.active_term.year ? `(${profile.active_term.year})` : ''
                      }`}
                    />
                  )}
                  <ProfileRow
                    label={criteriaLabels.test_1 || 'Test 1'}
                    value={activeCriteria?.test_1_max ?? 15}
                  />
                  <ProfileRow
                    label={criteriaLabels.group_work || 'Group Work'}
                    value={activeCriteria?.group_work_max ?? 15}
                  />
                  <ProfileRow
                    label={criteriaLabels.test_2 || 'Test 2'}
                    value={activeCriteria?.test_2_max ?? 15}
                  />
                  <ProfileRow
                    label={criteriaLabels.project_work || 'Project Work'}
                    value={activeCriteria?.project_work_max ?? 15}
                  />
                  <ProfileRow
                    label={criteriaLabels.exam_score || 'Exam'}
                    value={activeCriteria?.exam_max ?? 100}
                  />
                  <ProfileRow
                    label="Weighting"
                    value={`${activeCriteria?.ca_weightage ?? 50}% CA / ${
                      activeCriteria?.exam_weightage ?? 50
                    }% Exam`}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit Profile Dialog */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Profile Details</DialogTitle>
            <DialogDescription>
              Update your contact details and institutional photo.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/60 p-4">
              {photoPreview || profile.photo_url ? (
                <img
                  src={photoPreview || profile.photo_url}
                  alt="Preview"
                  className="h-16 w-16 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-accent-soft font-display text-xl font-bold text-accent">
                  {initials}
                </div>
              )}
              <div className="space-y-1">
                <Button asChild variant="secondary" size="sm">
                  <label htmlFor="profile-upload" className="cursor-pointer">
                    Choose New Photo
                  </label>
                </Button>
                <input
                  id="profile-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <p className="text-xs text-fg-muted">JPG, PNG or GIF. Max 2MB.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">
                  Official Email
                </label>
                <Input
                  name="email"
                  type="email"
                  value={formData.email || ''}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">
                  Institutional Handle
                </label>
                <Input
                  name="username"
                  value={formData.username || ''}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">First Name</label>
                <Input
                  name="first_name"
                  value={formData.first_name || ''}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">Last Name</label>
                <Input
                  name="last_name"
                  value={formData.last_name || ''}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">Other Names</label>
                <Input
                  name="other_names"
                  value={formData.other_names || ''}
                  onChange={handleInputChange}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-fg-secondary">
                  Phone Number
                </label>
                <Input
                  name="phone_number"
                  value={formData.phone_number || ''}
                  onChange={handleInputChange}
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-border-subtle pt-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-fg-primary">
                  Security &amp; Credentials
                </h3>
                <p className="text-xs text-fg-muted">
                  Current password is required to verify identity for email or username changes.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-fg-secondary">
                    Current Password
                  </label>
                  <Input
                    name="current_password"
                    type="password"
                    value={formData.current_password || ''}
                    onChange={handleInputChange}
                    placeholder="Verify your identity"
                    required={
                      formData.email !== profile.email || formData.username !== profile.username
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-fg-secondary">
                    New Password (Optional)
                  </label>
                  <Input type="password" placeholder="Enter new password" disabled />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving} disabled={saving}>
                {saving ? 'Saving Changes...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </motion.main>
  );
}
