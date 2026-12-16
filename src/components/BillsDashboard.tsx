import React, { useState, useEffect } from 'react';
import { useCurrentUser } from '../hooks/useCurrentUser';
import './BillsDashboard.css';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

interface PaymentInfo {
  id: number;
  payment_image_url: string;
  total_amount: number;
  comment: string | null;
  created_at: string;
}

interface Bill {
  id: number;
  amount: number;
  comment: string | null;
  bill_image_url: string;
  upi_screenshot_url: string;
  status: string;
  created_at: string;
  payment_id: number | null;
  payment: PaymentInfo | null;
}

interface PendingBill extends Bill {
  user_id: number;
  full_name: string;
  email: string;
}

const compressImage = (file: File, maxWidth = 600, maxHeight = 800, quality = 0.6): Promise<File> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file); // fallback

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".jpeg", {
                type: 'image/jpeg',
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

const BillsDashboard: React.FC = () => {
  const { isLoggedIn, executiveRole } = useCurrentUser();
  const [activeTab, setActiveTab] = useState<'my_bills' | 'treasurer'>('my_bills');
  const [myBills, setMyBills] = useState<Bill[]>([]);
  const [pendingBills, setPendingBills] = useState<PendingBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [amount, setAmount] = useState('');
  const [comment, setComment] = useState('');
  const [billImage, setBillImage] = useState<File | null>(null);
  const [upiScreenshot, setUpiScreenshot] = useState<File | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Treasurer State
  const [paymentImage, setPaymentImage] = useState<File | null>(null);
  const [paymentComment, setPaymentComment] = useState('');
  const [selectedBills, setSelectedBills] = useState<Set<number>>(new Set());
  const [payLoading, setPayLoading] = useState(false);

  const fetchMyBills = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const token = localStorage.getItem('access_token');
      if (!token) return;
      const res = await fetch(`${API_URL}/api/bills/my`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.detail || `Server error: ${res.status}`);
      }
      const data = await res.json();
      setMyBills(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchPendingBills = async (silent = false) => {
    if (executiveRole !== 'Treasurer') return;
    try {
      if (!silent) setLoading(true);
      const token = localStorage.getItem('access_token');
      if (!token) return;
      const res = await fetch(`${API_URL}/api/bills/pending`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.detail || `Server error: ${res.status}`);
      }
      const data = await res.json();
      setPendingBills(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (isLoggedIn && executiveRole) {
      fetchMyBills();
      if (executiveRole === 'Treasurer') {
        fetchPendingBills();
      }

      const intervalId = setInterval(() => {
        fetchMyBills(true);
        if (executiveRole === 'Treasurer') {
          fetchPendingBills(true);
        }
      }, 5000); // Poll every 5 seconds for dynamic updates

      return () => clearInterval(intervalId);
    }
  }, [isLoggedIn, executiveRole]);

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!amount || !billImage || !upiScreenshot) {
      setSubmitError('Please fill all fields');
      return;
    }

    setSubmitLoading(true);
    try {
      const token = localStorage.getItem('access_token');

      const compressedBill = await compressImage(billImage);
      const compressedUpi = await compressImage(upiScreenshot);

      const formData = new FormData();
      formData.append('amount', amount);
      if (comment) formData.append('comment', comment);
      formData.append('bill_image', compressedBill);
      formData.append('upi_screenshot', compressedUpi);

      const res = await fetch(`${API_URL}/api/bills`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Failed to submit bill');
      }

      setAmount('');
      setComment('');
      setBillImage(null);
      setUpiScreenshot(null);

      // Reset file inputs visually
      const fileInputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
      fileInputs.forEach(input => input.value = '');

      fetchMyBills();
    } catch (err: any) {
      setSubmitError(err.message);
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleBulkPay = async (userId: number) => {
    const userBills = pendingBills.filter(b => b.user_id === userId && selectedBills.has(b.id));
    if (userBills.length === 0) return;
    if (!paymentImage) {
      alert("Please upload a payment proof image.");
      return;
    }

    setPayLoading(true);
    try {
      const token = localStorage.getItem('access_token');
      const compressedPaymentImage = await compressImage(paymentImage);

      const formData = new FormData();
      formData.append('bill_ids', userBills.map(b => b.id).join(','));
      if (paymentComment) formData.append('comment', paymentComment);
      formData.append('payment_image', compressedPaymentImage);

      const res = await fetch(`${API_URL}/api/bills/pay`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Failed to process payment');
      }

      setPaymentImage(null);
      setPaymentComment('');
      setSelectedBills(new Set());
      fetchPendingBills();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setPayLoading(false);
    }
  };

  const handleRejectBill = async (billId: number) => {
    if (!window.confirm("Are you sure you want to reject this bill?")) return;

    try {
      const token = localStorage.getItem('access_token');
      const res = await fetch(`${API_URL}/api/bills/${billId}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || 'Failed to reject bill');
      }
      fetchPendingBills();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const toggleBillSelection = (billId: number) => {
    const newSet = new Set(selectedBills);
    if (newSet.has(billId)) newSet.delete(billId);
    else newSet.add(billId);
    setSelectedBills(newSet);
  };

  if (!isLoggedIn) {
    return (
      <div className="bills-layout" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="bills-card-flat" style={{ textAlign: 'center', maxWidth: '400px', width: '100%', padding: '48px 32px' }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#dadce0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '24px' }}>
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
          <h2 style={{ margin: '0 0 12px 0', fontSize: '1.5rem', fontWeight: 400, color: '#202124' }}>Login Required</h2>
          <p style={{ margin: '0 0 32px 0', color: '#5f6368', fontSize: '0.95rem', lineHeight: 1.5 }}>You must be logged in to access the reimbursements portal.</p>
          <button className="bills-btn-primary" onClick={() => window.location.href = '/'} style={{ width: '100%' }}>Return Home</button>
        </div>
      </div>
    );
  }

  if (!executiveRole) {
    return (
      <div className="bills-layout" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="bills-card-flat" style={{ textAlign: 'center', maxWidth: '400px', width: '100%', padding: '48px 32px' }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#dadce0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '24px' }}>
            <circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
          </svg>
          <h2 style={{ margin: '0 0 12px 0', fontSize: '1.5rem', fontWeight: 400, color: '#202124' }}>Access Restricted</h2>
          <p style={{ margin: '0 0 32px 0', color: '#5f6368', fontSize: '0.95rem', lineHeight: 1.5 }}>This dashboard is strictly for Executive Committee members.</p>
          <button className="bills-btn-primary" onClick={() => window.location.href = '/'} style={{ width: '100%' }}>Return Home</button>
        </div>
      </div>
    );
  }

  // Group pending bills by user for Treasurer view
  const pendingByUser = pendingBills.reduce((acc, bill) => {
    if (!acc[bill.user_id]) acc[bill.user_id] = [];
    acc[bill.user_id].push(bill);
    return acc;
  }, {} as Record<number, PendingBill[]>);

  return (
    <div className="bills-layout">
      <header className="bills-header">
        <div className="bills-header-top">
          <a className="bills-back-link" href="/">← Back to main site</a>
          <h1 className="bills-main-title">Reimbursements</h1>
        </div>
        <div className="bills-tabs-container">
          <button
            type="button"
            className={`bills-tab ${activeTab === 'my_bills' ? 'active' : ''}`}
            onClick={() => setActiveTab('my_bills')}
          >
            My Reimbursements
          </button>
          {executiveRole === 'Treasurer' && (
            <button
              type="button"
              className={`bills-tab ${activeTab === 'treasurer' ? 'active' : ''}`}
              onClick={() => setActiveTab('treasurer')}
            >
              Pending Approvals
            </button>
          )}
        </div>
      </header>

      <main className="bills-main">
        {activeTab === 'my_bills' && (
          <div className="bills-content-container">

            <div className="bills-grid">
              <div className="bills-card-flat">
                <h3 className="bills-card-title">Submit New Request</h3>
                {submitError && <div className="bills-alert bills-alert-error">{submitError}</div>}

                <form onSubmit={handleSubmitBill}>
                  <div className="bills-form-group">
                    <label className="bills-label">Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      required
                      className="bills-input"
                      placeholder="e.g. 500"
                    />
                  </div>
                  <div className="bills-form-group">
                    <label className="bills-label">Comment / Purpose (Optional)</label>
                    <input
                      type="text"
                      value={comment}
                      onChange={e => setComment(e.target.value)}
                      className="bills-input"
                      placeholder="e.g. Snacks for meetup"
                    />
                  </div>
                  <div className="bills-form-group">
                    <label className="bills-label">Bill/Invoice Image</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => setBillImage(e.target.files?.[0] || null)}
                      required
                      className="bills-file-input"
                    />
                  </div>
                  <div className="bills-form-group">
                    <label className="bills-label">UPI Payment Screenshot</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => setUpiScreenshot(e.target.files?.[0] || null)}
                      required
                      className="bills-file-input"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitLoading}
                    className="bills-btn-primary"
                    style={{ marginTop: '8px' }}
                  >
                    {submitLoading ? 'Uploading...' : 'Submit Request'}
                  </button>
                </form>
              </div>

              <div>
                <h3 className="bills-card-title">History</h3>
                {error && <div className="bills-alert bills-alert-error">{error}</div>}

                {loading ? <p style={{ color: '#5f6368' }}>Loading...</p> : myBills.length === 0 ? (
                  <div className="bills-card-flat" style={{ textAlign: 'center', color: '#5f6368' }}>
                    No requests submitted yet.
                  </div>
                ) : (
                  <div className="bills-list">
                    {myBills.map(bill => (
                      <div key={bill.id} className="bills-list-item" style={{ flexDirection: 'column', alignItems: 'stretch', padding: '24px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div className="bills-item-amount">₹{bill.amount.toLocaleString('en-IN')}</div>
                            <div className="bills-item-date">{new Date(bill.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                            {bill.comment && (
                              <div style={{ marginTop: '8px', fontSize: '0.9rem', color: '#3c4043' }}>
                                <strong>Comment:</strong> {bill.comment}
                              </div>
                            )}
                            <div style={{ display: 'flex', gap: '16px', marginTop: '12px' }}>
                              <a href={bill.bill_image_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.875rem', color: '#1a73e8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                                Receipt
                              </a>
                              <a href={bill.upi_screenshot_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.875rem', color: '#1a73e8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" ry="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>
                                Payment
                              </a>
                            </div>
                          </div>
                          <div>
                            <span className={`bills-status-badge ${bill.status === 'Paid' ? 'bills-status-paid' : (bill.status === 'Rejected' ? 'bills-status-rejected' : 'bills-status-pending')}`}>
                              {bill.status}
                            </span>
                          </div>
                        </div>

                        {bill.payment && (
                          <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #dadce0' }}>
                            <p style={{ fontSize: '0.875rem', color: '#5f6368', margin: '0 0 12px 0', lineHeight: 1.5 }}>
                              Processed in a bulk payout of <strong style={{ color: '#202124' }}>₹{bill.payment.total_amount.toLocaleString('en-IN')}</strong> on {new Date(bill.payment.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                            {bill.payment.comment && (
                              <p style={{ fontSize: '0.875rem', color: '#3c4043', margin: '0 0 12px 0', lineHeight: 1.5 }}>
                                <strong>Treasurer Note:</strong> {bill.payment.comment}
                              </p>
                            )}
                            <a href={bill.payment.payment_image_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.875rem', color: '#0f9d58', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 500 }}>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                              View Treasurer Payment Proof
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'treasurer' && executiveRole === 'Treasurer' && (
          <div className="bills-content-container">

            {Object.keys(pendingByUser).length === 0 ? (
              <div className="bills-card-flat" style={{ textAlign: 'center', padding: '60px 20px', color: '#5f6368' }}>
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#dadce0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '16px' }}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                <h3 style={{ margin: '0 0 8px 0', fontWeight: 400, color: '#202124' }}>All Caught Up</h3>
                <p style={{ margin: 0, fontSize: '0.9rem' }}>There are no pending reimbursement requests.</p>
              </div>
            ) : (
              Object.entries(pendingByUser).map(([userIdStr, bills]) => {
                const userId = parseInt(userIdStr);
                const userBills = bills;
                const userName = userBills[0].full_name;
                const userEmail = userBills[0].email;

                const selectedUserBills = userBills.filter(b => selectedBills.has(b.id));
                const selectedTotal = selectedUserBills.reduce((sum, b) => sum + b.amount, 0);

                return (
                  <div key={userId} className="bills-card">
                    <div className="bills-user-header">
                      <div>
                        <div className="bills-user-name">{userName}</div>
                        <div className="bills-user-email">{userEmail}</div>
                      </div>
                      <span className="bills-total-badge">{userBills.length} pending</span>
                    </div>

                    <div style={{ marginBottom: '24px' }}>
                      {userBills.map(bill => (
                        <div
                          key={bill.id}
                          className={`bills-selectable-row ${selectedBills.has(bill.id) ? 'selected' : ''}`}
                          onClick={() => toggleBillSelection(bill.id)}
                        >
                          <input
                            type="checkbox"
                            className="bills-checkbox"
                            checked={selectedBills.has(bill.id)}
                            readOnly
                          />
                          <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <div style={{ fontWeight: 500, fontSize: '1rem', color: '#202124' }}>₹{bill.amount.toLocaleString('en-IN')}</div>
                              <div style={{ fontSize: '0.875rem', color: '#5f6368', marginTop: '4px' }}>{new Date(bill.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                              {bill.comment && (
                                <div style={{ marginTop: '4px', fontSize: '0.85rem', color: '#3c4043' }}>
                                  <strong>Comment:</strong> {bill.comment}
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }} onClick={e => e.stopPropagation()}>
                              <a href={bill.bill_image_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.875rem', color: '#1a73e8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                                Receipt
                              </a>
                              <a href={bill.upi_screenshot_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.875rem', color: '#1a73e8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" ry="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>
                                Payment
                              </a>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleRejectBill(bill.id); }}
                                style={{ background: 'none', border: 'none', color: '#d93025', cursor: 'pointer', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                              >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
                                Reject
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {selectedUserBills.length > 0 && (
                      <div style={{ padding: '20px', backgroundColor: '#f8f9fa', borderRadius: '8px', border: '1px solid #dadce0' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                          <span style={{ fontWeight: 500, color: '#3c4043' }}>Payout Total ({selectedUserBills.length} selected):</span>
                          <strong style={{ fontSize: '1.5rem', color: '#1a73e8' }}>₹{selectedTotal.toLocaleString('en-IN')}</strong>
                        </div>
                        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                          <div className="bills-form-group" style={{ flex: 1, margin: 0, minWidth: '200px' }}>
                            <label className="bills-label">Treasurer Comment (Optional)</label>
                            <input
                              type="text"
                              value={paymentComment}
                              onChange={e => setPaymentComment(e.target.value)}
                              className="bills-input"
                              placeholder="e.g. Cleared via UPI"
                            />
                          </div>
                          <div className="bills-form-group" style={{ flex: 1, margin: 0, minWidth: '200px' }}>
                            <label className="bills-label">Upload Payment Confirmation Image</label>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={e => setPaymentImage(e.target.files?.[0] || null)}
                              className="bills-file-input"
                              style={{ backgroundColor: '#fff' }}
                            />
                          </div>
                          <button
                            disabled={payLoading}
                            onClick={() => handleBulkPay(userId)}
                            className="bills-btn-primary"
                            style={{ height: 'fit-content', padding: '12px 24px' }}
                          >
                            {payLoading ? 'Processing...' : 'Mark as Paid'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default BillsDashboard;
