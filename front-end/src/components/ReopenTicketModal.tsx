import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, RefreshCw, Plus, X } from 'lucide-react';

interface ReopenTicketModalProps {
  isOpen: boolean;
  onReopen: () => void;
  onNewTicket: () => void;
  onClose: () => void;
  allowReopen: boolean;
}

const ReopenTicketModal: React.FC<ReopenTicketModalProps> = ({
  isOpen,
  onReopen,
  onNewTicket,
  onClose,
  allowReopen
}) => {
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
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <MessageCircle className="w-6 h-6" />
                  <h2 className="text-xl font-semibold">Continue Support Conversation?</h2>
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
                {allowReopen
                  ? "Your previous conversation was closed. Would you like to continue where you left off or start a new conversation?"
                  : "Your previous conversation was permanently closed. You'll need to start a new conversation."}
              </p>

              <div className="space-y-3">
                {allowReopen && (
                  <button
                    onClick={onReopen}
                    className="w-full flex items-center gap-3 px-4 py-3 bg-purple-600 
                             text-white rounded-lg hover:bg-purple-700 transition-colors
                             font-medium shadow-sm"
                  >
                    <RefreshCw className="w-5 h-5" />
                    <span>Reopen Previous Conversation</span>
                  </button>
                )}

                <button
                  onClick={onNewTicket}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg 
                           transition-colors font-medium shadow-sm
                           ${allowReopen 
                             ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' 
                             : 'bg-purple-600 text-white hover:bg-purple-700'
                           }`}
                >
                  <Plus className="w-5 h-5" />
                  <span>Start New Conversation</span>
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default ReopenTicketModal;
