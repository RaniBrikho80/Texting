import React, { useState, useEffect } from 'react';
import { X, Search, Phone, Loader2, MapPin } from 'lucide-react';
import { AvailableNumber } from '../types';
import { formatPhoneNumber } from '../utils/format';

interface SearchNumbersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPurchase: (phoneNumber: string) => void;
  organizationId: string;
}

export function SearchNumbersModal({ isOpen, onClose, onPurchase, organizationId }: SearchNumbersModalProps) {
  const [areaCode, setAreaCode] = useState('');
  const [numberType, setNumberType] = useState<'local' | 'toll_free'>('local');
  const [availableNumbers, setAvailableNumbers] = useState<AvailableNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchPerformed, setSearchPerformed] = useState(false);

  if (!isOpen) return null;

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
      console.log('Search response:', data);
      
      if (data.success && Array.isArray(data.numbers)) {
        setAvailableNumbers(data.numbers);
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

  const handlePurchase = async (phoneNumber: string) => {
    try {
      await onPurchase(phoneNumber);
      onClose();
    } catch (error) {
      setError('Failed to purchase number');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50">
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <div className="bg-slate-800/95 backdrop-blur-xl border border-slate-700/50 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
          <div className="p-6 border-b border-slate-700/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-500/20 rounded-xl flex items-center justify-center">
                  <Search className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-white">Search & Purchase Numbers</h2>
                  <p className="text-sm text-slate-400">Find and purchase new phone numbers</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Search Form */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Number Type
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setNumberType('local')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      numberType === 'local'
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                        : 'border-slate-600/50 hover:border-slate-500 text-slate-300 hover:text-white bg-slate-700/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-5 h-5" />
                      <span className="font-medium">Local</span>
                    </div>
                    <p className="text-sm text-slate-400 mt-1">Geographic numbers</p>
                  </button>
                  <button
                    onClick={() => setNumberType('toll_free')}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      numberType === 'toll_free'
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                        : 'border-slate-600/50 hover:border-slate-500 text-slate-300 hover:text-white bg-slate-700/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Phone className="w-5 h-5" />
                      <span className="font-medium">Toll-Free</span>
                    </div>
                    <p className="text-sm text-slate-400 mt-1">800, 888, 877, etc.</p>
                  </button>
                </div>
              </div>

              {numberType === 'local' && (
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Area Code
                  </label>
                  <input
                    type="text"
                    value={areaCode}
                    onChange={(e) => setAreaCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    placeholder="Enter area code (e.g., 586)"
                    className="w-full px-4 py-2 border border-slate-600/50 bg-slate-700/50 text-white placeholder-slate-400 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    maxLength={3}
                  />
                </div>
              )}

              <button
                onClick={searchNumbers}
                disabled={loading || (numberType === 'local' && !areaCode)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
              <div className="p-4 bg-red-500/20 text-red-300 border border-red-500/30 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Results Section */}
            {availableNumbers.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium text-white">Available Numbers</h3>
                <div className="max-h-96 overflow-y-auto space-y-3">
                  {availableNumbers.map((number, index) => (
                    <div
                      key={number.phone_number || `number-${index}`}
                      className="flex items-center justify-between p-4 border border-slate-700/50 bg-slate-700/30 rounded-lg hover:border-indigo-500/50 hover:bg-slate-700/50 transition-colors"
                    >
                      <div>
                        <div className="font-mono text-lg font-medium text-white">
                          {formatPhoneNumber(number.phoneNumber || '')}
                        </div>
                        <div className="text-sm text-slate-400">
                          Area Code: {number.areaCode || 'N/A'} • {(number.numberType || '').replace('_', ' ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-sm font-medium text-slate-300">${(number.pricing?.monthlyCost || 0).toFixed(2)}/month</div>
                          <div className="text-xs text-slate-400">Setup: ${(number.pricing?.setupCost || 0).toFixed(2)}</div>
                        </div>
                        <button
                          onClick={() => handlePurchase(number.phoneNumber || '')}
                          className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
                        >
                          Purchase
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!loading && searchPerformed && availableNumbers.length === 0 && (
              <div className="text-center py-8 text-slate-400">
                <Phone className="w-12 h-12 mx-auto mb-4 text-slate-500" />
                <p>{error || "No numbers available for the selected criteria"}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}