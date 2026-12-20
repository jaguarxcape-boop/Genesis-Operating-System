import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, CheckCircle2, Loader2, Printer, X } from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import { useAuthStore } from '../../../store/authStore';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Card, CardContent } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Skeleton } from '../../../components/ui/Skeleton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../../components/ui/Tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/Dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/Table';
import { fadeSlideUp } from '../../../motion/presets';
import { cn } from '../../../lib/utils';
import PrintableStatementOfAccount from '../../Admin/Finance/PrintableStatementOfAccount';
import PrintableReceipt from '../../Admin/Finance/PrintableReceipt';

export default function WardFinanceDashboard() {
  const { accessToken } = useAuthStore();
  const [activeTab, setActiveTab] = useState('fees');

  const [ledgerData, setLedgerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCharges, setSelectedCharges] = useState([]);
  const [initLoading, setInitLoading] = useState(false);
  const [error, setError] = useState(null);
  const [paymentError, setPaymentError] = useState(null);
  const [customAmount, setCustomAmount] = useState('');

  const { notify } = usePremiumNotification();

  const [verifying, setVerifying] = useState(false);
  const [paymentResult, setPaymentResult] = useState(null);
  const [gatewayNotice, setGatewayNotice] = useState(null);
  const [pendingReference, setPendingReference] = useState(null);
  const verifyingRef = useRef(false);

  const setVerifyingState = (value) => {
    verifyingRef.current = value;
    setVerifying(value);
  };

  const [printMode, setPrintMode] = useState('statement');
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const fetchData = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      const res = await fetch(`${API_BASE_URL}/finance/my-ledger/`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load ledger data.');
      setLedgerData(data);
    } catch (err) {
      setError(err.message);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    if (!window.PaystackPop) {
      const script = document.createElement('script');
      script.src = 'https://js.paystack.co/v1/inline.js';
      script.async = true;
      document.body.appendChild(script);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePrintStatement = () => {
    setPrintMode('statement');
    setTimeout(() => window.print(), 500);
  };

  const handlePrintReceipt = (entry) => {
    setSelectedReceipt(entry);
    setPrintMode('receipt');
    setTimeout(() => window.print(), 500);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl py-8">
        <EmptyState
          icon={AlertCircle}
          title="Error Loading Finance Data"
          description={error}
          action={
            <Button variant="secondary" onClick={() => fetchData(true)}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const outstandingCharges = ledgerData?.outstanding_charges || [];
  const ledger = ledgerData?.ledger || [];
  const summary = ledgerData?.summary || {};
  const studentInfo = ledgerData?.student_info || {};
  const totalOutstanding = summary.current_outstanding || 0;

  const selectedAmount = selectedCharges.reduce((sum, id) => {
    const c = outstandingCharges.find((ch) => ch.id === id);
    return sum + (c ? parseFloat(c.amount_due) : 0);
  }, 0);

  const handleSelectCharge = (id) => {
    setSelectedCharges((prev) =>
      prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]
    );
  };

  const handlePay = async () => {
    if (selectedCharges.length === 0) return;
    setPaymentError(null);
    setGatewayNotice(null);
    setPaymentResult(null);

    const payAmount = customAmount ? parseFloat(customAmount) : selectedAmount;
    if (payAmount <= 0 || payAmount > selectedAmount) {
      setPaymentError(
        `Please enter an amount between GH₵ 0.01 and GH₵ ${selectedAmount.toFixed(2)}`
      );
      setInitLoading(false);
      return;
    }

    try {
      setInitLoading(true);
      const res = await fetch(`${API_BASE_URL}/finance/online-payments/init/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          charge_ids: selectedCharges,
          amount: payAmount.toFixed(2),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initialize payment');
      }

      if (data.inline) {
        if (!window.PaystackPop) {
          setPaymentError('Payment gateway is still loading. Please try again in a moment.');
          notify('Payment gateway is still loading. Please try again in a moment.', 'warning');
          setInitLoading(false);
          return;
        }

        setPendingReference(data.reference);
        setGatewayNotice({
          type: 'info',
          message:
            'A secure payment window has opened. Complete the payment to finish — no charge is applied until you authorise it.',
        });

        const handler = window.PaystackPop.setup({
          key: data.public_key,
          email: data.email,
          amount: data.amount,
          currency: 'GHS',
          ref: data.reference,
          callback: function (response) {
            setGatewayNotice(null);
            setVerifyingState(true);
            (async () => {
              try {
                const verifyRes = await fetch(`${API_BASE_URL}/finance/online-payments/verify/`, {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ reference: response.reference }),
                });
                const verifyData = await verifyRes.json().catch(() => ({}));

                if (verifyRes.ok && verifyData.transaction_status === 'SUCCESSFUL') {
                  setPaymentResult({
                    type: 'success',
                    title: 'Payment Successful',
                    message: `Your payment of GH₵ ${payAmount.toFixed(
                      2
                    )} was verified and applied to your account.`,
                    reference: response.reference,
                  });
                  notify(
                    `Payment of GH₵ ${payAmount.toFixed(2)} was successful. Reference: ${
                      response.reference
                    }`,
                    'success',
                    8000
                  );
                } else if (verifyRes.ok && verifyData.transaction_status === 'FAILED') {
                  setPaymentResult({
                    type: 'error',
                    title: 'Payment Not Confirmed',
                    message:
                      'Your payment provider reported that the transaction was not completed. Nothing was charged to your account.',
                    reference: response.reference,
                  });
                } else {
                  setPaymentResult({
                    type: 'pending',
                    title: 'Payment Received — Verifying Shortly',
                    message:
                      (verifyData && verifyData.error) ||
                      'Your payment could not be confirmed instantly. It will be finalised automatically by the background webhook — your balance will update without any further action from you.',
                    reference: response.reference,
                  });
                }
              } catch {
                setPaymentResult({
                  type: 'pending',
                  title: 'Payment Received — Verifying Shortly',
                  message:
                    'We could not confirm your payment right now. It will be verified shortly by the background webhook — no further action is needed.',
                  reference: response.reference,
                });
              } finally {
                setVerifyingState(false);
              }
              await fetchData(false);
              setSelectedCharges([]);
              setPendingReference(null);
              setTimeout(() => fetchData(false), 4000);
              setTimeout(() => fetchData(false), 10000);
            })();
          },
          onClose: function () {
            setInitLoading(false);
            if (!verifyingRef.current) {
              setGatewayNotice(null);
              notify(
                'Payment window closed — no amount was charged. Your outstanding balance remains unchanged.',
                'info'
              );
            }
          },
        });
        setTimeout(() => setInitLoading(false), 300);
        handler.openIframe();
      } else if (data.checkout_url) {
        setGatewayNotice({
          type: 'info',
          message: 'Redirecting you to the secure checkout page…',
        });
        window.location.href = data.checkout_url;
      } else {
        setPaymentError('Payment gateway configuration error. Please contact administration.');
      }
    } catch (err) {
      setPaymentError(
        err.message ||
          'Failed to initialize payment. The payment gateway might not be properly configured.'
      );
    } finally {
      setInitLoading(false);
    }
  };

  const resolvedPayAmount =
    customAmount !== '' ? parseFloat(customAmount) || 0 : selectedAmount;
  const isPayDisabled =
    (customAmount !== ''
      ? parseFloat(customAmount) <= 0 || parseFloat(customAmount) > selectedAmount
      : selectedAmount <= 0) || initLoading;

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto max-w-6xl space-y-6 pb-20 md:pb-6"
    >
      {/* Hidden Printables injected for printing */}
      {ledgerData && printMode === 'statement' && (
        <PrintableStatementOfAccount ledgerData={ledgerData} />
      )}
      {ledgerData && printMode === 'receipt' && selectedReceipt && (
        <PrintableReceipt receiptData={selectedReceipt} ledgerData={ledgerData} />
      )}

      <div className="print:hidden space-y-6">
        <PageHeader
          eyebrow="Student Ledger"
          title="My Finance"
          description="Manage fees, view payment history, and download official receipts."
        />

        {gatewayNotice && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--accent-primary-border)] bg-accent-soft p-4 text-sm text-fg-primary"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-accent">
                  Payment Gateway
                </span>
                <p className="text-xs text-fg-secondary">{gatewayNotice.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGatewayNotice(null)}
              aria-label="Dismiss notice"
              className="rounded-md p-1 text-fg-muted hover:bg-surface-raised hover:text-fg-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Balance Hero */}
        <Card>
          <CardContent className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                Outstanding Balance
              </span>
              <h2
                className={cn(
                  'font-display text-3xl font-bold tracking-tight sm:text-4xl',
                  totalOutstanding > 0 ? 'text-danger' : 'text-success'
                )}
              >
                GH₵ {totalOutstanding.toFixed(2)}
              </h2>
              <p className="text-xs text-fg-muted">
                {totalOutstanding > 0
                  ? 'Action required to clear your balance.'
                  : 'All fees are cleared!'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-6 border-t border-border-subtle pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <span className="block text-xs text-fg-muted">Total Billed</span>
                <span className="font-display text-lg font-bold text-fg-primary">
                  GH₵ {summary.total_charges?.toFixed(2) || '0.00'}
                </span>
              </div>
              <div>
                <span className="block text-xs text-fg-muted">Total Paid</span>
                <span className="font-display text-lg font-bold text-success">
                  GH₵ {summary.total_payments?.toFixed(2) || '0.00'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="fees">Outstanding Fees</TabsTrigger>
              <TabsTrigger value="history">Payment History</TabsTrigger>
            </TabsList>

            {activeTab === 'history' && (
              <Button variant="outline" size="sm" onClick={handlePrintStatement}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Statement</span>
              </Button>
            )}
          </div>

          <TabsContent value="fees">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Pending Charges List */}
              <div className="space-y-3 lg:col-span-2">
                <h2 className="font-display text-base font-semibold text-fg-primary">
                  Pending Charges
                </h2>

                {outstandingCharges.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title="You have no outstanding fees!"
                    description="All tuition and mandatory charges for this term are settled."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {outstandingCharges.map((charge) => {
                      const isSel = selectedCharges.includes(charge.id);
                      return (
                        <button
                          key={charge.id}
                          type="button"
                          onClick={() => handleSelectCharge(charge.id)}
                          aria-pressed={isSel}
                          className={cn(
                            'flex w-full items-center gap-3.5 rounded-[var(--radius-lg)] border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                            isSel
                              ? 'border-accent bg-accent-soft/50'
                              : 'border-border-subtle bg-surface hover:border-border-strong'
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors',
                              isSel
                                ? 'border-accent bg-accent text-fg-inverse'
                                : 'border-border-strong bg-surface-sunken'
                            )}
                          >
                            {isSel && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-sm font-semibold text-fg-primary">
                              {charge.fee_category}
                            </h3>
                            <p className="text-xs text-fg-muted">
                              Due:{' '}
                              {charge.due_date
                                ? new Date(charge.due_date).toLocaleDateString()
                                : 'Immediate'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-bold text-fg-primary">
                            GH₵ {parseFloat(charge.amount_due).toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Payment Summary */}
              <div>
                <Card className="sticky top-20">
                  <CardContent className="space-y-5 p-5">
                    <h2 className="font-display text-base font-semibold text-fg-primary">
                      Payment Summary
                    </h2>

                    <div className="space-y-2 border-b border-border-subtle pb-4 text-sm">
                      <div className="flex justify-between text-fg-muted">
                        <span>Total Outstanding</span>
                        <span className="font-semibold text-fg-primary">
                          GH₵ {totalOutstanding.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-fg-muted">Selected to Pay</span>
                        <span className="font-display text-xl font-bold text-danger">
                          GH₵ {selectedAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {ledgerData?.online_payments_enabled ? (
                      <div className="space-y-4">
                        {selectedAmount > 0 && (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="custom-pay-amount"
                              className="block text-xs font-semibold text-fg-secondary"
                            >
                              Amount to Pay (Edit if paying partially)
                            </label>
                            <div className="relative flex items-center">
                              <span className="pointer-events-none absolute left-3 text-xs font-bold text-fg-muted">
                                GH₵
                              </span>
                              <Input
                                id="custom-pay-amount"
                                type="number"
                                min="0.01"
                                max={selectedAmount}
                                step="0.01"
                                value={
                                  customAmount !== '' ? customAmount : selectedAmount.toFixed(2)
                                }
                                onChange={(e) => setCustomAmount(e.target.value)}
                                error={parseFloat(customAmount) > selectedAmount}
                                className="pl-11 font-mono"
                              />
                            </div>
                            {parseFloat(customAmount) > selectedAmount && (
                              <p className="text-xs text-danger">
                                Cannot exceed selected charges total
                              </p>
                            )}
                          </div>
                        )}

                        {studentInfo.guardian_email ? (
                          <div className="rounded-[var(--radius-md)] border border-success/25 bg-success-soft p-3 text-center text-xs text-success">
                            A detailed school receipt will be emailed to{' '}
                            <strong>{studentInfo.guardian_email}</strong>.
                          </div>
                        ) : (
                          <div className="rounded-[var(--radius-md)] border border-warning/25 bg-warning-soft p-3 text-center text-xs text-warning">
                            No parent email on file. You can download your official receipt upon
                            payment completion.
                          </div>
                        )}

                        {paymentError && (
                          <div
                            role="alert"
                            className="flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft p-3 text-xs text-danger"
                          >
                            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{paymentError}</span>
                          </div>
                        )}

                        <Button
                          size="lg"
                          className="w-full"
                          onClick={handlePay}
                          loading={initLoading}
                          disabled={isPayDisabled}
                        >
                          {initLoading
                            ? 'Contacting gateway…'
                            : selectedAmount === 0
                            ? 'Select fees to pay'
                            : `Pay GH₵ ${resolvedPayAmount.toFixed(2)} Securely`}
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-1.5 rounded-[var(--radius-md)] border border-warning/25 bg-warning-soft p-4 text-center text-xs text-warning">
                        <AlertCircle className="mx-auto h-6 w-6" aria-hidden="true" />
                        <p className="font-semibold">Online payments are currently unavailable.</p>
                        <p className="text-fg-secondary">
                          Please contact the administration to settle your fees.
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Badge variant="warning">MoMo</Badge>
                      <Badge variant="accent">VISA</Badge>
                      <Badge variant="default">Mastercard</Badge>
                    </div>
                    <p className="text-center text-[11px] text-fg-muted">
                      Payments are securely processed by the school&apos;s authorized payment
                      provider.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="history">
            {ledger.length === 0 ? (
              <EmptyState
                title="No transactions recorded"
                description="No transactions recorded for this period."
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Ref No.</TableHead>
                        <TableHead>Type &amp; Details</TableHead>
                        <TableHead className="text-right">Debit</TableHead>
                        <TableHead className="text-right">Credit</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ledger.map((entry, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="whitespace-nowrap text-fg-muted">
                            {new Date(entry.date).toLocaleDateString('en-GB')}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-fg-primary">
                            {entry.ref_no}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                entry.type === 'ADJUSTMENT'
                                  ? 'default'
                                  : entry.debit > 0
                                  ? 'danger'
                                  : 'success'
                              }
                            >
                              {entry.type === 'ADJUSTMENT'
                                ? 'Adjustment'
                                : entry.debit > 0
                                ? 'Charge'
                                : 'Payment'}
                            </Badge>
                            {entry.description && (
                              <p className="mt-1 text-xs text-fg-muted">{entry.description}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-danger">
                            {entry.debit > 0 ? `GH₵ ${parseFloat(entry.debit).toFixed(2)}` : '—'}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-success">
                            {entry.credit > 0 ? `GH₵ ${parseFloat(entry.credit).toFixed(2)}` : '—'}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-fg-primary">
                            GH₵ {parseFloat(entry.balance).toFixed(2)}
                          </TableCell>
                          <TableCell className="text-right">
                            {entry.type !== 'ADJUSTMENT' && entry.credit > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handlePrintReceipt(entry)}
                              >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Receipt</span>
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {ledger.map((entry, idx) => (
                    <Card key={idx}>
                      <CardContent className="space-y-2.5 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-fg-muted">
                            {new Date(entry.date).toLocaleDateString('en-GB')}
                          </span>
                          <Badge
                            variant={
                              entry.type === 'ADJUSTMENT'
                                ? 'default'
                                : entry.debit > 0
                                ? 'danger'
                                : 'success'
                            }
                          >
                            {entry.type === 'ADJUSTMENT'
                              ? 'Adjustment'
                              : entry.debit > 0
                              ? 'Charge'
                              : 'Payment'}
                          </Badge>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="font-mono text-fg-primary">{entry.ref_no}</span>
                          <span className="font-mono text-sm font-bold">
                            {entry.credit > 0 ? (
                              <span className="text-success">
                                +GH₵ {parseFloat(entry.credit).toFixed(2)}
                              </span>
                            ) : entry.debit > 0 ? (
                              <span className="text-danger">
                                -GH₵ {parseFloat(entry.debit).toFixed(2)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </span>
                        </div>
                        {entry.description && (
                          <p className="text-fg-muted">{entry.description}</p>
                        )}
                        <div className="flex items-center justify-between border-t border-border-subtle pt-2">
                          <span className="text-fg-muted">
                            Balance:{' '}
                            <strong className="font-mono text-fg-primary">
                              GH₵ {parseFloat(entry.balance).toFixed(2)}
                            </strong>
                          </span>
                          {entry.type !== 'ADJUSTMENT' && entry.credit > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handlePrintReceipt(entry)}
                            >
                              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Receipt</span>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        {/* Sticky Mobile Checkout Bar */}
        {selectedAmount > 0 && ledgerData?.online_payments_enabled && activeTab === 'fees' && (
          <div className="fixed inset-x-0 bottom-16 z-30 flex items-center justify-between gap-3 border-t border-border-subtle bg-surface-raised/95 px-4 py-3 backdrop-blur-md md:hidden">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                Selected to Pay
              </span>
              <span className="font-display text-lg font-bold text-danger">
                GH₵ {resolvedPayAmount.toFixed(2)}
              </span>
            </div>
            <Button onClick={handlePay} loading={initLoading} disabled={isPayDisabled}>
              {initLoading ? 'Processing…' : 'Pay Now'}
            </Button>
          </div>
        )}

        {/* Payment Verifying Dialog */}
        <Dialog open={verifying} onOpenChange={() => {}}>
          <DialogContent showClose={false} className="text-center">
            <DialogHeader className="items-center text-center">
              <Loader2 className="h-10 w-10 animate-spin text-accent" aria-hidden="true" />
              <DialogTitle>Verifying your payment…</DialogTitle>
              <DialogDescription>
                We are confirming your transaction with the payment provider. This usually takes
                just a few seconds.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3 py-2 font-mono text-xs text-fg-secondary">
              Reference: {pendingReference || '…'}
            </div>
          </DialogContent>
        </Dialog>

        {/* Payment Result Dialog */}
        <Dialog
          open={Boolean(paymentResult)}
          onOpenChange={(open) => {
            if (!open) setPaymentResult(null);
          }}
        >
          <DialogContent className="text-center">
            {paymentResult && (
              <>
                <DialogHeader className="items-center text-center">
                  <div
                    className={cn(
                      'mb-2 flex h-14 w-14 items-center justify-center rounded-full',
                      paymentResult.type === 'success'
                        ? 'bg-success-soft text-success'
                        : 'bg-warning-soft text-warning'
                    )}
                  >
                    {paymentResult.type === 'success' ? (
                      <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-8 w-8" aria-hidden="true" />
                    )}
                  </div>
                  <DialogTitle>{paymentResult.title}</DialogTitle>
                  <DialogDescription>{paymentResult.message}</DialogDescription>
                </DialogHeader>

                {paymentResult.reference && (
                  <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken p-3 text-xs">
                    <span className="block text-fg-muted">Transaction Reference</span>
                    <code className="font-mono font-bold text-fg-primary">
                      {paymentResult.reference}
                    </code>
                  </div>
                )}

                {paymentResult.type === 'pending' && (
                  <p className="text-xs text-fg-muted">
                    Your updated statement is shown below as soon as it settles.
                  </p>
                )}

                <DialogFooter className="sm:justify-center">
                  <Button onClick={() => setPaymentResult(null)}>
                    {paymentResult.type === 'success' ? 'Done' : 'OK'}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </motion.div>
  );
}
