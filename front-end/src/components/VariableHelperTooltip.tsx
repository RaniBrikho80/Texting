import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, Copy, Check } from 'lucide-react';
import { useState } from 'react';

interface VariableHelperTooltipProps {
  agentType?: 'campaign' | 'receptionist' | 'all';
}

export function VariableHelperTooltip({ agentType = 'all' }: VariableHelperTooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedVariable, setCopiedVariable] = useState<string | null>(null);

  // Define available variables based on agent type
  const campaignVariables = [
    { variable: '{{first_name}}', description: 'Lead\'s first name (extracted from full_name or first_name field)', example: 'John' },
    { variable: '{{full_name}}', description: 'Lead\'s complete name', example: 'John Smith' },
    { variable: '{{name_of_lender}}', description: 'Name of the lender/financial institution', example: 'Chase Bank' },
    { variable: '{{phone_number}}', description: 'Lead\'s phone number', example: '+1234567890' },
    { variable: '{{email_address}}', description: 'Lead\'s email address', example: 'john@example.com' },
    { variable: '{{company}}', description: 'Lead\'s company name', example: 'Acme Corp' },
    { variable: '{{address}}', description: 'Lead\'s street address', example: '123 Main St' },
    { variable: '{{city}}', description: 'Lead\'s city', example: 'San Francisco' },
    { variable: '{{state}}', description: 'Lead\'s state', example: 'CA' },
    { variable: '{{zip_code}}', description: 'Lead\'s ZIP code', example: '94105' },
  ];

  const receptionistVariables = [
    { variable: '{{RECEPTIONIST_NAME}}', description: 'Name of the AI receptionist', example: 'Sarah' },
    { variable: '{{BUSINESS_NAME}}', description: 'Your business name', example: 'Lojiq AI' },
    { variable: '{{CURRENT_TIME}}', description: 'Current time', example: '2:30 PM' },
    { variable: '{{CURRENT_DATE}}', description: 'Current date', example: 'Monday, November 24, 2025' },
    { variable: '{{IS_BUSINESS_HOURS}}', description: 'Business hours status', example: 'We are currently OPEN' },
  ];

  // Filter variables based on agent type
  const variables = agentType === 'campaign' 
    ? campaignVariables 
    : agentType === 'receptionist'
    ? receptionistVariables
    : [...campaignVariables, ...receptionistVariables];

  const handleCopyVariable = async (variable: string) => {
    try {
      await navigator.clipboard.writeText(variable);
      setCopiedVariable(variable);
      setTimeout(() => setCopiedVariable(null), 2000);
    } catch (err) {
      console.error('Failed to copy variable:', err);
    }
  };

  return (
    <div className="relative inline-block">
      {/* Help icon button */}
      <motion.button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 px-3 py-1.5 text-sm
                 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 hover:text-blue-300
                 border border-blue-500/30 rounded-lg transition-all duration-200"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
      >
        <HelpCircle className="w-4 h-4" />
        <span>Available Variables</span>
      </motion.button>

      {/* Tooltip panel */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />

            {/* Tooltip content */}
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="absolute left-0 mt-2 w-[500px] max-h-[500px] overflow-auto z-50
                       bg-slate-800/95 backdrop-blur-xl rounded-xl 
                       border border-slate-700/50 shadow-2xl shadow-black/50"
            >
              {/* Header */}
              <div className="sticky top-0 bg-slate-800/95 backdrop-blur-xl border-b border-slate-700/50 px-4 py-3 z-10">
                <h3 className="text-sm font-bold text-white">
                  {agentType === 'campaign' ? 'Campaign Variables' : agentType === 'receptionist' ? 'Receptionist Variables' : 'Available Variables'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Click any variable to copy it to your clipboard
                </p>
              </div>

              {/* Variables list */}
              <div className="p-3 space-y-2">
                {agentType === 'all' && campaignVariables.length > 0 && (
                  <div className="mb-4">
                    <h4 className="text-xs font-semibold text-blue-400 mb-2">Campaign Variables (for outbound calls)</h4>
                    {campaignVariables.map((item) => (
                      <VariableItem
                        key={item.variable}
                        {...item}
                        isCopied={copiedVariable === item.variable}
                        onCopy={handleCopyVariable}
                      />
                    ))}
                  </div>
                )}

                {agentType === 'all' && receptionistVariables.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-purple-400 mb-2">Receptionist Variables (for inbound calls)</h4>
                    {receptionistVariables.map((item) => (
                      <VariableItem
                        key={item.variable}
                        {...item}
                        isCopied={copiedVariable === item.variable}
                        onCopy={handleCopyVariable}
                      />
                    ))}
                  </div>
                )}

                {agentType !== 'all' && variables.map((item) => (
                  <VariableItem
                    key={item.variable}
                    {...item}
                    isCopied={copiedVariable === item.variable}
                    onCopy={handleCopyVariable}
                  />
                ))}
              </div>

              {/* Footer note */}
              <div className="sticky bottom-0 bg-gradient-to-t from-slate-800/95 to-transparent 
                           backdrop-blur-xl border-t border-slate-700/50 px-4 py-3">
                <p className="text-xs text-slate-400">
                  💡 <span className="font-medium text-slate-300">Tip:</span> These variables are automatically replaced with actual lead data during calls
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

interface VariableItemProps {
  variable: string;
  description: string;
  example: string;
  isCopied: boolean;
  onCopy: (variable: string) => void;
}

function VariableItem({ variable, description, example, isCopied, onCopy }: VariableItemProps) {
  return (
    <motion.button
      type="button"
      onClick={() => onCopy(variable)}
      className="w-full flex items-start gap-3 p-2.5 rounded-lg
               bg-slate-700/40 hover:bg-slate-700/60 
               border border-slate-600/30 hover:border-slate-500/50
               transition-all duration-200 text-left group"
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
    >
      {/* Variable name */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <code className="text-sm font-mono font-bold text-cyan-300 group-hover:text-cyan-200">
            {variable}
          </code>
          {isCopied && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="flex items-center gap-1 text-xs text-green-400"
            >
              <Check className="w-3 h-3" />
              <span>Copied!</span>
            </motion.div>
          )}
        </div>
        <p className="text-xs text-slate-400 mb-1">{description}</p>
        <p className="text-xs text-slate-500">
          Example: <span className="text-slate-300 font-medium">{example}</span>
        </p>
      </div>

      {/* Copy icon */}
      <div className="flex-shrink-0 mt-1">
        {isCopied ? (
          <Check className="w-4 h-4 text-green-400" />
        ) : (
          <Copy className="w-4 h-4 text-slate-400 group-hover:text-slate-300 transition-colors" />
        )}
      </div>
    </motion.button>
  );
}
