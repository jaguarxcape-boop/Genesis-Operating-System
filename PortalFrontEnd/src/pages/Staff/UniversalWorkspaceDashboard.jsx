import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';
import { apiGet } from '../../api/auth/client';
import HeroWidget from '../../components/Dashboard/Widgets/HeroWidget';
import TimetableWidget from '../../components/Dashboard/Widgets/TimetableWidget';
import PrioritiesWidget from '../../components/Dashboard/Widgets/PrioritiesWidget';
import OperationalSnapshotWidget from '../../components/Dashboard/Widgets/OperationalSnapshotWidget';
import AlertsWidget from '../../components/Dashboard/Widgets/AlertsWidget';
import QuickActionsWidget from '../../components/Dashboard/Widgets/QuickActionsWidget';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { fadeSlideUp } from '../../motion/presets';
import './UniversalWorkspaceDashboard.css';

export default function UniversalWorkspaceDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        setLoading(true);
        const res = await apiGet('/dashboard/');
        setData(res);
      } catch (err) {
        setError(err?.message || 'Failed to load workspace dashboard.');
      } finally {
        setLoading(false);
      }
    };
    fetchDashboard();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Unable to load Operational Workspace"
          description={error || 'No workspace data returned.'}
          action={
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Retry Session
            </Button>
          }
        />
      </div>
    );
  }

  const widgets = data.widgets || {};
  const permissions = data.permissions || {
    can_write: false,
    can_approve: false,
    can_export: true,
    read_only: true,
  };

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="universal-workspace-dashboard space-y-6"
    >
      <HeroWidget data={widgets.hero} readOnly={permissions.read_only} />
      <AlertsWidget data={widgets.alerts} />
      <PrioritiesWidget data={widgets.priorities} readOnly={permissions.read_only} />

      <section className="workspace-section space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-fg-muted">
          Operational Snapshot KPIs
        </h3>
        <OperationalSnapshotWidget data={widgets.snapshot} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <QuickActionsWidget data={widgets.quick_actions} readOnly={permissions.read_only} />
        </div>
        <div className="min-w-0">
          <TimetableWidget data={widgets.timetable} />
        </div>
      </div>
    </motion.div>
  );
}
