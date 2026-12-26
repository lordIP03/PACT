'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  adminLogin,
  fetchAdminReviewDetail,
  fetchAdminReviews,
  submitReviewDecisionApi,
  type AdminUserProfile,
  type ReviewDetailResponse,
  type ReviewListItem,
} from '@/services/adminApi';
import { RoutePreview } from '@/components/RoutePreview';

type StatusTab = 'pending' | 'approved' | 'rejected' | 'all';

function formatRupees(paise: number): string {
  return `₹${(paise / 100).toFixed(0)}`;
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}

export function AdminDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUserProfile | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [statusTab, setStatusTab] = useState<StatusTab>('pending');
  const [reviews, setReviews] = useState<ReviewListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReviewDetailResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [decisionReason, setDecisionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadList = useCallback(
    async (authToken: string, tab: StatusTab) => {
      setLoadingList(true);
      setFeedback(null);
      try {
        const res = await fetchAdminReviews(authToken, tab);
        setReviews(res.items);
        if (res.items.length > 0) {
          setSelectedId((prev) =>
            prev && res.items.some((i) => i.id === prev)
              ? prev
              : res.items[0].id,
          );
        } else {
          setSelectedId(null);
          setDetail(null);
        }
      } catch (err) {
        setFeedback(
          err instanceof Error ? err.message : 'Failed to load reviews.',
        );
      } finally {
        setLoadingList(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!token) return;
    void loadList(token, statusTab);
  }, [token, statusTab, loadList]);

  useEffect(() => {
    if (!token || !selectedId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setDecisionReason('');
    void fetchAdminReviewDetail(token, selectedId)
      .then(setDetail)
      .catch((err) =>
        setFeedback(
          err instanceof Error ? err.message : 'Failed to load review evidence.',
        ),
      )
      .finally(() => setLoadingDetail(false));
  }, [token, selectedId]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await adminLogin(email.trim(), password);
      setToken(result.accessToken);
      setAdminUser(result.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!token || !detail) return;
    if (decisionReason.trim().length < 3) {
      setFeedback('Please enter a decision reason (at least 3 characters).');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitReviewDecisionApi(
        token,
        detail.report.id,
        decision,
        decisionReason.trim(),
      );
      setFeedback(
        decision === 'approved'
          ? 'Approved: 100% simulated stake returned to runner.'
          : 'Rejected: 100% simulated stake allocated to charity.',
      );
      await loadList(token, statusTab);
      const updatedDetail = await fetchAdminReviewDetail(token, detail.report.id);
      setDetail(updatedDetail);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Failed to record decision.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!token || !adminUser) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#F2EBDD',
          color: '#173F35',
        }}
      >
        <form
          onSubmit={handleLogin}
          style={{
            width: '100%',
            maxWidth: '400px',
            background: '#FFFFFF',
            border: '1px solid rgba(23, 63, 53, 0.16)',
            borderRadius: '14px',
            padding: '32px',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.75rem',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: '#D18A52',
              textTransform: 'uppercase',
            }}
          >
            Internal Reviewer Access
          </p>
          <h1 style={{ margin: '8px 0 6px', fontSize: '1.8rem', fontWeight: 900 }}>
            PACT Admin
          </h1>
          <p style={{ margin: '0 0 24px', opacity: 0.72, fontSize: '0.92rem' }}>
            Sign in with an authorized PACT reviewer account to inspect
            technical interruption claims.
          </p>

          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>
            Admin Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@pact.app"
              style={{
                display: 'block',
                width: '100%',
                boxSizing: 'border-box',
                marginTop: '6px',
                marginBottom: '16px',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(23, 63, 53, 0.25)',
                fontSize: '0.95rem',
              }}
            />
          </label>

          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                display: 'block',
                width: '100%',
                boxSizing: 'border-box',
                marginTop: '6px',
                marginBottom: '20px',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(23, 63, 53, 0.25)',
                fontSize: '0.95rem',
              }}
            />
          </label>

          {authError && (
            <p
              style={{
                margin: '0 0 16px',
                padding: '10px 12px',
                borderRadius: '8px',
                background: 'rgba(209, 138, 82, 0.16)',
                color: '#7A3E12',
                fontSize: '0.88rem',
              }}
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={signingIn}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '8px',
              border: 'none',
              background: '#173F35',
              color: '#F2EBDD',
              fontSize: '0.95rem',
              fontWeight: 700,
              cursor: signingIn ? 'wait' : 'pointer',
            }}
          >
            {signingIn ? 'Verifying...' : 'Sign In'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F2EBDD', color: '#173F35' }}>
      <header
        style={{
          background: '#173F35',
          color: '#F2EBDD',
          padding: '18px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <strong style={{ fontSize: '1.25rem', letterSpacing: '-0.02em' }}>
            PACT
          </strong>
          <span style={{ marginLeft: '12px', opacity: 0.75, fontSize: '0.9rem' }}>
            Technical Interruption Review
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ fontSize: '0.88rem', opacity: 0.85 }}>
            {adminUser.email}
          </span>
          <button
            type="button"
            onClick={() => {
              setToken(null);
              setAdminUser(null);
              setDetail(null);
            }}
            style={{
              background: 'transparent',
              border: '1px solid rgba(242, 235, 221, 0.4)',
              color: '#F2EBDD',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
            Sign Out
          </button>
        </div>
      </header>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 32px' }}>
        <div
          style={{
            display: 'flex',
            gap: '8px',
            marginBottom: '20px',
            flexWrap: 'wrap',
          }}
        >
          {(['pending', 'approved', 'rejected', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusTab(tab)}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid #173F35',
                background: statusTab === tab ? '#173F35' : '#FFFFFF',
                color: statusTab === tab ? '#F2EBDD' : '#173F35',
                fontWeight: 600,
                fontSize: '0.85rem',
                textTransform: 'capitalize',
                cursor: 'pointer',
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            style={{
              marginBottom: '16px',
              padding: '12px 16px',
              borderRadius: '8px',
              background: '#FFFFFF',
              borderLeft: '4px solid #D18A52',
              fontSize: '0.9rem',
            }}
          >
            {feedback}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '340px 1fr',
            gap: '20px',
            alignItems: 'start',
          }}
        >
          <section
            style={{
              background: '#FFFFFF',
              borderRadius: '12px',
              border: '1px solid rgba(23, 63, 53, 0.14)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '14px 16px',
                borderBottom: '1px solid rgba(23, 63, 53, 0.1)',
                fontWeight: 700,
                fontSize: '0.9rem',
              }}
            >
              Claims Queue ({reviews.length})
            </div>

            {loadingList ? (
              <p style={{ padding: '16px', opacity: 0.7 }}>Loading queue...</p>
            ) : reviews.length === 0 ? (
              <p style={{ padding: '16px', opacity: 0.7, fontSize: '0.9rem' }}>
                No {statusTab === 'all' ? '' : statusTab} reports found.
              </p>
            ) : (
              reviews.map((item) => {
                const isSelected = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '14px 16px',
                      border: 'none',
                      borderBottom: '1px solid rgba(23, 63, 53, 0.08)',
                      background: isSelected
                        ? 'rgba(23, 63, 53, 0.08)'
                        : '#FFFFFF',
                      cursor: 'pointer',
                      color: '#173F35',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: '4px',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                      }}
                    >
                      <span>{item.user.name ?? item.user.email}</span>
                      <span>
                        {formatRupees(
                          item.activitySession.commitment.stakeAmountPaise,
                        )}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', opacity: 0.72 }}>
                      {new Date(item.reportedAt).toLocaleString()} ·{' '}
                      <strong>{item.reviewStatus}</strong>
                    </div>
                  </button>
                );
              })
            )}
          </section>

          <section
            style={{
              background: '#FFFFFF',
              borderRadius: '12px',
              border: '1px solid rgba(23, 63, 53, 0.14)',
              padding: '24px',
            }}
          >
            {loadingDetail ? (
              <p style={{ opacity: 0.7 }}>Loading evidence...</p>
            ) : !detail ? (
              <p style={{ opacity: 0.7 }}>
                Select a claim from the queue to inspect GPS and lifecycle
                evidence.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '20px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    borderBottom: '1px solid rgba(23, 63, 53, 0.1)',
                    paddingBottom: '16px',
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
                      {detail.report.user.name ?? detail.report.user.email}
                    </h2>
                    <p style={{ margin: '4px 0 0', opacity: 0.7, fontSize: '0.88rem' }}>
                      {detail.report.user.email} · Report #{detail.report.id.slice(0, 8)}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                      {formatRupees(
                        detail.report.activitySession.commitment.stakeAmountPaise,
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>
                      Status: <strong>{detail.report.reviewStatus}</strong>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>
                    Runner Interruption Explanation
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      padding: '12px 14px',
                      background: '#F2EBDD',
                      borderRadius: '8px',
                      fontSize: '0.92rem',
                    }}
                  >
                    {detail.report.reason}
                  </p>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div style={{ padding: '12px', background: '#F2EBDD', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>Run goal</div>
                    <div style={{ fontWeight: 700 }}>
                      {detail.report.activitySession.commitment.plannedDistanceMeters != null
                        ? `${detail.report.activitySession.commitment.plannedDistanceMeters / 1000} km`
                        : formatDuration(detail.report.activitySession.commitment.plannedDurationSeconds)}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#F2EBDD', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>Elapsed Recorded</div>
                    <div style={{ fontWeight: 700 }}>
                      {formatDuration(
                        detail.report.activitySession.elapsedDurationSeconds,
                      )}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#F2EBDD', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>Distance Recorded</div>
                    <div style={{ fontWeight: 700 }}>
                      {detail.report.activitySession.distanceMeters !== null
                        ? `${(detail.report.activitySession.distanceMeters / 1000).toFixed(2)} km`
                        : '0.00 km'}
                    </div>
                  </div>
                  <div style={{ padding: '12px', background: '#F2EBDD', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>GPS Samples</div>
                    <div style={{ fontWeight: 700 }}>{detail.gpsPointCount}</div>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem' }}>
                    GPS Route & Last Recorded Point
                  </h3>
                  <RoutePreview points={detail.report.activitySession.gpsPoints} />
                  {detail.lastGpsPoint && (
                    <p style={{ margin: '8px 0 0', fontSize: '0.82rem', opacity: 0.78 }}>
                      Last point #{detail.lastGpsPoint.sequenceNumber}:{' '}
                      {detail.lastGpsPoint.latitude.toFixed(5)},{' '}
                      {detail.lastGpsPoint.longitude.toFixed(5)} at{' '}
                      {new Date(detail.lastGpsPoint.recordedAt).toLocaleString()} (acc{' '}
                      {detail.lastGpsPoint.accuracyMeters ?? 'n/a'}m)
                    </p>
                  )}
                </div>

                {detail.report.evidenceJson?.appEvents &&
                  detail.report.evidenceJson.appEvents.length > 0 && (
                    <div>
                      <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>
                        App Lifecycle Logs
                      </h3>
                      <pre
                        style={{
                          margin: 0,
                          padding: '12px',
                          background: '#F2EBDD',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          overflowX: 'auto',
                        }}
                      >
                        {JSON.stringify(
                          detail.report.evidenceJson.appEvents,
                          null,
                          2,
                        )}
                      </pre>
                    </div>
                  )}

                {detail.report.adminReview ? (
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '10px',
                      border: '1px solid rgba(23, 63, 53, 0.2)',
                      background: '#F2EBDD',
                    }}
                  >
                    <h3 style={{ margin: '0 0 6px', fontSize: '0.95rem' }}>
                      Audit Decision: {detail.report.adminReview.decision.toUpperCase()}
                    </h3>
                    <p style={{ margin: '0 0 6px', fontSize: '0.9rem' }}>
                      {detail.report.adminReview.decisionReason}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.8rem', opacity: 0.72 }}>
                      Reviewed by {detail.report.adminReview.admin.email} on{' '}
                      {new Date(
                        detail.report.adminReview.reviewedAt,
                      ).toLocaleString()}
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      paddingTop: '16px',
                      borderTop: '1px solid rgba(23, 63, 53, 0.12)',
                    }}
                  >
                    <label
                      style={{
                        display: 'block',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                        marginBottom: '8px',
                      }}
                    >
                      Mandatory Decision Reason
                      <textarea
                        rows={3}
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                        placeholder="Document why this claim is approved (return stake) or rejected (forfeit to charity)..."
                        style={{
                          display: 'block',
                          width: '100%',
                          boxSizing: 'border-box',
                          marginTop: '6px',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid rgba(23, 63, 53, 0.25)',
                          fontSize: '0.9rem',
                          fontFamily: 'inherit',
                        }}
                      />
                    </label>

                    <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDecision('approved')}
                        style={{
                          padding: '10px 18px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#173F35',
                          color: '#F2EBDD',
                          fontWeight: 700,
                          cursor: submitting ? 'wait' : 'pointer',
                        }}
                      >
                        Approve &amp; Return Stake
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDecision('rejected')}
                        style={{
                          padding: '10px 18px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#D18A52',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          cursor: submitting ? 'wait' : 'pointer',
                        }}
                      >
                        Reject &amp; Forfeit to Charity
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
