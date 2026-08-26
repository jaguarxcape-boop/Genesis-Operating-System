import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { User, Mail, Phone, MapPin, Map, AlertCircle, ShieldCheck, BookOpen, Megaphone, Wallet, ArrowRight } from 'lucide-react';
import Swal from 'sweetalert2';
import { motion, AnimatePresence } from 'framer-motion';
import GenesisLogo from '../../components/GenesisLogo';
import { PATHS } from '../../routes/paths';
import '../Auth/Login.css'; // Inherit premium base styles
import './Ambassador.css';  // Ambassador specific overrides

const AmbassadorApplication = () => {
    const navigate = useNavigate();
    const { notify } = usePremiumNotification();
    const [isLoading, setIsLoading] = useState(false);
    const [localError, setLocalError] = useState(null);
    const [localSuccess, setLocalSuccess] = useState(null);
    const [isSubmitted, setIsSubmitted] = useState(false);
    
    const formRef = useRef(null);
    const isFirstRender = useRef(true);

    // Desktop users start at Step 1 (form) since they see the pitch on the right.
    // Mobile users start at Step 0 (pitch) since the right side is hidden.
    const isDesktop = window.innerWidth > 900;
    const [currentStep, setCurrentStep] = useState(0);

    // Scroll form into view when currentStep changes (except on first mount)
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        if (formRef.current) {
            formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [currentStep]);
    
    const [formData, setFormData] = useState({
        first_name: '',
        last_name: '',
        email: '',
        phone_number: '',
        region: '',
        location: ''
    });

    const handleNext = (e) => {
        if (e) e.preventDefault();
        
        if (currentStep === 1) {
            if (!formData.first_name || !formData.last_name) {
                setLocalError("Please fill out your first and last name.");
                return;
            }
        }
        if (currentStep === 2) {
            if (!formData.email || !formData.phone_number) {
                setLocalError("Please fill out your email and phone number.");
                return;
            }
        }
        setLocalError(null);
        setCurrentStep(prev => prev + 1);
    };

    const prevStep = () => {
        setLocalError(null);
        if (currentStep > 0) setCurrentStep(prev => prev - 1);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        setLocalError(null);
        setLocalSuccess(null);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setLocalError(null);

        try {
            const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
            const res = await fetch(`${API_BASE_URL}/api/ambassadors/register/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const data = await res.json();
            if (!res.ok) {
                const errorMsg = Object.values(data).flat().join(' ');
                throw new Error(errorMsg || 'Registration failed');
            }

            notify('Application submitted successfully!', 'success');
            setIsSubmitted(true);
            
        } catch (error) {
            setLocalError(error.message);
            Swal.fire({
                icon: 'error',
                title: 'Application Error',
                text: error.message,
                confirmButtonColor: '#007BFF',
                background: '#111827',
                color: '#fff',
            });
            notify(error.message, 'error');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-page-premium">
            {/* Top Navigation Header */}
            <div className="ambassador-header">
                <Link to={PATHS.MARKETING.HOME} className="ambassador-logo-link">
                    <GenesisLogo className="ambassador-logo" />
                </Link>
                <Link to={PATHS.AUTH.LOGIN} className="ambassador-header-link hide-on-mobile" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontWeight: '500', transition: 'color 0.2s', fontSize: '0.95rem' }}>
                    Sign in to Dashboard
                </Link>
            </div>

            {/* Background Watermark Layer - Subtly increased visibility but remains strictly behind content */}
            <div className="login-watermark-layer ambient-float" style={{ opacity: 0.15, pointerEvents: 'none', zIndex: 0 }}>
                <GenesisLogo className="watermark-logo" width="450px" height="auto" />
            </div>

            <div className="login-split-layout">
                {/* Left Side: Registration Form */}
                <div className="login-form-side ambassador-form-side">
                    <div className="login-container-premium animate-on-load-left">
                      

                        {isSubmitted ? (
                            <div className="success-confirmation" style={{ textAlign: 'center', padding: '1rem' }}>
                                <ShieldCheck size={48} color="var(--success-color)" style={{ margin: '0 auto 1rem auto' }} />
                                <h2 style={{ marginBottom: '1rem', color: 'var(--text-primary)' }}>Application Received!</h2>
                                <p style={{ color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                                    Thank you for applying to the Genesis OS Ambassador Program. Your application is currently under review.
                                </p>
                                <p style={{ color: 'var(--text-secondary)', lineHeight: '1.6', marginTop: '1rem' }}>
                                    You will be contacted shortly via the <strong>email</strong> and <strong>phone number</strong> you provided once you are approved.
                                </p>
                                <button className="login-button premium-btn ambassador-return-btn" onClick={() => navigate(PATHS.MARKETING.HOME)}>
                                    Return to Home
                                </button>
                            </div>
                        ) : (
                            <>
                            <form ref={formRef} className="login-form" onSubmit={handleSubmit}>
                                {localError && (
                                    <div className="error-message">
                                        <AlertCircle size={16} style={{ flexShrink: 0 }} />
                                        <span>{localError}</span>
                                    </div>
                                )}

                                {localSuccess && (
                                    <div className="success-message">
                                        <ShieldCheck size={16} style={{ flexShrink: 0 }} />
                                        <span>{localSuccess}</span>
                                    </div>
                                )}

                                {currentStep > 0 && (
                                     <div className="wizard-progress">
                                         <h1 style={{ fontSize: 'clamp(1.5rem, 8vw, 2rem)', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '1.25rem', textAlign: 'center' }}>
                                             Become an Ambassador
                                         </h1>
                                         <div className="progress-bar-bg" style={{ height: '4px', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '2px', marginBottom: '1.5rem', display: 'flex', overflow: 'hidden' }}>
                                             <motion.div 
                                                 className="progress-bar-fill"
                                                 initial={{ width: '33%' }}
                                                 animate={{ width: `${(currentStep / 3) * 100}%` }}
                                                 transition={{ duration: 0.3 }}
                                                 style={{ height: '100%', backgroundColor: '#007BFF', borderRadius: '2px' }}
                                             />
                                         </div>
                                         <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                                            <span>Step {currentStep} of 3</span>
                                            <span>{currentStep === 1 ? 'Personal Details' : currentStep === 2 ? 'Contact Info' : 'Location'}</span>
                                        </div>
                                    </div>
                                )}

                                <AnimatePresence mode="wait">
                                    {currentStep === 0 && (
                                        <motion.div
                                            key="step0"
                                            initial={{ opacity: 0, x: 20 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: -20 }}
                                            transition={{ duration: 0.2 }}
                                            style={{ textAlign: 'center', padding: '0', marginTop: '-1rem' }}
                                        >
                                            <div className="feature-icon-box" style={{ margin: '0 auto 1.5rem auto', display: 'flex', justifyContent: 'center' }}>
                                                <Megaphone size={48} color="#007BFF" />
                                            </div>
                                            <h1 style={{ fontSize: 'clamp(1.5rem, 8vw, 2rem)', fontWeight: '700', color: 'var(--text-primary)' }}>
                                                Become an Ambassador
                                            </h1>
                                            <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: '1.6', marginTop: '1rem', maxWidth: '380px', margin: '1rem auto 0 auto' }}>
                                                Partner with Genesis OS, bring schools on board, and earn up to <strong style={{ color: '#007BFF', fontSize: '1.05em' }}>500 GHS</strong> for every successful referral.
                                            </p>
                                        </motion.div>
                                    )}
   
                                    {currentStep === 1 && (
                                    <motion.div
                                        key="step1"
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: -20 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        <div className="form-grid-2">
                                            <div className="form-group premium-input-group">
                                                <label>First Name</label>
                                                <div className="input-with-icon">
                                                    <User size={18} className="input-icon" />
                                                    <input required type="text" name="first_name" value={formData.first_name} onChange={handleChange} placeholder="First name" disabled={isLoading} />
                                                </div>
                                            </div>
                                            <div className="form-group premium-input-group">
                                                <label>Last Name</label>
                                                <div className="input-with-icon">
                                                    <User size={18} className="input-icon" />
                                                    <input required type="text" name="last_name" value={formData.last_name} onChange={handleChange} placeholder="Last name" disabled={isLoading} />
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}

                                {currentStep === 2 && (
                                    <motion.div
                                        key="step2"
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: -20 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        <div className="form-group premium-input-group" style={{ marginBottom: '1rem' }}>
                                            <label>Email Address</label>
                                            <div className="input-with-icon">
                                                <Mail size={18} className="input-icon" />
                                                <input required type="email" name="email" value={formData.email} onChange={handleChange} placeholder="Enter your email" disabled={isLoading} />
                                            </div>
                                            <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>Notifications about your application status will be sent here.</small>
                                        </div>

                                        <div className="form-group premium-input-group">
                                            <label>Phone Number</label>
                                            <div className="input-with-icon">
                                                <Phone size={18} className="input-icon" />
                                                <input required type="text" name="phone_number" value={formData.phone_number} onChange={handleChange} placeholder="e.g. 024XXXXXXX" disabled={isLoading} />
                                            </div>
                                            <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>We will contact you via this number for approval.</small>
                                        </div>
                                    </motion.div>
                                )}

                                {currentStep === 3 && (
                                    <motion.div
                                        key="step3"
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: -20 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        <div className="form-grid-2">
                                            <div className="form-group premium-input-group">
                                                <label>Region</label>
                                                <div className="input-with-icon">
                                                    <Map size={18} className="input-icon" />
                                                    <select 
                                                        required 
                                                        name="region" 
                                                        value={formData.region} 
                                                        onChange={handleChange} 
                                                        disabled={isLoading}
                                                    >
                                                        <option value="" disabled>Select Region</option>
                                                        <option value="Greater Accra">Greater Accra</option>
                                                        <option value="Ashanti">Ashanti</option>
                                                        <option value="Central">Central</option>
                                                        <option value="Eastern">Eastern</option>
                                                        <option value="Western">Western</option>
                                                        <option value="Northern">Northern</option>
                                                        <option value="Volta">Volta</option>
                                                        <option value="Upper East">Upper East</option>
                                                        <option value="Upper West">Upper West</option>
                                                        <option value="Bono">Bono</option>
                                                        <option value="Bono East">Bono East</option>
                                                        <option value="Ahafo">Ahafo</option>
                                                        <option value="Savannah">Savannah</option>
                                                        <option value="North East">North East</option>
                                                        <option value="Oti">Oti</option>
                                                        <option value="Western North">Western North</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="form-group premium-input-group">
                                                <label>Location</label>
                                                <div className="input-with-icon">
                                                    <MapPin size={18} className="input-icon" />
                                                    <input required type="text" name="location" value={formData.location} onChange={handleChange} placeholder="City / Town" disabled={isLoading} />
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                                <div className="login-actions" style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem' }}>
                                    {currentStep > 0 && (
                                        <button type="button" onClick={prevStep} disabled={isLoading} className="login-button premium-btn" style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid rgba(255,255,255,0.1)' }}>
                                            Back
                                        </button>
                                    )}
                                    
                                    {currentStep === 0 ? (
                                        <button key="start-btn" type="button" onClick={handleNext} className="login-button premium-btn ambassador-submit-btn" style={{ flex: 2, display: 'flex', justifyContent: 'center' }}>
                                            Start Application <ArrowRight size={16} style={{ marginLeft: '0.5rem' }} />
                                        </button>
                                    ) : currentStep < 3 ? (
                                        <button key="next-btn" type="button" onClick={handleNext} className="login-button premium-btn ambassador-submit-btn" style={{ flex: 2, display: 'flex', justifyContent: 'center' }}>
                                            Next Step <ArrowRight size={16} style={{ marginLeft: '0.5rem' }} />
                                        </button>
                                    ) : (
                                        <button key="submit-btn" type="submit" disabled={isLoading} className="login-button premium-btn ambassador-submit-btn" style={{ flex: 2 }}>
                                            {isLoading ? 'Submitting...' : 'Submit Application'}
                                        </button>
                                    )}
                                </div>

                            <div className="form-options" style={{ justifyContent: 'center', marginTop: '1.5rem' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>
                                    Already an Ambassador? <Link to={PATHS.AUTH.LOGIN} className="forgot-password">Sign in</Link>
                                </span>
                            </div>
                        </form>
                        </>
                        )}
                    </div>
                </div>

                {/* Right Side: Hero Content */}
                <div className="login-hero-side">
                    <div className="hero-content animate-on-load-right" style={{ padding: '1rem 2rem' }}>
                         
                        <h1 className="hero-title" style={{ fontSize: '2.2rem', marginBottom: '0.75rem' }}>
                            Become a <br/>
                            <span className="text-highlight">Genesis OS</span> Ambassador.
                        </h1>
                        <p className="hero-subtitle" style={{ fontSize: '1rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                            Use your influence and marketing skills to pitch our premier school management software. Partner with us, bring schools on board, and get rewarded for every successful referral.
                        </p>
                        
                        <div className="hero-features process-steps-container" style={{ gridTemplateColumns: '1fr', gap: '1.5rem', maxWidth: '450px' }}>
                            <div className="feature-item" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '1rem' }}>
                                <div className="feature-icon-box" style={{ marginBottom: 0, marginTop: '0.1rem' }}>
                                    <BookOpen size={24} color="#007BFF" />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: '1.1rem', marginBottom: '0.2rem' }}>1. Register & Train</h3>
                                    <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>Sign up below and learn how Genesis OS works to confidently pitch to schools.</p>
                                </div>
                            </div>
                            
                            <div className="feature-item" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '1rem' }}>
                                <div className="feature-icon-box" style={{ marginBottom: 0, marginTop: '0.2rem' }}>
                                    <Megaphone size={24} color="#f59e0b" />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: '1.1rem', marginBottom: '0.2rem' }}>2. Pitch & Demo</h3>
                                    <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>Present to schools. Conduct the demo yourself, or let our sales team handle it.</p>
                                </div>
                            </div>

                            <div className="feature-item" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: '1rem' }}>
                                <div className="feature-icon-box" style={{ marginBottom: 0, marginTop: '0.2rem' }}>
                                    <Wallet size={24} color="var(--success-color)" />
                                </div>
                                <div>
                                    <h3 style={{ fontSize: '1.1rem', marginBottom: '0.2rem' }}>3. Convert & Earn</h3>
                                    <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-secondary)' }}>Receive a commission of up to <strong style={{ color: '#007BFF' }}>500 GHS</strong> for every successful school subscription.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="login-footer-bar">
                <div className="footer-left">
                    &copy; {new Date().getFullYear()} Genesis OS. All rights reserved.
                </div>
                <div className="footer-right">
                    <Link to={PATHS.MARKETING.HOME} className="footer-link" style={{ textDecoration: 'none', color: 'inherit', fontWeight: '500' }}>
                        Return to Home
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default AmbassadorApplication;
