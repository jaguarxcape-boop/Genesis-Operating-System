import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, X, ChevronRight, Info } from 'lucide-react';
import '../../AdminFinance.css';
import { Link } from 'react-router-dom';
import { useThemeStore } from '../../../../store/themeStore';

const NeedHelpPanel = ({ purpose, commonTasks, helpfulTip, helpContent }) => {
    const [isOpen, setIsOpen] = useState(false);
    const { theme } = useThemeStore();
    const isDark = theme !== 'light';

    return (
        <>
            {/* Floating Trigger Button */}
            <motion.button
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => setIsOpen(true)}
                className="need-help-btn"
            >
                <HelpCircle size={20} />
                <span className="need-help-btn-text">Need Help?</span>
            </motion.button>

            {/* Slide-over Panel */}
            <AnimatePresence>
                {isOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsOpen(false)}
                            className="need-help-overlay"
                        />
                        <motion.div
                            initial={{ x: '100%', opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            exit={{ x: '100%', opacity: 0 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className={`need-help-drawer ${isDark ? 'dark' : 'light'}`}
                        >
                            <div className="need-help-header">
                                <div className="need-help-title-group">
                                    <div className="need-help-title-icon">
                                        <HelpCircle size={20} />
                                    </div>
                                    <h2 className={`need-help-title ${isDark ? 'dark' : 'light'}`}>
                                        Need Help?
                                    </h2>
                                </div>
                                <button 
                                    onClick={() => setIsOpen(false)}
                                    className={`need-help-close-btn ${isDark ? 'dark' : 'light'}`}
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="need-help-content">
                                {/* Purpose */}
                                <div>
                                    <h3 className={`need-help-section-title ${isDark ? 'dark' : 'light'}`}>
                                        Purpose
                                    </h3>
                                    <p className={`need-help-text ${isDark ? 'dark' : 'light'}`}>
                                        {purpose}
                                    </p>
                                </div>

                                {helpContent && (
                                    <div className="need-help-rich-content">
                                        {helpContent}
                                    </div>
                                )}

                                {/* Common Tasks */}
                                {commonTasks && commonTasks.length > 0 && (
                                    <div>
                                        <h3 className={`need-help-section-title ${isDark ? 'dark' : 'light'}`}>
                                            Common Tasks
                                        </h3>
                                        <ul className="need-help-task-list">
                                            {commonTasks.map((task, idx) => {
                                                const isObject = typeof task === 'object' && task !== null;
                                                const label = isObject ? task.label : task;
                                                const path = isObject ? task.path : null;

                                                const content = (
                                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flex: 1, padding: path ? '0.25rem 0' : 0 }}>
                                                        <ChevronRight size={16} className="need-help-task-icon" style={{ marginTop: '0.2rem', color: path ? '#3b82f6' : 'inherit' }} />
                                                        <span className={`need-help-text ${isDark ? 'dark' : 'light'} ${path ? 'hover:text-blue-400 transition-colors' : ''}`} style={{ color: path ? '#60a5fa' : 'inherit' }}>
                                                            {label}
                                                        </span>
                                                    </div>
                                                );

                                                return (
                                                    <li key={idx} className="need-help-task-item" style={{ cursor: path ? 'pointer' : 'default' }}>
                                                        {path ? (
                                                            <Link to={path} onClick={() => setIsOpen(false)} style={{ textDecoration: 'none', display: 'block', width: '100%' }}>
                                                                {content}
                                                            </Link>
                                                        ) : (
                                                            content
                                                        )}
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}

                                {/* Helpful Tip */}
                                {helpfulTip && (
                                    <div className={`need-help-tip-box ${isDark ? 'dark' : 'light'}`}>
                                        <div className="need-help-tip-header">
                                            <Info size={16} />
                                            <span>Helpful Tip</span>
                                        </div>
                                        <p className={`need-help-tip-text ${isDark ? 'dark' : 'light'}`}>
                                            {helpfulTip}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
};

export default NeedHelpPanel;
