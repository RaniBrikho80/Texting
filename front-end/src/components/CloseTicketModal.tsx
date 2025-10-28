import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XCircle, X, AlertCircle } from 'lucide-react';

interface CloseTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (allowReopen: boolean, reason: string) => void;
}

const CloseTicketModal: React.FC<CloseTicketModalProps> = ({
  isOpen,
  onClose,
  onConfirm
}) => {
  const [allowReopen, setAllowReopen] = useState(true);
  const [reason, setReason] = useState('');

  const handleConfirm = () => {
    onConfirm(allowReopen, reason);
    setReason('');
    setAllowReopen(true);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-[60]"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[70] 
                     w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-red-600 to-red-700 text-white px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <XCircle className="w-6 h-6" />
                  <h2 className="text-xl font-semibold">Close Support Ticket</h2>
                </div>
                <button
                  onClick={onClose}
                  className="hover:bg-white/20 rounded p-1 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              <p className="text-gray-600 mb-6">
                You are about to close this support ticket. Choose your closure settings below.
              </p>

              <div className="space-y-4">
                {/* Closure Reason */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Closure Reason (Optional)
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide a reason for closing this ticket..."
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg 
                             focus:ring-2 focus:ring-purple-500 focus:border-transparent 
                             outline-none resize-none text-gray-900"
                  />
                </div>

                {/* Reopen Permission */}
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="allow-reopen"
                      checked={allowReopen}
                      onChange={(e) => setAllowReopen(e.target.checked)}
                      className="mt-1 w-4 h-4 text-purple-600 border-gray-300 rounded 
                               focus:ring-purple-500"
                    />
                    <div className="flex-1">
                      <label htmlFor="allow-reopen" className="font-medium text-gray-900 cursor-pointer">
                        Allow user to reopen this ticket
                      </label>
                      <p className="text-xs text-gray-600 mt-1">
                        If checked, the user can reopen this conversation. If unchecked, 
                        they will need to create a new ticket.
                      </p>
                    </div>
                  </div>
                </div>

                {!allowReopen && (
                  <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-amber-800">
                      <strong>Permanent Closure:</strong> The user will not be able to reopen 
                      this ticket and will need to start a new conversation.
                    </p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-3 mt-6">
                <button
                  onClick={onClose}
                  className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg 
                           hover:bg-gray-200 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirm}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg 
                           hover:bg-red-700 transition-colors font-medium"
                >
                  Close Ticket
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default CloseTicketModal;
