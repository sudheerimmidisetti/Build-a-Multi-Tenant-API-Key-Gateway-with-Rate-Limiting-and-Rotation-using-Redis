import React, { useState, useEffect } from 'react';
import { 
  Key, Plus, RefreshCw, Terminal, Activity, 
  ShieldCheck, AlertOctagon, Clock, Copy, Check, X, ShieldAlert
} from 'lucide-react';
import { Chart as ChartJS, registerables } from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(...registerables);

export default function App() {
  // Navigation
  const [activeTab, setActiveTab] = useState('keys'); // 'keys', 'logs', 'test'
  
  // Data States
  const [tenants, setTenants] = useState([]);
  const [selectedTenant, setSelectedTenant] = useState('');
  const [keys, setKeys] = useState([]);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState([]);
  
  // Modal/Creation States
  const [rateLimitInput, setRateLimitInput] = useState(100);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copiedText, setCopiedText] = useState('');
  const [revealedKey, setRevealedKey] = useState(null); // { key, type: 'created' | 'rotated' }
  
  // Confirmation Modals
  const [keyToRevoke, setKeyToRevoke] = useState(null);
  const [keyToRotate, setKeyToRotate] = useState(null);

  // Interactive Test State
  const [selectedApiKey, setSelectedApiKey] = useState('');
  const [testResponse, setTestResponse] = useState('');
  const [isTesting, setIsTesting] = useState(false);

  // Loading / Error
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch initial Tenants
  useEffect(() => {
    fetchTenants();
  }, []);

  // Fetch data when tenant changes
  useEffect(() => {
    if (selectedTenant) {
      fetchKeys();
      fetchLogs();
      fetchStats();
    }
  }, [selectedTenant]);

  // Set up periodic polling for real-time statistics and logs
  useEffect(() => {
    const interval = setInterval(() => {
      if (selectedTenant) {
        fetchLogs();
        fetchStats();
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedTenant]);

  const fetchTenants = async () => {
    try {
      const res = await fetch('/api/tenants');
      const data = await res.json();
      setTenants(data);
      if (data.length > 0) {
        setSelectedTenant(data[0].id.toString());
      }
    } catch (err) {
      setError('Failed to fetch tenants');
    }
  };

  const fetchKeys = async () => {
    if (!selectedTenant) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/tenants/${selectedTenant}/keys`);
      const data = await res.json();
      setKeys(data);
      if (data.length > 0 && !selectedApiKey) {
        // Default the testing key to the first active key
        const active = data.find(k => k.isActive);
        if (active) setSelectedApiKey(active.maskedKey);
      }
    } catch (err) {
      setError('Failed to fetch API keys');
    } finally {
      setLoading(false);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/audit-logs');
      const data = await res.json();
      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch logs:', err);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/audit-stats');
      const data = await res.json();
      setStats(data);
    } catch (err) {
      console.error('Failed to fetch statistics:', err);
    }
  };

  const handleCreateKey = async (e) => {
    e.preventDefault();
    try {
      setError(null);
      const res = await fetch(`/api/tenants/${selectedTenant}/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rateLimitPerMinute: Number(rateLimitInput) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create key');
      
      setRevealedKey({ key: data.apiKey, type: 'created' });
      setShowCreateModal(false);
      setRateLimitInput(100);
      fetchKeys();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRevokeKey = async () => {
    if (!keyToRevoke) return;
    try {
      setError(null);
      const res = await fetch(`/api/keys/${keyToRevoke.id}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('Failed to revoke API key');
      
      setKeyToRevoke(null);
      fetchKeys();
      fetchLogs();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRotateKey = async () => {
    if (!keyToRotate) return;
    try {
      setError(null);
      const res = await fetch(`/api/keys/${keyToRotate.id}/rotate`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to rotate API key');

      setRevealedKey({ key: data.newApiKey, type: 'rotated' });
      setKeyToRotate(null);
      fetchKeys();
      fetchLogs();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 2000);
  };

  const runGatewayTest = async () => {
    if (!selectedApiKey) return;
    setIsTesting(true);
    setTestResponse('Sending request to API Gateway...');
    
    // We expect the user to input or paste a real key, but if they pick a masked key
    // we alert them.
    if (selectedApiKey.includes('...')) {
      setTestResponse('❌ ERROR:\nYou cannot test using a masked key (e.g. sk_live_...abcd).\nPlease create a new key or rotate an existing one, copy the PLAINTEXT key value, paste it into the key selection input box, and try again.');
      setIsTesting(false);
      return;
    }

    const startTime = performance.now();
    try {
      const res = await fetch('/api/protected', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${selectedApiKey}`
        }
      });
      const duration = (performance.now() - startTime).toFixed(1);
      const data = await res.json();
      
      let headersStr = `HTTP/1.1 ${res.status} ${res.statusText}\n`;
      res.headers.forEach((val, key) => {
        headersStr += `${key}: ${val}\n`;
      });

      setTestResponse(
        `Status: ${res.status} (${res.statusText})\n` +
        `Latency: ${duration}ms\n\n` +
        `Headers:\n${headersStr}\n` +
        `Response Body:\n${JSON.stringify(data, null, 2)}`
      );
      // Refresh statistics after test
      fetchLogs();
      fetchStats();
    } catch (err) {
      setTestResponse(`Network Error: ${err.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  // Compile statistics summaries
  const totalKeys = keys.length;
  const activeKeys = keys.filter(k => k.isActive).length;
  const requestCountTotal = logs.length;
  const rateLimitExceededCount = logs.filter(l => l.statusCode === 429).length;

  // Render chart data
  const times = [...new Set(stats.map(s => s.time))].sort();
  const successData = times.map(t => {
    const match = stats.filter(s => s.time === t && s.statusCode < 400);
    return match.reduce((sum, item) => sum + item.count, 0);
  });
  const rateLimitData = times.map(t => {
    const match = stats.filter(s => s.time === t && s.statusCode === 429);
    return match.reduce((sum, item) => sum + item.count, 0);
  });
  const chartLabels = times.map(t => {
    return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  const chartConfigData = {
    labels: chartLabels.length > 0 ? chartLabels : ['No activity yet'],
    datasets: [
      {
        label: 'Success (2xx)',
        data: successData.length > 0 ? successData : [0],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Rate Limited (429)',
        data: rateLimitData.length > 0 ? rateLimitData : [0],
        borderColor: '#f43f5e',
        backgroundColor: 'rgba(244, 63, 94, 0.1)',
        tension: 0.3,
        fill: true,
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: '#9ca3af', font: { family: 'Inter' } }
      }
    },
    scales: {
      x: {
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { color: '#9ca3af', font: { family: 'Inter' } }
      },
      y: {
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { 
          color: '#9ca3af', 
          font: { family: 'Inter' },
          stepSize: 1
        }
      }
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-logo">🔑</div>
          <div className="brand-title">
            <h1>API Key Gateway</h1>
            <p>Multi-Tenant Gateway Console</p>
          </div>
        </div>

        <div className="tenant-selector-container">
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Tenant Context:</span>
          <select 
            className="tenant-select" 
            value={selectedTenant}
            onChange={(e) => setSelectedTenant(e.target.value)}
          >
            {tenants.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </header>

      {error && (
        <div className="alert-banner warning">
          <ShieldAlert size={20} style={{ color: 'var(--color-warning)' }} />
          <div className="alert-banner-content">
            <h4>Application Error</h4>
            <p>{error}</p>
          </div>
          <button className="modal-close" onClick={() => setError(null)}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Stats Counter Row */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-info">
            <h3>Total API Keys</h3>
            <div className="stat-value">{totalKeys}</div>
          </div>
          <div className="stat-icon-wrapper primary">
            <Key size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Active Keys</h3>
            <div className="stat-value">{activeKeys}</div>
          </div>
          <div className="stat-icon-wrapper success">
            <ShieldCheck size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Total Audited Requests</h3>
            <div className="stat-value">{requestCountTotal}</div>
          </div>
          <div className="stat-icon-wrapper info">
            <Activity size={22} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Rate Limit Blocks (429)</h3>
            <div className="stat-value">{rateLimitExceededCount}</div>
          </div>
          <div className="stat-icon-wrapper danger">
            <AlertOctagon size={22} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <nav className="tab-nav">
        <button 
          className={`tab-button ${activeTab === 'keys' ? 'active' : ''}`}
          onClick={() => setActiveTab('keys')}
        >
          API Keys Management
        </button>
        <button 
          className={`tab-button ${activeTab === 'logs' ? 'active' : ''}`}
          onClick={() => setActiveTab('logs')}
        >
          Audit Logging Logs
        </button>
        <button 
          className={`tab-button ${activeTab === 'test' ? 'active' : ''}`}
          onClick={() => setActiveTab('test')}
        >
          Gateway Live Test Console
        </button>
      </nav>

      {/* Tab Contents */}
      <div className="dashboard-grid">
        {/* Left main column */}
        <div className="card-section">
          {activeTab === 'keys' && (
            <>
              <div className="card-header">
                <span className="card-title">
                  <Key size={18} /> API Key Records
                </span>
                <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
                  <Plus size={16} /> Create Key
                </button>
              </div>
              <div className="card-body">
                {loading && keys.length === 0 ? (
                  <p style={{ textAlign: 'center', padding: '2rem' }}>Loading keys...</p>
                ) : keys.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">🔑</div>
                    <h3>No keys found</h3>
                    <p>Generate your first API key for this tenant to get started.</p>
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Masked Key</th>
                          <th>Created At</th>
                          <th>Expiry Date</th>
                          <th>Limit/Min</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {keys.map((k) => (
                          <tr key={k.id}>
                            <td className="code-font">{k.maskedKey}</td>
                            <td>{new Date(k.createdAt).toLocaleDateString()} {new Date(k.createdAt).toLocaleTimeString()}</td>
                            <td>
                              {k.expiresAt ? (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <Clock size={12} />
                                  {new Date(k.expiresAt).toLocaleTimeString()} (Grace)
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>Never</span>
                              )}
                            </td>
                            <td>{k.rateLimitPerMinute} reqs</td>
                            <td>
                              <span className={`badge ${k.isActive ? 'badge-success' : 'badge-danger'}`}>
                                {k.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {k.isActive && (
                                <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                                  <button 
                                    className="btn-primary-link"
                                    onClick={() => setKeyToRotate(k)}
                                  >
                                    Rotate
                                  </button>
                                  <button 
                                    className="btn-danger-link"
                                    onClick={() => setKeyToRevoke(k)}
                                  >
                                    Revoke
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'logs' && (
            <>
              <div className="card-header">
                <span className="card-title">
                  <Activity size={18} /> Gateway Request Auditing
                </span>
                <button className="btn btn-secondary btn-icon-only" onClick={fetchLogs}>
                  <RefreshCw size={16} />
                </button>
              </div>
              <div className="card-body">
                {logs.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-icon">📈</div>
                    <h3>No audited requests</h3>
                    <p>Send requests through the gateway using active API keys.</p>
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>API Key Prefix</th>
                          <th>Target Route</th>
                          <th>Status Code</th>
                          <th>Audited Timestamp</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.slice(0, 50).map((l) => (
                          <tr key={l.id}>
                            <td className="code-font">{l.keyPrefix}...{l.lastFour}</td>
                            <td className="code-font">{l.endpoint}</td>
                            <td>
                              <span className={`badge ${l.statusCode === 429 ? 'badge-danger' : l.statusCode >= 400 ? 'badge-warning' : 'badge-success'}`}>
                                {l.statusCode}
                              </span>
                            </td>
                            <td>{new Date(l.timestamp).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'test' && (
            <>
              <div className="card-header">
                <span className="card-title">
                  <Terminal size={18} /> Live Request Testing Console
                </span>
              </div>
              <div className="card-body">
                <div className="alert-banner">
                  <Clock size={20} style={{ color: 'var(--color-primary)' }} />
                  <div className="alert-banner-content">
                    <h4>How to verify Rate Limiting & Rotation</h4>
                    <p style={{ fontSize: '0.8rem' }}>
                      To trigger <strong>Rate Limiting (429)</strong>, click "Send Gateway Request" rapidly to exceed the configured key limit.
                      To verify <strong>Key Rotation</strong>, copy the rotated key plaintext, select "Input Custom Key" in the key selector, paste the new key, and send requests. The old key remains valid for exactly 1 minute.
                    </p>
                  </div>
                </div>

                <div className="test-panel-grid">
                  <div>
                    <div className="form-group">
                      <label className="form-label">API Key Selection</label>
                      <select 
                        className="form-input" 
                        value={selectedApiKey}
                        onChange={(e) => setSelectedApiKey(e.target.value)}
                      >
                        <option value="">-- Choose Key --</option>
                        {keys.filter(k => k.isActive).map(k => (
                          <option key={k.id} value={k.maskedKey}>
                            {k.maskedKey} (Masked - Dev Mode Only)
                          </option>
                        ))}
                        <option value="custom">-- Input Custom Key (Paste Plaintext Here) --</option>
                      </select>
                    </div>

                    {selectedApiKey === 'custom' || !selectedApiKey.includes('sk_live_') ? (
                      <div className="form-group">
                        <label className="form-label">Plaintext API Key String</label>
                        <input 
                          type="text" 
                          className="form-input code-font" 
                          placeholder="Paste sk_live_... value copied during creation/rotation"
                          value={selectedApiKey === 'custom' ? '' : selectedApiKey}
                          onChange={(e) => setSelectedApiKey(e.target.value)}
                        />
                      </div>
                    ) : null}

                    <div className="form-group">
                      <label className="form-label">Gateway Endpoint Target</label>
                      <input 
                        type="text" 
                        className="form-input code-font" 
                        value="/api/protected" 
                        disabled 
                      />
                    </div>

                    <button 
                      className="btn btn-primary" 
                      onClick={runGatewayTest}
                      disabled={isTesting || !selectedApiKey}
                      style={{ width: '100%', padding: '0.75rem' }}
                    >
                      {isTesting ? 'Simulating Traffic...' : 'Send Gateway Request'}
                    </button>
                  </div>

                  <div>
                    <label className="form-label">Console Output</label>
                    <div className="test-console">
                      {testResponse || 'Idle. Ready to submit gateway request.'}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right analytics column */}
        <div className="card-section">
          <div className="card-header">
            <span className="card-title">
              <Activity size={18} /> Request Analytics
            </span>
          </div>
          <div className="card-body" style={{ height: '320px', position: 'relative' }}>
            <Line data={chartConfigData} options={chartOptions} />
          </div>
        </div>
      </div>

      {/* REVEAL KEY MODAL (Plaintext Key Display) */}
      {revealedKey && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>API Key Generated Successfully</h3>
              <button className="modal-close" onClick={() => setRevealedKey(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Make sure to copy your API key now. For security reasons, <strong>we cannot display it again</strong>.
              </p>

              <div className="secret-display-box">
                <span style={{ fontSize: '0.9rem' }}>{revealedKey.key}</span>
                <button 
                  className="btn-copy" 
                  onClick={() => handleCopy(revealedKey.key)}
                >
                  {copiedText === revealedKey.key ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: 'var(--color-success)' }}>
                      <Check size={12} /> Copied
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Copy size={12} /> Copy
                    </span>
                  )}
                </button>
              </div>

              {revealedKey.type === 'rotated' && (
                <div className="alert-banner warning" style={{ margin: '1rem 0 0 0', padding: '0.75rem' }}>
                  <Clock size={16} />
                  <div className="alert-banner-content">
                    <p style={{ fontSize: '0.75rem' }}>
                      <strong>Rotation Grace Period:</strong> The old key will remain valid for exactly 1 minute to avoid client service downtime.
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setRevealedKey(null)}>
                Done & Verified
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE KEY MODAL */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <form onSubmit={handleCreateKey}>
              <div className="modal-header">
                <h3>Generate API Key</h3>
                <button type="button" className="modal-close" onClick={() => setShowCreateModal(false)}>
                  <X size={18} />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Requests Allowed Per Minute</label>
                  <input 
                    type="number" 
                    className="form-input" 
                    min="1" 
                    max="10000"
                    required
                    value={rateLimitInput}
                    onChange={(e) => setRateLimitInput(e.target.value)}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'block' }}>
                    Clients sending requests exceeding this value within 60 seconds will receive HTTP 429.
                  </span>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Generate Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM ROTATE KEY MODAL */}
      {keyToRotate && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Rotate API Key?</h3>
              <button className="modal-close" onClick={() => setKeyToRotate(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Are you sure you want to rotate the key <strong className="code-font">{keyToRotate.maskedKey}</strong>?
              </p>
              <div className="alert-banner warning" style={{ padding: '0.75rem', margin: 0 }}>
                <Clock size={16} />
                <div className="alert-banner-content">
                  <p style={{ fontSize: '0.75rem' }}>
                    A new key will be generated immediately. The old key will expire and become invalid in <strong>1 minute</strong>.
                  </p>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setKeyToRotate(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleRotateKey}>
                Confirm Rotation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM REVOKE KEY MODAL */}
      {keyToRevoke && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header" style={{ color: 'var(--color-danger)' }}>
              <h3>Revoke API Key?</h3>
              <button className="modal-close" onClick={() => setKeyToRevoke(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Are you sure you want to revoke key <strong className="code-font">{keyToRevoke.maskedKey}</strong>?
              </p>
              <p style={{ fontSize: '0.8rem', color: 'var(--color-danger)' }}>
                Warning: This action is irreversible. All applications using this key will immediately be blocked from accessing the API.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setKeyToRevoke(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" style={{ backgroundColor: 'var(--color-danger)', border: 'none' }} onClick={handleRevokeKey}>
                Revoke Key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
