import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Phone, Check, Loader2, AlertCircle, User, Mic, Settings, CheckCircle2, Plus } from 'lucide-react';
import { SearchNumbersModal } from './SearchNumbersModal';

interface CreateReceptionistData {
  name: string;
  voiceId: string;
  prompt: string;
  greetingVariations: string[];
  transferSettings: {
    transferTimeout: number;
    voicemailEnabled: boolean;
  };
  businessHours: {
    [key: string]: {
      open?: string;
      close?: string;
      closed: boolean;
    };
  };
  useIndustryDefaults: boolean;
  selectedPhoneNumber?: string;
  selectedPhoneId?: string;
}

interface Voice {
  id: string;
  voice_id: string;
  name: string;
  gender: 'male' | 'female';
  age: number;
  description: string;
  language: string;
  personality_traits: {
    traits: string[];
  };
  is_active: boolean;
}

interface PhoneNumber {
  id: string;
  phone_number: string;
  area_code: string;
  type: 'local' | 'toll_free';
  monthly_cost: number;
  status: 'available' | 'assigned';
  friendly_name?: string;
}

interface PhoneNumberStepProps {
  formData: CreateReceptionistData;
  onChange: (updates: Partial<CreateReceptionistData>) => void;
  voices: Voice[];
  organizationId: string;
  billingModel?: 'subscription' | 'enterprise';
}

export function PhoneNumberStep({ formData, onChange, voices, organizationId, billingModel }: PhoneNumberStepProps) {
  console.log('[PhoneNumberStep] Component mounting with props:', { organizationId, billingModel, hasFormData: !!formData, voicesCount: voices?.length });
  
  const [phoneNumbers, setPhoneNumbers] = useState<PhoneNumber[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhoneId, setSelectedPhoneId] = useState<string | null>(null);
  const [showSearchModal, setShowSearchModal] = useState(false);

  useEffect(() => {
    console.log('[PhoneNumberStep] useEffect triggered, fetching phone numbers for org:', organizationId);
    fetchPhoneNumbers();
  }, [organizationId]);

  const handlePurchaseNumber = async (phoneNumbers: string[], paymentToken?: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      console.log('Purchasing numbers:', phoneNumbers, 'paymentToken:', paymentToken ? 'present' : 'none');
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/dids/purchase-bulk`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organizationId
        },
        body: JSON.stringify({ 
          organization_id: organizationId,
          phone_numbers: phoneNumbers,
          payment_token: paymentToken
        })
      });

      const responseData = await response.json();
      
      if (!response.ok) {
        throw new Error(responseData.error || 'Failed to purchase phone numbers');
      }

      return responseData;
    } catch (error: any) {
      console.error('Error purchasing numbers:', error);
      throw error;
    }
  };

  const handlePurchaseComplete = () => {
    fetchPhoneNumbers();
    setShowSearchModal(false);
  };

  const fetchPhoneNumbers = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/phone-numbers/available?organizationId=${organizationId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organizationId
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch phone numbers');
      }

      const data = await response.json();
      
      if (data.success) {
        const availableNumbers = (data.phoneNumbers || []).map((phone: any) => ({
          id: phone.id,
          phone_number: phone.phone_number,
          area_code: phone.area_code,
          type: phone.area_code?.startsWith('8') ? 'toll_free' : 'local',
          monthly_cost: 2.99, // Default cost since not provided in API
          status: 'available',
          friendly_name: phone.friendly_name
        }));
        setPhoneNumbers(availableNumbers);
      } else {
        setPhoneNumbers([]);
      }
    } catch (error) {
      console.error('Error fetching phone numbers:', error);
      setError('Failed to load phone numbers');
      // Use mock data for demo
      setPhoneNumbers([
        {
          id: '1',
          phone_number: '+15551234567',
          area_code: '555',
          type: 'local',
          monthly_cost: 2.99,
          status: 'available'
        },
        {
          id: '2', 
          phone_number: '+18001234567',
          area_code: '800',
          type: 'toll_free',
          monthly_cost: 4.99,
          status: 'available'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      const number = cleaned.substring(1);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    return phone;
  };

  const selectedVoice = Array.isArray(voices) ? voices.find(v => v.id === formData.voiceId) : undefined;

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-4 sm:space-y-8"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="text-center space-y-2 sm:space-y-4">
        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-blue-500 to-indigo-600 
                     rounded-xl sm:rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <Phone className="w-6 h-6 sm:w-8 sm:h-8 text-white" />
        </div>
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-1 sm:mb-2">
            Phone Number & Summary
          </h2>
          <p className="text-sm sm:text-base text-blue-100/80 max-w-2xl mx-auto leading-relaxed font-light px-2">
            Choose a phone number and review your configuration.
          </p>
        </div>
      </motion.div>

      {/* Phone Number Selection */}
      <motion.div variants={itemVariants}>
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-6 border border-slate-700/50 
                      shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-2 sm:gap-3 mb-4 sm:mb-6">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-indigo-500 to-purple-600 
                         rounded-lg sm:rounded-xl flex items-center justify-center shadow-sm">
              <Phone className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">Select Phone Number</h3>
          </div>

          {loading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 p-4 bg-red-500/20 text-red-300 rounded-lg border border-red-400/50">
              <AlertCircle className="w-5 h-5" />
              <p className="text-sm">{error}</p>
            </div>
          ) : phoneNumbers.length === 0 ? (
            <div className="text-center py-10">
              <div className="w-16 h-16 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
                           rounded-2xl flex items-center justify-center mx-auto mb-4 border border-indigo-400/30">
                <Phone className="w-8 h-8 text-indigo-400" />
              </div>
              <p className="text-lg font-semibold text-white mb-2">No phone numbers available</p>
              <p className="text-sm text-slate-400 mb-6 max-w-md mx-auto">
                Your receptionist needs a phone number to receive calls. Get one now to continue.
              </p>
              <motion.button
                onClick={() => setShowSearchModal(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 
                         text-white font-semibold rounded-xl shadow-lg hover:shadow-indigo-500/25 
                         transition-all duration-200"
              >
                <Plus className="w-5 h-5" />
                Get Phone Number
              </motion.button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {phoneNumbers.map((number) => (
                <motion.button
                  key={number.id}
                  onClick={() => {
                    setSelectedPhoneId(number.id);
                    onChange({ selectedPhoneNumber: number.phone_number, selectedPhoneId: number.id });
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                    selectedPhoneId === number.id
                      ? 'border-indigo-400 bg-indigo-500/20 text-indigo-300'
                      : 'border-slate-600/50 hover:border-slate-500/50 bg-slate-700/30 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-mono text-lg font-bold text-white">
                        {formatPhoneNumber(number.phone_number)}
                      </div>
                      <div className="text-sm text-slate-400">
                        {number.friendly_name || (number.type === 'toll_free' ? 'Toll-Free' : `Local (${number.area_code})`)}
                      </div>
                      <div className="text-sm text-slate-300">
                        ${number.monthly_cost}/month
                      </div>
                    </div>
                    {selectedPhoneId === number.id && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="w-6 h-6 bg-indigo-500 rounded-full flex items-center justify-center"
                      >
                        <Check className="w-4 h-4 text-white" />
                      </motion.div>
                    )}
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      {/* Configuration Summary */}
      <motion.div variants={itemVariants}>
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                      shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 
                         rounded-xl flex items-center justify-center shadow-sm">
              <CheckCircle2 className="w-5 h-5 text-white" />
            </div>
            <h3 className="text-lg font-bold text-white">Configuration Summary</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Basic Information */}
            <div className="space-y-4">
              <h4 className="font-semibold text-white flex items-center gap-2">
                <User className="w-4 h-4" />
                Basic Information
              </h4>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-slate-400">Name:</span>
                  <span className="font-medium text-white">{formData.name || 'Not set'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Voice:</span>
                  <span className="font-medium text-white">{selectedVoice?.name || 'Not selected'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Phone Number:</span>
                  <span className={`font-medium font-mono ${!selectedPhoneId ? 'text-red-400' : 'text-white'}`}>
                    {selectedPhoneId
                      ? formatPhoneNumber(phoneNumbers.find(p => p.id === selectedPhoneId)?.phone_number || '')
                      : 'Required - Please select'}
                  </span>
                </div>
              </div>
            </div>

            {/* Advanced Settings */}
            <div className="space-y-4">
              <h4 className="font-semibold text-white flex items-center gap-2">
                <Settings className="w-4 h-4" />
                Advanced Settings
              </h4>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-slate-400">Transfer Timeout:</span>
                  <span className="font-medium text-white">{formData.transferSettings.transferTimeout}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Voicemail:</span>
                  <span className="font-medium text-white">
                    {formData.transferSettings.voicemailEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Voice Details */}
          {selectedVoice && (
            <div className="mt-6 pt-6 border-t border-slate-600/50">
              <h4 className="font-semibold text-white flex items-center gap-2 mb-4">
                <Mic className="w-4 h-4" />
                Voice Details
              </h4>
              <div className="flex items-center gap-4 p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  selectedVoice.gender === 'male' 
                    ? 'bg-gradient-to-br from-blue-500/20 to-blue-600/20 border border-blue-400/30' 
                    : 'bg-gradient-to-br from-pink-500/20 to-pink-600/20 border border-pink-400/30'
                }`}>
                  <User className={`w-6 h-6 ${
                    selectedVoice.gender === 'male' ? 'text-blue-400' : 'text-pink-400'
                  }`} />
                </div>
                <div className="flex-1">
                  <div className="font-medium text-white">{selectedVoice.name}</div>
                  <div className="text-sm text-slate-400">{selectedVoice.description}</div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {selectedVoice.personality_traits.traits.map((trait) => (
                      <span
                        key={trait}
                        className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium 
                                 bg-slate-600/50 text-slate-300 border border-slate-500/50"
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Ready to Create Notice */}
      {formData.name && formData.voiceId && selectedPhoneId && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-emerald-500/20 p-6 rounded-2xl border border-emerald-400/50 backdrop-blur-sm"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            <div>
              <h4 className="font-bold text-emerald-300">Ready to Create!</h4>
              <p className="text-sm text-emerald-200">
                Your AI receptionist <strong>{formData.name}</strong> is configured and ready to be deployed.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Validation Message */}
      {!selectedPhoneId && phoneNumbers.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-500/20 p-4 rounded-xl border border-red-400/50 backdrop-blur-sm"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-400" />
            <p className="text-sm text-red-300 font-medium">
              * Phone number selection is required to create the receptionist
            </p>
          </div>
        </motion.div>
      )}

      {/* Search Numbers Modal */}
      <SearchNumbersModal
        isOpen={showSearchModal}
        organizationId={organizationId}
        onClose={() => setShowSearchModal(false)}
        onPurchase={handlePurchaseNumber}
        onPurchaseComplete={handlePurchaseComplete}
        billingModel={billingModel}
      />
    </motion.div>
  );
}