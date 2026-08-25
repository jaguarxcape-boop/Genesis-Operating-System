import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  School,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import LegalDocumentPage from './LegalDocumentPage';
import { PATHS } from '../../routes/paths';

const MotionDiv = motion.div;

export default function LandingLeadLegalModal({
  activeModal,
  closeModal,
  handleDeploy,
  formData,
  setFormData,
  isDeploying,
  isSuccess,
  submittedLead,
}) {
  return (
      <AnimatePresence>
        {activeModal !== 'none' && (
          <MotionDiv
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            onClick={closeModal}
          >
            <MotionDiv
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className={`modal-container ${activeModal === 'confirmation' ? 'confirmation-modal' : ''} ${activeModal?.startsWith?.('legal:') ? 'legal-document-modal' : ''}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="modal-close" onClick={closeModal}><X size={20} /></button>

              {activeModal === 'lead' && (
                <div className="modal-view">
                  <h2 className="modal-title">Book a School Demo</h2>
                  <p className="modal-subtitle">Leave your details and we will schedule a walkthrough.</p>
                  <form className="modal-form" onSubmit={handleDeploy}>
                    <div className="input-group">
                      <input
                        type="text"
                        placeholder="Legal School Name"
                        required
                        value={formData.schoolName}
                        onChange={(e) => setFormData({...formData, schoolName: e.target.value})}
                      />
                      <School className="input-icon" size={18} />
                    </div>

                    <div className="input-group input-group--select">
                      <select
                        required
                        value={formData.level}
                        onChange={(e) => setFormData({...formData, level: e.target.value})}
                        className="u-w-full"
                      >
                        <option value="">Institution Level</option>
                        <option value="early_childhood">Pre-School (Creche/Nursery/KG)</option>
                        <option value="primary">Primary Only (Basic 1-6)</option>
                        <option value="jhs">Junior High Only (JHS 1-3)</option>
                        <option value="basic">Basic School (Pre-School to JHS)</option>
                      </select>
                      <Layers className="input-icon" size={18} />
                      <ChevronDown className="select-chevron" size={16} />
                    </div>

                    <div className="input-group">
                      <input
                        type="email"
                        placeholder="Admin Email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({...formData, email: e.target.value})}
                      />
                      <Mail className="input-icon" size={18} />
                    </div>

                    <div className="input-group">
                      <input
                        type="tel"
                        placeholder="Phone Number"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({...formData, phone: e.target.value})}
                      />
                      <Phone className="input-icon" size={18} />
                    </div>

                    <div className="input-group">
                      <input
                        type="text"
                        placeholder="Location (City/Region)"
                        required
                        value={formData.location}
                        onChange={(e) => setFormData({...formData, location: e.target.value})}
                      />
                      <MapPin className="input-icon" size={18} />
                    </div>

                    {sessionStorage.getItem('genesis_referral_code') && (
                      <div className="input-group" style={{ opacity: 0.7 }}>
                        <input
                          type="text"
                          readOnly
                          value={`Referred by Code: ${sessionStorage.getItem('genesis_referral_code')}`}
                          title="This referral code was automatically applied."
                        />
                        <Sparkles className="input-icon" size={18} style={{ color: 'var(--primary-color)' }} />
                      </div>
                    )}

                    <button
                      type="submit"
                      className={`btn-primary u-w-full u-justify-center ${isDeploying ? 'u-opacity-50' : ''}`}
                      disabled={isDeploying}
                      style={{ marginTop: '1rem' }}
                    >
                      {isDeploying ? (
                        <><Sparkles size={18} className="loading" /> Booking Demo...</>
                      ) : (
                        <> Book a Demo <ArrowUpRight size={16} /></>
                      )}
                    </button>

                    <div className="modal-divider">OR</div>

                    <a
                      href={PATHS.EXTERNAL.WHATSAPP_DEMO}
                      className="btn-whatsapp u-w-full u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={18} />
                      Chat on WhatsApp
                    </a>
                  </form>
                </div>
              )}

              {activeModal?.startsWith?.('legal:') && (
                <div className="modal-view modal-legal">
                  {(() => {
                    const slug = activeModal.split(':')[1];
                    const overridePath = `/legal/${slug}`;
                    return <LegalDocumentPage overridePath={overridePath} embedded />;
                  })()}
                </div>
              )}

              {activeModal === 'confirmation' && isSuccess && (
                <div className="modal-view confirmation-view">
                  <div className="confirmation-icon-ring">
                    <ShieldCheck size={34} />
                  </div>
                  <h2 className="modal-title confirmation-title">Demo Request Received</h2>
                  <p className="modal-subtitle confirmation-subtitle">
                    We have received the demo request for {submittedLead?.schoolName || 'your school'}.
                    Our team will contact you within 24 hours to schedule a time.
                  </p>

                  <div className="confirmation-summary">
                    <div>
                      <span>School</span>
                      <strong>{submittedLead?.schoolName || 'Submitted school'}</strong>
                    </div>
                    <div>
                      <span>Contact</span>
                      <strong>{submittedLead?.email || 'Submitted email'}</strong>
                    </div>
                  </div>

                  <div className="confirmation-steps">
                    <div>
                      <CalendarDays size={18} />
                      <span>We will review your school profile</span>
                    </div>
                    <div>
                      <Phone size={18} />
                      <span>Follow-up call or WhatsApp confirmation</span>
                    </div>
                  </div>

                  <div className="confirmation-actions">
                    <button type="button" className="btn-primary u-justify-center" onClick={closeModal} style={{ flex: 1 }}>
                      Done
                    </button>
                    <a
                      href={PATHS.EXTERNAL.WHATSAPP_DEMO_SUBMITTED}
                      className="btn-whatsapp u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                      style={{ flex: 1 }}
                    >
                      <MessageCircle size={18} />
                      WhatsApp
                    </a>
                  </div>
                </div>
              )}
            </MotionDiv>
          </MotionDiv>
        )}
      </AnimatePresence>
  );
}
