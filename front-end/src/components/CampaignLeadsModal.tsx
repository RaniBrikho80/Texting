import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { FixedSizeList as List } from 'react-window';
import { 
  Search, 
  RefreshCw, 
  X, 
  Trash2, 
  Upload, 
  Users, 
  Phone, 
  Calendar,
  Save,
  Edit3,
  ChevronDown,
  Mail
} from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useDebouncedCallback } from '../hooks/useDebounce';
import Papa from 'papaparse';

interface Lead {
  id: string;
  name: string;
  phone: string;
  email?: string;
  status: 'pending' | 'completed' | 'failed' | 'removed';
  attempts: number;
  lastAttempt?: string;
  notes?: string;
}

interface ParsedLead {
  name: string;
  phone: string;
  email?: string;
}
interface CampaignLeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: {
    id: string;
    name: string;
    status: string;
  } | null;
  onSuccess: () => void;
}

const statusOptions = [
  { value: 'all', label: 'All Status' },
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'removed', label: 'Removed' }
];

const getStatusColor = (status: string) => {
  switch (status) {
    case 'pending': return 'bg-blue-100 text-blue-800';
    case 'completed': return 'bg-green-100 text-green-800';
    case 'failed': return 'bg-red-100 text-red-800';
    case 'removed': return 'bg-gray-100 text-gray-800';
    default: return 'bg-gray-100 text-gray-800';
  }
};

const LeadRow = React.memo(({ index, style, data }: any) => {
  const { leads, onLeadClick, onRemoveLead } = data;
  const lead = leads[index];
  const [showConfirm, setShowConfirm] = useState(false);

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (showConfirm) {
      onRemoveLead(lead.id);
      setShowConfirm(false);
    } else {
      setShowConfirm(true);
    }
  };

  return (
    <div style={style} className="px-6">
      <motion.div
        className="flex items-center py-4 border-b border-slate-700/30 hover:bg-slate-700/30 
                 transition-all duration-200 cursor-pointer rounded-lg mx-2"
        onClick={() => onLeadClick(lead)}
        whileHover={{ scale: 1.005 }}
        transition={{ duration: 0.12 }}
      >
        <div className="flex-1 min-w-0 grid grid-cols-7 gap-4 items-center">
          <div className="font-medium text-white truncate">
            {lead.name || 'Unknown Lead'}
          </div>
          <div className="text-slate-300 font-mono text-sm bg-slate-700/50 px-3 py-1 rounded-lg border border-slate-600/50">
            {lead.phone}
          </div>
          <div className="text-slate-300 text-sm truncate">
            {lead.email || 'N/A'}
          </div>
          <div>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(lead.status)}`}>
              {lead.status.charAt(0).toUpperCase() + lead.status.slice(1)}
            </span>
          </div>
          <div className="text-slate-300 text-sm text-center font-medium">
            {lead.attempts}
          </div>
          <div className="text-slate-300 text-sm">
            {lead.lastAttempt || 'Never'}
          </div>
          <div className="flex justify-end">
            <div className="relative">
              <button
                onClick={handleRemove}
                className={`p-2 rounded-lg transition-all duration-200 ${
                  showConfirm 
                    ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-400/50' 
                    : 'text-slate-400 hover:text-red-400 hover:bg-red-500/20'
                }`}
                aria-label={showConfirm ? 'Confirm removal' : 'Remove lead'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {showConfirm && (
                <div className="absolute right-0 top-full mt-2 bg-slate-800/90 backdrop-blur-xl border border-slate-700/50 
                             rounded-lg shadow-2xl p-3 z-10">
                  <p className="text-xs text-slate-300 whitespace-nowrap font-medium">Click again to confirm</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
});

const LeadDetailsDrawer = ({ lead, isOpen, onClose, onUpdateNotes }: {
  lead: Lead | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateNotes: (notes: string) => void;
}) => {
  const [notes, setNotes] = useState(lead?.notes || '');
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    setNotes(lead?.notes || '');
  }, [lead]);

  const handleSaveNotes = () => {
    onUpdateNotes(notes);
    setIsEditing(false);
  };

  if (!lead) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-96 bg-white shadow-2xl z-50 overflow-y-auto"
            className="fixed right-0 top-0 h-full w-96 bg-slate-800 shadow-2xl z-50 overflow-y-auto border-l border-slate-700/50"
          >
            <div className="p-6 border-b border-slate-700/50">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Lead Details</h2>
                <button
                  onClick={onClose}
                  className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50 transition-all duration-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex items-center space-x-3">
                  <Users className="w-5 h-5 text-slate-400" />
                  <div>
                    <p className="text-sm text-slate-400">Name</p>
                    <p className="font-medium text-white">{lead.name || 'Unknown Lead'}</p>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <Phone className="w-5 h-5 text-slate-400" />
                  <div>
                    <p className="text-sm text-slate-400">Phone</p>
                    <p className="font-medium text-white font-mono">{lead.phone}</p>
                  </div>
                </div>

                {lead.email && (
                  <div className="flex items-center space-x-3">
                    <Mail className="w-5 h-5 text-slate-400" />
                    <div>
                      <p className="text-sm text-slate-400">Email</p>
                      <p className="font-medium text-white">{lead.email}</p>
                    </div>
                  </div>
                )}

                <div className="flex items-center space-x-3">
                  <Calendar className="w-5 h-5 text-slate-400" />
                  <div>
                    <p className="text-sm text-slate-400">Last Attempt</p>
                    <p className="font-medium text-white">{lead.lastAttempt || 'Never'}</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-700/50 pt-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium text-white">Internal Notes</h3>
                  {!isEditing && (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700/50 transition-all duration-200"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                
                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full p-4 bg-slate-700/50 border border-slate-600/50 rounded-xl resize-none 
                               focus:border-purple-400 focus:outline-none text-white placeholder-slate-400
                               transition-all duration-300"
                      rows={4}
                      placeholder="Add notes about this lead..."
                    />
                    <div className="flex justify-end space-x-2">
                      <button
                        onClick={() => {
                          setNotes(lead.notes || '');
                          setIsEditing(false);
                        }}
                        className="px-4 py-2 text-sm text-slate-400 hover:text-white 
                                 hover:bg-slate-700/50 rounded-lg transition-all duration-200"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSaveNotes}
                        className="flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                                 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 text-sm font-medium
                                 transition-all duration-200 shadow-lg hover:shadow-xl"
                      >
                        <Save className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-700/50 rounded-xl border border-slate-600/50">
                    <p className="text-sm text-slate-300">
                      {notes || 'No notes added yet.'}
                    </p>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-700/50 pt-6">
                <h3 className="text-sm font-medium text-white mb-4">Interaction Timeline</h3>
                <div className="space-y-3">
                  <div className="flex items-start space-x-3">
                    <div className="w-3 h-3 bg-blue-400 rounded-full mt-1 shadow-lg"></div>
                    <div>
                      <p className="text-sm text-white font-medium">Lead added to campaign</p>
                      <p className="text-xs text-slate-400">2 hours ago</p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <div className="w-3 h-3 bg-amber-400 rounded-full mt-1 shadow-lg"></div>
                    <div>
                      <p className="text-sm text-white font-medium">First call attempt</p>
                      <p className="text-xs text-slate-400">1 hour ago</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default function CampaignLeadsModal({
  isOpen,
  onClose,
  campaign,
  onSuccess
}: CampaignLeadsModalProps) {
  const { organization } = useOrganization();
  const [leadsState, setLeadsState] = useState<Lead[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [listHeight, setListHeight] = useState(0);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<ParsedLead[] | null>(null);

  // File upload functionality
  const validatePhoneNumber = (phone: string): boolean => {
    if (!phone) return false;
    const cleaned = phone.toString().replace(/\D/g, '');
    return cleaned.length === 10 || (cleaned.length === 11 && cleaned.startsWith('1'));
  };

  const formatPhoneNumber = (phone: string): string => {
    const cleaned = phone.replace(/\D/g, '');
    let finalPhone = cleaned;
    
    // Remove leading 1 if present and we have 11 digits
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      finalPhone = cleaned.substring(1);
    }
    
    // Format as (XXX) XXX-XXXX
    if (finalPhone.length === 10) {
      return `(${finalPhone.slice(0, 3)}) ${finalPhone.slice(3, 6)}-${finalPhone.slice(6)}`;
    }
    
    return phone;
  };

  const parseCSVRow = (row: any): ParsedLead | null => {
    // Get phone number from various possible column names
    const phone = row['phone'] || row['Phone'] || row['phone_number'] || row['Phone Number'] || 
                  row['PhoneNumber'] || row['CellPhone'] || row['cellphone'] || row['cell_phone'];
    const phoneStr = phone?.toString().trim();
    
    if (!phoneStr || !validatePhoneNumber(phoneStr)) {
      return null;
    }

    // Get name from various possible column names
    const name = row['name'] || row['Name'] || row['full_name'] || row['Full Name'] || 
                 row['FullName'] || row['first_name'] || row['First Name'] || 'Unknown Lead';
    
    // Get email
    const email = row['email'] || row['Email'] || row['email_address'] || row['Email Address'];

    return {
      name: name.toString().trim() || 'Unknown Lead',
      phone: formatPhoneNumber(phoneStr),
      email: email ? email.toString().trim() : undefined
    };
  };

  const processFile = (file: File) => {
    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      setUploadError('File size exceeds 10MB limit');
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsedLeads: ParsedLead[] = [];
        let validCount = 0;
        let invalidCount = 0;

        results.data.forEach((row: any) => {
          const lead = parseCSVRow(row);
          if (lead) {
            parsedLeads.push(lead);
            validCount++;
          } else {
            invalidCount++;
          }
        });

        if (parsedLeads.length === 0) {
          setUploadError('No valid leads found in CSV. Please check the format and required columns.');
          setIsUploading(false);
          return;
        }

        if (parsedLeads.length > 100000) {
          setUploadError('Maximum 100,000 leads per campaign exceeded');
          setIsUploading(false);
          return;
        }

        setPreviewData(parsedLeads);
        setIsUploading(false);
        
        if (invalidCount > 0) {
          setUploadError(`${invalidCount} rows were skipped due to invalid data. ${validCount} valid leads ready for upload.`);
        }
      },
      error: (error) => {
        setUploadError('Failed to parse CSV file: ' + error.message);
        setIsUploading(false);
      }
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    // Reset the input value so the same file can be selected again
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'text/csv') {
      processFile(file);
    } else {
      setUploadError('Please upload a valid CSV file');
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const uploadLeads = async () => {
    if (!previewData?.length || !campaign?.id || !organization?.id) return;

    try {
      setIsUploading(true);
      setUploadError(null);

      const token = localStorage.getItem('jwt_token');
      
      // Convert leads to the required format
      const formattedLeads = previewData.map(lead => {
        return [
          lead.name || 'Unknown',
          lead.phone.replace(/\D/g, ''), // Remove formatting for API
          'NO_CREDIT',
          lead.email || 'NO_EMAIL',
          'NO_ADDRESS',
          'NO_INCOME'
        ].join(':');
      });

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/leads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          leads: formattedLeads
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to upload leads');
      }

      const data = await response.json();
      
      if (data.success) {
        // Success - refresh the leads and close preview
        setPreviewData(null);
        await fetchLeads();
        if (onSuccess) onSuccess();
      } else {
        throw new Error(data.error || 'Upload failed');
      }
    } catch (error) {
      console.error('Error uploading leads:', error);
      setUploadError(error instanceof Error ? error.message : 'Failed to upload leads');
    } finally {
      setIsUploading(false);
    }
  };

  // Calculate list height dynamically
  useEffect(() => {
    const calculateHeight = () => {
      if (listContainerRef.current) {
        const containerHeight = listContainerRef.current.clientHeight;
        setListHeight(containerHeight);
      }
    };

    // Calculate initial height
    calculateHeight();

    // Recalculate on window resize
    window.addEventListener('resize', calculateHeight);
    
    return () => {
      window.removeEventListener('resize', calculateHeight);
    };
  }, [isOpen]);

  // Fetch leads when modal opens or campaign changes
  useEffect(() => {
    console.log('[CampaignLeadsModal] useEffect triggered:', { isOpen, campaignId: campaign?.id, orgId: organization?.id });
    
    if (!isOpen || !campaign?.id || !organization?.id) {
      console.log('[CampaignLeadsModal] Skipping fetch - conditions not met');
      return;
    }
    
    const fetchLeads = async () => {
      console.log('[CampaignLeadsModal] Starting fetch for campaign:', campaign.id);
      setIsLoading(true);
      try {
        const token = localStorage.getItem('jwt_token');
        if (!token) {
          throw new Error('No authentication token found');
        }

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/leads`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Accept': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch leads');
        }

        const data = await response.json();
        console.log('[CampaignLeadsModal] API response:', data);
        const leads = data.leads || [];
        console.log('[CampaignLeadsModal] Leads array length:', leads.length);
        
        // Transform the leads data to match our interface
        const transformedLeads: Lead[] = leads.map((lead: any) => ({
          id: lead.id,
          name: lead.full_name || 'Unknown Lead',
          phone: lead.phone_number || '',
          email: lead.email_address,
          status: lead.status || 'pending',
          attempts: lead.campaign_attempts || 0,
          lastAttempt: lead.last_attempt ? new Date(lead.last_attempt).toLocaleDateString() : undefined,
          notes: lead.notes || ''
        }));

        console.log('[CampaignLeadsModal] Setting transformed leads:', transformedLeads.length, 'leads');
        setLeadsState(transformedLeads);
      } catch (error) {
        console.error('[CampaignLeadsModal] Error fetching leads:', error);
        // Use mock data as fallback
        const mockLeads: Lead[] = [
          {
            id: '1',
            name: 'John Doe',
            phone: '(555) 123-4567',
            email: 'john@example.com',
            status: 'pending',
            attempts: 0,
            lastAttempt: undefined,
            notes: ''
          },
          {
            id: '2',
            name: 'Jane Smith',
            phone: '(555) 987-6543',
            email: 'jane@example.com',
            status: 'completed',
            attempts: 2,
            lastAttempt: '2 hours ago',
            notes: 'Interested in our services'
          }
        ];
        console.log('[CampaignLeadsModal] Using mock data fallback');
        setLeadsState(mockLeads);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLeads();
  }, [isOpen, campaign?.id, organization?.id]);

  const debouncedSearch = useDebouncedCallback((value: string) => {
    setSearchTerm(value);
  }, 300);

  const filteredLeads = useMemo(() => {
    return leadsState.filter(lead => {
      const matchesSearch = !searchTerm || 
        lead.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        lead.phone.includes(searchTerm) ||
        lead.email?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
      
      return matchesSearch && matchesStatus;
    });
  }, [leadsState, searchTerm, statusFilter]);

  const handleRefresh = useCallback(async () => {
    if (!campaign?.id || !organization?.id) return;
    
    setIsRefreshing(true);
    
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) throw new Error('No authentication token found');

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}/leads`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) throw new Error('Failed to fetch leads');

      const data = await response.json();
      const leads = data.leads || [];
      
      const transformedLeads: Lead[] = leads.map((lead: any) => ({
        id: lead.id,
        name: lead.full_name || 'Unknown Lead',
        phone: lead.phone_number || '',
        email: lead.email_address,
        status: lead.status || 'pending',
        attempts: lead.campaign_attempts || 0,
        lastAttempt: lead.last_attempt ? new Date(lead.last_attempt).toLocaleDateString() : undefined,
        notes: lead.notes || ''
      }));

      setLeadsState(transformedLeads);
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('Error refreshing leads:', error);
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  }, [campaign?.id, organization?.id, onSuccess]);

  const handleLeadClick = useCallback((lead: Lead) => {
    setSelectedLead(lead);
    setIsDetailsOpen(true);
  }, []);

  const handleUpdateNotes = useCallback(async (notes: string) => {
    if (selectedLead) {
      try {
        const token = localStorage.getItem('jwt_token');
        if (!token) {
          throw new Error('No authentication token found');
        }

        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/leads/${selectedLead.id}/notes`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || '',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ notes })
        });

        if (response.ok) {
          setSelectedLead({ ...selectedLead, notes });
          // Update the lead in the local state
          setLeadsState(prevLeads => 
            prevLeads.map(lead => 
              lead.id === selectedLead.id ? { ...lead, notes } : lead
            )
          );
        }
      } catch (error) {
        console.error('Error updating notes:', error);
        // Still update local state for better UX
        setSelectedLead({ ...selectedLead, notes });
        setLeadsState(prevLeads => 
          prevLeads.map(lead => 
            lead.id === selectedLead.id ? { ...lead, notes } : lead
          )
        );
      }
    }
  }, [selectedLead, organization?.id]);

  const handleRemoveLeadLocal = useCallback(async (leadId: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign?.id}/leads/${leadId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (response.ok) {
        // Remove from local state
        setLeadsState(prevLeads => prevLeads.filter(lead => lead.id !== leadId));
        if (onSuccess) {
          onSuccess();
        }
      }
    } catch (error) {
      console.error('Error removing lead:', error);
      // Still remove from local state for better UX
      setLeadsState(prevLeads => prevLeads.filter(lead => lead.id !== leadId));
    }
  }, [campaign?.id, organization?.id, onSuccess]);

  const selectedStatusOption = statusOptions.find(option => option.value === statusFilter);

  // Animation variants
  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.3, ease: "easeOut" }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const modalVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.95,
      y: 40
    },
    visible: { 
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 40,
      transition: { duration: 0.25, ease: "easeIn" }
    }
  };

  const headerVariants = {
    hidden: { opacity: 0, y: -20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const contentVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const toolbarVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { 
      opacity: 1, 
      x: 0,
      transition: { duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
    <>
      {/* Hidden File Input - Always available */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFileSelect}
      />
        
        <motion.div
          variants={overlayVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 bg-black/70 backdrop-blur-sm pointer-events-auto z-[100] lg:ml-80"
          onClick={onClose}
        />
        
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed left-4 right-4 top-8 bottom-8 bg-slate-900 rounded-2xl border border-slate-700 z-[110] overflow-hidden flex flex-col pointer-events-auto lg:ml-80"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <motion.div 
            variants={headerVariants}
            className="flex items-center justify-between p-8 border-b border-slate-700/50 
                     bg-gradient-to-r from-slate-800/80 via-purple-900/20 to-slate-800/80 backdrop-blur-xl"
          >
            <div className="flex items-center space-x-6">
              <motion.div 
                className="w-16 h-16 bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl flex items-center justify-center
                         shadow-[0_12px_32px_rgba(147,51,234,0.3)]"
                whileHover={{ scale: 1.05, rotate: 5 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <Users className="w-8 h-8 text-white" />
              </motion.div>
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">
                  Lead Management
                </h1>
                <div className="flex items-center gap-4">
                  <p className="text-lg text-slate-300 font-medium">
                    {campaign?.name}
                  </p>
                  <div className="w-1 h-1 bg-slate-500 rounded-full"></div>
                  <p className="text-sm text-slate-400">
                    {leadsState.length} total leads
                  </p>
                </div>
              </div>
            </div>
            <motion.button
              onClick={onClose}
              className="p-3 text-slate-400 hover:text-white rounded-xl hover:bg-slate-700/50 
                       transition-all duration-200"
              whileHover={{ scale: 1.05, rotate: 90 }}
              whileTap={{ scale: 0.95 }}
            >
              <X className="w-7 h-7" />
            </motion.button>
          </motion.div>

      {/* Content */}
          <motion.div 
            variants={contentVariants}
            className="flex-1 overflow-hidden"
          >
        {isLoading ? (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="h-full flex items-center justify-center"
            >
            <div className="text-center">
                <motion.div 
                  className="w-20 h-20 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                           rounded-3xl flex items-center justify-center mx-auto mb-6
                           shadow-[0_12px_32px_rgba(147,51,234,0.25)]"
                  animate={{
                    scale: [1, 1.05, 1],
                    rotate: [0, 5, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <div className="w-10 h-10 border-4 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
                </motion.div>
                <h3 className="text-2xl font-bold text-white mb-2">Loading Leads</h3>
              <p className="text-slate-400 font-medium">Loading leads...</p>
            </div>
            </motion.div>
        ) : leadsState.length === 0 ? (
          // Upload section when no leads exist
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="h-full flex items-center justify-center p-8"
            >
            <div className="max-w-lg w-full text-center">
                <motion.div 
                  className="w-24 h-24 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                           rounded-3xl flex items-center justify-center mx-auto mb-8
                           shadow-[0_12px_32px_rgba(147,51,234,0.25)]
                           hover:shadow-[0_16px_40px_rgba(147,51,234,0.35)]
                         transition-all duration-300"
                  whileHover={{ scale: 1.1, rotate: 5 }}
                  animate={{
                    y: [0, -5, 0],
                    rotate: [0, 2, -2, 0]
                  }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <Upload className="w-12 h-12 text-purple-400" />
                </motion.div>
                <motion.h2 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="text-4xl font-bold text-white mb-4"
                >
                  Upload Lead List
                </motion.h2>
                <motion.p 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3, duration: 0.5 }}
                  className="text-slate-300 mb-8 text-xl leading-relaxed"
                >
                Get started by uploading your first batch of leads to this campaign.
                </motion.p>
              
              {campaign?.status === 'active' ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
                    className="bg-amber-500/20 border border-amber-400/50 rounded-2xl p-6 backdrop-blur-sm"
                  >
                    <p className="text-amber-300 font-bold text-lg">Upload Disabled</p>
                    <p className="text-amber-200 text-sm mt-2">
                    Cannot upload leads while campaign is active.
                  </p>
                  </motion.div>
              ) : (
                <div>
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4, duration: 0.5 }}
                    className="border-2 border-dashed border-slate-600/50 rounded-2xl p-12 
                             hover:border-purple-400/80 hover:bg-purple-500/10 transition-all duration-300 
                             cursor-pointer backdrop-blur-sm bg-slate-800/30"
                    onClick={() => fileInputRef.current?.click()}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    whileHover={{ scale: 1.02, y: -5 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <div className="text-center">
                      <motion.div
                        animate={{
                          y: [0, -10, 0],
                          scale: [1, 1.1, 1]
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut"
                        }}
                      >
                        <Upload className="w-20 h-20 text-purple-400 mx-auto mb-6" />
                      </motion.div>
                      <h3 className="text-2xl font-bold text-white mb-4">Upload Lead List</h3>
                      <p className="text-slate-300 mb-4 text-lg">
                        Drag and drop your CSV file here, or click to select
                      </p>
                      <p className="text-sm text-slate-400">
                        File must be a CSV containing "Full Name" and "Phone Number" columns
                      </p>
                    </div>
                  </motion.div>
                  </div>
              )}
              
              {/* Preview Section */}
              {previewData && (
                  <motion.div 
                    initial={{ opacity: 0, y: 30, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.2, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="mt-8 space-y-6"
                  >
                    <div className="flex items-center justify-between">
                    <h4 className="text-lg font-bold text-white">
                      Preview ({previewData.length} leads)
                    </h4>
                      <motion.button
                      onClick={uploadLeads}
                      disabled={isUploading}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 
                               text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                               transition-all duration-200 disabled:opacity-50 shadow-lg hover:shadow-xl
                               transform hover:-translate-y-0.5 font-semibold"
                    >
                      {isUploading ? 'Uploading...' : 'Confirm Upload'}
                      </motion.button>
                  </div>
                  
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3, duration: 0.4 }}
                      className="border border-slate-600/50 rounded-xl overflow-hidden bg-slate-800/50 backdrop-blur-sm
                               shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                    >
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-slate-700/50 border-b border-slate-600/50">
                            <th className="px-6 py-4 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">Name</th>
                            <th className="px-6 py-4 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">Phone</th>
                            <th className="px-6 py-4 text-left text-sm font-bold text-slate-300 uppercase tracking-wider">Email</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-600/30">
                          {previewData.slice(0, 5).map((lead, index) => (
                            <tr key={index} className="hover:bg-slate-700/30 transition-all duration-200">
                              <td className="px-6 py-4 text-sm font-medium text-white">{lead.name}</td>
                              <td className="px-6 py-4 text-sm font-mono text-slate-300">{lead.phone}</td>
                              <td className="px-6 py-4 text-sm text-slate-300">{lead.email || 'N/A'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {previewData.length > 5 && (
                      <div className="px-6 py-4 bg-slate-700/50 text-sm text-slate-400 border-t border-slate-600/50">
                        Showing 5 of {previewData.length} leads
                      </div>
                    )}
                  </motion.div>
                  </motion.div>
              )}
              
              {/* Upload Error */}
              {uploadError && (
                  <motion.div 
                    initial={{ opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 20 }}
                    className="mt-6 p-4 bg-red-500/20 border border-red-400/50 text-red-300 rounded-xl backdrop-blur-sm
                             shadow-[0_8px_24px_rgba(239,68,68,0.2)]"
                  >
                  <p className="text-sm font-medium">{uploadError}</p>
                  <button 
                    onClick={() => setUploadError(null)} 
                    className="ml-2 text-red-200 hover:text-white p-1 rounded hover:bg-red-500/30 transition-colors"
                  >×</button>
                  </motion.div>
              )}
            </div>
            </motion.div>
        ) : (
          // Lead management interface
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="h-full flex flex-col"
            >
            {/* Toolbar */}
              <motion.div 
                variants={toolbarVariants}
                className="bg-slate-800/50 backdrop-blur-xl border-b border-slate-700/50 p-6"
              >
                <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                      <motion.input
                      type="text"
                      placeholder="Search leads by name, phone, or email..."
                        whileFocus={{ scale: 1.02 }}
                      className="w-full pl-12 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl 
                               text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                                 transition-all duration-300 shadow-sm hover:bg-slate-700/70 
                                 focus:shadow-[0_0_20px_rgba(147,51,234,0.3)]"
                      onChange={(e) => debouncedSearch(e.target.value)}
                    />
                  </div>
                  
                  <div className="relative">
                      <motion.button
                      onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                      className="flex items-center space-x-2 px-4 py-3 bg-slate-700/50 border border-slate-600/50 
                                 rounded-xl hover:bg-slate-700/70 text-white transition-all duration-300 shadow-sm
                                 hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)]"
                    >
                      <span className="text-sm font-medium">{selectedStatusOption?.label}</span>
                        <motion.div
                          animate={{ rotate: showStatusDropdown ? 180 : 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        </motion.div>
                      </motion.button>
                    
                      <AnimatePresence>
                        {showStatusDropdown && (
                          <motion.div
                            initial={{ opacity: 0, y: -10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -10, scale: 0.95 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute top-full left-0 mt-2 w-full bg-slate-800/95 backdrop-blur-xl 
                                     border border-slate-700/50 rounded-xl shadow-2xl z-10 overflow-hidden"
                          >
                        {statusOptions.map((option) => (
                            <motion.button
                            key={option.value}
                            onClick={() => {
                              setStatusFilter(option.value);
                              setShowStatusDropdown(false);
                            }}
                              whileHover={{ backgroundColor: 'rgba(71, 85, 105, 0.5)' }}
                            className="w-full text-left px-4 py-3 text-sm text-white hover:bg-slate-700/50 
                                     transition-colors duration-200 font-medium"
                          >
                            {option.label}
                            </motion.button>
                        ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                  </div>
                </div>
                
                  <motion.button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                    whileHover={{ scale: 1.02, rotate: isRefreshing ? 0 : 180 }}
                    whileTap={{ scale: 0.98 }}
                  className="flex items-center space-x-2 px-6 py-3 bg-slate-700/50 border border-slate-600/50 
                           rounded-xl hover:bg-slate-700/70 disabled:opacity-50 text-white transition-all duration-300
                             shadow-sm hover:shadow-md hover:shadow-purple-500/20"
                >
                  <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span className="text-sm font-medium">Refresh</span>
                  </motion.button>
              </div>
              </motion.div>

            {/* Table Header */}
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.4 }}
                className="bg-slate-800/50 border-b border-slate-700/50 px-8 py-4"
              >
              <div className="grid grid-cols-7 gap-4 text-sm font-bold text-slate-300 uppercase tracking-wider">
                <div>Name</div>
                <div>Phone</div>
                <div>Email</div>
                <div>Status</div>
                <div className="text-center">Attempts</div>
                <div>Last Attempt</div>
                <div className="text-right">Actions</div>
              </div>
              </motion.div>

            {/* Lead List */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.4 }}
                className="flex-1" 
                ref={listContainerRef}
              >
              {filteredLeads.length === 0 ? (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.4, duration: 0.5 }}
                    className="h-full flex items-center justify-center"
                  >
                  <div className="text-center">
                      <motion.div 
                        className="w-24 h-24 bg-gradient-to-br from-slate-700/50 to-slate-600/50 
                                 rounded-3xl flex items-center justify-center mx-auto mb-8
                                   shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                        animate={{
                          y: [0, -5, 0],
                          scale: [1, 1.05, 1]
                        }}
                        transition={{
                          duration: 3,
                          repeat: Infinity,
                          ease: "easeInOut"
                        }}
                      >
                        <Users className="w-12 h-12 text-slate-400" />
                      </motion.div>
                    <h3 className="text-2xl font-bold text-white mb-3">
                      {searchTerm || statusFilter !== 'all' ? 'No leads match your filters' : 'No leads yet'}
                    </h3>
                    <p className="text-slate-400 text-lg">
                      {searchTerm || statusFilter !== 'all' 
                        ? 'Try adjusting your search or filter criteria'
                        : 'Upload a CSV file to get started with your campaign'
                      }
                    </p>
                  </div>
                  </motion.div>
              ) : (
                listHeight > 0 && (
                  <List
                    height={listHeight}
                    itemCount={filteredLeads.length}
                    itemSize={72}
                    itemData={{
                      leads: filteredLeads,
                      onLeadClick: handleLeadClick,
                      onRemoveLead: handleRemoveLeadLocal
                    }}
                  >
                    {LeadRow}
                  </List>
                )
              )}
              </motion.div>
            </motion.div>
        )}
          </motion.div>
        </motion.div>

      {/* Lead Details Drawer - Updated styling */}
      <LeadDetailsDrawer
        lead={selectedLead}
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        onUpdateNotes={handleUpdateNotes}
      />
    </>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}