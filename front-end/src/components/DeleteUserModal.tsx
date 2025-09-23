import React, { useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';

interface DeleteUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  username: string;
}

export function DeleteUserModal({ isOpen, onClose, onConfirm, username }: DeleteUserModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      console.error('Error deleting user:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete user');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-800 rounded-xl shadow-2xl w-full max-w-md border border-slate-700/50 overflow-hidden">
        <div className="p-6">
          <div className="flex items-center justify-center mb-4">
            <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-400" />
            </div>
          </div>
          <h3 className="text-lg font-semibold text-white text-center mb-2">
            Delete User
          </h3>
          <p className="text-sm text-slate-300 text-center">
            Are you sure you want to delete <strong className="text-white">{username}</strong>? 
            This action will remove the user from the organization.
          </p>
          
          {error && (
            <div className="mt-4 p-3 bg-red-500/10 border border-red-400/30 text-red-300 rounded-lg text-sm">
              {error}
            </div>
          )}
        </div>
        
        <div className="p-6 border-t border-slate-700/50 flex justify-end gap-3 bg-slate-900/50">
          <button
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 text-slate-300 bg-slate-700/50 hover:bg-slate-600/50 
                     hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                     rounded-xl transition-all duration-200 font-medium
                     disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={loading}
            className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl
                     transition-all duration-200 font-medium
                     disabled:opacity-50 disabled:cursor-not-allowed
                     flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete User'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}