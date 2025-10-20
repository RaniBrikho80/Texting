import { motion } from 'framer-motion';
import { TrendingUp, Info } from 'lucide-react';

interface KpiSelectorProps {
  value: string;
  onChange: (kpiType: string) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

const KPI_OPTIONS = [
  {
    value: 'transfers_completed',
    label: 'Transfers Completed',
    icon: '📞',
    borderClasses: 'border-blue-500 bg-blue-50',
    hoverClasses: 'hover:border-gray-300 hover:shadow-sm',
    iconBgClasses: 'bg-blue-100',
    titleClasses: 'text-blue-900',
    checkmarkClasses: 'bg-blue-500',
    description: 'Success = Agent successfully transferred call to sales/support team',
    example: 'Best for: Mortgage companies, insurance agencies, legal firms'
  },
  {
    value: 'interest_expressed',
    label: 'Interest Expressed',
    icon: '⭐',
    borderClasses: 'border-purple-500 bg-purple-50',
    hoverClasses: 'hover:border-gray-300 hover:shadow-sm',
    iconBgClasses: 'bg-purple-100',
    titleClasses: 'text-purple-900',
    checkmarkClasses: 'bg-purple-500',
    description: 'Success = Customer showed interest in product/service during call',
    example: 'Best for: Dispensaries, retail stores, service providers'
  },
  {
    value: 'appointments_set',
    label: 'Appointments Set',
    icon: '📅',
    borderClasses: 'border-green-500 bg-green-50',
    hoverClasses: 'hover:border-gray-300 hover:shadow-sm',
    iconBgClasses: 'bg-green-100',
    titleClasses: 'text-green-900',
    checkmarkClasses: 'bg-green-500',
    description: 'Success = Successfully scheduled an appointment with customer',
    example: 'Best for: Healthcare, consultations, professional services'
  },
  {
    value: 'information_captured',
    label: 'Information Captured',
    icon: '📋',
    borderClasses: 'border-orange-500 bg-orange-50',
    hoverClasses: 'hover:border-gray-300 hover:shadow-sm',
    iconBgClasses: 'bg-orange-100',
    titleClasses: 'text-orange-900',
    checkmarkClasses: 'bg-orange-500',
    description: 'Success = Collected required customer information (contact, preferences)',
    example: 'Best for: Lead generation, surveys, data collection campaigns'
  },
  {
    value: 'positive_sentiment',
    label: 'Positive Sentiment',
    icon: '💚',
    borderClasses: 'border-emerald-500 bg-emerald-50',
    hoverClasses: 'hover:border-gray-300 hover:shadow-sm',
    iconBgClasses: 'bg-emerald-100',
    titleClasses: 'text-emerald-900',
    checkmarkClasses: 'bg-emerald-500',
    description: 'Success = Call ended with positive customer sentiment (AI analyzed)',
    example: 'Best for: Customer service, support, relationship building'
  }
];

export function KpiSelector({ value, onChange, label, description, disabled = false }: KpiSelectorProps) {
  return (
    <div className="space-y-4">
      {/* Header */}
      {label && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            <h3 className="text-lg font-semibold text-gray-900">{label}</h3>
          </div>
          {description && (
            <p className="text-sm text-gray-600 leading-relaxed">{description}</p>
          )}
        </div>
      )}

      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex gap-3">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-blue-900 font-medium mb-1">How Success Metrics Work</p>
            <p className="text-sm text-blue-700 leading-relaxed">
              Success rate is calculated as: <span className="font-mono bg-blue-100 px-1.5 py-0.5 rounded">(KPI Achieved / Connected Calls) × 100</span>
              <br />
              Only calls where a human answered are counted. Voicemails and no-answers are excluded.
            </p>
          </div>
        </div>
      </div>

      {/* KPI Options Grid */}
      <div className="space-y-3">
        {KPI_OPTIONS.map((option) => (
          <motion.button
            key={option.value}
            onClick={() => !disabled && onChange(option.value)}
            disabled={disabled}
            whileHover={!disabled ? { scale: 1.02 } : {}}
            whileTap={!disabled ? { scale: 0.98 } : {}}
            className={`w-full text-left p-4 rounded-xl border-2 transition-all ${
              value === option.value
                ? `${option.borderClasses} shadow-md`
                : `border-gray-200 bg-white ${option.hoverClasses}`
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <div className="flex items-start gap-3">
              {/* Icon */}
              <div
                className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl flex-shrink-0 ${
                  value === option.value
                    ? option.iconBgClasses
                    : 'bg-gray-100'
                }`}
              >
                {option.icon}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <h4
                    className={`font-semibold ${
                      value === option.value
                        ? option.titleClasses
                        : 'text-gray-900'
                    }`}
                  >
                    {option.label}
                  </h4>
                  {value === option.value && (
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${option.checkmarkClasses}`}>
                      <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}
                </div>
                <p className="text-sm text-gray-600 mb-2">
                  {option.description}
                </p>
                <p className="text-xs text-gray-500 italic">
                  {option.example}
                </p>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      {/* Selected Summary */}
      {value && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4"
        >
          <div className="flex items-center gap-2 text-green-800">
            <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm font-medium">
              Selected: {KPI_OPTIONS.find(o => o.value === value)?.label}
            </p>
          </div>
        </motion.div>
      )}
    </div>
  );
}
