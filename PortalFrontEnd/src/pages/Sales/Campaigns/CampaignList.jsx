import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { useTitle } from '../../../hooks/useTitle';
import { useAuth } from '../../../hooks/useAuth';
import { getCampaigns, createCampaign, retryFailedCampaign } from '../../../api/marketing';
import { PATHS } from '../../../routes/paths';
import { isAdminUser } from '../salesConstants';
import CampaignComposer from './CampaignComposer';
import '../Sales.css';
import '../SalesEnhancements.css';
import './Campaigns.css';

const STATUS_TONE = {
    DRAFT: 'pending',
    QUEUED: 'contacted',
    PROCESSING: 'contacted',
    COMPLETED: 'approved',
    PAUSED_FAILED: 'rejected',
};

const campaignStatusLabel = (campaign) => {
    if (campaign.status === 'COMPLETED' && campaign.total_failed > 0) {
        return 'COMPLETED WITH FAILURES';
    }
    return campaign.status;
};

const CampaignList = () => {
    useTitle('SMS Campaigns');

    const [campaigns, setCampaigns] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showComposer, setShowComposer] = useState(false);
    const [saving, setSaving] = useState(false);
    const [retryingId, setRetryingId] = useState(null);
    const { notify, confirm } = usePremiumNotification();
    const { user } = useAuth();

    const load = async () => {
        setIsLoading(true);
        try {
            const data = await getCampaigns();
            setCampaigns(data?.results ?? (Array.isArray(data) ? data : []));
        } catch (error) {
            notify(error.message || 'Could not load campaigns.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleCreate = async (payload) => {
        setSaving(true);
        try {
            const created = await createCampaign(payload);
            notify(`Campaign "${created.title}" drafted.`, 'success');
            setShowComposer(false);
            await load();
        } catch (error) {
            notify(error.message || 'Could not create the campaign.', 'error');
            throw error;
        } finally {
            setSaving(false);
        }
    };

    const handleRetryFailed = async (campaign) => {
        const failed = campaign.total_failed || 0;
        const ok = await confirm(
            'Retry Failed SMS',
            `Queue another send attempt for ${failed} failed recipient(s) in "${campaign.title}"?`,
            { confirmText: 'Try Again' }
        );
        if (!ok) return;

        setRetryingId(campaign.id);
        try {
            const result = await retryFailedCampaign(campaign.id);
            notify(`Queued ${result.recipients} failed recipient(s) for retry.`, 'success');
            await load();
        } catch (error) {
            notify(error.message || 'Could not retry failed recipients.', 'error');
        } finally {
            setRetryingId(null);
        }
    };

    const campaignStats = campaigns.reduce(
        (stats, campaign) => {
            stats.total += 1;
            if (campaign.status === 'DRAFT') stats.draft += 1;
            if (campaign.status === 'PROCESSING' || campaign.status === 'QUEUED') stats.active += 1;
            stats.sent += campaign.total_sent || 0;
            return stats;
        },
        { total: 0, draft: 0, active: 0, sent: 0 }
    );

    return (
        <div className="campaigns-page">
            <header className="glass-panel sales-header">
                <div className="sales-header-top">
                    <div className="sales-header-title">
                        <h1 className="text-gradient">SMS Campaigns</h1>
                        <p>Draft, preview and send targeted school outreach with guardrails.</p>
                    </div>
                    <div className="sales-header-actions">
                        <Link to={PATHS.SALES.DASHBOARD} className="sales-btn-secondary">
                            Back to pipeline
                        </Link>
                        <button
                            type="button"
                            className="sales-btn-primary sales-btn-inline"
                            onClick={() => setShowComposer((open) => !open)}
                        >
                            {showComposer ? (
                                'Close composer'
                            ) : (
                                <>
                                    <Plus size={15} aria-hidden="true" />
                                    <span>New campaign</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
                {!isAdminUser(user) && (
                    <p className="sales-bulk-hint">
                        Sales can launch owned, targeted campaigns within safety limits. Broad or large sends need an administrator.
                    </p>
                )}
            </header>

            {!isLoading && campaigns.length > 0 && (
                <section className="campaign-kpi-row" aria-label="Campaign summary">
                    <div className="glass-card campaign-kpi">
                        <MessageSquare size={17} aria-hidden="true" />
                        <span>Campaigns</span>
                        <strong>{campaignStats.total}</strong>
                    </div>
                    <div className="glass-card campaign-kpi">
                        <ShieldCheck size={17} aria-hidden="true" />
                        <span>Drafts</span>
                        <strong>{campaignStats.draft}</strong>
                    </div>
                    <div className="glass-card campaign-kpi">
                        <MessageSquare size={17} aria-hidden="true" />
                        <span>Queued or sending</span>
                        <strong>{campaignStats.active}</strong>
                    </div>
                    <div className="glass-card campaign-kpi">
                        <MessageSquare size={17} aria-hidden="true" />
                        <span>SMS sent</span>
                        <strong>{campaignStats.sent}</strong>
                    </div>
                </section>
            )}

            {showComposer && (
                <div className="campaigns-composer-slot">
                    <CampaignComposer
                        onSave={handleCreate}
                        onCancel={() => setShowComposer(false)}
                        saving={saving}
                    />
                </div>
            )}
            {isLoading ? (
                <div className="sales-loading">Loading campaigns...</div>
            ) : campaigns.length === 0 ? (
                <div className="sales-empty-state glass-panel">
                    <h2>No campaigns yet</h2>
                    <p>Draft your first targeted SMS campaign to start outreach.</p>
                </div>
            ) : (
                <div className="glass-panel sales-table-wrapper campaigns-table-wrapper">
                    <table className="sales-table">
                        <thead>
                            <tr>
                                <th scope="col">Campaign</th>
                                <th scope="col">Audience</th>
                                <th scope="col">Status</th>
                                <th scope="col">Progress</th>
                            </tr>
                        </thead>
                        <tbody>
                            {campaigns.map((campaign) => {
                                const sent = campaign.total_sent || 0;
                                const failed = campaign.total_failed || 0;
                                const matched = campaign.total_matched || 0;
                                const processed = Math.min(sent + failed, matched || sent + failed);
                                const statusTone = failed > 0 ? 'rejected' : (STATUS_TONE[campaign.status] || 'pending');
                                const canRetryFailed = failed > 0 && !['QUEUED', 'PROCESSING'].includes(campaign.status);

                                return (
                                    <tr key={campaign.id} className="lead-row">
                                        <td>
                                            <Link
                                                to={PATHS.SALES.CAMPAIGN(campaign.id)}
                                                className="sales-table-link"
                                            >
                                                {campaign.title}
                                            </Link>
                                            <div className="sales-table-sub">Sender: {campaign.sender_id}</div>
                                        </td>
                                        <td className="campaign-target-summary">{campaign.target_summary}</td>
                                        <td>
                                            <span className={`sales-table-status tone-${statusTone}`}>
                                                {campaignStatusLabel(campaign)}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="campaign-progress-cell">
                                                <strong>{processed}/{matched}</strong>
                                                <span className="campaign-progress-meta">
                                                    <span className="campaign-progress-pill success">{sent} sent</span>
                                                    {failed > 0 && (
                                                        <span className="campaign-progress-pill danger">{failed} failed</span>
                                                    )}
                                                </span>
                                                {canRetryFailed && (
                                                    <button
                                                        type="button"
                                                        className="sales-btn-secondary campaign-retry-btn"
                                                        onClick={() => handleRetryFailed(campaign)}
                                                        disabled={retryingId === campaign.id}
                                                    >
                                                        <RotateCcw size={13} aria-hidden="true" />
                                                        <span>{retryingId === campaign.id ? 'Queueing...' : 'Try again'}</span>
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default CampaignList;
