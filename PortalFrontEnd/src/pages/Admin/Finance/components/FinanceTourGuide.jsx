import React from 'react';
import { Joyride, STATUS } from 'react-joyride';
import { useThemeStore } from '../../../../store/themeStore';
import { useAuth } from '../../../../hooks/useAuth';
import { motion, AnimatePresence } from 'framer-motion';
import { Info, CheckCircle2, ChevronRight, ChevronLeft, X } from 'lucide-react';
import '../../AdminFinance.css';

const CustomTooltip = ({
    index,
    step,
    backProps,
    closeProps,
    primaryProps,
    tooltipProps,
    isLastStep,
}) => {
    return (
        <div 
            {...tooltipProps} 
            className="tour-custom-tooltip"
        >
            {/* Top color bar */}
            <div className="tour-tooltip-top-bar" />
            
            <button 
                {...closeProps}
                className="tour-tooltip-close"
                aria-label="Close Tour"
            >
                <X size={16} />
            </button>

            <div className="tour-tooltip-content">
                <div className="tour-tooltip-header">
                    <span className="tour-tooltip-step-badge">
                        Step {index + 1}
                    </span>
                    <h3 className="tour-tooltip-title">{step.title}</h3>
                    <p className="tour-tooltip-desc">
                        {step.content}
                    </p>
                </div>

                {step.whyItMatters && (
                    <div className="tour-tooltip-matter-box">
                        <div className="tour-tooltip-matter-header">
                            <CheckCircle2 size={14} />
                            <span>Why it matters</span>
                        </div>
                        <p className="tour-tooltip-matter-text">
                            {step.whyItMatters}
                        </p>
                    </div>
                )}

                {step.helpfulTip && (
                    <div className="tour-tooltip-tip-box">
                        <Info size={16} />
                        <p className="tour-tooltip-tip-text">
                            <span>Tip:</span> {step.helpfulTip}
                        </p>
                    </div>
                )}

                <div className="tour-tooltip-footer">
                    {index > 0 ? (
                        <button
                            {...backProps}
                            className="tour-tooltip-back-btn"
                        >
                            <ChevronLeft size={16} />
                            Back
                        </button>
                    ) : (
                        <div />
                    )}

                    <button
                        {...primaryProps}
                        className="tour-tooltip-next-btn"
                    >
                        {isLastStep ? 'Finish' : 'Next'}
                        {!isLastStep && <ChevronRight size={16} />}
                    </button>
                </div>
            </div>
        </div>
    );
};

const FinanceTourGuide = ({ run, setRun }) => {
    const { user } = useAuth();
    const { theme } = useThemeStore();
    const isDark = theme !== 'light';

    const handleJoyrideCallback = (data) => {
        const { status } = data;
        const finishedStatuses = [STATUS.FINISHED, STATUS.SKIPPED];
        
        if (finishedStatuses.includes(status)) {
            setRun(false);
            localStorage.setItem('genesis_finance_tour_completed', 'true');
        }
    };

    const firstName = user?.first_name || 'there';

    const steps = [
        {
            target: '.tour-admin-header',
            title: `Welcome, ${firstName}!`,
            content: "This is your school's Finance Workspace. Here you can collect school fees, track payments, print receipts, and monitor the school's income.",
            whyItMatters: "Everything you need to run the school's finances is located in one secure place.",
            helpfulTip: "You can always trigger this tour again using the 'Take a Tour' button.",
            disableBeacon: true,
            placement: 'bottom',
        },
        {
            target: '.tour-setup-widget',
            title: 'School Setup',
            content: "Follow this simple checklist to get started. You'll set up your school fee structures, link your bank or Mobile Money accounts, and configure your academic year.",
            whyItMatters: "Completing these steps ensures the system is ready to generate bills and receive payments.",
            helpfulTip: "Don't worry if you skip a step, you can always come back to this list.",
            placement: 'bottom',
        },
        {
            target: '.tour-module-grid',
            title: 'Explore the Finance Workspace',
            content: "These tiles represent the different finance apps. Open 'Student Finance' to create bills and collect fees, or 'Payments' to view all money received by the school.",
            whyItMatters: "We organize tasks into specific apps to keep your workspace clean and focused.",
            helpfulTip: "You will only see the apps that your role has permission to access.",
            placement: 'top',
        },
        {
            target: '.tour-student-finance-tile',
            title: 'Complete Your First Task',
            content: "Ready to dive in? Click on the Student Finance app to create your first fee structure, generate a student bill, and record a payment.",
            whyItMatters: "The best way to learn is by doing. Try creating a fee structure for the current term.",
            helpfulTip: "The system runs the accounting in the background, so you can focus purely on school operations.",
            placement: 'auto',
        },
        {
            target: 'body',
            title: "You're Ready!",
            content: "Congratulations! Your Finance Workspace is ready. Feel free to explore the apps, check out the Reports, or start collecting school fees.",
            whyItMatters: "You now have the tools to efficiently manage and track all school income.",
            helpfulTip: "Look out for the 'Need Help?' panel on any page if you get stuck.",
            placement: 'center',
        }
    ];

    return (
        <Joyride
            callback={handleJoyrideCallback}
            continuous
            hideCloseButton
            run={run}
            scrollToFirstStep
            showProgress={false}
            showSkipButton
            steps={steps}
            tooltipComponent={CustomTooltip}
            styles={{
                options: {
                    arrowColor: isDark ? '#1e293b' : '#ffffff',
                    overlayColor: 'rgba(0, 0, 0, 0.65)',
                    zIndex: 1000,
                }
            }}
        />
    );
};

export default FinanceTourGuide;
