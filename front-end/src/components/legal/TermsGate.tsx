import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, CheckCircle2, AlertCircle, ScrollText, LogIn } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { getUserAcceptanceStatus, acceptDocument, LegalDocument } from '../../lib/legalApi';

interface TermsGateProps {
  children: React.ReactNode;
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  
  return isMobile;
}

export function TermsGate({ children }: TermsGateProps) {
  const { user, loading: authLoading, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [pendingDocument, setPendingDocument] = useState<LegalDocument | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const [documentNotConfigured, setDocumentNotConfigured] = useState(false);
  const isMobile = useIsMobile();
  
  const canAccept = isMobile || scrolledToBottom;

  useEffect(() => {
    if (authLoading) {
      return;
    }
    
    if (user) {
      checkAcceptanceStatus();
    } else {
      setLoading(false);
    }
  }, [user, authLoading]);

  const checkAcceptanceStatus = async () => {
    try {
      setLoading(true);
      setError(null);
      setIsAuthError(false);
      setDocumentNotConfigured(false);
      
      const status = await getUserAcceptanceStatus();
      
      console.log('[TermsGate] Acceptance status:', status);
      
      setTermsAccepted(status.termsAccepted);
      
      if (!status.termsAccepted) {
        if (status.pendingDocuments.length > 0) {
          const termsDoc = status.pendingDocuments.find(d => d.type === 'account_terms');
          if (termsDoc && termsDoc.document) {
            setPendingDocument(termsDoc.document);
          } else {
            setDocumentNotConfigured(true);
          }
        } else {
          setDocumentNotConfigured(true);
        }
      }
    } catch (err) {
      console.error('[TermsGate] Error checking acceptance status:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to check terms acceptance';
      
      const isAuthenticationError = 
        errorMessage.includes('401') ||
        errorMessage.includes('403') ||
        errorMessage.includes('Unauthorized') ||
        errorMessage.includes('Forbidden') ||
        errorMessage.includes('expired') ||
        errorMessage.includes('invalid token');
      
      const isLegalSystemNotConfigured = 
        errorMessage.includes('does not exist') ||
        errorMessage.includes('42P01') ||
        errorMessage.includes('LEGAL_TABLES_NOT_EXIST') ||
        errorMessage.includes('Legal system not configured') ||
        errorMessage.includes('503');
        
      if (isLegalSystemNotConfigured) {
        console.log('[TermsGate] Legal system not yet configured (migration pending), allowing access for backward compatibility');
        setTermsAccepted(true);
      } else if (isAuthenticationError) {
        console.log('[TermsGate] Authentication error detected, prompting user to sign in again');
        setError(errorMessage);
        setIsAuthError(true);
        setTermsAccepted(false);
      } else {
        setError(errorMessage);
        setTermsAccepted(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    if (!pendingDocument) return;
    
    try {
      setAccepting(true);
      setError(null);
      
      await acceptDocument(pendingDocument.id);
      
      console.log('[TermsGate] Terms accepted successfully');
      setTermsAccepted(true);
      setPendingDocument(null);
    } catch (err) {
      console.error('[TermsGate] Error accepting terms:', err);
      setError(err instanceof Error ? err.message : 'Failed to accept terms');
    } finally {
      setAccepting(false);
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.target as HTMLDivElement;
    const isAtBottom = target.scrollHeight - target.scrollTop <= target.clientHeight + 50;
    if (isAtBottom && !scrolledToBottom) {
      setScrolledToBottom(true);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-orange-500 animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <>{children}</>;
  }

  if (documentNotConfigured) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-800/60 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-2xl p-6">
          <div className="text-center">
            <div className="p-3 bg-amber-500/20 rounded-full w-fit mx-auto mb-4">
              <ScrollText className="w-8 h-8 text-amber-400" />
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Terms of Service Required</h2>
            <p className="text-slate-400 mb-6">
              No Terms of Service document has been configured. Please contact your administrator.
            </p>
            <div className="text-sm text-amber-400 mb-4 bg-amber-500/10 p-3 rounded-lg text-left">
              <p className="font-medium mb-2">For administrators:</p>
              <p className="text-amber-300/80">
                Create and activate a Terms of Service document in the admin panel.
              </p>
            </div>
            <button
              onClick={() => {
                setDocumentNotConfigured(false);
                setError(null);
                checkAcceptanceStatus();
              }}
              className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition-colors flex items-center gap-2 mx-auto"
            >
              <Loader2 className="w-4 h-4" />
              Check Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    try {
      await signOut();
      window.location.href = '/login';
    } catch (err) {
      console.error('[TermsGate] Error signing out:', err);
      window.location.href = '/login';
    }
  };

  if (error && !pendingDocument) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-800/60 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-2xl p-6">
          <div className="text-center">
            <div className={`p-3 ${isAuthError ? 'bg-amber-500/20' : 'bg-red-500/20'} rounded-full w-fit mx-auto mb-4`}>
              {isAuthError ? (
                <LogIn className="w-8 h-8 text-amber-400" />
              ) : (
                <AlertCircle className="w-8 h-8 text-red-400" />
              )}
            </div>
            <h2 className="text-xl font-bold text-white mb-2">
              {isAuthError ? 'Session Expired' : 'Unable to Load Terms'}
            </h2>
            <p className="text-slate-400 mb-6">
              {isAuthError 
                ? 'Your session has expired. Please sign in again to continue.'
                : 'We couldn\'t load the Terms of Service. Please try again.'}
            </p>
            {!isAuthError && (
              <p className="text-sm text-red-400 bg-red-500/10 mb-4 p-3 rounded-lg">
                {error}
              </p>
            )}
            <div className="flex gap-3 justify-center">
              {isAuthError ? (
                <button
                  onClick={handleSignOut}
                  className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  Sign In
                </button>
              ) : (
                <button
                  onClick={checkAcceptanceStatus}
                  className="px-6 py-3 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition-colors flex items-center gap-2"
                >
                  <Loader2 className="w-4 h-4" />
                  Retry
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (termsAccepted) {
    return <>{children}</>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', duration: 0.5 }}
          className="w-full max-w-3xl bg-slate-800/60 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-2xl overflow-hidden"
        >
          <div className="bg-gradient-to-r from-orange-500/20 to-amber-500/20 px-6 py-4 border-b border-slate-700/50">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-500/20 rounded-lg">
                <ScrollText className="w-6 h-6 text-orange-400" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">
                  {pendingDocument?.title || 'Terms of Service'}
                </h1>
                <p className="text-sm text-slate-400">
                  Version {pendingDocument?.version || '1.0.0'} • Effective {pendingDocument?.effective_at ? new Date(pendingDocument.effective_at).toLocaleDateString() : 'Today'}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="mb-4 p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-amber-200 font-medium">Action Required</p>
                  <p className="text-amber-300/80 text-sm mt-1">
                    Please review and accept our Terms of Service to continue using the platform.
                  </p>
                </div>
              </div>
            </div>

            <div
              onScroll={handleScroll}
              className="h-48 md:h-96 overflow-y-auto bg-slate-900/50 rounded-lg border border-slate-700/50 p-4 md:p-6 mb-4 md:mb-6 prose prose-invert prose-sm max-w-none prose-headings:text-orange-400 prose-a:text-orange-400"
            >
              {pendingDocument?.content ? (
                <div 
                  dangerouslySetInnerHTML={{ 
                    __html: pendingDocument.content
                      .replace(/^# (.+)$/gm, '<h1>$1</h1>')
                      .replace(/^## (.+)$/gm, '<h2>$1</h2>')
                      .replace(/^### (.+)$/gm, '<h3>$1</h3>')
                      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                      .replace(/\n\n/g, '</p><p>')
                      .replace(/\n/g, '<br/>')
                  }} 
                />
              ) : (
                <p className="text-slate-400">Loading document content...</p>
              )}
            </div>

            {!canAccept && (
              <p className="text-center text-slate-500 text-sm mb-4">
                Please scroll to the bottom to continue
              </p>
            )}

            {error && (
              <div className="mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                <div className="flex items-center gap-2 text-red-400">
                  <AlertCircle className="w-5 h-5" />
                  <span>{error}</span>
                </div>
              </div>
            )}

            <div className="flex flex-col md:flex-row items-center md:justify-between gap-4">
              <p className="text-slate-500 text-sm text-center md:text-left">
                By clicking "I Accept", you agree to be bound by these terms.
              </p>
              <button
                onClick={handleAccept}
                disabled={!canAccept || accepting}
                className={`
                  flex items-center justify-center gap-2 w-full md:w-auto px-6 py-3 rounded-lg font-semibold transition-all duration-200
                  ${canAccept && !accepting
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white hover:from-orange-600 hover:to-amber-600 shadow-lg shadow-orange-500/25'
                    : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  }
                `}
              >
                {accepting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Accepting...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    I Accept
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
