import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, Layers, RefreshCw, Zap, ShieldCheck, Info } from 'lucide-react';
import useAcademicStore from '../../store/academicStore';
import PremiumButton from '../Common/PremiumButton';

const InstitutionalFocusBar = () => {
    const { 
        focusYearId, focusYearLabel, 
        focusTermId, focusTermLabel,
        activeYearId, activeTermId,
        availableYears, availableTerms,
        setFocusYear, setFocusTerm,
        resetToActive, hydrateFocus,
        isLoading
    } = useAcademicStore();

    useEffect(() => {
        hydrateFocus();
    }, []);

    const today = new Date();
    const isYearDisabled = (y) => {
        if (!y) return false;
        if (y.year_status === 'ARCHIVED') return true;
        if (y.starts_at) {
            const s = new Date(y.starts_at);
            return s > today;
        }
        return false;
    };

    const isTermDisabled = (t) => {
        if (!t) return false;
        if (t.is_locked || t.ended_at) return true;
        if (t.starts_on) {
            const s = new Date(t.starts_on);
            return s > today;
        }
        return false;
    };

    const isSynchronized = focusYearId === activeYearId && focusTermId === activeTermId;

    return (
        <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="academic-focus-bar"
        >
            <div className="focus-bar-inner">
                {/* Status Indicator */}
                <div className="focus-status">
                    <div className={`status-node ${isSynchronized ? 'synchronized' : 'inspected'}`}>
                        {isSynchronized ? <ShieldCheck className="icon-sm" /> : <Layers className="icon-sm" />}
                    </div>
                    <div className="status-text">
                        <span className="status-label">{isSynchronized ? 'Institutional Live View' : 'Historical Analysis Mode'}</span>
                        <span className="status-value">{focusYearLabel} • {focusTermLabel}</span>
                    </div>
                </div>

                <div className="focus-controls">
                    {/* Year Selector (guarded) */}
                    <div className="focus-select-group">
                        <label><Calendar className="icon-xs" /> Academic Year</label>
                        <select
                            value={focusYearId || ''}
                            onChange={(e) => setFocusYear(parseInt(e.target.value))}
                            className="focus-select"
                        >
                            {availableYears.map(y => (
                                <option
                                    key={y.id}
                                    value={y.id}
                                    disabled={isYearDisabled(y)}
                                    title={isYearDisabled(y) ? (y.year_status === 'ARCHIVED' ? 'Archived year' : 'Not yet started') : ''}
                                >
                                    {y.year} {y.is_active ? '(Active)' : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Term Display: show as static label (no dropdown) */}
                    <div className="focus-select-group focus-static-group">
                        <label><Zap className="icon-xs" /> Operating Term</label>
                        <div className="focus-static-value">{focusTermLabel || 'N/A'}</div>
                    </div>

                    {!isSynchronized && (
                        <PremiumButton 
                            variant="glass" 
                            size="sm" 
                            onClick={resetToActive}
                            className="sync-trigger"
                        >
                            <RefreshCw className={`icon-xs u-mr-2 ${isLoading ? 'u-animate-spin' : ''}`} />
                            Reset to Active
                        </PremiumButton>
                    )}
                </div>
            </div>

            <AnimatePresence>
                {!isSynchronized && (
                    <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="focus-warning-ribbon"
                    >
                        <Info className="icon-xs u-mr-2" />
                        <span>You are currently viewing data for a historical or future period. Creation of new records may be restricted or contextually isolated.</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default InstitutionalFocusBar;
