import React, { useState, useEffect, useRef } from 'react';
import { Star, Upload, X, CheckCircle2, AlertCircle, Loader2, RefreshCcw, Filter, Calendar, Search, MessageSquare, Phone, ExternalLink, ChevronDown, ChevronUp, BarChart3, Users, Smartphone, Play, Pause, Square, MoreHorizontal, Download, Plus } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { motion, AnimatePresence } from 'framer-motion';
import Papa from 'papaparse';

interface CustomerRecord {
  first_name: string;
  last_name: string;
  phone: string;
  email?: string;
}

interface CampaignProgress {
  id: string;
  name: string;
  status: 'running' | 'paused' | 'completed' | 'cancelled';
  totalCalls: number;
  completedCalls: number;
  completionRate: number;
  transfersToManager: number;
  averageCallDuration: number;
  reviewLinksClicked: number;
  createdAt: string;
}

export function ReviewBooster() {
  const { organization } = useOrganization();
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadStep, setUploadStep] = useState<'upload' | 'review' | 'launch'>('upload');
  const [customerList, setCustomerList] = useState<CustomerRecord[]>([]);
  const [validationResults, setValidationResults] = useState<{
    totalRows: number;
    validRows: number;
    duplicatesRemoved: number;
    invalidPhones: number;
  } | null>(null);
  const [activeCampaign, setActiveCampaign] = useState<CampaignProgress | null>(null);
  const [campaignHistory, setCampaignHistory] = useState<CampaignProgress[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [startImmediately, setStartImmediately] = useState(true);
  const [showHistoryExpanded, setShowHistoryExpanded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Simulate loading existing campaign
    const mockActiveCampaign: CampaignProgress = {
      id: '1',
      name: 'June Customer Reviews',
      status: 'running',
      totalCalls: 1000,
      completedCalls: 462,
      completionRate: 46.2,
      transfersToManager: 12,
      averageCallDuration: 180,
      reviewLinksClicked: 156,
      createdAt: '2025-06-15T09:00:00Z'
    };

    // Uncomment to show active campaign
    // setActiveCampaign(mockActiveCampaign);

    // Mock campaign history
    const mockHistory: CampaignProgress[] = [
      {
        id: '2',
        name: 'May Customer Reviews',
        status: 'completed',
        totalCalls: 850,
        completedCalls: 850,
        completionRate: 100,
        transfersToManager: 8,
        averageCallDuration: 165,
        reviewLinksClicked: 312,
        createdAt: '2025-05-15T09:00:00Z'
      },
      {
        id: '3',
        name: 'April Customer Reviews',
        status: 'completed',
        totalCalls: 720,
        completedCalls: 720,
        completionRate: 100,
        transfersToManager: 15,
        averageCallDuration: 195,
        reviewLinksClicked: 245,
        createdAt: '2025-04-15T09:00:00Z'
      }
    ];

    setCampaignHistory(mockHistory);

    // Simulate real-time updates for active campaign
    if (activeCampaign && activeCampaign.status === 'running') {
      const interval = setInterval(() => {
        setActiveCampaign(prev => {
          if (!prev || prev.status !== 'running') return prev;
          
          const newCompleted = Math.min(prev.completedCalls + Math.floor(Math.random() * 3), prev.totalCalls);
          return {
            ...prev,
            completedCalls: newCompleted,
            completionRate: (newCompleted / prev.totalCalls) * 100,
            transfersToManager: prev.transfersToManager + (Math.random() < 0.1 ? 1 : 0),
            reviewLinksClicked: prev.reviewLinksClicked + (Math.random() < 0.3 ? 1 : 0)
          };
        });
      }, 2000);

      return () => clearInterval(interval);
    }
  }, [activeCampaign]);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setUploadError(null);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          // Validate required columns
          const requiredColumns = ['CellPhone'];
          const headers = Object.keys(results.data[0] || {});
          const missingColumns = requiredColumns.filter(col => !headers.includes(col));

          if (missingColumns.length > 0) {
            setUploadError(`Missing required columns: ${missingColumns.join(', ')}`);
            setIsProcessing(false);
            return;
          }

          // Check row limit
          if (results.data.length > 1000) {
            setUploadError('File exceeds 1,000 row limit. Please reduce the number of records.');
            setIsProcessing(false);
            return;
          }

          // Process and validate data
          const processedData: CustomerRecord[] = [];
          const seenPhones = new Set<string>();
          let duplicatesRemoved = 0;
          let invalidPhones = 0;

          results.data.forEach((row: any) => {
            // Validate phone number
            const phone = row.CellPhone?.toString().replace(/\D/g, '');
            if (!phone || phone.length !== 10) {
              invalidPhones++;
              return;
            }

            // Check for duplicates
            if (seenPhones.has(phone)) {
              duplicatesRemoved++;
              return;
            }

            seenPhones.add(phone);
            processedData.push({
              first_name: row.first_name?.toString().trim() || 'Customer',
              last_name: row.last_name?.toString().trim() || '',
              phone: phone,
              email: row.Email?.toString().trim() || undefined
            });
          });

          // Check if we have enough valid records
          if (invalidPhones >= 50) {
            setUploadError(`Too many invalid phone numbers (${invalidPhones}). Please fix your data and try again.`);
            setIsProcessing(false);
            return;
          }

          setCustomerList(processedData);
          setValidationResults({
            totalRows: results.data.length,
            validRows: processedData.length,
            duplicatesRemoved,
            invalidPhones
          });
          setUploadStep('review');
        } catch (error) {
          setUploadError('Failed to process file. Please check the format and try again.');
        }
        setIsProcessing(false);
      },
      error: (error) => {
        setUploadError(`File parsing error: ${error.message}`);
        setIsProcessing(false);
      }
    });
  };

  const handleLaunchCampaign = async () => {
    setIsLaunching(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const newCampaign: CampaignProgress = {
      id: Date.now().toString(),
      name: `${new Date().toLocaleDateString()} Customer Reviews`,
      status: startImmediately ? 'running' : 'paused',
      totalCalls: customerList.length,
      completedCalls: 0,
      completionRate: 0,
      transfersToManager: 0,
      averageCallDuration: 0,
      reviewLinksClicked: 0,
      createdAt: new Date().toISOString()
    };

    setActiveCampaign(newCampaign);
    setShowUploadModal(false);
    setCustomerList([]);
    setValidationResults(null);
    setUploadStep('upload');
    setIsLaunching(false);
  };

  const handleCampaignAction = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!activeCampaign) return;

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000));

    if (action === 'cancel') {
      setCampaignHistory(prev => [...prev, { ...activeCampaign, status: 'cancelled' }]);
      setActiveCampaign(null);
    } else {
      setActiveCampaign(prev => prev ? { ...prev, status: action === 'pause' ? 'paused' : 'running' } : null);
    }
  };

  const resetModal = () => {
    setShowUploadModal(false);
    setUploadStep('upload');
    setCustomerList([]);
    setValidationResults(null);
    setUploadError(null);
    setIsProcessing(false);
    setIsLaunching(false);
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const formatPhoneNumber = (phone: string) => {
    if (phone.length === 10) {
      return `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}`;
    }
    return phone;
  };

  return (
    <div className="space-y-8">
      {/* Hero Card */}
      <div className="bg-gradient-to-br from-white via-amber-50/30 to-orange-50/50 
                    rounded-3xl border-2 border-amber-100/60 p-12 
                    shadow-[0_12px_40px_rgba(245,158,11,0.15)]
                    hover:shadow-[0_16px_48px_rgba(245,158,11,0.2)]
                    transition-all duration-300">
        <div className="text-center">
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 bg-gradient-to-br from-amber-500 to-orange-600 
                         rounded-3xl flex items-center justify-center 
                         shadow-[0_12px_32px_rgba(245,158,11,0.25)]">
              <Star className="w-10 h-10 text-white" />
            </div>
          </div>
          
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Review Booster – Call Campaigns
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            Upload a recent customer list and let ClearVoice AI call for reviews.
          </p>
          
          <button
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-amber-600 to-orange-600 
                     text-white rounded-xl hover:from-amber-700 hover:to-orange-700 
                     transition-all duration-200 shadow-lg hover:shadow-xl
                     transform hover:-translate-y-0.5 text-lg font-semibold"
          >
            <Upload className="w-6 h-6" />
            Upload List & Start Calling
          </button>
        </div>
      </div>

      {/* Active Campaign Progress */}
      {activeCampaign && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-white via-emerald-50/30 to-teal-50/50 
                   rounded-3xl border-2 border-emerald-100/60 p-8 
                   shadow-[0_12px_40px_rgba(16,185,129,0.15)]"
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">{activeCampaign.name}</h2>
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold ${
                  activeCampaign.status === 'running' ? 'bg-emerald-100 text-emerald-800' :
                  activeCampaign.status === 'paused' ? 'bg-amber-100 text-amber-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {activeCampaign.status === 'running' && <Play className="w-4 h-4 mr-1" />}
                  {activeCampaign.status === 'paused' && <Pause className="w-4 h-4 mr-1" />}
                  {activeCampaign.status.charAt(0).toUpperCase() + activeCampaign.status.slice(1)}
                </span>
                <span className="text-gray-600">
                  Started {new Date(activeCampaign.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
            
            <div className="relative">
              <button className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <span className="text-lg font-semibold text-gray-900">Campaign Progress</span>
              <span className="text-lg font-medium text-gray-600">
                {activeCampaign.completedCalls} / {activeCampaign.totalCalls} calls completed
              </span>
            </div>
            
            <div className="relative w-full bg-gray-200 rounded-full h-6 overflow-hidden shadow-inner">
              <motion.div 
                className="absolute top-0 left-0 h-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 
                         rounded-full transition-all duration-1000 ease-out shadow-sm"
                style={{ width: `${activeCampaign.completionRate}%` }}
                initial={{ width: 0 }}
                animate={{ width: `${activeCampaign.completionRate}%` }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent rounded-full"></div>
            </div>
            
            <div className="flex justify-between items-center mt-3">
              <div className="text-base font-semibold text-gray-700">
                {activeCampaign.completionRate.toFixed(1)}% Complete
              </div>
              <div className="text-sm text-gray-500">
                {activeCampaign.totalCalls - activeCampaign.completedCalls} calls remaining
              </div>
            </div>
          </div>

          {/* Live Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-emerald-100/50 shadow-sm">
              <div className="text-3xl font-bold text-emerald-600 mb-2">
                {activeCampaign.completionRate.toFixed(1)}%
              </div>
              <div className="text-sm font-medium text-gray-600">Call Completion</div>
            </div>

            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-amber-100/50 shadow-sm">
              <div className="text-3xl font-bold text-amber-600 mb-2">
                {activeCampaign.transfersToManager}
              </div>
              <div className="text-sm font-medium text-gray-600">Transfers to Manager</div>
            </div>

            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-blue-100/50 shadow-sm">
              <div className="text-3xl font-bold text-blue-600 mb-2">
                {formatDuration(activeCampaign.averageCallDuration)}
              </div>
              <div className="text-sm font-medium text-gray-600">Avg Call Duration</div>
            </div>

            <div className="bg-white/60 backdrop-blur-sm rounded-2xl p-6 border border-purple-100/50 shadow-sm">
              <div className="text-3xl font-bold text-purple-600 mb-2">
                {activeCampaign.reviewLinksClicked}
              </div>
              <div className="text-sm font-medium text-gray-600">Review Links Clicked</div>
            </div>
          </div>

          {/* Campaign Controls */}
          <div className="flex justify-center gap-4 mt-8">
            {activeCampaign.status === 'running' ? (
              <button
                onClick={() => handleCampaignAction('pause')}
                className="flex items-center gap-2 px-6 py-3 bg-amber-600 text-white 
                         rounded-xl hover:bg-amber-700 transition-colors"
              >
                <Pause className="w-5 h-5" />
                Pause Campaign
              </button>
            ) : (
              <button
                onClick={() => handleCampaignAction('resume')}
                className="flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white 
                         rounded-xl hover:bg-emerald-700 transition-colors"
              >
                <Play className="w-5 h-5" />
                Resume Campaign
              </button>
            )}
            
            <button
              onClick={() => handleCampaignAction('cancel')}
              className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white 
                       rounded-xl hover:bg-red-700 transition-colors"
            >
              <Square className="w-5 h-5" />
              Cancel Campaign
            </button>
          </div>
        </motion.div>
      )}

      {/* Campaign History */}
      {campaignHistory.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Campaign History</h3>
              <button
                onClick={() => setShowHistoryExpanded(!showHistoryExpanded)}
                className="text-amber-600 hover:text-amber-700 font-medium"
              >
                {showHistoryExpanded ? 'Show Less' : 'View All'}
              </button>
            </div>
          </div>
          
          <div className="divide-y divide-gray-200">
            {(showHistoryExpanded ? campaignHistory : campaignHistory.slice(0, 2)).map((campaign) => (
              <div key={campaign.id} className="p-6 hover:bg-gray-50">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{campaign.name}</h4>
                    <div className="flex items-center gap-4 mt-1">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        campaign.status === 'completed' ? 'bg-emerald-100 text-emerald-800' :
                        campaign.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
                      </span>
                      <span className="text-sm text-gray-500">
                        {new Date(campaign.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-6 text-sm">
                    <div className="text-center">
                      <div className="font-semibold text-gray-900">{campaign.completedCalls}</div>
                      <div className="text-gray-500">Calls</div>
                    </div>
                    <div className="text-center">
                      <div className="font-semibold text-gray-900">{campaign.reviewLinksClicked}</div>
                      <div className="text-gray-500">Clicks</div>
                    </div>
                    <button className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <AnimatePresence>
        {showUploadModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden"
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">Start Review Campaign</h2>
                    <p className="text-gray-600 mt-1">Upload customer list and launch AI-powered review calls</p>
                  </div>
                  <button
                    onClick={resetModal}
                    className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                {/* Progress Dots */}
                <div className="flex items-center gap-4 mt-6">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    uploadStep === 'upload' ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-600'
                  }`}>
                    1
                  </div>
                  <div className={`flex-1 h-1 rounded-full ${
                    uploadStep !== 'upload' ? 'bg-amber-600' : 'bg-gray-200'
                  }`} />
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    uploadStep === 'review' ? 'bg-amber-600 text-white' : 
                    uploadStep === 'launch' ? 'bg-amber-100 text-amber-600' : 'bg-gray-200 text-gray-500'
                  }`}>
                    2
                  </div>
                  <div className={`flex-1 h-1 rounded-full ${
                    uploadStep === 'launch' ? 'bg-amber-600' : 'bg-gray-200'
                  }`} />
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                    uploadStep === 'launch' ? 'bg-amber-600 text-white' : 'bg-gray-200 text-gray-500'
                  }`}>
                    3
                  </div>
                </div>
              </div>

              {/* Modal Content */}
              <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
                {uploadStep === 'upload' && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">Upload Customer List</h3>
                      
                      {/* File Upload Zone */}
                      <div
                        className="relative border-2 border-dashed border-gray-300 rounded-xl p-12 text-center 
                                 hover:border-amber-400 hover:bg-amber-50/30 transition-all duration-300
                                 cursor-pointer group"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".csv,.xlsx"
                          className="hidden"
                          onChange={handleFileUpload}
                          disabled={isProcessing}
                        />
                        
                        <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mx-auto mb-4
                                     group-hover:scale-110 transition-transform duration-300">
                          <Upload className="w-8 h-8 text-amber-600" />
                        </div>
                        <h4 className="text-xl font-semibold text-gray-900 mb-2">
                          Drop your file here or click to browse
                        </h4>
                        <p className="text-gray-600 mb-4">
                          CSV or Excel files only • Max 1,000 rows
                        </p>
                        <p className="text-sm text-gray-500">
                          Required column: CellPhone
                        </p>
                      </div>
                    </div>

                    {/* Requirements */}
                    <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
                      <h4 className="font-semibold text-blue-900 mb-2">File Requirements</h4>
                      <ul className="text-sm text-blue-700 space-y-1">
                        <li>• Required column: CellPhone</li>
                        <li>• Optional columns: first_name, last_name, Email</li>
                        <li>• Phone numbers must be 10 digits (US format)</li>
                        <li>• Maximum 1,000 customers per campaign</li>
                      </ul>
                    </div>

                    {uploadError && (
                      <div className="flex items-center gap-3 p-4 bg-red-50 text-red-700 rounded-xl border border-red-200">
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        <p className="text-sm font-medium">{uploadError}</p>
                      </div>
                    )}

                    {isProcessing && (
                      <div className="flex items-center gap-3 p-4 bg-amber-50 text-amber-700 rounded-xl border border-amber-200">
                        <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" />
                        <p className="text-sm font-medium">Processing your file...</p>
                      </div>
                    )}
                  </div>
                )}

                {uploadStep === 'review' && validationResults && (
                  <div className="space-y-6">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">Review & Confirm</h3>
                      
                      {/* Validation Summary */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                        <div className="bg-emerald-50 rounded-lg p-4 text-center border border-emerald-200">
                          <div className="text-2xl font-bold text-emerald-600">{validationResults.validRows}</div>
                          <div className="text-sm text-emerald-700">Valid Records</div>
                        </div>
                        <div className="bg-blue-50 rounded-lg p-4 text-center border border-blue-200">
                          <div className="text-2xl font-bold text-blue-600">{validationResults.totalRows}</div>
                          <div className="text-sm text-blue-700">Total Rows</div>
                        </div>
                        <div className="bg-amber-50 rounded-lg p-4 text-center border border-amber-200">
                          <div className="text-2xl font-bold text-amber-600">{validationResults.duplicatesRemoved}</div>
                          <div className="text-sm text-amber-700">Duplicates Removed</div>
                        </div>
                        <div className="bg-red-50 rounded-lg p-4 text-center border border-red-200">
                          <div className="text-2xl font-bold text-red-600">{validationResults.invalidPhones}</div>
                          <div className="text-sm text-red-700">Invalid Phones</div>
                        </div>
                      </div>

                      {/* Sample Preview */}
                      <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
                          <h4 className="font-medium text-gray-900">Preview (First 10 records)</h4>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-4 py-2 text-left font-medium text-gray-700">Name</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-700">Phone</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-700">Email</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                              {customerList.slice(0, 10).map((customer, index) => (
                                <tr key={index}>
                                  <td className="px-4 py-2">{customer.first_name} {customer.last_name}</td>
                                  <td className="px-4 py-2 font-mono">{formatPhoneNumber(customer.phone)}</td>
                                  <td className="px-4 py-2">{customer.email || 'N/A'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Launch Options */}
                      <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
                        <label className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={startImmediately}
                            onChange={(e) => setStartImmediately(e.target.checked)}
                            className="mt-1 h-4 w-4 text-amber-600 border-gray-300 rounded focus:ring-amber-500"
                          />
                          <div>
                            <div className="font-medium text-amber-900">Start calling immediately after upload</div>
                            <div className="text-sm text-amber-700">Calls will begin within 5 minutes of launch</div>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {uploadStep === 'launch' && (
                  <div className="space-y-6 text-center">
                    <div>
                      <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                        <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                      </div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Ready to Launch!</h3>
                      <p className="text-gray-600">
                        Your campaign is configured and ready to start calling {validationResults?.validRows} customers.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-gray-200 bg-gray-50">
                <div className="flex justify-end gap-3">
                  {uploadStep === 'upload' && (
                    <button
                      onClick={resetModal}
                      className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                    >
                      Cancel
                    </button>
                  )}
                  
                  {uploadStep === 'review' && (
                    <>
                      <button
                        onClick={() => setUploadStep('upload')}
                        className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                      >
                        Back
                      </button>
                      <button
                        onClick={() => setUploadStep('launch')}
                        disabled={!validationResults || validationResults.validRows === 0}
                        className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 
                                 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Continue
                      </button>
                    </>
                  )}
                  
                  {uploadStep === 'launch' && (
                    <>
                      <button
                        onClick={() => setUploadStep('review')}
                        className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                      >
                        Back
                      </button>
                      <button
                        onClick={handleLaunchCampaign}
                        disabled={isLaunching}
                        className="px-8 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white 
                                 rounded-lg hover:from-emerald-700 hover:to-teal-700 
                                 transition-colors disabled:opacity-50 flex items-center gap-2"
                      >
                        {isLaunching ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Launching Campaign...
                          </>
                        ) : (
                          <>
                            <Star className="w-4 h-4" />
                            Launch Campaign
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}