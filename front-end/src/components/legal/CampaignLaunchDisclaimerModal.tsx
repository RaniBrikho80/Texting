import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, AlertTriangle, CheckCircle2, Shield } from 'lucide-react';
import { getLatestDocument, acknowledgeCampaignLaunch, LegalDocument } from '../../lib/legalApi';

interface CampaignLaunchDisclaimerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: () => void;
  campaignId: string;
  campaignName: string;
  leadCount: number;
}

export function CampaignLaunchDisclaimerModal({
  isOpen,
  onClose,
  onAccept,
  campaignId,
  campaignName,
  leadCount
}: CampaignLaunchDisclaimerModalProps) {
  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [acknowledging, setAcknowledging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadDisclaimer();
      setIsChecked(false);
    }
  }, [isOpen]);

  const loadDisclaimer = async () => {
    try {
      setLoading(true);
      setError(null);
      const doc = await getLatestDocument('campaign_launch_disclaimer');
      setDocument(doc);
    } catch (err) {
      console.error('[CampaignLaunchDisclaimer] Error loading disclaimer:', err);
      setError('Failed to load disclaimer');
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledge = async () => {
    if (!isChecked || !document) return;

    try {
      setAcknowledging(true);
      setError(null);

      await acknowledgeCampaignLaunch(campaignId, campaignName, leadCount);

      console.log('[CampaignLaunchDisclaimer] Acknowledgement recorded');
      onAccept();
    } catch (err) {
      console.error('[CampaignLaunchDisclaimer] Error acknowledging:', err);
      setError(err instanceof Error ? err.message : 'Failed to acknowledge');
    } finally {
      setAcknowledging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ type: 'spring', duration: 0.3 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl bg-slate-800/95 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-2xl overflow-hidden"
        >
          <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 px-6 py-4 border-b border-slate-700/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-500/20 rounded-lg">
                <Shield className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Campaign Launch Acknowledgement</h2>
                <p className="text-sm text-slate-400">Compliance confirmation required before launch</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
              </div>
            ) : error && !document ? (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                <p className="text-red-400">{error}</p>
              </div>
            ) : (
              <>
                <div className="mb-4 p-4 bg-slate-700/50 rounded-lg border border-slate-600/50">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-slate-300 font-medium">Campaign</p>
                      <p className="text-white text-lg">{campaignName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-300 font-medium">Leads</p>
                      <p className="text-white text-lg">{leadCount.toLocaleString()}</p>
                    </div>
                  </div>
                </div>

                <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-amber-200 font-medium">Important Notice</p>
                      <p className="text-amber-300/80 text-sm mt-1">
                        By launching this campaign, you confirm that you have obtained proper consent 
                        from all leads and are complying with all applicable regulations including TCPA, 
                        FDCPA, and state telemarketing laws.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="h-48 overflow-y-auto bg-slate-900/50 rounded-lg border border-slate-700/50 p-4 mb-4 prose prose-invert prose-sm max-w-none">
                  {document?.content ? (
                    <div 
                      dangerouslySetInnerHTML={{ 
                        __html: document.content
                          .replace(/^# (.+)$/gm, '<h1 class="text-lg font-bold text-orange-400 mb-2">$1</h1>')
                          .replace(/^## (.+)$/gm, '<h2 class="text-base font-semibold text-slate-200 mt-3 mb-1">$1</h2>')
                          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                          .replace(/- \[ \]/g, '<span class="text-orange-400">•</span>')
                          .replace(/\n\n/g, '</p><p class="mb-2">')
                          .replace(/\n/g, '<br/>')
                      }} 
                    />
                  ) : (
                    <p className="text-slate-400">
                      By launching this campaign, you acknowledge that you are solely responsible for 
                      compliance with all applicable laws and regulations. lojiq AI acts as a platform 
                      provider and does not verify your calling lists or ensure regulatory compliance.
                    </p>
                  )}
                </div>

                <label className="flex items-start gap-3 p-4 bg-slate-700/30 rounded-lg border border-slate-600/50 cursor-pointer hover:bg-slate-700/50 transition-colors mb-4">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={(e) => setIsChecked(e.target.checked)}
                    className="mt-0.5 w-5 h-5 rounded border-slate-500 bg-slate-700 text-orange-500 focus:ring-orange-500 focus:ring-offset-0"
                  />
                  <div>
                    <p className="text-white font-medium">
                      I acknowledge and accept full responsibility
                    </p>
                    <p className="text-slate-400 text-sm mt-1">
                      I confirm that I have read and understood the above, and I accept full responsibility 
                      for this campaign's compliance with all applicable laws and regulations.
                    </p>
                  </div>
                </label>

                {error && (
                  <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                    <p className="text-red-400 text-sm">{error}</p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 text-slate-400 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAcknowledge}
                    disabled={!isChecked || acknowledging}
                    className={`
                      flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all duration-200
                      ${isChecked && !acknowledging
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600 shadow-lg shadow-orange-500/25'
                        : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                      }
                    `}
                  >
                    {acknowledging ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Acknowledge & Launch
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
