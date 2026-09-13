/**
 * Genesis OS - SMS campaign composer.
 *
 * Wires the "Audience & Cost Preview" panel on the MarketingCampaign change
 * form to the admin preview / test-send / launch JSON endpoints. The panel
 * always posts the *current* form state, so operators can size an audience and
 * inspect rendered merge tags before saving or spending telco credit.
 */
(function () {
    'use strict';

    function ready(fn) {
        if (document.readyState !== 'loading') {
            fn();
        } else {
            document.addEventListener('DOMContentLoaded', fn);
        }
    }

    function csrfToken() {
        var input = document.querySelector('input[name="csrfmiddlewaretoken"]');
        if (input && input.value) {
            return input.value;
        }
        var match = document.cookie.match(/(^|;)\s*csrftoken=([^;]+)/);
        return match ? decodeURIComponent(match[2]) : '';
    }

    function field(id) {
        return document.getElementById(id);
    }

    function textValue(id) {
        var el = field(id);
        return el ? el.value : '';
    }

    function boolValue(id) {
        var el = field(id);
        return !!(el && el.checked);
    }

    function checkedValues(name) {
        return Array.prototype.slice
            .call(document.querySelectorAll('input[name="' + name + '"]:checked'))
            .map(function (el) { return el.value; });
    }

    function leadIds() {
        var el = field('id_target_lead_ids');
        if (!el || !el.value) {
            return [];
        }
        try {
            var parsed = JSON.parse(el.value);
            return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            return [];
        }
    }

    function collectPayload() {
        return {
            message_template: textValue('id_message_template'),
            sender_id: textValue('id_sender_id'),
            target_statuses: checkedValues('target_statuses'),
            target_lead_sources: checkedValues('target_lead_sources'),
            target_institution_levels: checkedValues('target_institution_levels'),
            target_lead_ids: leadIds(),
            only_with_demo_activity: boolValue('id_only_with_demo_activity'),
            test_phone: textValue('genesis-test-phone')
        };
    }

    function postJson(url, payload) {
        return fetch(url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            body: JSON.stringify(payload)
        }).then(function (response) {
            return response
                .json()
                .catch(function () { return {}; })
                .then(function (data) {
                    if (!response.ok || data.ok === false) {
                        throw new Error(
                            data.error || data.detail ||
                            'Request failed with status ' + response.status
                        );
                    }
                    return data;
                });
        });
    }

    function knownMergeTags() {
        return Array.prototype.slice
            .call(document.querySelectorAll('.genesis-campaign-tags code'))
            .map(function (el) { return el.textContent.replace(/[{}]/g, '').trim(); });
    }

    function unknownMergeTags(template) {
        var known = knownMergeTags();
        var found = template.match(/\{(\w+)\}/g) || [];
        return found
            .map(function (token) { return token.replace(/[{}]/g, '').toLowerCase(); })
            .filter(function (token, index, list) {
                return list.indexOf(token) === index && known.indexOf(token) === -1;
            });
    }

    function setStatus(message, kind) {
        var el = field('genesis-campaign-status');
        if (!el) { return; }
        el.textContent = message || '';
        el.className = 'genesis-campaign-status' + (kind ? ' is-' + kind : '');
    }

    function setMetric(id, value) {
        var el = field(id);
        if (el) { el.textContent = value; }
    }

    function renderSamples(samples) {
        var table = field('genesis-campaign-samples');
        if (!table) { return; }
        var body = table.querySelector('tbody');
        body.innerHTML = '';

        if (!samples || !samples.length) {
            table.hidden = true;
            return;
        }

        samples.forEach(function (sample) {
            var row = document.createElement('tr');
            [
                sample.school_name || '—',
                sample.phone || '—',
                sample.message || '',
                String(sample.segments) + ' (' + sample.length + ' chars)'
            ].forEach(function (value) {
                var cell = document.createElement('td');
                cell.textContent = value;
                row.appendChild(cell);
            });
            body.appendChild(row);
        });
        table.hidden = false;
    }

    function renderPreview(data) {
        var audience = data.audience || {};
        var cost = data.cost || {};

        setMetric(
            'genesis-metric-recipients',
            audience.unique_recipients + ' of ' + audience.matched + ' matched'
        );
        setMetric('genesis-metric-invalid', audience.invalid_phone);
        setMetric('genesis-metric-duplicate', audience.duplicate_phone);
        setMetric('genesis-metric-encoding', cost.encoding || '—');
        setMetric(
            'genesis-metric-segments',
            cost.max_segments
                ? cost.max_segments + ' (max ' + cost.max_length + ' chars)'
                : '—'
        );
        setMetric('genesis-metric-cost', cost.total_units);

        renderSamples(cost.samples);

        var unknown = unknownMergeTags(textValue('id_message_template') || '');
        if (!audience.unique_recipients) {
            setStatus(
                'No deliverable recipients for this segment. Loosen the filters or check the phone numbers.',
                'error'
            );
        } else if (unknown.length) {
            setStatus(
                'Warning: unknown merge tag(s) ' + unknown.join(', ') +
                ' will be sent literally to ' + audience.unique_recipients + ' recipient(s).',
                'warning'
            );
        } else if (cost.is_unicode) {
            setStatus(
                'Heads up: this copy needs UCS-2 encoding, so each segment holds only 70 characters.',
                'warning'
            );
        } else {
            setStatus(
                'Ready: ' + audience.unique_recipients + ' recipient(s) • ' +
                cost.total_units + ' billable SMS segment(s) at ' +
                (cost.max_segments || 0) + ' segment(s) each.',
                'ok'
            );
        }
    }

    function isBusy(button, busy) {
        if (!button) { return; }
        button.disabled = !!busy;
        if (busy) {
            button.dataset.originalLabel = button.dataset.originalLabel || button.textContent;
            button.textContent = 'Working…';
        } else if (button.dataset.originalLabel) {
            button.textContent = button.dataset.originalLabel;
        }
    }

    function runPreview(button) {
        var panel = field('genesis-campaign-panel');
        if (!panel) { return Promise.resolve(null); }

        isBusy(button, true);
        setStatus('Resolving audience…', 'pending');

        return postJson(panel.dataset.previewUrl, collectPayload())
            .then(function (data) {
                renderPreview(data);
                return data;
            })
            .catch(function (error) {
                setStatus(error.message, 'error');
                return null;
            })
            .then(function (result) {
                isBusy(button, false);
                return result;
            });
    }

    function runTestSend(button) {
        var panel = field('genesis-campaign-panel');
        if (!panel) { return; }

        var phone = textValue('genesis-test-phone').trim();
        if (!phone) {
            setStatus('Enter a test phone number first (e.g. 0241234567).', 'warning');
            var input = field('genesis-test-phone');
            if (input) { input.focus(); }
            return;
        }

        isBusy(button, true);
        setStatus('Sending test SMS to ' + phone + '…', 'pending');

        postJson(panel.dataset.testSendUrl, collectPayload())
            .then(function (data) {
                setStatus(
                    'Test SMS dispatched to ' + data.phone +
                    ' (task ' + (data.task_id || 'n/a') + ') — ' +
                    data.encoding + ', ' + data.segments + ' segment(s).',
                    'ok'
                );
            })
            .catch(function (error) {
                setStatus('Test send failed: ' + error.message, 'error');
            })
            .then(function () {
                isBusy(button, false);
            });
    }

    function runLaunch(button) {
        var panel = field('genesis-campaign-panel');
        if (!panel) { return; }

        isBusy(button, true);
        setStatus('Snapshotting the audience…', 'pending');

        postJson(panel.dataset.previewUrl, collectPayload())
            .then(function (preview) {
                var audience = preview.audience || {};
                if (!audience.unique_recipients) {
                    throw new Error('No deliverable recipients matched this segment.');
                }

                var confirmed = window.confirm(
                    'Dispatch this campaign to ' + audience.unique_recipients +
                    ' recipient(s)?\n\nApproximate cost: ' +
                    (preview.cost ? preview.cost.total_units : 0) +
                    ' billable SMS segment(s). This spends real telco credit.'
                );
                if (!confirmed) {
                    throw new Error('Launch cancelled.');
                }

                return postJson(panel.dataset.launchUrl, collectPayload());
            })
            .then(function (data) {
                setStatus(
                    'Campaign queued for ' + data.total_matched +
                    ' recipient(s). This page will refresh to track progress.',
                    'ok'
                );
                window.setTimeout(function () { window.location.reload(); }, 1800);
            })
            .catch(function (error) {
                setStatus(error.message, 'error');
                isBusy(button, false);
            });
    }

    ready(function () {
        var panel = field('genesis-campaign-panel');
        if (!panel || !panel.dataset.previewUrl) {
            return;
        }

        var previewBtn = field('genesis-preview-btn');
        var testBtn = field('genesis-test-send-btn');
        var launchBtn = field('genesis-launch-btn');

        if (previewBtn) {
            previewBtn.addEventListener('click', function () { runPreview(previewBtn); });
        }
        if (testBtn) {
            testBtn.addEventListener('click', function () { runTestSend(testBtn); });
        }
        if (launchBtn) {
            launchBtn.addEventListener('click', function () { runLaunch(launchBtn); });
        }

        // Give the operator numbers immediately on page load.
        runPreview(previewBtn);
    });
})();
