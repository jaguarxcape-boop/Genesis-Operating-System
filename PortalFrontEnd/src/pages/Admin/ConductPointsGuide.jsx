import React from 'react';
import { X, BookOpen, AlertTriangle, TrendingDown, Award, Scale, ShieldAlert, ArrowRight, Info } from 'lucide-react';
import './ConductPointsGuide.css';

/**
 * ConductPointsGuide — Slide-out documentation panel explaining the
 * Genesis OS demerit/merit points system end-to-end.
 */
export default function ConductPointsGuide({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="guide-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="guide-drawer">
        {/* ─── Header ───────────────────────────────────────────────── */}
        <div className="guide-header">
          <div className="guide-header-title">
            <BookOpen size={22} />
            <div>
              <h2>Conduct Points System</h2>
              <p className="guide-subtitle">How demerit and merit points work in Genesis OS</p>
            </div>
          </div>
          <button className="guide-close-btn" onClick={onClose} aria-label="Close guide"><X size={20} /></button>
        </div>

        {/* ─── Scrollable Content ───────────────────────────────────── */}
        <div className="guide-body">

          {/* ── Overview ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon overview"><Info size={18} /></div>
              <h3>Overview</h3>
            </div>
            <p>
              The <strong>Conduct Points System</strong> is a quantitative measure of student behavior 
              throughout each academic term. Every student starts each term with a <strong>clean 
              slate of 0 points</strong>. Points are deducted (demerits) or added (merits) based on 
              recorded incidents and their resolutions.
            </p>
            <div className="callout-box info">
              <Info size={16} />
              <span>A student's cumulative conduct score for the term is the sum of all their 
              <strong> ConductTransaction</strong> entries for that term.</span>
            </div>
          </section>

          {/* ── How Points Are Assigned ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon assign"><TrendingDown size={18} /></div>
              <h3>How Demerit Points Are Assigned</h3>
            </div>
            <p>Points are assigned when an administrator <strong>resolves</strong> a disciplinary incident:</p>
            <div className="flow-steps">
              <div className="flow-step">
                <span className="flow-number">1</span>
                <div>
                  <strong>Incident Logged</strong>
                  <p>A teacher or admin logs an incident (e.g. lateness, fighting, theft) against a student.</p>
                </div>
              </div>
              <div className="flow-arrow"><ArrowRight size={16} /></div>
              <div className="flow-step">
                <span className="flow-number">2</span>
                <div>
                  <strong>Resolution & Demerit Assignment</strong>
                  <p>When resolving, the admin enters the number of <strong>demerit points</strong> to subtract 
                  from the student's conduct score.</p>
                </div>
              </div>
              <div className="flow-arrow"><ArrowRight size={16} /></div>
              <div className="flow-step">
                <span className="flow-number">3</span>
                <div>
                  <strong>Transaction Recorded</strong>
                  <p>A <strong>ConductTransaction</strong> is created linking the student, the term, and 
                  the negative point value (e.g. −5, −10).</p>
                </div>
              </div>
            </div>
            <div className="callout-box warning">
              <AlertTriangle size={16} />
              <span>Demerit points are always stored as <strong>negative numbers</strong> (e.g. −5). 
              If an admin enters "5" as demerits, the system records it as −5.</span>
            </div>
          </section>

          {/* ── Severity Guide ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon severity"><AlertTriangle size={18} /></div>
              <h3>Severity Levels & Suggested Demerits</h3>
            </div>
            <p>Each incident has a severity classification. The system does <strong>not</strong> auto-assign 
            points — the admin has discretion. However, these ranges are the GES-recommended guidelines:</p>
            <div className="severity-table-wrapper">
              <table className="severity-table">
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Examples</th>
                    <th>Suggested Demerits</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="severity-minor">
                    <td><span className="sev-badge minor">Minor</span></td>
                    <td>Lateness, uniform violation, talking in class</td>
                    <td className="points-cell">−1 to −3</td>
                  </tr>
                  <tr className="severity-moderate">
                    <td><span className="sev-badge moderate">Moderate</span></td>
                    <td>Phone usage, class disruption, disrespect</td>
                    <td className="points-cell">−4 to −8</td>
                  </tr>
                  <tr className="severity-major">
                    <td><span className="sev-badge major">Major</span></td>
                    <td>Skipping class, truancy, bullying, cheating</td>
                    <td className="points-cell">−9 to −15</td>
                  </tr>
                  <tr className="severity-severe">
                    <td><span className="sev-badge severe">Severe</span></td>
                    <td>Fighting, theft, vandalism, substance abuse</td>
                    <td className="points-cell">−16 to −30</td>
                  </tr>
                  <tr className="severity-expulsion">
                    <td><span className="sev-badge expulsion">Expulsion Level</span></td>
                    <td>Assault, arson, drug dealing, sexual misconduct</td>
                    <td className="points-cell">−30+</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ── Conduct Grading Scale ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon grading"><Award size={18} /></div>
              <h3>Conduct Grade on Report Cards</h3>
            </div>
            <p>At the end of each term, the student's <strong>total demerit points</strong> are aggregated 
            and converted to a conduct grade that appears on their terminal report card:</p>
            <div className="grade-scale">
              <div className="grade-row excellent">
                <div className="grade-letter">A</div>
                <div className="grade-details">
                  <strong>Excellent</strong>
                  <span className="grade-range">0 or more points (no demerits)</span>
                  <p className="grade-remark">"Exemplary conduct and discipline demonstrated throughout the term."</p>
                </div>
              </div>
              <div className="grade-row good">
                <div className="grade-letter">B</div>
                <div className="grade-details">
                  <strong>Very Good</strong>
                  <span className="grade-range">−1 to −5 points</span>
                  <p className="grade-remark">"Good behavior with minor lapses."</p>
                </div>
              </div>
              <div className="grade-row satisfactory">
                <div className="grade-letter">C</div>
                <div className="grade-details">
                  <strong>Satisfactory</strong>
                  <span className="grade-range">−6 to −15 points</span>
                  <p className="grade-remark">"Satisfactory behavior, but needs improvement in certain areas."</p>
                </div>
              </div>
              <div className="grade-row poor">
                <div className="grade-letter">F</div>
                <div className="grade-details">
                  <strong>Needs Improvement</strong>
                  <span className="grade-range">−16 or worse</span>
                  <p className="grade-remark">"Conduct is unsatisfactory. Immediate improvement and corrective action required."</p>
                </div>
              </div>
            </div>
          </section>

          {/* ── Impact on Promotion ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon promotion"><Scale size={18} /></div>
              <h3>Impact on Year-End Promotion</h3>
            </div>
            <p>The conduct system directly influences whether a student is promoted to the next form 
            at the end of the academic year. During year-end rollover, the system checks two conditions:</p>
            <div className="promotion-rules">
              <div className="rule-card block">
                <div className="rule-header">
                  <ShieldAlert size={18} />
                  <strong>Promotion Blocked</strong>
                </div>
                <p>A student is <strong>HELD FOR CONDUCT</strong> (not promoted) if:</p>
                <ul>
                  <li>They have any <strong>active, unserved MAJOR or SEVERE</strong> incident in the academic year, <strong>OR</strong></li>
                  <li>Their cumulative demerit total across all terms of the year reaches <strong>−50 or worse</strong>.</li>
                </ul>
                <div className="rule-result block">
                  <span>Result: <code>HELD_FOR_CONDUCT</code></span>
                </div>
              </div>
              <div className="rule-card pass">
                <div className="rule-header">
                  <Award size={18} />
                  <strong>Promotion Allowed</strong>
                </div>
                <p>Students who do not trigger either condition are cleared for standard promotion 
                (assuming academic requirements are also met).</p>
                <div className="rule-result pass">
                  <span>Result: <code>PROMOTE</code> or <code>COMPLETE</code></span>
                </div>
              </div>
            </div>
          </section>

          {/* ── Results Clearance ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon clearance"><ShieldAlert size={18} /></div>
              <h3>Results Clearance (Report Card Access)</h3>
            </div>
            <p>The disciplinary system also affects whether a student can <strong>view their academic 
            results</strong> on the student portal. Results are blocked if:</p>
            <div className="clearance-checks">
              <div className="check-item blocked">
                <span className="check-icon">🚫</span>
                <div>
                  <strong>Active Severe/Major Sanctions</strong>
                  <p>If the student has any <strong>MAJOR or SEVERE</strong> incident that is 
                  <strong> not yet served</strong> (<code>is_served = False</code>), their results 
                  are automatically withheld with a disciplinary block message.</p>
                </div>
              </div>
              <div className="check-item info">
                <span className="check-icon">ℹ️</span>
                <div>
                  <strong>Other Clearance Checks</strong>
                  <p>Results can also be blocked by <strong>administrative holds</strong> (manual) 
                  or <strong>financial debt</strong> exceeding the school's threshold. Disciplinary 
                  clearance is one of three independent checks.</p>
                </div>
              </div>
            </div>
          </section>

          {/* ── Term Rollover Behavior ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon rollover"><ArrowRight size={18} /></div>
              <h3>Term Rollover Behavior</h3>
            </div>
            <p>When a term is closed and the next term begins:</p>
            <div className="rollover-grid">
              <div className="rollover-item reset">
                <h4>🔄 Points Reset</h4>
                <p>The points ledger <strong>resets to 0</strong>. Each term starts with a clean conduct 
                score. Previous term's ConductTransactions remain in history but do not affect the new term's grade.</p>
              </div>
              <div className="rollover-item carry">
                <h4>⚠️ Unserved Severe Incidents Carry Forward</h4>
                <p>Any <strong>unserved</strong> incidents with <strong>MAJOR or SEVERE</strong> severity 
                are <strong>carried forward</strong> to the next term. This means they remain active and 
                continue to block results clearance and promotion until resolved.</p>
              </div>
              <div className="rollover-item stay">
                <h4>✅ Resolved Incidents Stay</h4>
                <p>Incidents that have been resolved and served remain in the original term they were 
                recorded in. They are part of the historical record but do not carry forward.</p>
              </div>
            </div>
          </section>

          {/* ── Surcharges ── */}
          <section className="guide-section">
            <div className="section-icon-row">
              <div className="section-icon surcharge"><span className="icon-text">₵</span></div>
              <h3>Surcharges & Financial Impact</h3>
            </div>
            <p>When resolving an incident, administrators can attach a <strong>surcharge / damage fine</strong> (in GH₵). This:</p>
            <ul className="surcharge-list">
              <li>Creates a <strong>Pending Invoice</strong> flag on the incident</li>
              <li>Alerts the accountant to create a corresponding fee entry on the student's financial ledger</li>
              <li>Can also block results access if the resulting debt exceeds the school's withholding threshold</li>
            </ul>
            <div className="callout-box info">
              <Info size={16} />
              <span>Surcharges are <strong>separate from demerit points</strong>. A student can receive demerits, 
              a surcharge, or both when an incident is resolved.</span>
            </div>
          </section>

          {/* ── Sanctions ── */}
          <section className="guide-section last-section">
            <div className="section-icon-row">
              <div className="section-icon sanction"><Scale size={18} /></div>
              <h3>Available Sanctions</h3>
            </div>
            <p>When resolving, the admin selects a sanction from these options:</p>
            <div className="sanction-grid">
              <div className="sanction-chip none">None</div>
              <div className="sanction-chip warning">Warning</div>
              <div className="sanction-chip detention">Detention</div>
              <div className="sanction-chip labor">Manual Labor</div>
              <div className="sanction-chip int-suspension">Internal Suspension</div>
              <div className="sanction-chip ext-suspension">External Suspension</div>
              <div className="sanction-chip boarding">Boarding Demotion</div>
              <div className="sanction-chip expulsion">Expulsion</div>
            </div>
            <p className="sanction-note">
              The <strong>"Mark Punishment as Served"</strong> checkbox determines whether the sanction 
              has been completed. Unserved MAJOR/SEVERE sanctions continue to block results and promotion.
            </p>
          </section>

        </div>
      </div>
    </div>
  );
}
