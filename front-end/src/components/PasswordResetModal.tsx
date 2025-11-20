import { useState } from 'react';
import { X, Key, Eye, EyeOff, Loader2, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';

interface PasswordResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (newPassword: string) => Promise<void>;
  userEmail: string;
  userName: string;
}

interface PasswordStrength {
  score: number;
  label: string;
  color: string;
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
  };
}

export function PasswordResetModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  userEmail,
  userName 
}: PasswordResetModalProps) {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const calculatePasswordStrength = (password: string): PasswordStrength => {
    const checks = {
      length: password.length >= 12,
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
    };

    const score = Object.values(checks).filter(Boolean).length;

    let label = 'Weak';
    let color = 'red';

    if (score === 4) {
      label = 'Strong';
      color = 'green';
    } else if (score === 3) {
      label = 'Medium';
      color = 'yellow';
    }

    return { score, label, color, checks };
  };

  const passwordStrength = calculatePasswordStrength(newPassword);
  const isPasswordValid = passwordStrength.score === 4;

  const handleConfirm = async () => {
    if (!isPasswordValid) {
      setError('Please meet all password requirements');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await onConfirm(newPassword);
      setNewPassword('');
      onClose();
    } catch (error) {
      console.error('Error resetting password:', error);
      setError(error instanceof Error ? error.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setNewPassword('');
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-slate-800 rounded-xl shadow-2xl w-full max-w-md border border-slate-700/50 overflow-hidden">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center">
                <Key className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Reset Password
                </h3>
                <p className="text-xs text-slate-400">
                  {userName} ({userEmail})
                </p>
              </div>
            </div>
            <button
              onClick={handleClose}
              disabled={loading}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={loading}
                  placeholder="Enter new password (min. 12 characters)"
                  className="w-full px-4 py-2.5 pr-10 bg-slate-900/50 border border-slate-600/50 
                           rounded-lg text-white placeholder-slate-500
                           focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50
                           disabled:opacity-50 disabled:cursor-not-allowed
                           transition-all duration-200"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={loading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {newPassword && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Password Strength</span>
                  <span
                    className={`text-xs font-semibold ${
                      passwordStrength.color === 'green'
                        ? 'text-green-400'
                        : passwordStrength.color === 'yellow'
                        ? 'text-yellow-400'
                        : 'text-red-400'
                    }`}
                  >
                    {passwordStrength.label}
                  </span>
                </div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((bar) => (
                    <div
                      key={bar}
                      className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                        bar <= passwordStrength.score
                          ? passwordStrength.color === 'green'
                            ? 'bg-green-500'
                            : passwordStrength.color === 'yellow'
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                          : 'bg-slate-700'
                      }`}
                    />
                  ))}
                </div>

                <div className="space-y-2 pt-2">
                  <p className="text-xs font-medium text-slate-400">Requirements:</p>
                  <div className="space-y-1.5">
                    <PasswordRequirement
                      met={passwordStrength.checks.length}
                      label="At least 12 characters"
                    />
                    <PasswordRequirement
                      met={passwordStrength.checks.uppercase}
                      label="One uppercase letter"
                    />
                    <PasswordRequirement
                      met={passwordStrength.checks.lowercase}
                      label="One lowercase letter"
                    />
                    <PasswordRequirement
                      met={passwordStrength.checks.number}
                      label="One number"
                    />
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-400/30 text-red-300 rounded-lg text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-slate-700/50 flex justify-end gap-3 bg-slate-900/50">
          <button
            onClick={handleClose}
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
            disabled={loading || !isPasswordValid}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl
                     transition-all duration-200 font-medium
                     disabled:opacity-50 disabled:cursor-not-allowed
                     flex items-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Resetting...
              </>
            ) : (
              <>
                <Key className="w-4 h-4" />
                Reset Password
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function PasswordRequirement({ met, label }: { met: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      {met ? (
        <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
      ) : (
        <XCircle className="w-4 h-4 text-slate-500 flex-shrink-0" />
      )}
      <span className={met ? 'text-green-300' : 'text-slate-400'}>
        {label}
      </span>
    </div>
  );
}
