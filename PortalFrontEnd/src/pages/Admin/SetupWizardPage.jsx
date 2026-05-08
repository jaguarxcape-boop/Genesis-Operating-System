import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import SetupWizard from '../../components/Admin/SetupWizard';
import { useAuthStore } from '../../store/authStore';
import { PATHS } from '../../routes/paths';

export default function SetupWizardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setSetupComplete } = useAuthStore();
  const initialStep = location.state?.initialStep || 1;

  const handleSetupComplete = () => {
    // When setup completes, globally record the state and navigate to the dashboard
    setSetupComplete(true);
    navigate(PATHS.ADMIN.DASHBOARD, { replace: true });
  };

  return (
    <div className="u-min-h-screen u-flex u-flex-col u-justify-center u-items-center" style={{ background: 'var(--bg-main)' }}>
      <SetupWizard initialStep={initialStep} onComplete={handleSetupComplete} />
    </div>
  );
}





