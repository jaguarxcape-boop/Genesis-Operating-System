import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, Rocket, RotateCcw, ShieldCheck } from 'lucide-react';
import PremiumModal from '../../../components/Common/PremiumModal';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { useTitle } from '../../../hooks/useTitle';
import { useAuth } from '../../../hooks/useAuth';
import {
    getCampaign,
    getCampaignRecipients,
    previewCampaign,
    launchCampaign,
    retryFailedCampaign,
    updateCampaign,
} from '../../../api/marketing';
import { PATHS } from '../../../routes/paths';
import {
    isAdminUser,
    isCampaignBroadAudience,
    isSalesUser,
    levelLabel,
    sourceLabel,
    SALES_CAMPAIGN_RECIPIENT_LIMIT,
    statusLabel,
} from '../salesConstants';
import CampaignComposer from './CampaignComposer';
import '../Sales.css';
import '../SalesEnhancements.css';
import './Campaigns.css';

const DISPATCHABLE = ['DRAFT', 'PAUSED_FAILED'];
const HIGH_RISK_SEGMENT_THRESHOLD = 1;
const CONFIRM_PHRASE = 'SEND';

const maskPhone = (phone = '') => {
    const value = String(phone || '');
    if (value.length <= 4) return value ? 'Hidden' : '';
    return `${value.slice(0, 3)}****${value.slice(-3)}`;
};

const fmt = (value) => Number(value || 0).toLocaleString();

const fmtDateTime = (value) => (value ? new Date(value).toLocaleString() : '-');

const listLabels = (values = [], labelFor = (value) => value) => {
    if (!values.length) return 'Not used';
    return values.map((value) => labelFor(value)).join(', ');
};

const campaignStatusLabel = (campaign) => {
    if (campaign?.status === 'COMPLETED' && campaign.total_failed > 0) {
        return 'COMPLETED WITH FAILURES';
    }
    return campaign?.status || '';
};

const CampaignDetail = () => {
    const { id } = useParams();
    useTitle('Campaign Detail');

    const [campaign, setCampaign] = useState(null);
    const [recipients, setRecipients] = useState([]);
    const [recipientTotal, setRecipientTotal] = useState(0);
    const [preview, setPreview] = useState(null);
    const [previewStamp, setPreviewStamp] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState(false);
    const [launchReviewOpen, setLaunchReviewOpen] = useState(false);
    const [launchPhrase, setLaunchPhrase] = useState('');

    const { notify, confirm } = usePremiumNotification();
    const { user } = useAuth();

    const load = useCallback(async () => {
        setIsLoading(true);
        try {
            const [campaignData, recipientData] = await Promise.all([
                getCampaign(id),
                getCampaignRecipients(id, { page_size: 100 }),
            ]);
            setCampaign(campaignData);
            setRecipients(recipientData?.results ?? (Array.isArray(recipientData) ? recipientData : []));
            setRecipientTotal(recipientData?.count ?? recipientData?.results?.length ?? (Array.isArray(recipientData) ? recipientData.length : 0));
        } catch (error) {
            notify(error.message || 'Could not load this campaign.', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [id, notify]);

    useEffect(() => {
        load();
    }, [load]);

    const handlePreview = async () => {
        setBusy(true);
        try {
            const data = await previewCampaign(id);
            setPreview(data);
            setPreviewStamp(campaign?.updated_at || null);
            notify('Audience preview refreshed.', 'success');
        } catch (error) {
            notify(error.message || 'Preview failed.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleSaveDraft = async (payload) => {
        // `saving` disables the composer's Save button. Without it the form can
        // be double-submitted and the later response wins unpredictably.
        setBusy(true);
        try {
            await updateCampaign(id, payload);
            notify('Campaign updated.', 'success');
            setEditing(false);
            setPreview(null);
            setPreviewStamp(null);
            await load();
        } catch (error) {
            notify(error.message || 'Could not update the campaign.', 'error');
            throw error;
        } finally {
            setBusy(false);
        }
    };

    const isAdmin = isAdminUser(user);
    const isSales = isSalesUser(user);
    const isDispatchable = campaign ? DISPATCHABLE.includes(campaign.status) : false;
    const hasFreshPreview = Boolean(preview && previewStamp === campaign?.updated_at);
    const audience = preview?.audience || {};
    const previewMeta = preview?.preview || {};
    const deliverableRecipients = audience.unique_recipients || 0;
    const isBroadAudience = isCampaignBroadAudience(campaign);
    const sentRecipients = campaign?.total_sent || 0;
    const failedRecipients = campaign?.total_failed || 0;
    const matchedRecipients = campaign?.total_matched || 0;
    const processedRecipients = Math.min(
        sentRecipients + failedRecipients,
        matchedRecipients || sentRecipients + failedRecipients
    );
    const salesBlockedByBroadAudience = isSales && !isAdmin && isBroadAudience;
    const salesBlockedByLimit = isSales && !isAdmin && deliverableRecipients > SALES_CAMPAIGN_RECIPIENT_LIMIT;
    const canLaunch = (isAdmin || isSales) && isDispatchable;
    const canRetryFailed = failedRecipients > 0 && !['QUEUED', 'PROCESSING'].includes(campaign?.status);
    const campaignParameters = campaign ? [
        { label: 'Stage filters', value: listLabels(campaign.target_statuses || [], statusLabel) },
        { label: 'Lead source filters', value: listLabels(campaign.target_lead_sources || [], sourceLabel) },
        { label: 'Institution level filters', value: listLabels(campaign.target_institution_levels || [], levelLabel) },
        { label: 'Selected leads', value: campaign.target_lead_ids?.length ? `${fmt(campaign.target_lead_ids.length)} hand-picked lead(s)` : 'Not used' },
        { label: 'Demo activity only', value: campaign.only_with_demo_activity ? 'Yes' : 'No' },
        { label: 'Created by', value: campaign.created_by_name || 'System/admin' },
        { label: 'Created', value: fmtDateTime(campaign.created_at) },
        { label: 'Last updated', value: fmtDateTime(campaign.updated_at) },
    ] : [];
    const riskReasons = [
        isBroadAudience ? 'Audience targets every lead in scope' : null,
        deliverableRecipients > SALES_CAMPAIGN_RECIPIENT_LIMIT
            ? `Deliverable audience is over ${SALES_CAMPAIGN_RECIPIENT_LIMIT}`
            : null,
        previewMeta.max_segments > HIGH_RISK_SEGMENT_THRESHOLD
            ? `${previewMeta.max_segments} SMS segments per recipient`
            : null,
        previewMeta.encoding === 'UCS-2' ? 'Unicode SMS encoding can cost more' : null,
    ].filter(Boolean);
    const requiresTypedConfirmation = isAdmin && riskReasons.length > 0;
    const launchDisabled = busy ||
        !hasFreshPreview ||
        !deliverableRecipients ||
        salesBlockedByBroadAudience ||
        salesBlockedByLimit;

    const requestLaunchReview = () => {
        if (!hasFreshPreview) {
            notify('Preview this campaign before launching it.', 'warning');
            return;
        }
        if (!deliverableRecipients) {
            notify('No deliverable recipients matched this audience.', 'warning');
            return;
        }
        if (salesBlockedByBroadAudience) {
            notify('Sales campaigns need at least one audience filter or selected-lead audience before launch.', 'warning');
            return;
        }
        if (salesBlockedByLimit) {
            notify(`Sales launches are limited to ${SALES_CAMPAIGN_RECIPIENT_LIMIT} deliverable recipients. Ask an administrator to launch this campaign.`, 'warning');
            return;
        }
        setLaunchPhrase('');
        setLaunchReviewOpen(true);
    };

    const handleLaunch = async () => {
        if (requiresTypedConfirmation && launchPhrase.trim().toUpperCase() !== CONFIRM_PHRASE) {
            notify(`Type ${CONFIRM_PHRASE} to confirm this SMS launch.`, 'warning');
            return;
        }

        setBusy(true);
        try {
            const result = await launchCampaign(id);
            notify(`Queued ${result.recipients} recipient(s).`, 'success');
            setLaunchReviewOpen(false);
            setPreview(null);
            setPreviewStamp(null);
            await load();
        } catch (error) {
            notify(error.message || 'Launch failed.', 'error');
        } finally {
            setBusy(false);
        }
    };

    const handleRetryFailed = async () => {
        const ok = await confirm(
            'Retry Failed SMS',
            `Queue another send attempt for ${fmt(failedRecipients)} failed recipient(s) in "${campaign.title}"?`,
            { confirmText: 'Try Again' }
        );
        if (!ok) return;

        setBusy(true);
        try {
            const result = await retryFailedCampaign(id);
            notify(`Queued ${fmt(result.recipients)} failed recipient(s) for retry.`, 'success');
            await load();
        } catch (error) {
            notify(error.message || 'Could not retry failed recipients.', 'error');
        } finally {
            setBusy(false);
        }
    };

    if (isLoading) return <div className="sales-loading">Loading campaign...</div>;
    if (!campaign) return <div className="sales-error-state glass-panel"><h2>Campaign not found</h2></div>;

    return (
        <div className="campaigns-page">
            <header className="glass-panel sales-header">
                <div className="sales-header-top">
                    <div className="sales-header-title">
                        <h1 className="text-gradient">{campaign.title}</h1>
                        <p>
                            {campaign.target_summary} &middot; Sender {campaign.sender_id} &middot;{' '}
                            <span className={`sales-table-status tone-${campaign.status === 'COMPLETED' ? 'approved' : 'pending'}`}>
                                {campaignStatusLabel(campaign)}
                            </span>
                        </p>
                    </div>
                    <div className="sales-header-actions">
                        <Link to={PATHS.SALES.CAMPAIGNS} className="sales-btn-secondary">
                            Back to campaigns
                        </Link>
                        {DISPATCHABLE.includes(campaign.status) && (
                            <button
                                type="button"
                                className="sales-btn-secondary"
                                onClick={() => setEditing((open) => !open)}
                                disabled={busy}
                            >
                                {editing ? 'Close editor' : 'Edit'}
                            </button>
                        )}
                        <button
                            type="button"
                            className="sales-btn-secondary"
                            onClick={handlePreview}
                            disabled={busy}
                        >
                            <Eye size={14} aria-hidden="true" />
                            <span>Preview</span>
                        </button>
                        {canLaunch && (
                            <button
                                type="button"
                                className="sales-btn-danger sales-btn-inline"
                                onClick={requestLaunchReview}
                                disabled={launchDisabled}
                            >
                                <Rocket size={14} aria-hidden="true" />
                                <span>Launch campaign</span>
                            </button>
                        )}
                        {canRetryFailed && (
                            <button
                                type="button"
                                className="sales-btn-secondary sales-btn-inline"
                                onClick={handleRetryFailed}
                                disabled={busy}
                            >
                                <RotateCcw size={14} aria-hidden="true" />
                                <span>{busy ? 'Queueing...' : 'Try again'}</span>
                            </button>
                        )}
                    </div>
                </div>

                {isDispatchable && (
                    <div className={`campaign-readiness ${hasFreshPreview ? 'ready' : 'needs-preview'}`}>
                        {hasFreshPreview ? (
                            <CheckCircle2 size={16} aria-hidden="true" />
                        ) : (
                            <AlertTriangle size={16} aria-hidden="true" />
                        )}
                        <span>
                            {hasFreshPreview
                                ? `Fresh preview: ${fmt(deliverableRecipients)} deliverable recipient(s).`
                                : 'Preview is required before launch.'}
                        </span>
                        {salesBlockedByBroadAudience && (
                            <strong>Sales launches require a targeted audience.</strong>
                        )}
                        {salesBlockedByLimit && (
                            <strong>Sales launch limit: {SALES_CAMPAIGN_RECIPIENT_LIMIT} recipients.</strong>
                        )}
                    </div>
                )}

                <div className="campaign-progress">
                    <div className="campaign-progress-bar">
                        <div
                            className="campaign-progress-fill"
                            style={{ width: `${campaign.progress_percent || 0}%` }}
                        />
                    </div>
                    <span className="campaign-progress-text">
                        {fmt(processedRecipients)}/{fmt(matchedRecipients)} processed
                        {` \u00B7 ${fmt(sentRecipients)} sent`}
                        {failedRecipients > 0 ? ` \u00B7 ${fmt(failedRecipients)} failed` : ''}
                    </span>
                </div>
            </header>

            {editing && (
                <div className="campaigns-composer-slot">
                    <CampaignComposer
                        initial={campaign}
                        onSave={handleSaveDraft}
                        onCancel={() => setEditing(false)}
                        saving={busy}
                    />
                </div>
            )}

            {preview && (
                <section className="glass-panel campaign-preview-panel">
                    <div className="campaign-panel-heading">
                        <div>
                            <h3 className="sales-detail-section-title">Audience preview</h3>
                            <p className="campaign-preview-stats">
                                {hasFreshPreview ? 'Ready for launch review.' : 'This preview is stale. Refresh it before launch.'}
                            </p>
                        </div>
                        <span className={`campaign-preview-badge ${hasFreshPreview ? 'ready' : 'warning'}`}>
                            {hasFreshPreview ? 'Fresh' : 'Stale'}
                        </span>
                    </div>

                    <div className="campaign-metric-grid">
                        <div className="campaign-metric">
                            <span>Matched</span>
                            <strong>{fmt(audience.matched)}</strong>
                        </div>
                        <div className="campaign-metric">
                            <span>Deliverable</span>
                            <strong>{fmt(audience.unique_recipients)}</strong>
                        </div>
                        <div className="campaign-metric warning">
                            <span>Malformed</span>
                            <strong>{fmt(audience.invalid_phone)}</strong>
                        </div>
                        <div className="campaign-metric warning">
                            <span>Duplicates</span>
                            <strong>{fmt(audience.duplicate_phone)}</strong>
                        </div>
                        <div className="campaign-metric">
                            <span>Encoding</span>
                            <strong>{previewMeta.encoding || '-'}</strong>
                        </div>
                        <div className="campaign-metric">
                            <span>Max segments</span>
                            <strong>{fmt(previewMeta.max_segments)}</strong>
                        </div>
                    </div>

                    {(previewMeta.samples || []).map((sample, index) => (
                        <div key={index} className="campaign-preview-sample">
                            <div className="campaign-sample-head">
                                <strong>{sample.school_name}</strong>
                                <span className="sales-table-sub">{isAdmin ? sample.phone : maskPhone(sample.phone)}</span>
                            </div>
                            <p>{sample.message}</p>
                        </div>
                    ))}
                </section>
            )}

            <section className="glass-panel campaign-report-panel" aria-label="Campaign report">
                <div className="campaign-panel-heading">
                    <div>
                        <h3 className="sales-detail-section-title">Campaign report</h3>
                        <p className="campaign-preview-stats">
                            Parameters, delivery outcome and snapshotted recipients for this send.
                        </p>
                    </div>
                    <span className={`sales-table-status tone-${failedRecipients > 0 ? 'rejected' : 'approved'}`}>
                        {campaignStatusLabel(campaign)}
                    </span>
                </div>

                <div className="campaign-report-summary">
                    <div className="campaign-report-metric">
                        <span>Recipients</span>
                        <strong>{fmt(matchedRecipients)}</strong>
                    </div>
                    <div className="campaign-report-metric success">
                        <span>Sent</span>
                        <strong>{fmt(sentRecipients)}</strong>
                    </div>
                    <div className="campaign-report-metric danger">
                        <span>Failed</span>
                        <strong>{fmt(failedRecipients)}</strong>
                    </div>
                    <div className="campaign-report-metric">
                        <span>Processed</span>
                        <strong>{fmt(processedRecipients)}</strong>
                    </div>
                </div>

                <div className="campaign-report-grid">
                    <div className="campaign-report-section">
                        <h4>Audience parameters</h4>
                        <dl className="campaign-report-list">
                            {campaignParameters.map((item) => (
                                <div key={item.label}>
                                    <dt>{item.label}</dt>
                                    <dd>{item.value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    <div className="campaign-report-section">
                        <h4>Message</h4>
                        <dl className="campaign-report-list">
                            <div>
                                <dt>Sender ID</dt>
                                <dd>{campaign.sender_id}</dd>
                            </div>
                            <div>
                                <dt>Template</dt>
                                <dd className="campaign-template-preview">{campaign.message_template}</dd>
                            </div>
                        </dl>
                    </div>
                </div>

                <div className="campaign-recipients-heading">
                    <div>
                        <h4>Snapshotted leads</h4>
                        <span>
                            Showing {fmt(recipients.length)} of {fmt(recipientTotal)} recipient log(s)
                        </span>
                    </div>
                </div>
            </section>

            <div className="glass-panel sales-table-wrapper campaigns-table-wrapper">
                <table className="sales-table">
                    <thead>
                        <tr>
                            <th scope="col">School</th>
                            <th scope="col">Phone</th>
                            <th scope="col">Status</th>
                            <th scope="col">Sent at</th>
                        </tr>
                    </thead>
                    <tbody>
                        {recipients.length === 0 ? (
                            <tr>
                                <td colSpan="4" className="sales-table-empty">
                                    No recipients snapshotted yet. Launch to resolve the audience.
                                </td>
                            </tr>
                        ) : (
                            recipients.map((row) => (
                                <tr key={row.id} className="lead-row">
                                    <td>{row.lead_name}</td>
                                    <td>{isAdmin ? row.phone_number : maskPhone(row.phone_number)}</td>
                                    <td>{row.status}{row.error_message ? ` \u2014 ${row.error_message}` : ''}</td>
                                    <td>{fmtDateTime(row.sent_at)}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <PremiumModal
                isOpen={launchReviewOpen}
                onClose={() => setLaunchReviewOpen(false)}
                title="Launch SMS Campaign"
                maxWidth="680px"
                closeOnOverlayClick={!busy}
                footer={
                    <div className="campaign-launch-footer">
                        <button
                            type="button"
                            className="sales-btn-secondary"
                            onClick={() => setLaunchReviewOpen(false)}
                            disabled={busy}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="sales-btn-danger sales-btn-inline"
                            onClick={handleLaunch}
                            disabled={busy || (requiresTypedConfirmation && launchPhrase.trim().toUpperCase() !== CONFIRM_PHRASE)}
                        >
                            <Rocket size={14} aria-hidden="true" />
                            <span>{busy ? 'Queueing...' : 'Queue campaign'}</span>
                        </button>
                    </div>
                }
            >
                <div className="campaign-launch-review">
                    <div className="campaign-launch-summary">
                        <ShieldCheck size={18} aria-hidden="true" />
                        <div>
                            <strong>{fmt(deliverableRecipients)} SMS recipient(s)</strong>
                            <span>
                                {previewMeta.encoding || 'Unknown encoding'}, {fmt(previewMeta.max_segments)} max segment(s) per recipient
                            </span>
                        </div>
                    </div>

                    {riskReasons.length > 0 && (
                        <div className="campaign-risk-list">
                            {riskReasons.map((reason) => (
                                <div key={reason} className="campaign-risk-item">
                                    <AlertTriangle size={15} aria-hidden="true" />
                                    <span>{reason}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {requiresTypedConfirmation && (
                        <label className="sales-form-group">
                            <span>Type {CONFIRM_PHRASE} to confirm</span>
                            <input
                                className="sales-input"
                                value={launchPhrase}
                                onChange={(event) => setLaunchPhrase(event.target.value)}
                                autoComplete="off"
                            />
                        </label>
                    )}
                </div>
            </PremiumModal>
        </div>
    );
};

export default CampaignDetail;
