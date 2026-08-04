import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const InfoTooltip = ({ text }) => {
    const [isVisible, setIsVisible] = useState(false);

    return (
        <div 
            className="relative inline-flex items-center justify-center ml-2"
            onMouseEnter={() => setIsVisible(true)}
            onMouseLeave={() => setIsVisible(false)}
        >
            <HelpCircle className="w-4 h-4 text-blue-400/70 hover:text-blue-400 cursor-help transition-colors" />
            
            <AnimatePresence>
                {isVisible && (
                    <motion.div
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 5 }}
                        transition={{ duration: 0.2 }}
                        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 z-50 rounded-xl pointer-events-none"
                        style={{
                            background: 'rgba(17, 24, 39, 0.95)',
                            backdropFilter: 'blur(12px)',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
                        }}
                    >
                        <p className="text-xs text-blue-100 leading-relaxed m-0 font-medium tracking-wide">
                            {text}
                        </p>
                        {/* Triangle pointer */}
                        <div 
                            className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4"
                            style={{
                                background: 'rgba(17, 24, 39, 0.95)',
                                borderBottom: '1px solid rgba(59, 130, 246, 0.3)',
                                borderRight: '1px solid rgba(59, 130, 246, 0.3)',
                                transform: 'rotate(45deg)',
                            }}
                        />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default InfoTooltip;
