// ==============================================================================
// FinOps Platform Frontend Script - Chart.js & API Integrations
// ==============================================================================

document.addEventListener('DOMContentLoaded', () => {
    // API base URL configuration (uses current host)
    const API_BASE = '';
    
    // UI Elements
    const elDailyCost = document.getElementById('val-daily-cost');
    const elDailyBreakdown = document.getElementById('val-daily-breakdown');
    const elMonthlyCost = document.getElementById('val-monthly-cost');
    const elPotentialSavings = document.getElementById('val-potential-savings');
    const elSavingsPct = document.getElementById('val-savings-pct');
    const elBudgetStatus = document.getElementById('val-budget-status');
    const elBudgetLimit = document.getElementById('val-budget-limit');
    const elBudgetStatusCard = document.getElementById('budget-status-card');
    const elBudgetIconContainer = document.getElementById('budget-icon-container');
    const elKubecostDot = document.getElementById('kubecost-status-dot');
    const elKubecostText = document.getElementById('kubecost-status-text');
    const elRecCount = document.getElementById('rec-count');
    const elRecommendationsList = document.getElementById('recommendations-list');
    const elCategoryBreakdown = document.getElementById('category-breakdown-container');
    const elBudgetSlider = document.getElementById('budget-slider');
    const elSliderVal = document.getElementById('slider-val');
    const elBtnSaveBudget = document.getElementById('btn-save-budget');
    const elBtnReset = document.getElementById('btn-reset');
    const elRemediationLogs = document.getElementById('remediation-logs');
    const elCurrentTime = document.getElementById('current-time');

    let forecastChart = null;
    let autoRefreshInterval = null;

    // Initialize Page
    updateTime();
    setInterval(updateTime, 1000);
    
    // Initial fetch of budget
    fetchBudget();
    
    // Fetch and render all components
    refreshData();
    
    // Set up 5s polling for auto-refresh
    autoRefreshInterval = setInterval(refreshData, 5000);

    // Event Listeners
    elBudgetSlider.addEventListener('input', (e) => {
        elSliderVal.textContent = `$${e.target.value}`;
    });

    elBtnSaveBudget.addEventListener('click', async () => {
        const value = parseFloat(elBudgetSlider.value);
        logTerminal('info', `[BUDGET] Requesting update of budget limit to $${value}/month...`);
        elBtnSaveBudget.disabled = true;
        
        try {
            const res = await fetch(`${API_BASE}/api/v1/budget`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ budget_limit: value })
            });
            const data = await res.json();
            if (data.success) {
                logTerminal('success', `[BUDGET] Budget successfully updated to $${data.budget_limit}/month.`);
                await refreshData();
            } else {
                logTerminal('error', `[BUDGET] Failed to update budget: ${data.message}`);
            }
        } catch (err) {
            logTerminal('error', `[BUDGET] Network error: ${err.message}`);
        } finally {
            elBtnSaveBudget.disabled = false;
        }
    });

    elBtnReset.addEventListener('click', async () => {
        logTerminal('info', `[SYSTEM] Triggering environment simulation reset...`);
        elBtnReset.disabled = true;
        
        try {
            const res = await fetch(`${API_BASE}/api/v1/reset`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                logTerminal('success', `[SYSTEM] ${data.message}`);
                // Clear the logs and reprint init
                elRemediationLogs.innerHTML = `
                    <div class="log-line system">[SYSTEM] Aegis Cost Remediation Daemon initialized.</div>
                    <div class="log-line system">[SYSTEM] Listening for resource-remediation API events...</div>
                    <div class="log-line success">[SYSTEM] Simulation state has been reset back to default wasteful configurations.</div>
                `;
                await refreshData();
            } else {
                logTerminal('error', `[SYSTEM] Failed to reset simulation: ${data.message}`);
            }
        } catch (err) {
            logTerminal('error', `[SYSTEM] Network error: ${err.message}`);
        } finally {
            elBtnReset.disabled = false;
        }
    });

    // Main Refresh Trigger
    async function refreshData() {
        try {
            await Promise.all([
                fetchSummary(),
                fetchBreakdown(),
                fetchRecommendations(),
                fetchForecast()
            ]);
        } catch (err) {
            console.error("Error updating dashboard: ", err);
        }
    }

    // Update Header Clock
    function updateTime() {
        const now = new Date();
        elCurrentTime.textContent = now.toLocaleTimeString();
    }

    // Log Message in Mock Lambda Console
    function logTerminal(type, message) {
        const timeStr = new Date().toLocaleTimeString();
        const line = document.createElement('div');
        line.className = `log-line ${type}`;
        line.textContent = `[${timeStr}] ${message}`;
        elRemediationLogs.appendChild(line);
        elRemediationLogs.scrollTop = elRemediationLogs.scrollHeight;
    }

    // Fetch Budget from backend
    async function fetchBudget() {
        try {
            const res = await fetch(`${API_BASE}/api/v1/budget`);
            const data = await res.json();
            elBudgetSlider.value = data.budget_limit;
            elSliderVal.textContent = `$${data.budget_limit}`;
        } catch (err) {
            console.error("Error fetching budget: ", err);
        }
    }

    // Fetch Costs Summary
    async function fetchSummary() {
        const res = await fetch(`${API_BASE}/api/v1/costs/summary`);
        const data = await res.json();
        
        // Update Widgets
        elDailyCost.textContent = `$${data.total_daily_cost.toFixed(2)}`;
        elDailyBreakdown.textContent = `AWS: $${data.aws_costs.daily_total.toFixed(2)} | K8s: $${data.k8s_costs.daily_total.toFixed(2)}`;
        elMonthlyCost.textContent = `$${data.total_monthly_cost.toFixed(2)}`;
        
        elPotentialSavings.textContent = `$${data.potential_savings_monthly.toFixed(2)}`;
        const savingsPct = data.total_monthly_cost > 0 ? (data.potential_savings_monthly / data.total_monthly_cost * 100) : 0;
        elSavingsPct.textContent = `${savingsPct.toFixed(1)}% of projected cloud cost`;
        
        elBudgetLimit.textContent = `Budget Limit: $${data.budget_limit.toFixed(2)}/mo`;
        
        // Budget alerting visual state
        if (data.budget_exceeded) {
            elBudgetStatus.textContent = "BUDGET EXCEEDED";
            elBudgetStatus.className = "metric-value text-red";
            elBudgetStatusCard.className = "metric-card glass-card budget-alert-bg";
            elBudgetIconContainer.className = "metric-icon-wrap budget danger";
        } else {
            elBudgetStatus.textContent = "WITHIN BUDGET";
            elBudgetStatus.className = "metric-value text-green";
            elBudgetStatusCard.className = "metric-card glass-card";
            elBudgetIconContainer.className = "metric-icon-wrap budget healthy";
        }

        // Kubecost status dot
        if (data.k8s_costs.is_real) {
            elKubecostDot.className = "dot green";
            elKubecostText.textContent = "Kubecost API Connected";
        } else {
            elKubecostDot.className = "dot warning";
            elKubecostText.textContent = "Kubecost API Offline (Simulated)";
        }
    }

    // Fetch Category Cost Breakdown
    async function fetchBreakdown() {
        const res = await fetch(`${API_BASE}/api/v1/costs/breakdown`);
        const categories = await res.json();
        
        // Find max total to scale progress bars relative to each other
        let maxVal = 1;
        for (const cat in categories) {
            if (categories[cat].total > maxVal) {
                maxVal = categories[cat].total;
            }
        }
        
        elCategoryBreakdown.innerHTML = '';
        
        for (const [name, data] of Object.entries(categories)) {
            const awsPct = (data.aws / maxVal) * 100;
            const k8sPct = (data.k8s / maxVal) * 100;
            
            const item = document.createElement('div');
            item.className = 'breakdown-item';
            item.innerHTML = `
                <div class="breakdown-meta">
                    <span class="breakdown-name">${name}</span>
                    <span class="breakdown-value">$${data.total.toFixed(2)} <span>/mo</span></span>
                </div>
                <div class="progress-bar-container">
                    <div class="progress-bar aws" style="width: ${awsPct}%" title="AWS: $${data.aws.toFixed(2)}"></div>
                    <div class="progress-bar k8s" style="width: ${k8sPct}%" title="Kubernetes: $${data.k8s.toFixed(2)}"></div>
                </div>
            `;
            elCategoryBreakdown.appendChild(item);
        }
        
        // Add legend
        const legend = document.createElement('div');
        legend.className = 'breakdown-legend';
        legend.innerHTML = `
            <div class="legend-item">
                <div class="legend-color aws"></div>
                <span>AWS Cloud</span>
            </div>
            <div class="legend-item">
                <div class="legend-color k8s"></div>
                <span>Kubernetes (Kubecost)</span>
            </div>
        `;
        elCategoryBreakdown.appendChild(legend);
    }

    // Fetch Recommendations & setup event bindings
    async function fetchRecommendations() {
        const res = await fetch(`${API_BASE}/api/v1/recommendations`);
        const recs = await res.json();
        
        elRecCount.textContent = `${recs.length} Opportunities`;
        
        if (recs.length === 0) {
            elRecommendationsList.innerHTML = `
                <div class="loading-state">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--color-success)"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    <p style="color: var(--color-success)">Infrastructure fully optimized! Potential savings are at $0.00.</p>
                </div>
            `;
            return;
        }
        
        elRecommendationsList.innerHTML = '';
        recs.forEach(rec => {
            const card = document.createElement('div');
            card.className = `rec-card ${rec.status === 'OPTIMIZED' || rec.status === 'DELETED' || rec.status === 'STOPPED' ? 'remediated' : ''}`;
            
            const providerClass = rec.provider.toLowerCase();
            const actionText = getActionText(rec.remediation_action);
            
            card.innerHTML = `
                <div class="provider-badge-wrap">
                    <div class="provider-logo ${providerClass}">${rec.provider === 'AWS' ? 'AWS' : 'K8s'}</div>
                    <span class="provider-text">${rec.provider}</span>
                </div>
                <div class="rec-main-info">
                    <h4>${rec.name} <span class="badge ${getBadgeClass(rec.status)}">${rec.status}</span></h4>
                    <span class="rec-details">${rec.details}</span>
                    <p class="rec-reason">${rec.waste_reason}</p>
                </div>
                <div class="rec-action-panel">
                    <div class="rec-savings">$${rec.potential_savings_monthly.toFixed(2)} <span>/mo</span></div>
                    <button class="btn btn-primary btn-remediate" data-id="${rec.id}" data-action="${rec.remediation_action}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                        ${actionText}
                    </button>
                </div>
            `;
            
            elRecommendationsList.appendChild(card);
        });

        // Bind remediate buttons
        document.querySelectorAll('.btn-remediate').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const target = e.currentTarget;
                const resourceId = target.getAttribute('data-id');
                const action = target.getAttribute('data-action');
                
                target.disabled = true;
                target.innerHTML = `<div class="spinner" style="width: 14px; height: 14px; border-width: 2px;"></div> Executing...`;
                
                logTerminal('info', `[LAMBDA] Triggering remediation function for resource ${resourceId} (Action: ${action})...`);
                
                try {
                    const response = await fetch(`${API_BASE}/api/v1/remediate`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ resource_id: resourceId })
                    });
                    const data = await response.json();
                    
                    if (data.success) {
                        logTerminal('success', `[LAMBDA] execution success! Log: ${data.message}`);
                        await refreshData();
                    } else {
                        logTerminal('error', `[LAMBDA] execution failed: ${data.message}`);
                        target.disabled = false;
                        target.textContent = getActionText(action);
                    }
                } catch (err) {
                    logTerminal('error', `[LAMBDA] network request error: ${err.message}`);
                    target.disabled = false;
                    target.textContent = getActionText(action);
                }
            });
        });
    }

    function getActionText(action) {
        switch(action) {
            case 'stop': return 'Stop Instance';
            case 'delete': return 'Delete Volume';
            case 'apply_lifecycle': return 'Apply Policy';
            case 'resize': return 'Resize Requests';
            default: return 'Optimize';
        }
    }

    function getBadgeClass(status) {
        switch(status) {
            case 'RUNNING':
            case 'ACTIVE':
                return 'badge-warning';
            case 'UNATTACHED':
            case 'OVER_PROVISIONED':
                return 'badge-danger';
            case 'STOPPED':
            case 'DELETED':
            case 'OPTIMIZED':
                return 'badge-secondary';
            default:
                return 'badge-info';
        }
    }

    // Fetch Forecast Trend & Render Chart
    async function fetchForecast() {
        const res = await fetch(`${API_BASE}/api/v1/forecast`);
        const data = await res.json();
        
        renderForecastChart(data);
    }

    // Render/Update Chart.js instance
    function renderForecastChart(chartData) {
        const ctx = document.getElementById('forecastChart').getContext('2d');
        
        // Prepare combined dataset
        // Labels: combined history + forecast labels
        const labels = [...chartData.history_labels, ...chartData.forecast_labels];
        
        // Datasets
        // Historical values padded with nulls at the end
        const historyValues = [...chartData.history_values, ...Array(30).fill(null)];
        
        // Forecast values padded with nulls at the start (overlap last history point)
        const lastHistoryValue = chartData.history_values[chartData.history_values.length - 1];
        const forecastValues = [...Array(29).fill(null), lastHistoryValue, ...chartData.forecast_values];

        if (forecastChart) {
            forecastChart.data.labels = labels;
            forecastChart.data.datasets[0].data = historyValues;
            forecastChart.data.datasets[1].data = forecastValues;
            forecastChart.update('none'); // updates without reset animations for smooth transition
            return;
        }

        // Create new Chart
        forecastChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Historical Daily Cost',
                        data: historyValues,
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.05)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.2,
                        pointRadius: 1,
                        spanGaps: false
                    },
                    {
                        label: '30-Day Cost Forecast',
                        data: forecastValues,
                        borderColor: '#f59e0b',
                        backgroundColor: 'rgba(245, 158, 11, 0.05)',
                        borderWidth: 3,
                        borderDash: [5, 5],
                        fill: true,
                        tension: 0.2,
                        pointRadius: 0,
                        spanGaps: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: '#9ca3af',
                            font: { family: 'Inter', size: 11 }
                        }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) {
                                    label += ': ';
                                }
                                if (context.parsed.y !== null) {
                                    label += new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(context.parsed.y);
                                }
                                return label;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.03)',
                            drawTicks: false
                        },
                        ticks: {
                            color: '#9ca3af',
                            font: { family: 'Inter', size: 10 },
                            maxTicksLimit: 12
                        }
                    },
                    y: {
                        grid: {
                            color: 'rgba(255, 255, 255, 0.03)',
                            drawTicks: false
                        },
                        ticks: {
                            color: '#9ca3af',
                            font: { family: 'Inter', size: 10 },
                            callback: function(value) {
                                return '$' + value;
                            }
                        }
                    }
                }
            }
        });
    }
});
