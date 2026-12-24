import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MoveLeft, HelpCircle } from 'lucide-react';
import { useTitle } from '../../hooks/useTitle';
import { PATHS } from '../../routes/paths';
import { fadeSlideUp } from '../../motion/presets';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

export default function NotFound({
  homePath = PATHS.COMMON.DASHBOARD,
  homeLabel = 'Return to Dashboard',
  embedded = false,
} = {}) {
  useTitle('Page Not Found');
  const navigate = useNavigate();

  return (
    <div className={`flex items-center justify-center bg-canvas px-4 py-12 ${embedded ? 'min-h-[60vh]' : 'min-h-screen'}`}>
      <motion.div
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="w-full max-w-md"
      >
        <Card className="border-border-subtle bg-surface text-center shadow-overlay">
          <CardContent className="flex flex-col items-center gap-4 p-8">
            <span className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-accent">
              Error 404
            </span>
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <HelpCircle className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-fg-primary">
                Page Not Found
              </h1>
              <p className="text-sm leading-relaxed text-fg-muted">
                The requested resource could not be found or has been moved to a new location.
              </p>
            </div>
            <Button
              className="mt-2 w-full sm:w-auto"
              onClick={() => navigate(homePath)}
            >
              <MoveLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {homeLabel}
            </Button>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
