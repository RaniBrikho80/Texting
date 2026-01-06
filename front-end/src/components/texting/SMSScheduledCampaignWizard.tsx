import { useState, useRef, useEffect } from 'react';
import { X, Upload, Calendar, MessageSquare, Sparkles, ChevronRight, ChevronLeft, AlertCircle, CheckCircle, Users, Clock, Send, Loader2, Phone } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import { useNotifications } from '../NotificationSystem';
import { useOrganization } from '../../lib/context';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';

interface VoiceCampaign {
  id: string;
  name: string;
  status: string;
  created_at: string;
  lead_count: number;
}

interface SMSScheduledCampaignWizardProps {
  onClose: () => void;
  onSuccess: () => void;
}

interface ParsedLead {
  phone_number: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  source_lead_id?: string;
  [key: string]: string | undefined;
}

const TIMEZONES = [
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'America/Anchorage', label: 'Alaska Time (AKT)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii Time (HT)' }
];

export function SMSScheduledCampaignWizard({ onClose, onSuccess }: SMSScheduledCampaignWizardProps) {
  const { organization } = useOrganization();
  const { addNotification } = useNotifications();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('');
  const [useAiPersonalization, setUseAiPersonalization] = useState(false);
  const [aiContext, setAiContext] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [timezone, setTimezone] = useState('America/New_York');
  const [sendRatePerMinute, setSendRatePerMinute] = useState(60);

  const [leadFile, setLeadFile] = useState<File | null>(null);
  const [parsedLeads, setParsedLeads] = useState<ParsedLead[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [availableColumns, setAvailableColumns] = useState<string[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [rawData, setRawData] = useState<any[]>([]);

  const [leadSource, setLeadSource] = useState<'file' | 'voice'>('file');
  const [voiceCampaigns, setVoiceCampaigns] = useState<VoiceCampaign[]>([]);
  const [selectedVoiceCampaign, setSelectedVoiceCampaign] = useState<string>('');
  const [loadingVoiceCampaigns, setLoadingVoiceCampaigns] = useState(false);
  const [importingLeads, setImportingLeads] = useState(false);

  useEffect(() => {
    if (leadSource === 'voice' && voiceCampaigns.length === 0) {
      fetchVoiceCampaigns();
    }
  }, [leadSource]);

  const fetchVoiceCampaigns = async () => {
    setLoadingVoiceCampaigns(true);
    try {
      const campaigns = await textingApi.scheduledCampaigns.listVoiceCampaigns();
      setVoiceCampaigns(campaigns);
    } catch (err) {
      console.error('Failed to fetch voice campaigns:', err);
      setParseError('Failed to load voice campaigns');
    } finally {
      setLoadingVoiceCampaigns(false);
    }
  };

  const handleImportFromVoiceCampaign = async (voiceCampaignId: string) => {
    if (!voiceCampaignId) return;
    
    setImportingLeads(true);
    setParseError(null);
    
    try {
      const result = await textingApi.scheduledCampaigns.getVoiceCampaignLeads(voiceCampaignId);
      
      if (result.leads.length === 0) {
        setParseError('No leads found in this voice campaign');
        setImportingLeads(false);
        return;
      }

      const leads: ParsedLead[] = result.leads.map(lead => ({
        phone_number: lead.phone_number,
        first_name: lead.first_name,
        last_name: lead.last_name,
        email: lead.email,
        source_lead_id: lead.source_lead_id
      }));

      setParsedLeads(leads);
      setAvailableColumns([]);
      setColumnMapping({});
      
      addNotification({
        type: 'success',
        title: 'Leads Imported',
        message: `Successfully imported ${leads.length} leads from "${result.campaign.name}"`
      });
    } catch (err) {
      console.error('Failed to import leads:', err);
      setParseError('Failed to import leads from voice campaign');
    } finally {
      setImportingLeads(false);
    }
  };

  const handleLeadSourceChange = (source: 'file' | 'voice') => {
    setLeadSource(source);
    setParsedLeads([]);
    setLeadFile(null);
    setSelectedVoiceCampaign('');
    setParseError(null);
    setAvailableColumns([]);
    setColumnMapping({});
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const supportedExtensions = ['.csv', '.xlsx', '.xls', '.tsv', '.txt'];
    const fileExtension = '.' + file.name.toLowerCase().split('.').pop();
    if (!supportedExtensions.includes(fileExtension)) {
      setParseError('Please upload CSV, Excel (.xlsx, .xls), TSV, or text files only');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setParseError('File size must be less than 10MB');
      return;
    }

    setLeadFile(file);
    setParseError(null);
    setIsParsing(true);

    try {
      const isExcel = fileExtension === '.xlsx' || fileExtension === '.xls';
      
      if (isExcel) {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        if (jsonData.length === 0) {
          setParseError('The Excel file appears to be empty');
          setIsParsing(false);
          return;
        }

        const headers = (jsonData[0] as string[]).map(h => String(h || '').trim());
        const rows = jsonData.slice(1).map((row: any) => {
          const obj: Record<string, any> = {};
          headers.forEach((header, index) => {
            obj[header] = row[index] !== undefined ? String(row[index]) : '';
          });
          return obj;
        }).filter((row: any) => Object.values(row).some(v => v !== ''));

        processData(headers, rows);
      } else {
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            if (results.errors.length > 0 && results.data.length === 0) {
              setParseError(`Parse error: ${results.errors[0].message}`);
              setIsParsing(false);
              return;
            }

            const columns = results.meta.fields || [];
            processData(columns, results.data);
          },
          error: (err) => {
            setParseError(`Failed to parse file: ${err.message}`);
            setIsParsing(false);
          }
        });
      }
    } catch (err) {
      setParseError(`Failed to read file: ${err instanceof Error ? err.message : 'Unknown error'}`);
      setIsParsing(false);
    }
  };

  const processData = (columns: string[], data: any[]) => {
    setAvailableColumns(columns);
    setRawData(data);

    const phoneColumn = columns.find(c => 
      c.toLowerCase().includes('phone') || 
      c.toLowerCase().includes('mobile') ||
      c.toLowerCase().includes('cell')
    );
    const firstNameColumn = columns.find(c => 
      c.toLowerCase().includes('first') || 
      c.toLowerCase() === 'name'
    );
    const lastNameColumn = columns.find(c => 
      c.toLowerCase().includes('last')
    );
    const emailColumn = columns.find(c => 
      c.toLowerCase().includes('email')
    );

    const newMapping = {
      phone_number: phoneColumn || '',
      first_name: firstNameColumn || '',
      last_name: lastNameColumn || '',
      email: emailColumn || ''
    };
    setColumnMapping(newMapping);

    const leads = mapDataToLeads(data, newMapping);
    setParsedLeads(leads);
    setIsParsing(false);

    if (leads.length === 0) {
      setParseError('No valid phone numbers found in the file. Please check your column mapping.');
    }
  };

  const mapDataToLeads = (data: any[], mapping: Record<string, string>): ParsedLead[] => {
    return data.map((row: any) => ({
      phone_number: mapping.phone_number ? formatPhoneNumber(row[mapping.phone_number]) : '',
      first_name: mapping.first_name ? row[mapping.first_name] : undefined,
      last_name: mapping.last_name ? row[mapping.last_name] : undefined,
      email: mapping.email ? row[mapping.email] : undefined,
      ...row
    })).filter((lead: ParsedLead) => lead.phone_number);
  };

  const formatPhoneNumber = (phone: string): string => {
    if (!phone) return '';
    const cleaned = phone.toString().replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `+1${cleaned}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+${cleaned}`;
    } else if (cleaned.length > 10) {
      return `+${cleaned}`;
    }
    return '';
  };

  const handleColumnMappingChange = (field: string, column: string) => {
    const newMapping = { ...columnMapping, [field]: column };
    setColumnMapping(newMapping);
    
    if (rawData.length > 0) {
      const leads = mapDataToLeads(rawData, newMapping);
      setParsedLeads(leads);
      
      if (leads.length === 0 && newMapping.phone_number) {
        setParseError('No valid phone numbers found with this column mapping');
      } else {
        setParseError(null);
      }
    }
  };

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 1:
        return name.trim().length > 0 && messageTemplate.trim().length > 0;
      case 2:
        return parsedLeads.length > 0 && columnMapping.phone_number !== '';
      case 3:
        return true;
      default:
        return true;
    }
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => prev + 1);
      setError(null);
    } else {
      if (currentStep === 1) {
        setError('Please enter a campaign name and message template');
      } else if (currentStep === 2) {
        setError('Please upload a leads file with valid phone numbers');
      }
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => prev - 1);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!organization?.id) {
      setError('No organization selected');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let scheduledStartTime: string | undefined;
      if (scheduledDate && scheduledTime) {
        scheduledStartTime = new Date(`${scheduledDate}T${scheduledTime}`).toISOString();
      }

      await textingApi.scheduledCampaigns.create({
        name,
        description,
        message_template: messageTemplate,
        use_ai_personalization: useAiPersonalization,
        ai_context: useAiPersonalization ? aiContext : undefined,
        scheduled_start_time: scheduledStartTime,
        timezone,
        send_rate_per_minute: sendRatePerMinute,
        leads: parsedLeads.map(lead => ({
          phone_number: lead.phone_number,
          first_name: lead.first_name,
          last_name: lead.last_name,
          email: lead.email
        }))
      });

      addNotification({
        type: 'success',
        title: 'Campaign Created',
        message: `"${name}" has been created with ${parsedLeads.length} leads`,
        duration: 5000
      });

      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create campaign');
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    { number: 1, title: 'Message', icon: MessageSquare },
    { number: 2, title: 'Leads', icon: Users },
    { number: 3, title: 'Schedule', icon: Calendar }
  ];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 rounded-2xl border border-slate-700/50 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-700/50">
          <div>
            <h2 className="text-xl font-bold text-white">Create Scheduled SMS Campaign</h2>
            <p className="text-slate-400 text-sm mt-1">Send bulk SMS messages to your leads</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-4 px-6 py-4 border-b border-slate-700/30">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isActive = currentStep === step.number;
            const isCompleted = currentStep > step.number;
            
            return (
              <div key={step.number} className="flex items-center gap-2">
                <div className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                  isActive 
                    ? 'bg-blue-500/20 text-blue-400' 
                    : isCompleted 
                    ? 'bg-green-500/20 text-green-400'
                    : 'text-slate-500'
                }`}>
                  {isCompleted ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                  <span className="font-medium text-sm">{step.title}</span>
                </div>
                {index < steps.length - 1 && (
                  <ChevronRight className="w-4 h-4 text-slate-600" />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            {currentStep === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., January Promotion"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                             placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of this campaign"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                             placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Message Template *
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    Use variables like {'{first_name}'}, {'{last_name}'} for personalization
                  </p>
                  <textarea
                    value={messageTemplate}
                    onChange={(e) => setMessageTemplate(e.target.value)}
                    placeholder="Hi {first_name}, we have an exciting offer for you..."
                    rows={4}
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                             placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
                  />
                  <p className="text-xs text-slate-500 mt-2">
                    {messageTemplate.length}/1600 characters
                  </p>
                </div>

                <div className="p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
                  <div className="flex items-center gap-3 mb-3">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useAiPersonalization}
                        onChange={(e) => setUseAiPersonalization(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer 
                                    peer-checked:after:translate-x-full peer-checked:after:border-white 
                                    after:content-[''] after:absolute after:top-[2px] after:left-[2px] 
                                    after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all 
                                    peer-checked:bg-blue-600"></div>
                    </label>
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-purple-400" />
                      <span className="text-white font-medium">AI Personalization</span>
                    </div>
                  </div>
                  
                  {useAiPersonalization && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-4"
                    >
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        AI Context (helps AI personalize messages)
                      </label>
                      <textarea
                        value={aiContext}
                        onChange={(e) => setAiContext(e.target.value)}
                        placeholder="Describe your business, the offer, and the tone you want..."
                        rows={3}
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                                 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 resize-none"
                      />
                    </motion.div>
                  )}
                </div>
              </motion.div>
            )}

            {currentStep === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex gap-2 p-1 bg-slate-800/50 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleLeadSourceChange('file')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-colors
                              ${leadSource === 'file' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    <Upload className="w-4 h-4" />
                    Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLeadSourceChange('voice')}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-colors
                              ${leadSource === 'voice' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    <Phone className="w-4 h-4" />
                    Import from Voice Campaign
                  </button>
                </div>

                {leadSource === 'file' ? (
                  <div
                    onClick={() => !isParsing && fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors
                             ${isParsing ? 'border-blue-500/50 cursor-wait' : 'border-slate-700 hover:border-blue-500/50 cursor-pointer'}`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls,.tsv,.txt"
                      onChange={handleFileUpload}
                      className="hidden"
                      disabled={isParsing}
                    />
                    {isParsing ? (
                      <>
                        <Loader2 className="w-12 h-12 text-blue-500 mx-auto mb-4 animate-spin" />
                        <p className="text-white font-medium mb-2">Parsing file...</p>
                        <p className="text-slate-500 text-sm">Processing your leads file</p>
                      </>
                    ) : (
                      <>
                        <Upload className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                        <p className="text-white font-medium mb-2">
                          {leadFile ? leadFile.name : 'Click to upload leads file'}
                        </p>
                        <p className="text-slate-500 text-sm">
                          Supports CSV, Excel (.xlsx, .xls), TSV files. Must include phone numbers.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Select Voice Campaign
                      </label>
                      {loadingVoiceCampaigns ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
                          <span className="ml-2 text-slate-400">Loading campaigns...</span>
                        </div>
                      ) : voiceCampaigns.length === 0 ? (
                        <div className="text-center py-8 text-slate-400">
                          <Phone className="w-12 h-12 mx-auto mb-2 opacity-50" />
                          <p>No voice campaigns found</p>
                          <p className="text-sm">Create a voice campaign first to import leads</p>
                        </div>
                      ) : (
                        <select
                          value={selectedVoiceCampaign}
                          onChange={(e) => {
                            setSelectedVoiceCampaign(e.target.value);
                            if (e.target.value) {
                              handleImportFromVoiceCampaign(e.target.value);
                            }
                          }}
                          className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white"
                          disabled={importingLeads}
                        >
                          <option value="">Select a voice campaign...</option>
                          {voiceCampaigns.map(campaign => (
                            <option key={campaign.id} value={campaign.id}>
                              {campaign.name} ({campaign.lead_count} leads)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    
                    {importingLeads && (
                      <div className="flex items-center justify-center py-4">
                        <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                        <span className="ml-2 text-slate-400">Importing leads...</span>
                      </div>
                    )}
                  </div>
                )}

                {parseError && (
                  <div className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                    <p className="text-red-400 text-sm">{parseError}</p>
                  </div>
                )}

                {leadSource === 'file' && availableColumns.length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-white font-medium">Map Columns</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-slate-400 mb-2">Phone Number *</label>
                        <select
                          value={columnMapping.phone_number}
                          onChange={(e) => handleColumnMappingChange('phone_number', e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white"
                        >
                          <option value="">Select column</option>
                          {availableColumns.map(col => (
                            <option key={col} value={col}>{col}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm text-slate-400 mb-2">First Name</label>
                        <select
                          value={columnMapping.first_name}
                          onChange={(e) => handleColumnMappingChange('first_name', e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white"
                        >
                          <option value="">Select column</option>
                          {availableColumns.map(col => (
                            <option key={col} value={col}>{col}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm text-slate-400 mb-2">Last Name</label>
                        <select
                          value={columnMapping.last_name}
                          onChange={(e) => handleColumnMappingChange('last_name', e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white"
                        >
                          <option value="">Select column</option>
                          {availableColumns.map(col => (
                            <option key={col} value={col}>{col}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm text-slate-400 mb-2">Email</label>
                        <select
                          value={columnMapping.email}
                          onChange={(e) => handleColumnMappingChange('email', e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-lg text-white"
                        >
                          <option value="">Select column</option>
                          {availableColumns.map(col => (
                            <option key={col} value={col}>{col}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {parsedLeads.length > 0 && (
                  <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-5 h-5 text-green-400" />
                      <p className="text-green-400 font-medium">
                        {parsedLeads.length} valid leads ready
                        {leadSource === 'voice' && parsedLeads[0]?.source_lead_id && (
                          <span className="text-green-300 font-normal ml-1">(linked to voice campaign)</span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {parsedLeads.length > 0 && (
                  <div className="bg-slate-800/30 rounded-xl border border-slate-700/30 overflow-hidden">
                    <div className="p-3 border-b border-slate-700/30">
                      <h4 className="text-sm font-medium text-white">Preview (first 5 leads)</h4>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-800/50">
                          <tr>
                            <th className="px-4 py-2 text-left text-slate-400 font-medium">Phone</th>
                            <th className="px-4 py-2 text-left text-slate-400 font-medium">First Name</th>
                            <th className="px-4 py-2 text-left text-slate-400 font-medium">Last Name</th>
                            <th className="px-4 py-2 text-left text-slate-400 font-medium">Email</th>
                          </tr>
                        </thead>
                        <tbody>
                          {parsedLeads.slice(0, 5).map((lead, i) => (
                            <tr key={i} className="border-t border-slate-700/30">
                              <td className="px-4 py-2 text-white font-mono text-xs">{lead.phone_number}</td>
                              <td className="px-4 py-2 text-slate-300">{lead.first_name || '-'}</td>
                              <td className="px-4 py-2 text-slate-300">{lead.last_name || '-'}</td>
                              <td className="px-4 py-2 text-slate-300">{lead.email || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {currentStep === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                  <p className="text-blue-400 text-sm">
                    Leave the date and time empty to create the campaign as a draft that you can start manually later.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      <Calendar className="w-4 h-4 inline mr-2" />
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                               focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      <Clock className="w-4 h-4 inline mr-2" />
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                               focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white
                             focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  >
                    {TIMEZONES.map(tz => (
                      <option key={tz.value} value={tz.value}>{tz.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Send Rate (messages per minute)
                  </label>
                  <div className="flex items-center gap-4">
                    <input
                      type="range"
                      min="1"
                      max="120"
                      value={sendRatePerMinute}
                      onChange={(e) => setSendRatePerMinute(parseInt(e.target.value))}
                      className="flex-1"
                    />
                    <span className="text-white font-medium w-16 text-center">{sendRatePerMinute}/min</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    Estimated completion: ~{Math.ceil(parsedLeads.length / sendRatePerMinute)} minutes for {parsedLeads.length} leads
                  </p>
                </div>

                <div className="p-4 bg-slate-800/30 rounded-xl border border-slate-700/30">
                  <h4 className="text-white font-medium mb-3">Campaign Summary</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-slate-400">Campaign Name</p>
                      <p className="text-white">{name}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Total Leads</p>
                      <p className="text-white">{parsedLeads.length}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">AI Personalization</p>
                      <p className="text-white">{useAiPersonalization ? 'Enabled' : 'Disabled'}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Scheduled</p>
                      <p className="text-white">
                        {scheduledDate && scheduledTime 
                          ? `${scheduledDate} at ${scheduledTime}` 
                          : 'Manual start (draft)'}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <div className="mt-4 flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-6 border-t border-slate-700/50">
          <button
            onClick={currentStep === 1 ? onClose : handleBack}
            className="flex items-center gap-2 px-4 py-2.5 text-slate-400 hover:text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            {currentStep === 1 ? 'Cancel' : 'Back'}
          </button>

          {currentStep < 3 ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleNext}
              disabled={!validateStep(currentStep)}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 
                       text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleSubmit}
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 
                       text-white rounded-xl font-medium disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Create Campaign
                </>
              )}
            </motion.button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
