import React, { useState, useEffect } from 'react';
import { X, Search, Phone, Loader2, MapPin, ShoppingCart, Check, AlertCircle, Sparkles, ArrowRight, ArrowLeft, Trash2, CheckCircle2, ChevronRight, Info, Zap, Gift, CreditCard } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { AvailableNumber } from '../types';
import { formatPhoneNumber } from '../utils/format';
import { io, Socket } from 'socket.io-client';

interface SubscriptionPricingInfo {
  isSubscriptionOrg: boolean;
  existingDIDCount: number;
  isFirstNumberFree: boolean;
  numberOfDIDs: number;
  freeNumbers: number;
  chargeableNumbers: number;
  pricePerNumber: number;
  upfrontCharge: number;
  monthlyRecurring: number;
  gracePeriodDays: number;
  messages: {
    pricing: string;
    monthlyFee: string;
    paymentWarning: string;
  };
}

interface BulkPurchaseResponse {
  success: boolean;
  results: Array<{
    phone_number: string;
    success: boolean;
    error?: string;
  }>;
  summary?: {
    total: number;
    success: number;
    failed: number;
  };
}

interface SearchNumbersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPurchase: (phoneNumbers: string[], paymentToken?: string) => Promise<BulkPurchaseResponse>;
  onPurchaseComplete?: () => void;
  organizationId: string;
  billingModel?: 'subscription' | 'balance' | 'hybrid' | 'enterprise';
}

type Step = 'search' | 'review' | 'processing' | 'success';
type Mode = 'search' | 'bulk';

interface SelectedNumber extends AvailableNumber {
  selected: boolean;
}

interface PurchaseResult {
  phoneNumber: string;
  success: boolean;
  error?: string;
}

export function SearchNumbersModal({ isOpen, onClose, onPurchase, onPurchaseComplete, organizationId, billingModel }: SearchNumbersModalProps) {
  // Mode state
  const [mode, setMode] = useState<Mode>('search');
  
  // Multi-step state
  const [currentStep, setCurrentStep] = useState<Step>('search');
  
  // Search state
  const [areaCode, setAreaCode] = useState('');
  const [numberType, setNumberType] = useState<'local' | 'toll_free'>('local');
  const [availableNumbers, setAvailableNumbers] = useState<SelectedNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchPerformed, setSearchPerformed] = useState(false);

  // Cart state
  const [selectedNumbers, setSelectedNumbers] = useState<SelectedNumber[]>([]);
  
  // Processing state
  const [purchaseResults, setPurchaseResults] = useState<PurchaseResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Bulk provision state
  const [areaCodesInput, setAreaCodesInput] = useState('');
  const [bulkResults, setBulkResults] = useState<{successful: any[]; failed: any[]}>({successful: [], failed: []});
  
  // Background job state
  const [provisioningJobId, setProvisioningJobId] = useState<string | null>(null);
  const [provisioningProgress, setProvisioningProgress] = useState<{
    current: number;
    total: number;
    percentage: number;
    currentAreaCode: string | null;
    successCount: number;
    failureCount: number;
    estimatedSecondsRemaining: number;
  } | null>(null);
  
  // Socket.IO state
  const [socket, setSocket] = useState<Socket | null>(null);
  
  // Subscription pricing state
  const [subscriptionPricing, setSubscriptionPricing] = useState<SubscriptionPricingInfo | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);

  // Check for active provisioning job on modal open
  useEffect(() => {
    if (!isOpen || !organizationId) return;
    
    const checkActiveJob = async () => {
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/provisioning-status/${organizationId}`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organizationId
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          if (data.hasActiveJob && data.job) {
            console.log('[Provisioning] Found active job on modal open:', data.job);
            setProvisioningJobId(data.job.jobId);
            setProvisioningProgress(data.job.progress);
            setMode('bulk');
            setCurrentStep('processing');
            setIsProcessing(true);
          } else {
            // No active job - reset to default state
            setMode('search');
            setCurrentStep('search');
            setSelectedNumbers([]);
            setSearchPerformed(false);
            setAvailableNumbers([]);
            setPurchaseResults([]);
            setAreaCodesInput('');
            setBulkResults({successful: [], failed: []});
            setProvisioningJobId(null);
            setProvisioningProgress(null);
          }
        }
      } catch (error) {
        console.error('[Provisioning] Error checking active job:', error);
        // Reset to default state on error
        setMode('search');
        setCurrentStep('search');
        setProvisioningJobId(null);
        setProvisioningProgress(null);
      }
    };
    
    checkActiveJob();
  }, [isOpen, organizationId]);
  
  // Socket.IO connection
  useEffect(() => {
    if (!isOpen) return;
    
    const token = localStorage.getItem('jwt_token');
    if (!token) return;
    
    const socketUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    const newSocket = io(socketUrl, {
      path: '/api/v1/socket.io/',
      auth: {
        token: `Bearer ${token}`
      },
      transports: ['websocket', 'polling']
    });
    
    newSocket.on('connect', () => {
      console.log('[SearchNumbersModal] Socket.IO connected');
      // Join organization room for provisioning updates
      if (organizationId) {
        console.log('[SearchNumbersModal] Joining organization room:', organizationId);
        newSocket.emit('join-organization', { organizationId });
      }
    });
    
    newSocket.on('organization:joined', (data) => {
      console.log('[SearchNumbersModal] Successfully joined organization room:', data);
    });
    
    newSocket.on('organization:join-error', (data) => {
      console.error('[SearchNumbersModal] Failed to join organization room:', data);
    });
    
    newSocket.on('disconnect', (reason) => {
      console.log('[SearchNumbersModal] Socket.IO disconnected:', reason);
    });
    
    setSocket(newSocket);
    
    return () => {
      newSocket.close();
    };
  }, [isOpen, organizationId]);
  
  // Fetch subscription pricing when modal opens or when moving to review
  useEffect(() => {
    if (!isOpen || !organizationId || billingModel !== 'subscription') return;
    
    const fetchPricing = async () => {
      setPricingLoading(true);
      try {
        const token = localStorage.getItem('jwt_token');
        const count = selectedNumbers.length || 1;
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/subscriptions/did-pricing/${organizationId}?count=${count}`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organizationId
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.data) {
            setSubscriptionPricing(data.data);
          }
        }
      } catch (error) {
        console.error('[SearchNumbersModal] Error fetching subscription pricing:', error);
      } finally {
        setPricingLoading(false);
      }
    };
    
    fetchPricing();
  }, [isOpen, organizationId, billingModel, selectedNumbers.length]);
  
  // Socket.IO provisioning progress listener
  useEffect(() => {
    if (!socket || !organizationId || !provisioningJobId) return;
    
    const handleProgress = (data: any) => {
      if (data.organizationId === organizationId && data.jobId === provisioningJobId) {
        console.log('[Provisioning] Progress update:', data);
        setProvisioningProgress(data.progress);
      }
    };
    
    const handleComplete = (data: any) => {
      if (data.organizationId === organizationId && data.jobId === provisioningJobId) {
        console.log('[Provisioning] Job complete:', data);
        setBulkResults({
          successful: data.successfulNumbers || [],
          failed: data.failedAreaCodes || []
        });
        setCurrentStep('success');
        setIsProcessing(false);
        setProvisioningJobId(null);
        setProvisioningProgress(null);
        
        if (onPurchaseComplete) {
          onPurchaseComplete();
        }
      }
    };
    
    socket.on('provisioning:progress', handleProgress);
    socket.on('provisioning:complete', handleComplete);
    
    return () => {
      socket.off('provisioning:progress', handleProgress);
      socket.off('provisioning:complete', handleComplete);
    };
  }, [socket, organizationId, provisioningJobId, onPurchaseComplete]);

  if (!isOpen) return null;
  
  const parseAreaCodes = (input: string): string[] => {
    const cleaned = input
      .split(/[\s,\n]+/)
      .map(code => code.trim())
      .filter(code => code.length > 0);
    
    return [...new Set(cleaned)];
  };
  
  const handleBulkProvision = async () => {
    const areaCodes = parseAreaCodes(areaCodesInput);
    
    if (areaCodes.length === 0) {
      setError('Please enter at least one area code');
      return;
    }

    const invalidCodes = areaCodes.filter(code => !/^\d{3}$/.test(code));
    if (invalidCodes.length > 0) {
      setError(`Invalid area codes detected: ${invalidCodes.join(', ')}. Area codes must be 3 digits.`);
      return;
    }

    setError(null);
    setCurrentStep('processing');
    setIsProcessing(true);

    try {
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/bulk-provision-by-area-code`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          organization_id: organizationId,
          area_codes: areaCodes
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        
        // Handle 409 - job already running (reattach to existing job)
        if (response.status === 409 && errorData.jobId) {
          console.log(`[Provisioning] Job already running, reattaching to job ${errorData.jobId}`);
          setProvisioningJobId(errorData.jobId);
          setProvisioningProgress({
            current: errorData.progress?.current || 0,
            total: errorData.progress?.total || areaCodes.length,
            percentage: Math.round(((errorData.progress?.current || 0) / (errorData.progress?.total || areaCodes.length)) * 100),
            currentAreaCode: null,
            successCount: 0,
            failureCount: 0,
            estimatedSecondsRemaining: 0
          });
          // Stay in processing state - Socket.IO will provide updates
          return;
        }
        
        throw new Error(errorData.error || 'Failed to start provisioning job');
      }

      const data = await response.json();
      
      if (data.success && data.jobId) {
        // Job started - set job ID to listen for Socket.IO updates
        setProvisioningJobId(data.jobId);
        setProvisioningProgress({
          current: 0,
          total: data.totalCount || areaCodes.length,
          percentage: 0,
          currentAreaCode: null,
          successCount: 0,
          failureCount: 0,
          estimatedSecondsRemaining: 0
        });
        console.log(`[Provisioning] Job started: ${data.jobId} for ${data.totalCount} area codes`);
      } else {
        throw new Error('Unexpected response format');
      }
    } catch (error: any) {
      console.error('Error starting bulk provisioning:', error);
      setError(error.message || 'Failed to start provisioning');
      setCurrentStep('search');
      setIsProcessing(false);
    }
  };

  const searchNumbers = async () => {
    if (!areaCode && numberType === 'local') {
      setError('Please enter an area code for local numbers');
      return;
    }

    try {
      setSearchPerformed(true);
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/search-enhanced`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({
          organization_id: organizationId,
          area_code: numberType === 'local' ? areaCode : undefined,
          number_type: numberType
        })
      });

      if (!response.ok) {
        throw new Error('Failed to search for numbers');
      }

      const data = await response.json();
      
      if (data.success && Array.isArray(data.numbers)) {
        setAvailableNumbers(data.numbers.map((num: AvailableNumber) => ({
          ...num,
          selected: false
        })));
      } else {
        setAvailableNumbers([]);
        setError('No numbers found matching your criteria');
      }
    } catch (error) {
      console.error('Error searching numbers:', error);
      setError('Failed to search for numbers');
    } finally {
      setLoading(false);
    }
  };

  const toggleNumberSelection = (phoneNumber: string) => {
    setAvailableNumbers(prev => prev.map(num => 
      num.phoneNumber === phoneNumber 
        ? { ...num, selected: !num.selected }
        : num
    ));
    
    const number = availableNumbers.find(n => n.phoneNumber === phoneNumber);
    if (number) {
      if (selectedNumbers.find(n => n.phoneNumber === phoneNumber)) {
        setSelectedNumbers(prev => prev.filter(n => n.phoneNumber !== phoneNumber));
      } else {
        setSelectedNumbers(prev => [...prev, { ...number, selected: true }]);
      }
    }
  };

  const selectAll = () => {
    const allSelected = availableNumbers.every(n => n.selected);
    if (allSelected) {
      setAvailableNumbers(prev => prev.map(n => ({ ...n, selected: false })));
      setSelectedNumbers([]);
    } else {
      setAvailableNumbers(prev => prev.map(n => ({ ...n, selected: true })));
      setSelectedNumbers(availableNumbers.map(n => ({ ...n, selected: true })));
    }
  };

  const removeFromCart = (phoneNumber: string) => {
    setSelectedNumbers(prev => prev.filter(n => n.phoneNumber !== phoneNumber));
    setAvailableNumbers(prev => prev.map(num => 
      num.phoneNumber === phoneNumber 
        ? { ...num, selected: false }
        : num
    ));
  };

  const proceedToReview = () => {
    if (selectedNumbers.length === 0) {
      setError('Please select at least one number');
      return;
    }
    setCurrentStep('review');
  };

  const handleBulkPurchase = async () => {
    setCurrentStep('processing');
    setIsProcessing(true);

    try {
      const phoneNumbers = selectedNumbers.map(n => n.phoneNumber || '');
      
      // For subscription orgs, charge upfront before provisioning and get payment token
      let paymentToken: string | undefined;
      
      if (billingModel === 'subscription' && subscriptionPricing?.isSubscriptionOrg) {
        if (subscriptionPricing.upfrontCharge > 0) {
          const token = localStorage.getItem('jwt_token');
          const chargeResponse = await fetch(
            `${import.meta.env.VITE_API_BASE_URL}/api/subscriptions/charge-did-upfront`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'X-Organization-ID': organizationId
              },
              body: JSON.stringify({
                organization_id: organizationId,
                number_of_dids: phoneNumbers.length
              })
            }
          );
          
          const chargeData = await chargeResponse.json();
          
          if (!chargeResponse.ok || !chargeData.success) {
            throw new Error(chargeData.error || 'Payment failed. Please update your payment method and try again.');
          }
          
          // Get payment token for server-side verification (nested under data)
          paymentToken = chargeData.data?.paymentToken;
          console.log('[SearchNumbersModal] Upfront charge successful, token:', paymentToken);
        }
      }
      
      // Call the bulk purchase function with payment token
      const response = await onPurchase(phoneNumbers, paymentToken);
      
      // Trigger data refresh callback
      if (onPurchaseComplete) {
        onPurchaseComplete();
      }
      
      // Parse the backend response
      if (response && response.results && Array.isArray(response.results)) {
        // Map backend results to our PurchaseResult format
        const results: PurchaseResult[] = response.results.map((r) => ({
          phoneNumber: r.phone_number,
          success: r.success,
          error: r.error
        }));
        
        setPurchaseResults(results);
      } else {
        // Fallback: if no detailed results, assume all succeeded
        const results: PurchaseResult[] = phoneNumbers.map(phoneNumber => ({
          phoneNumber,
          success: true
        }));
        setPurchaseResults(results);
      }
      
      setIsProcessing(false);
      setCurrentStep('success');
    } catch (error: any) {
      // Complete failure - mark all as failed
      const results: PurchaseResult[] = selectedNumbers.map(num => ({ 
        phoneNumber: num.phoneNumber || '', 
        success: false,
        error: error.message || 'Purchase failed'
      }));
      
      setPurchaseResults(results);
      setIsProcessing(false);
      setCurrentStep('success');
    }
  };

  const handleClose = () => {
    if (currentStep === 'success' || currentStep === 'search') {
      onClose();
    } else {
      // Confirm before closing mid-purchase
      if (confirm('Are you sure you want to cancel? Your selections will be lost.')) {
        onClose();
      }
    }
  };

  const totalSetupCost = selectedNumbers.reduce((sum, num) => sum + (num.pricing?.setupCost || 0), 0);
  const totalMonthlyCost = selectedNumbers.reduce((sum, num) => sum + (num.pricing?.monthlyCost || 0), 0);
  const totalFirstMonth = totalSetupCost + totalMonthlyCost;

  const successCount = purchaseResults.filter(r => r.success).length;
  const failureCount = purchaseResults.filter(r => !r.success).length;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="bg-slate-800/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex-shrink-0 p-6 border-b border-slate-700/50 bg-gradient-to-r from-indigo-500/10 to-purple-500/10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/25">
                <Phone className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">
                  {mode === 'search' && currentStep === 'search' && 'Search & Purchase Numbers'}
                  {mode === 'bulk' && currentStep === 'search' && 'Bulk Provision by Area Code'}
                  {currentStep === 'review' && 'Review Your Selection'}
                  {currentStep === 'processing' && (mode === 'bulk' ? 'Provisioning Numbers...' : 'Processing Purchase')}
                  {currentStep === 'success' && (mode === 'bulk' ? 'Provisioning Complete!' : 'Purchase Complete!')}
                </h2>
                <p className="text-sm text-slate-400">
                  {mode === 'search' && currentStep === 'search' && 'Find and select multiple phone numbers'}
                  {mode === 'bulk' && currentStep === 'search' && 'Provision one number per area code automatically'}
                  {currentStep === 'review' && `${selectedNumbers.length} number${selectedNumbers.length !== 1 ? 's' : ''} selected`}
                  {currentStep === 'processing' && 'Please wait while we provision your numbers...'}
                  {currentStep === 'success' && mode === 'search' && `${successCount} of ${purchaseResults.length} numbers purchased`}
                  {currentStep === 'success' && mode === 'bulk' && `${bulkResults.successful.length} successful, ${bulkResults.failed.length} failed`}
                </p>
              </div>
            </div>
            <button
              onClick={handleClose}
              className="text-slate-400 hover:text-white transition-colors p-2 hover:bg-slate-700/50 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          
          {/* Mode Tabs */}
          {currentStep === 'search' && (
            <div className="flex items-center gap-2 mb-6">
              <button
                onClick={() => setMode('search')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                  mode === 'search'
                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25'
                    : 'bg-slate-700/50 text-slate-300 hover:bg-slate-600/50'
                }`}
              >
                <Search className="w-4 h-4" />
                <span className="text-sm font-medium">Search Numbers</span>
              </button>
              <button
                onClick={() => setMode('bulk')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                  mode === 'bulk'
                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                    : 'bg-slate-700/50 text-slate-300 hover:bg-slate-600/50'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span className="text-sm font-medium">Bulk Provision</span>
              </button>
            </div>
          )}

          {/* Progress Steps */}
          <div className="flex items-center gap-2 mt-6">
            {(['search', 'review', 'processing', 'success'] as Step[]).map((step, index) => {
              const isActive = currentStep === step;
              const isCompleted = (['search', 'review', 'processing', 'success'] as Step[]).indexOf(currentStep) > index;
              
              return (
                <React.Fragment key={step}>
                  <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full transition-all ${
                    isActive 
                      ? 'bg-indigo-500/20 border border-indigo-500/50 text-indigo-300' 
                      : isCompleted
                      ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-700/30 border border-slate-600/50 text-slate-400'
                  }`}>
                    {isCompleted ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <div className={`w-4 h-4 rounded-full ${isActive ? 'bg-indigo-500' : 'bg-slate-600'}`} />
                    )}
                    <span className="text-xs font-medium capitalize">{step}</span>
                  </div>
                  {index < 3 && (
                    <ChevronRight className="w-4 h-4 text-slate-600" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Content - Animated Step Transitions */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <AnimatePresence mode="wait">
            {/* STEP 1: SEARCH */}
            {currentStep === 'search' && mode === 'search' && (
              <motion.div
                key="search"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
                className="p-6 space-y-6"
              >
                {/* Search Form */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Number Type
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setNumberType('local')}
                        className={`p-4 rounded-xl border text-left transition-all ${
                          numberType === 'local'
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300 shadow-lg shadow-indigo-500/20'
                            : 'border-slate-600/50 hover:border-slate-500 text-slate-300 hover:text-white bg-slate-700/30 hover:bg-slate-700/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <MapPin className="w-5 h-5" />
                          <span className="font-semibold">Local</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">Geographic numbers</p>
                      </button>
                      <button
                        onClick={() => setNumberType('toll_free')}
                        className={`p-4 rounded-xl border text-left transition-all ${
                          numberType === 'toll_free'
                            ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300 shadow-lg shadow-indigo-500/20'
                            : 'border-slate-600/50 hover:border-slate-500 text-slate-300 hover:text-white bg-slate-700/30 hover:bg-slate-700/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Phone className="w-5 h-5" />
                          <span className="font-semibold">Toll-Free</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">800, 888, 877, etc.</p>
                      </button>
                    </div>
                  </div>

                  {numberType === 'local' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Area Code
                      </label>
                      <input
                        type="text"
                        value={areaCode}
                        onChange={(e) => setAreaCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        placeholder="Enter area code (e.g., 586)"
                        className="w-full px-4 py-3 border border-slate-600/50 bg-slate-700/50 text-white placeholder-slate-400 rounded-xl focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
                        maxLength={3}
                      />
                    </motion.div>
                  )}

                  <button
                    onClick={searchNumbers}
                    disabled={loading || (numberType === 'local' && !areaCode)}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-500/25 font-semibold"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Searching...
                      </>
                    ) : (
                      <>
                        <Search className="w-5 h-5" />
                        Search Numbers
                      </>
                    )}
                  </button>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-4 bg-red-500/20 text-red-300 border border-red-500/30 rounded-xl text-sm flex items-start gap-2"
                  >
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </motion.div>
                )}

                {/* Results Section */}
                {availableNumbers.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-indigo-400" />
                        Available Numbers ({availableNumbers.length})
                      </h3>
                      <button
                        onClick={selectAll}
                        className="text-sm text-indigo-400 hover:text-indigo-300 font-medium"
                      >
                        {availableNumbers.every(n => n.selected) ? 'Deselect All' : 'Select All'}
                      </button>
                    </div>

                    <div className="max-h-96 overflow-y-auto space-y-3 pr-2">
                      {availableNumbers.map((number, index) => (
                        <motion.div
                          key={number.phoneNumber || `number-${index}`}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.05 }}
                          onClick={() => toggleNumberSelection(number.phoneNumber || '')}
                          className={`flex items-center justify-between p-4 border rounded-xl transition-all cursor-pointer ${
                            number.selected
                              ? 'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20'
                              : 'border-slate-700/50 bg-slate-700/30 hover:border-indigo-500/50 hover:bg-slate-700/50'
                          }`}
                        >
                          <div className="flex items-center gap-4">
                            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                              number.selected 
                                ? 'border-indigo-500 bg-indigo-500' 
                                : 'border-slate-500'
                            }`}>
                              {number.selected && <Check className="w-3 h-3 text-white" />}
                            </div>
                            <div>
                              <div className="font-mono text-lg font-semibold text-white">
                                {formatPhoneNumber(number.phoneNumber || '')}
                              </div>
                              <div className="text-sm text-slate-400 flex items-center gap-2">
                                <MapPin className="w-3 h-3" />
                                Area Code: {number.areaCode || 'N/A'} • {(number.numberType || '').replace('_', ' ')}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-medium text-slate-300">${(number.pricing?.monthlyCost || 0).toFixed(2)}/month</div>
                            <div className="text-xs text-slate-400">Setup: ${(number.pricing?.setupCost || 0).toFixed(2)}</div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {!loading && searchPerformed && availableNumbers.length === 0 && (
                  <div className="text-center py-12 text-slate-400">
                    <Phone className="w-16 h-16 mx-auto mb-4 text-slate-500" />
                    <p className="text-lg font-medium">{error || "No numbers available for the selected criteria"}</p>
                    <p className="text-sm mt-2">Try a different area code or number type</p>
                  </div>
                )}
              </motion.div>
            )}
            
            {/* STEP 1: BULK PROVISION */}
            {currentStep === 'search' && mode === 'bulk' && (
              <motion.div
                key="bulk"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
                className="p-6 space-y-6"
              >
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-300 mb-3">
                      Area Codes (comma, space, or newline separated)
                    </label>
                    <textarea
                      value={areaCodesInput}
                      onChange={(e) => setAreaCodesInput(e.target.value)}
                      placeholder="212, 310, 415&#10;646&#10;213 818 323"
                      className="w-full h-64 px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl 
                               focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500/50 
                               text-white placeholder-slate-400 transition-all duration-200 resize-none font-mono"
                    />
                    <p className="text-sm text-slate-400 mt-2">
                      {parseAreaCodes(areaCodesInput).length > 0 ? (
                        <span className="text-purple-400 font-semibold">
                          {parseAreaCodes(areaCodesInput).length} area code{parseAreaCodes(areaCodesInput).length !== 1 ? 's' : ''} detected
                        </span>
                      ) : (
                        'Enter area codes to provision phone numbers automatically'
                      )}
                    </p>
                  </div>

                  {error && (
                    <div className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-red-400">{error}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-700/50">
                  <button
                    onClick={handleBulkProvision}
                    disabled={parseAreaCodes(areaCodesInput).length === 0}
                    className="flex items-center gap-2 px-8 py-3 bg-purple-600 hover:bg-purple-700 
                             disabled:bg-slate-600 disabled:cursor-not-allowed text-white rounded-xl 
                             transition-all duration-200 font-semibold shadow-lg shadow-purple-500/25"
                  >
                    <Zap className="w-5 h-5" />
                    Provision {parseAreaCodes(areaCodesInput).length} Number{parseAreaCodes(areaCodesInput).length !== 1 ? 's' : ''}
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: REVIEW */}
            {currentStep === 'review' && (
              <motion.div
                key="review"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
                className="p-6 space-y-6"
              >
                <div className="bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-xl p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-white mb-1">Order Summary</h3>
                      <p className="text-sm text-slate-400">{selectedNumbers.length} number{selectedNumbers.length !== 1 ? 's' : ''} selected</p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-indigo-300">${totalFirstMonth.toFixed(2)}</div>
                      <div className="text-xs text-slate-400">First month total</div>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-slate-300">
                      <span>Setup Fees:</span>
                      <span className="font-medium">${totalSetupCost.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Monthly Fees:</span>
                      <span className="font-medium">${totalMonthlyCost.toFixed(2)}</span>
                    </div>
                    <div className="h-px bg-indigo-500/20 my-2"></div>
                    <div className="flex justify-between text-white font-semibold">
                      <span>Recurring Monthly:</span>
                      <span>${totalMonthlyCost.toFixed(2)}/month</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {selectedNumbers.map((number, index) => (
                    <motion.div
                      key={number.phoneNumber}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-center justify-between p-4 bg-slate-700/30 border border-slate-600/50 rounded-xl"
                    >
                      <div>
                        <div className="font-mono text-lg font-semibold text-white">
                          {formatPhoneNumber(number.phoneNumber || '')}
                        </div>
                        <div className="text-sm text-slate-400">
                          {number.areaCode} • {(number.numberType || '').replace('_', ' ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-sm text-slate-300">${((number.pricing?.setupCost || 0) + (number.pricing?.monthlyCost || 0)).toFixed(2)} first month</div>
                          <div className="text-xs text-slate-400">${(number.pricing?.monthlyCost || 0).toFixed(2)}/month after</div>
                        </div>
                        <button
                          onClick={() => removeFromCart(number.phoneNumber || '')}
                          className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>

                {/* Subscription Pricing - Enhanced UI */}
                {billingModel === 'subscription' && subscriptionPricing?.isSubscriptionOrg && (
                  <div className="space-y-4">
                    {/* First Number Free Banner */}
                    {subscriptionPricing.isFirstNumberFree && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex items-center gap-3 p-4 bg-gradient-to-r from-emerald-500/20 to-green-500/20 border border-emerald-500/40 rounded-xl"
                      >
                        <div className="w-10 h-10 bg-emerald-500/30 rounded-full flex items-center justify-center">
                          <Gift className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div className="flex-1">
                          <p className="text-emerald-300 font-semibold">Your First Number is FREE!</p>
                          <p className="text-emerald-400/80 text-sm">
                            As a subscription customer, your first phone number has no upfront cost.
                          </p>
                        </div>
                      </motion.div>
                    )}

                    {/* Pricing Breakdown */}
                    <div className="p-4 bg-indigo-500/10 border border-indigo-500/30 rounded-xl">
                      <div className="flex items-center gap-2 mb-3">
                        <CreditCard className="w-5 h-5 text-indigo-400" />
                        <h4 className="text-indigo-300 font-semibold">Subscription Pricing</h4>
                      </div>
                      
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between text-slate-300">
                          <span>Price per number:</span>
                          <span className="font-medium text-indigo-300">${subscriptionPricing.pricePerNumber.toFixed(2)}/month</span>
                        </div>
                        {subscriptionPricing.freeNumbers > 0 && (
                          <div className="flex justify-between text-emerald-400">
                            <span>Free number(s):</span>
                            <span className="font-medium">{subscriptionPricing.freeNumbers} (no charge)</span>
                          </div>
                        )}
                        {subscriptionPricing.chargeableNumbers > 0 && (
                          <div className="flex justify-between text-slate-300">
                            <span>Chargeable numbers:</span>
                            <span className="font-medium">{subscriptionPricing.chargeableNumbers} × ${subscriptionPricing.pricePerNumber.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="h-px bg-indigo-500/30 my-2"></div>
                        <div className="flex justify-between text-white font-semibold">
                          <span>Due today:</span>
                          <span className={subscriptionPricing.upfrontCharge === 0 ? 'text-emerald-400' : 'text-indigo-300'}>
                            {subscriptionPricing.upfrontCharge === 0 ? 'FREE' : `$${subscriptionPricing.upfrontCharge.toFixed(2)}`}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Monthly recurring:</span>
                          <span>${subscriptionPricing.monthlyRecurring.toFixed(2)}/month</span>
                        </div>
                      </div>
                    </div>

                    {/* Monthly Fee Explanation */}
                    <div className="flex items-start gap-2 p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl text-sm text-blue-300">
                      <Info className="w-5 h-5 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium mb-1">About Monthly Fees</p>
                        <p className="text-blue-400/80">
                          {subscriptionPricing.messages.monthlyFee} Your card will be charged today 
                          {subscriptionPricing.upfrontCharge > 0 ? ` ($${subscriptionPricing.upfrontCharge.toFixed(2)})` : ''} and 
                          on the same date each month to keep your number(s) active.
                        </p>
                      </div>
                    </div>

                    {/* Payment Warning */}
                    <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl">
                      <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-amber-200 font-semibold mb-1">Payment Method Required</p>
                        <p className="text-amber-300/80 text-sm">
                          {subscriptionPricing.messages.paymentWarning}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Non-subscription info */}
                {billingModel !== 'subscription' && (
                  <div className="flex items-start gap-2 p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl text-sm text-blue-300">
                    <Info className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <p>
                      Your numbers will be provisioned immediately and ready to use within minutes. 
                      Monthly charges will be added to your bill starting next month.
                    </p>
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 3: PROCESSING */}
            {currentStep === 'processing' && (
              <motion.div
                key="processing"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-8 flex flex-col items-center justify-center space-y-8"
              >
                {/* Warning Banner */}
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl p-4"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="text-amber-200 font-semibold mb-1">⚠️ Do Not Refresh This Page</p>
                      <p className="text-amber-300/80 text-sm">
                        Provisioning is happening in the background. This process may take several minutes depending on the number of area codes.
                        You can safely close this modal and reopen it - your provisioning will continue.
                      </p>
                    </div>
                  </div>
                </motion.div>

                {provisioningProgress && mode === 'bulk' ? (
                  <>
                    {/* Progress Bar */}
                    <div className="w-full space-y-4">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-300 font-medium">
                          Processing Area Codes...
                        </span>
                        <span className="text-indigo-400 font-bold">
                          {provisioningProgress.percentage}%
                        </span>
                      </div>
                      
                      <div className="relative w-full h-3 bg-slate-700/50 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${provisioningProgress.percentage}%` }}
                          transition={{ duration: 0.5, ease: "easeOut" }}
                          className="absolute inset-y-0 left-0 bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full"
                        >
                          <motion.div
                            animate={{ x: [0, 100] }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                          />
                        </motion.div>
                      </div>
                      
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>{provisioningProgress.current} / {provisioningProgress.total} area codes</span>
                        <span>
                          {provisioningProgress.estimatedSecondsRemaining > 0
                            ? `~${Math.ceil(provisioningProgress.estimatedSecondsRemaining / 60)} min remaining`
                            : 'Calculating...'}
                        </span>
                      </div>
                    </div>

                    {/* Live Status */}
                    <div className="w-full bg-slate-700/30 border border-slate-600/50 rounded-xl p-6 space-y-4">
                      {provisioningProgress.currentAreaCode && (
                        <motion.div
                          key={provisioningProgress.currentAreaCode}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="flex items-center gap-3"
                        >
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                            className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full flex-shrink-0"
                          />
                          <div>
                            <p className="text-sm text-slate-400">Currently provisioning</p>
                            <p className="text-white font-semibold">Area Code {provisioningProgress.currentAreaCode}</p>
                          </div>
                        </motion.div>
                      )}
                      
                      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-600/50">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-emerald-400">
                            {provisioningProgress.successCount}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">Successful</div>
                        </div>
                        <div className="text-center">
                          <div className="text-2xl font-bold text-red-400">
                            {provisioningProgress.failureCount}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">Failed</div>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                      className="w-20 h-20 border-4 border-indigo-500 border-t-transparent rounded-full"
                    />
                    <div className="text-center">
                      <h3 className="text-2xl font-bold text-white mb-2">
                        {mode === 'bulk' ? 'Starting Provisioning...' : 'Processing Your Purchase...'}
                      </h3>
                      <p className="text-slate-400">
                        Please wait while we set up your phone numbers
                      </p>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* STEP 4: SUCCESS */}
            {currentStep === 'success' && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-6 space-y-6"
              >
                {mode === 'search' ? (
                  <>
                    <div className="text-center py-8">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", duration: 0.6, delay: 0.2 }}
                        className={`w-20 h-20 mx-auto mb-6 rounded-full flex items-center justify-center shadow-2xl ${
                          failureCount === 0 
                            ? 'bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/50'
                            : successCount === 0
                            ? 'bg-gradient-to-br from-red-500 to-red-600 shadow-red-500/50'
                            : 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/50'
                        }`}
                      >
                        {failureCount === 0 ? (
                          <CheckCircle2 className="w-12 h-12 text-white" />
                        ) : successCount === 0 ? (
                          <AlertCircle className="w-12 h-12 text-white" />
                        ) : (
                          <AlertCircle className="w-12 h-12 text-white" />
                        )}
                      </motion.div>
                      
                      <motion.h3
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="text-3xl font-bold text-white mb-2"
                      >
                        {failureCount === 0 ? 'Purchase Complete!' : successCount === 0 ? 'Purchase Failed' : 'Partial Success'}
                      </motion.h3>
                      
                      <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                        className="text-slate-400"
                      >
                        {successCount} of {purchaseResults.length} numbers successfully provisioned
                      </motion.p>
                    </div>

                    {/* Detailed Results */}
                    {purchaseResults.length > 0 && (
                  <div className="space-y-3 max-h-64 overflow-y-auto">
                    {purchaseResults.map((result, index) => (
                      <motion.div
                        key={result.phoneNumber}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.5 + index * 0.05 }}
                        className={`flex items-center justify-between p-4 rounded-xl border ${
                          result.success
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-red-500/10 border-red-500/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {result.success ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                          ) : (
                            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                          )}
                          <div>
                            <div className={`font-mono font-semibold ${result.success ? 'text-emerald-300' : 'text-red-300'}`}>
                              {formatPhoneNumber(result.phoneNumber)}
                            </div>
                            {result.error && (
                              <div className="text-sm text-red-400 mt-1">{result.error}</div>
                            )}
                          </div>
                        </div>
                        <span className={`text-sm font-medium ${result.success ? 'text-emerald-300' : 'text-red-300'}`}>
                          {result.success ? 'Success' : 'Failed'}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}

                <div className={`bg-gradient-to-br border rounded-xl p-6 ${
                  failureCount === 0
                    ? 'from-emerald-500/10 to-green-500/10 border-emerald-500/20'
                    : 'from-amber-500/10 to-orange-500/10 border-amber-500/20'
                }`}>
                  <h4 className="font-semibold text-white mb-4">Purchase Summary</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-slate-300">
                      <span>Numbers Purchased:</span>
                      <span className="font-medium text-emerald-300">{successCount}</span>
                    </div>
                    {failureCount > 0 && (
                      <div className="flex justify-between text-slate-300">
                        <span>Failed:</span>
                        <span className="font-medium text-red-300">{failureCount}</span>
                      </div>
                    )}
                    {successCount > 0 && (
                      <>
                        <div className="flex justify-between text-slate-300">
                          <span>Setup Fees:</span>
                          <span className="font-medium">${totalSetupCost.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Monthly Recurring:</span>
                          <span className="font-medium">${totalMonthlyCost.toFixed(2)}/month</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                    <div className="flex gap-3">
                      <button
                        onClick={onClose}
                        className="flex-1 px-6 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-600 transition-colors font-semibold"
                      >
                        Close
                      </button>
                      <button
                        onClick={() => {
                          setCurrentStep('search');
                          setSelectedNumbers([]);
                          setSearchPerformed(false);
                          setAvailableNumbers([]);
                          setPurchaseResults([]);
                        }}
                        className="flex-1 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 transition-colors font-semibold"
                      >
                        Purchase More
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Bulk Provision Results */}
                    <div className="text-center pb-6 border-b border-slate-700/50">
                      <div className="w-16 h-16 bg-purple-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
                        <CheckCircle2 className="w-8 h-8 text-purple-400" />
                      </div>
                      <h3 className="text-2xl font-bold text-white mb-2">Provisioning Complete</h3>
                      <p className="text-slate-400">
                        {bulkResults.successful.length} successful, {bulkResults.failed.length} failed
                      </p>
                    </div>

                    {/* Results */}
                    <div className="space-y-4 max-h-96 overflow-y-auto">
                      {/* Successful */}
                      {bulkResults.successful.length > 0 && (
                        <div>
                          <h4 className="text-sm font-semibold text-green-400 mb-3 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Successfully Provisioned ({bulkResults.successful.length})
                          </h4>
                          <div className="space-y-2">
                            {bulkResults.successful.map((result, index) => (
                              <div
                                key={index}
                                className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 flex items-center justify-between"
                              >
                                <div className="flex items-center gap-3">
                                  <Phone className="w-4 h-4 text-green-400" />
                                  <span className="text-sm font-medium text-green-300">
                                    Area Code {result.area_code}
                                  </span>
                                </div>
                                <span className="text-sm font-mono text-white">
                                  {formatPhoneNumber(result.phone_number || '')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Failed */}
                      {bulkResults.failed.length > 0 && (
                        <div>
                          <h4 className="text-sm font-semibold text-red-400 mb-3 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4" />
                            Failed ({bulkResults.failed.length})
                          </h4>
                          <div className="space-y-2">
                            {bulkResults.failed.map((result, index) => (
                              <div
                                key={index}
                                className="bg-red-500/10 border border-red-500/30 rounded-xl p-4"
                              >
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm font-medium text-red-300">
                                    Area Code {result.area_code}
                                  </span>
                                </div>
                                <p className="text-xs text-red-400/80">{result.error}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-4 border-t border-slate-700/50">
                      <button
                        onClick={onClose}
                        className="px-8 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl 
                                 transition-all duration-200 font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer with Actions */}
        {(currentStep === 'search' || currentStep === 'review') && (
          <div className="flex-shrink-0 p-6 border-t border-slate-700/50 bg-slate-800/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {selectedNumbers.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-500/20 border border-indigo-500/30 rounded-xl"
                  >
                    <ShoppingCart className="w-5 h-5 text-indigo-300" />
                    <span className="text-indigo-300 font-semibold">{selectedNumbers.length} selected</span>
                    {selectedNumbers.length > 0 && (
                      <span className="text-slate-400">•</span>
                    )}
                    {selectedNumbers.length > 0 && (
                      <span className="text-slate-300">${totalFirstMonth.toFixed(2)} total</span>
                    )}
                  </motion.div>
                )}
              </div>

              <div className="flex gap-3">
                {currentStep === 'review' && (
                  <button
                    onClick={() => setCurrentStep('search')}
                    className="flex items-center gap-2 px-6 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-600 transition-colors font-semibold"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    Back
                  </button>
                )}
                
                {currentStep === 'search' && selectedNumbers.length > 0 && (
                  <button
                    onClick={proceedToReview}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:from-indigo-700 hover:to-purple-700 transition-all shadow-lg shadow-indigo-500/25 font-semibold"
                  >
                    Review Order
                    <ArrowRight className="w-5 h-5" />
                  </button>
                )}

                {currentStep === 'review' && (
                  <button
                    onClick={handleBulkPurchase}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-600 to-green-600 text-white rounded-xl hover:from-emerald-700 hover:to-green-700 transition-all shadow-lg shadow-emerald-500/25 font-semibold"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    Confirm Purchase
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
