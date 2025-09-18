# Call History Frontend Integration Guide

## Overview

This guide provides comprehensive documentation for migrating your existing CallHistory component (`src/components/CallHistory.tsx`) from direct Supabase queries to the new robust Call History API endpoints. The new system will dramatically improve performance, eliminate timeouts, and provide enhanced functionality while maintaining the current interface you love.

## Key Performance Improvements

- **Faster Loading**: Pre-optimized database queries with proper indexing
- **No More Timeouts**: Efficient pagination and data streaming
- **Reduced Network Load**: Structured data responses instead of raw database queries
- **Enhanced Caching**: Server-side query optimization and caching
- **Background Processing**: Non-blocking data enrichment

## Authentication & Headers

All endpoints require the same authentication pattern your current component uses:

```javascript
headers: {
  'Authorization': `Bearer ${userToken}`, // Your existing jwt_token from localStorage
  'X-Organization-ID': organizationId,   // Your existing organization filter
  'Content-Type': 'application/json'
}
```

## Migration Strategy

### Phase 1: Replace Core Data Fetching
Replace your direct Supabase calls with the new optimized API endpoints while maintaining existing UI/UX.

### Phase 2: Enhanced Features
Add new capabilities like recording access, transcript viewing, and advanced analytics.

---

## Core API Endpoints

### 1. Primary Call History Endpoint

**Endpoint:** `GET /api/v1/telephony/call-history`

**Replaces:** Your current direct Supabase query to the `calls` table

**Query Parameters:**
```typescript
interface CallHistoryParams {
  // Pagination (matches your current implementation)
  page?: number;                    // Default: 1
  pageSize?: number;               // Default: 50, Max: 100
  
  // Date Filtering (matches your filter drawer)
  startDate?: string;              // ISO date string
  endDate?: string;                // ISO date string
  
  // Enhanced Filtering (new capabilities)
  agentId?: string;                // UUID of specific agent
  campaignId?: string;             // UUID of specific campaign
  phoneNumber?: string;            // Filter by phone number
  status?: 'completed' | 'failed' | 'busy' | 'no-answer' | 'in-progress' | 'transferred_to_voicemail';
  disposition?: string;            // Call disposition
  
  // Data Availability Filters (new)
  hasRecording?: boolean;          // Only calls with recordings
  hasTranscript?: boolean;         // Only calls with transcripts
  
  // Duration Filters (enhanced)
  minDuration?: number;            // Minimum duration in seconds
  maxDuration?: number;            // Maximum duration in seconds
  
  // Search (enhanced from your current search)
  searchQuery?: string;            // Free-text search across multiple fields
  
  // Sorting (matches your current sorting)
  sortBy?: 'created_at' | 'duration' | 'status' | 'answered_by';
  sortOrder?: 'asc' | 'desc';     // Default: 'desc'
}
```

**Response Format:**
```typescript
interface CallHistoryResponse {
  success: boolean;
  data: {
    calls: CallRecord[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    filters_applied: {
      startDate?: string;
      endDate?: string;
      status?: string;
      disposition?: string;
      hasRecording?: boolean;
      hasTranscript?: boolean;
      searchQuery?: string;
    };
  };
}

interface CallRecord {
  // Core Call Data (matches your current table columns)
  id: string;
  call_sid: string;
  ultravox_call_id: string;
  to_number: string;
  duration: number;
  created_at: string;
  ended_at: string;
  status: string;
  answered_by: string;
  disposition: string;
  
  // Enhanced Information (new structured data)
  transfer_info: {
    status: string;
    transferred_at: string;
    transferred_to: string;
    transfer_mode: string;
    transfer_number: string;
    transfer_notes: string;
  };
  
  // Campaign Information (enhanced)
  campaign_info?: {
    id: string;
    name: string;
    status: string;
    attempt_number: number;
    success: boolean;
    confidence: number;
    reasoning: string;
  };
  
  // Lead Information (enhanced)
  lead_info?: {
    id: string;
    name: string;
    phone_number: string;
    email: string;
  };
  
  // Phone Book Information (new)
  phone_book_info?: {
    name: string;
    phone_number: string;
    department: string;
    search_query: string;
  };
  
  // Data Availability Flags (new - for UI indicators)
  data_availability: {
    has_recording: boolean;
    has_transcript: boolean;
    has_phone_book_usage: boolean;
    has_campaign_data: boolean;
    has_lead_data: boolean;
    has_transfer_data: boolean;
  };
  
  // Formatted Data (ready for display)
  formatted_duration: string;      // "2:35" format (ready for your table)
  call_type: 'campaign' | 'ai_agent' | 'transferred' | 'standard';
  call_outcome: 'transferred' | 'campaign_success' | 'conversation' | 'completed' | 'failed' | 'busy' | 'no_answer';
  
  // Raw metadata for advanced use
  metadata: any;
}
```

### 2. Call Statistics Endpoint

**Endpoint:** `GET /api/v1/telephony/call-history/stats`

**Replaces:** Your current KPI calculations in the component

**Query Parameters:**
```typescript
interface StatsParams {
  startDate?: string;              // ISO date string
  endDate?: string;                // ISO date string
  range?: '7days' | '30days' | '3months' | '1year';  // Predefined ranges
}
```

**Response Format:**
```typescript
interface CallStatsResponse {
  success: boolean;
  data: {
    // Current KPI metrics (matches your existing cards)
    total_calls: number;
    total_duration_seconds: number;
    average_duration_seconds: number;
    success_rate_percentage: number;
    
    // Enhanced metrics (new capabilities)
    calls_by_status: {
      completed: number;
      failed: number;
      busy: number;
      no_answer: number;
      in_progress: number;
    };
    
    calls_by_outcome: {
      transferred: number;
      campaign_success: number;
      conversation: number;
      voicemail: number;
    };
    
    // Formatted display values (ready for UI)
    formatted_total_duration: string;     // "45:32:18" format
    formatted_average_duration: string;   // "3:25" format
    
    // Time period info
    date_range: {
      start: string;
      end: string;
      days: number;
    };
  };
}
```

### 3. Call Details Endpoint

**Endpoint:** `GET /api/v1/telephony/call-history/:callId`

**Replaces:** Your current call details drawer data fetching

**Response:** Extended `CallRecord` with additional fields for the details view:
```typescript
interface DetailedCallRecord extends CallRecord {
  // Recording Access (if available)
  recording_access?: {
    recording_url: string;        // Signed URL valid for 1 hour
    expires_at: string;          // ISO timestamp
  };
  
  // Full Transcript (if available)
  full_transcript?: {
    content: string;
    summary?: string;
    source: 'database' | 'ultravox_api';
    length: number;
  };
  
  // Call Timeline/Events (new)
  timeline: CallEvent[];
}

interface CallEvent {
  timestamp: string;
  event_type: string;
  description: string;
  metadata?: any;
}
```

### 4. Search Endpoint

**Endpoint:** `GET /api/v1/telephony/call-history/search`

**Replaces:** Your current search functionality with enhanced capabilities

**Query Parameters:**
```typescript
interface SearchParams {
  q: string;                      // Search query (required)
  page?: number;                  // Default: 1
  pageSize?: number;              // Default: 25, Max: 50
  startDate?: string;             // Date range filtering
  endDate?: string;
  exactMatch?: boolean;           // Default: false
}
```

**Response:** Same as main endpoint but with search relevance scoring

---

## Implementation Examples

### Current Component Migration

Here's how to update your existing CallHistory component:

#### 1. Replace the Main Data Fetching Function

**Current Implementation:**
```typescript
// Your current Supabase query
const fetchWithTimeout = async () => {
  const { data, error } = await supabase
    .from('calls')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .range(startRange, endRange);
  // ... existing logic
};
```

**New Implementation:**
```typescript
class CallHistoryAPI {
  constructor(apiClient, organizationId) {
    this.api = apiClient;
    this.organizationId = organizationId;
    this.baseUrl = '/api/v1/telephony/call-history';
  }

  async getCallHistory(filters = {}) {
    const params = new URLSearchParams({
      page: filters.page || 1,
      pageSize: filters.pageSize || 50,
      sortBy: filters.sortBy || 'created_at',
      sortOrder: filters.sortOrder || 'desc',
      ...this.cleanFilters(filters)
    });

    const response = await this.api.get(`${this.baseUrl}?${params}`, {
      headers: {
        'X-Organization-ID': this.organizationId
      }
    });

    return response.data;
  }

  // Clean undefined filters
  cleanFilters(filters) {
    const cleaned = {};
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null && filters[key] !== '') {
        cleaned[key] = filters[key];
      }
    });
    return cleaned;
  }

  // Get enhanced statistics (replaces your KPI calculations)
  async getCallStats(dateRange) {
    const params = new URLSearchParams();
    if (dateRange.startDate) params.append('startDate', dateRange.startDate);
    if (dateRange.endDate) params.append('endDate', dateRange.endDate);
    if (dateRange.range) params.append('range', dateRange.range);

    const response = await this.api.get(`${this.baseUrl}/stats?${params}`, {
      headers: {
        'X-Organization-ID': this.organizationId
      }
    });

    return response.data.data;
  }

  // Get detailed call information
  async getCallDetails(callId) {
    const response = await this.api.get(`${this.baseUrl}/${callId}`, {
      headers: {
        'X-Organization-ID': this.organizationId
      }
    });

    return response.data.data;
  }

  // Enhanced search functionality
  async searchCalls(query, options = {}) {
    const params = new URLSearchParams({
      q: query,
      page: options.page || 1,
      pageSize: options.pageSize || 25,
      exactMatch: options.exactMatch || false,
      ...this.cleanFilters(options)
    });

    const response = await this.api.get(`${this.baseUrl}/search?${params}`, {
      headers: {
        'X-Organization-ID': this.organizationId
      }
    });

    return response.data.data;
  }
}
```

#### 2. Update Your React Component

**Enhanced Hook for Call History:**
```typescript
import { useState, useEffect, useCallback } from 'react';

export const useCallHistory = (organizationId, apiClient) => {
  const [callHistory, setCallHistory] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    page: 1,
    pageSize: 50,
    sortBy: 'created_at',
    sortOrder: 'desc'
  });

  const callHistoryAPI = new CallHistoryAPI(apiClient, organizationId);

  const fetchCallHistory = useCallback(async (newFilters = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const mergedFilters = { ...filters, ...newFilters };
      
      // Fetch both call history and stats in parallel
      const [historyResponse, statsResponse] = await Promise.all([
        callHistoryAPI.getCallHistory(mergedFilters),
        callHistoryAPI.getCallStats(mergedFilters)
      ]);

      setCallHistory(historyResponse.data);
      setStats(statsResponse);
      setFilters(mergedFilters);
      
    } catch (err) {
      setError(err.message);
      console.error('Error fetching call history:', err);
    } finally {
      setLoading(false);
    }
  }, [organizationId, filters]);

  const searchCalls = useCallback(async (query, searchOptions = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const searchResponse = await callHistoryAPI.searchCalls(query, searchOptions);
      setCallHistory(searchResponse);
    } catch (err) {
      setError(err.message);
      console.error('Error searching calls:', err);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const updateFilters = useCallback((newFilters) => {
    fetchCallHistory(newFilters);
  }, [fetchCallHistory]);

  const refreshData = useCallback(() => {
    fetchCallHistory();
  }, [fetchCallHistory]);

  // Initial load
  useEffect(() => {
    if (organizationId) {
      fetchCallHistory();
    }
  }, [organizationId, fetchCallHistory]);

  return {
    callHistory,
    stats,
    loading,
    error,
    filters,
    updateFilters,
    searchCalls,
    refreshData,
    fetchCallHistory
  };
};
```

#### 3. Updated Component Structure

**Main Component Updates:**
```typescript
export const CallHistory = () => {
  const { organizationId, userToken } = useAuth(); // Your existing auth context
  const apiClient = useApiClient(); // Your existing API client
  
  // Replace your existing state management with the new hook
  const {
    callHistory,
    stats,
    loading,
    error,
    filters,
    updateFilters,
    searchCalls,
    refreshData
  } = useCallHistory(organizationId, apiClient);

  // Your existing filter drawer logic can remain the same
  const handleDateRangeFilter = (range) => {
    let startDate, endDate;
    const now = new Date();
    
    switch (range) {
      case 'Last 24 Hours':
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case 'Last 7 Days':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'Last 30 Days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case 'Last 90 Days':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = null;
        endDate = null;
    }
    
    updateFilters({
      startDate: startDate?.toISOString(),
      endDate: endDate?.toISOString(),
      page: 1 // Reset to first page when filtering
    });
  };

  const handleStatusFilter = (status) => {
    updateFilters({
      status: status === 'All' ? undefined : status.toLowerCase(),
      page: 1
    });
  };

  const handleSearch = (searchQuery) => {
    if (searchQuery.trim()) {
      // Use the enhanced search endpoint
      searchCalls(searchQuery, {
        startDate: filters.startDate,
        endDate: filters.endDate
      });
    } else {
      // Return to normal filtering
      updateFilters({ searchQuery: undefined });
    }
  };

  // Your existing sort handling remains the same
  const handleSort = (column, direction) => {
    updateFilters({
      sortBy: column,
      sortOrder: direction,
      page: 1
    });
  };

  // Your existing pagination logic can remain the same
  const handlePageChange = (newPage) => {
    updateFilters({ page: newPage });
  };

  const handlePageSizeChange = (newPageSize) => {
    updateFilters({ 
      pageSize: newPageSize,
      page: 1 
    });
  };

  // Rest of your component JSX remains largely the same
  return (
    <div>
      {/* Your existing header */}
      
      {/* Updated KPI Stats Cards - now using pre-calculated stats */}
      <div className="stats-grid">
        <StatCard 
          title="Total Calls" 
          value={stats?.total_calls || 0}
          icon="phone"
        />
        <StatCard 
          title="Total Duration" 
          value={stats?.formatted_total_duration || '0:00'}
          icon="clock"
        />
        <StatCard 
          title="Avg Duration" 
          value={stats?.formatted_average_duration || '0:00'}
          icon="trending-up"
        />
        <StatCard 
          title="Success Rate" 
          value={`${stats?.success_rate_percentage || 0}%`}
          icon="check-circle"
        />
      </div>

      {/* Your existing filter drawer and table remain the same */}
      {/* Just update the data source to use callHistory?.calls */}
      
      <VirtualizedTable 
        items={callHistory?.calls || []}
        loading={loading}
        onSort={handleSort}
        // ... rest of your existing props
      />
      
      {/* Updated pagination using the response data */}
      <Pagination 
        currentPage={callHistory?.pagination.page || 1}
        totalPages={callHistory?.pagination.totalPages || 0}
        totalItems={callHistory?.pagination.total || 0}
        pageSize={callHistory?.pagination.pageSize || 50}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />
    </div>
  );
};
```

---

## Enhanced Features

### 1. Call Recording Access

Add recording playback to your call details drawer:

```typescript
const CallDetailsDrawer = ({ callId, onClose }) => {
  const [callDetails, setCallDetails] = useState(null);
  const [recordingUrl, setRecordingUrl] = useState(null);
  const [loadingRecording, setLoadingRecording] = useState(false);

  const fetchCallDetails = async () => {
    try {
      const details = await callHistoryAPI.getCallDetails(callId);
      setCallDetails(details);
      
      // Check if recording is available
      if (details.data_availability.has_recording) {
        setLoadingRecording(true);
        const recordingResponse = await apiClient.get(
          `/api/v1/telephony/call-history/${callId}/recording`,
          {
            headers: { 'X-Organization-ID': organizationId }
          }
        );
        
        if (recordingResponse.data.success) {
          setRecordingUrl(recordingResponse.data.data.recording_url);
        }
      }
    } catch (error) {
      console.error('Error fetching call details:', error);
    } finally {
      setLoadingRecording(false);
    }
  };

  return (
    <Drawer open onClose={onClose}>
      {/* Your existing call details display */}
      
      {/* New Recording Section */}
      {callDetails?.data_availability.has_recording && (
        <div className="recording-section">
          <h3>Call Recording</h3>
          {loadingRecording ? (
            <div>Loading recording...</div>
          ) : recordingUrl ? (
            <audio controls src={recordingUrl}>
              Your browser does not support the audio element.
            </audio>
          ) : (
            <div>Recording not available</div>
          )}
        </div>
      )}
      
      {/* New Transcript Section */}
      {callDetails?.data_availability.has_transcript && (
        <TranscriptViewer callId={callId} />
      )}
    </Drawer>
  );
};
```

### 2. Transcript Viewer Component

```typescript
const TranscriptViewer = ({ callId }) => {
  const [transcript, setTranscript] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchTranscript = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get(
        `/api/v1/telephony/call-history/${callId}/transcript`,
        {
          headers: { 'X-Organization-ID': organizationId }
        }
      );
      
      if (response.data.success) {
        setTranscript(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching transcript:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTranscript();
  }, [callId]);

  if (loading) return <div>Loading transcript...</div>;
  if (!transcript) return <div>No transcript available</div>;

  return (
    <div className="transcript-viewer">
      <h3>Call Transcript</h3>
      <div className="transcript-metadata">
        <span>Source: {transcript.source}</span>
        <span>Length: {transcript.length} characters</span>
      </div>
      <div className="transcript-content">
        {transcript.summary && (
          <div className="transcript-summary">
            <h4>Summary</h4>
            <p>{transcript.summary}</p>
          </div>
        )}
        <div className="transcript-full">
          <h4>Full Transcript</h4>
          <pre>{transcript.content}</pre>
        </div>
      </div>
    </div>
  );
};
```

### 3. Enhanced Filter Panel

Add new filter capabilities while maintaining your existing UI:

```typescript
const EnhancedFilterDrawer = ({ isOpen, onClose, onFiltersChange }) => {
  const [filters, setFilters] = useState({
    dateRange: 'Last 30 Days',
    status: 'All',
    hasRecording: undefined,
    hasTranscript: undefined,
    minDuration: '',
    maxDuration: '',
    agentId: '',
    campaignId: ''
  });

  const [filterOptions, setFilterOptions] = useState(null);

  // Fetch dynamic filter options
  useEffect(() => {
    const fetchFilterOptions = async () => {
      try {
        const response = await apiClient.get(
          '/api/v1/telephony/call-history/filters/options',
          {
            headers: { 'X-Organization-ID': organizationId }
          }
        );
        setFilterOptions(response.data.data);
      } catch (error) {
        console.error('Error fetching filter options:', error);
      }
    };

    if (isOpen) {
      fetchFilterOptions();
    }
  }, [isOpen]);

  const applyFilters = () => {
    const apiFilters = {
      ...filters,
      // Convert your existing date range logic
      ...convertDateRange(filters.dateRange),
      // Convert duration filters
      minDuration: filters.minDuration ? parseInt(filters.minDuration) : undefined,
      maxDuration: filters.maxDuration ? parseInt(filters.maxDuration) : undefined,
    };

    onFiltersChange(apiFilters);
    onClose();
  };

  return (
    <Drawer isOpen={isOpen} onClose={onClose}>
      {/* Your existing date range filters */}
      <DateRangeFilter 
        value={filters.dateRange}
        onChange={(range) => setFilters(prev => ({ ...prev, dateRange: range }))}
      />

      {/* Your existing status filter */}
      <StatusFilter 
        value={filters.status}
        options={filterOptions?.status_options || []}
        onChange={(status) => setFilters(prev => ({ ...prev, status }))}
      />

      {/* New: Data Availability Filters */}
      <div className="data-filters">
        <h4>Data Availability</h4>
        <Checkbox
          label="Has Recording"
          checked={filters.hasRecording}
          onChange={(checked) => setFilters(prev => ({ 
            ...prev, 
            hasRecording: checked ? true : undefined 
          }))}
        />
        <Checkbox
          label="Has Transcript"
          checked={filters.hasTranscript}
          onChange={(checked) => setFilters(prev => ({ 
            ...prev, 
            hasTranscript: checked ? true : undefined 
          }))}
        />
      </div>

      {/* New: Duration Filters */}
      <div className="duration-filters">
        <h4>Call Duration</h4>
        <Input
          label="Min Duration (seconds)"
          type="number"
          value={filters.minDuration}
          onChange={(value) => setFilters(prev => ({ 
            ...prev, 
            minDuration: value 
          }))}
        />
        <Input
          label="Max Duration (seconds)"
          type="number"
          value={filters.maxDuration}
          onChange={(value) => setFilters(prev => ({ 
            ...prev, 
            maxDuration: value 
          }))}
        />
      </div>

      {/* New: Agent and Campaign Filters */}
      <Select
        label="Agent"
        value={filters.agentId}
        options={filterOptions?.agent_options || []}
        onChange={(agentId) => setFilters(prev => ({ ...prev, agentId }))}
        displayKey="agent_name"
        valueKey="agent_id"
      />

      <Select
        label="Campaign"
        value={filters.campaignId}
        options={filterOptions?.campaign_options || []}
        onChange={(campaignId) => setFilters(prev => ({ ...prev, campaignId }))}
        displayKey="name"
        valueKey="id"
      />

      <button onClick={applyFilters}>Apply Filters</button>
    </Drawer>
  );
};
```

### 4. Enhanced Table with New Data

Update your virtualized table to display the enriched data:

```typescript
const CallHistoryTable = ({ calls, loading, onSort, onRowClick }) => {
  const columns = [
    {
      key: 'created_at',
      title: 'Date/Time',
      sortable: true,
      render: (call) => (
        <div>
          <div>{formatDateTime(call.created_at)}</div>
          {call.call_type !== 'standard' && (
            <Badge variant={call.call_type}>{call.call_type}</Badge>
          )}
        </div>
      )
    },
    {
      key: 'to_number',
      title: 'Phone Number',
      sortable: true,
      render: (call) => (
        <div>
          <span>{formatPhoneNumber(call.to_number)}</span>
          {call.lead_info?.name && (
            <div className="text-sm text-gray-500">
              {call.lead_info.name}
            </div>
          )}
        </div>
      )
    },
    {
      key: 'duration',
      title: 'Duration',
      sortable: true,
      render: (call) => (
        <span>{call.formatted_duration}</span>
      )
    },
    {
      key: 'status',
      title: 'Status',
      render: (call) => (
        <div>
          <StatusBadge status={call.status} />
          {call.call_outcome !== call.status && (
            <div className="text-xs">
              <Badge variant="outline">{call.call_outcome}</Badge>
            </div>
          )}
        </div>
      )
    },
    {
      key: 'type',
      title: 'Type',
      render: (call) => (
        <div>
          <Badge variant={call.call_type}>{call.call_type}</Badge>
          {call.campaign_info && (
            <div className="text-xs">
              {call.campaign_info.name}
            </div>
          )}
        </div>
      )
    },
    {
      key: 'actions',
      title: 'Actions',
      render: (call) => (
        <div className="action-buttons">
          <button onClick={() => onRowClick(call)}>
            Details
          </button>
          
          {/* New: Recording Button */}
          {call.data_availability.has_recording && (
            <button 
              onClick={() => playRecording(call.id)}
              className="recording-btn"
            >
              🎵 Recording
            </button>
          )}
          
          {/* New: Transcript Button */}
          {call.data_availability.has_transcript && (
            <button 
              onClick={() => viewTranscript(call.id)}
              className="transcript-btn"
            >
              📄 Transcript
            </button>
          )}
          
          {/* Your existing copy functionality */}
          <CopyButton value={call.call_sid} />
        </div>
      )
    }
  ];

  return (
    <div className="call-history-table">
      {/* Your existing table header and controls */}
      
      <FixedSizeList
        height={600}
        itemCount={calls.length}
        itemSize={80}
        itemData={{ calls, columns, onRowClick }}
      >
        {CallRow}
      </FixedSizeList>
    </div>
  );
};
```

---

## Data Export Integration

### Export Functionality

```typescript
const useCallHistoryExport = (organizationId, apiClient) => {
  const [exporting, setExporting] = useState(false);

  const exportCallHistory = async (exportOptions = {}) => {
    setExporting(true);
    
    try {
      const params = new URLSearchParams({
        format: exportOptions.format || 'csv',
        includeTranscripts: exportOptions.includeTranscripts || false,
        includeRecordings: exportOptions.includeRecordings || false,
        startDate: exportOptions.startDate,
        endDate: exportOptions.endDate
      });

      const response = await apiClient.get(
        `/api/v1/telephony/call-history/export?${params}`,
        {
          headers: { 'X-Organization-ID': organizationId },
          responseType: exportOptions.format === 'csv' ? 'blob' : 'json'
        }
      );

      if (exportOptions.format === 'csv') {
        // Handle CSV download
        const blob = new Blob([response.data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `call-history-${organizationId}-${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
        window.URL.revokeObjectURL(url);
      } else {
        // Handle JSON download
        const dataStr = JSON.stringify(response.data, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `call-history-${organizationId}-${new Date().toISOString().split('T')[0]}.json`;
        link.click();
        window.URL.revokeObjectURL(url);
      }

    } catch (error) {
      console.error('Export failed:', error);
      throw error;
    } finally {
      setExporting(false);
    }
  };

  return { exportCallHistory, exporting };
};
```

### Export Button Component

```typescript
const ExportButton = () => {
  const { exportCallHistory, exporting } = useCallHistoryExport(organizationId, apiClient);
  const [showExportModal, setShowExportModal] = useState(false);

  const handleExport = async (options) => {
    try {
      await exportCallHistory(options);
      setShowExportModal(false);
    } catch (error) {
      // Handle error
    }
  };

  return (
    <>
      <button onClick={() => setShowExportModal(true)} disabled={exporting}>
        {exporting ? 'Exporting...' : '📥 Export'}
      </button>
      
      <ExportModal 
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExport}
      />
    </>
  );
};
```

---

## Error Handling & Loading States

### Enhanced Error Handling

```typescript
const ErrorBoundary = ({ error, onRetry }) => {
  if (!error) return null;

  return (
    <div className="error-container">
      <div className="error-icon">⚠️</div>
      <h3>Failed to Load Call History</h3>
      <p>{error}</p>
      <div className="error-actions">
        <button onClick={onRetry}>Try Again</button>
        <button onClick={() => window.location.reload()}>
          Refresh Page
        </button>
      </div>
    </div>
  );
};
```

### Improved Loading States

```typescript
const LoadingStates = ({ loading, data }) => {
  if (loading && !data) {
    // Initial load
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p>Loading call history...</p>
      </div>
    );
  }

  if (loading && data) {
    // Filtering/updating
    return (
      <div className="updating-overlay">
        <div className="updating-spinner" />
        <span>Updating...</span>
      </div>
    );
  }

  return null;
};
```

---

## Performance Optimizations

### 1. Debounced Search

```typescript
import { useDebouncedCallback } from 'use-debounce';

const SearchBar = ({ onSearch }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const debouncedSearch = useDebouncedCallback(
    (term) => {
      onSearch(term);
    },
    500 // 500ms delay
  );

  const handleInputChange = (value) => {
    setSearchTerm(value);
    debouncedSearch(value);
  };

  return (
    <input
      type="text"
      placeholder="Search by phone number, call ID, or lead name..."
      value={searchTerm}
      onChange={(e) => handleInputChange(e.target.value)}
    />
  );
};
```

### 2. Infinite Scroll (Alternative to Pagination)

```typescript
const useInfiniteCallHistory = (organizationId, apiClient) => {
  const [allCalls, setAllCalls] = useState([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  const loadMore = useCallback(async (resetData = false) => {
    if (loading) return;
    
    setLoading(true);
    try {
      const currentPage = resetData ? 1 : page;
      const response = await callHistoryAPI.getCallHistory({
        page: currentPage,
        pageSize: 50
      });

      const newCalls = response.data.calls;
      
      if (resetData) {
        setAllCalls(newCalls);
        setPage(2);
      } else {
        setAllCalls(prev => [...prev, ...newCalls]);
        setPage(prev => prev + 1);
      }

      setHasMore(currentPage < response.data.pagination.totalPages);
      
    } catch (error) {
      console.error('Error loading more calls:', error);
    } finally {
      setLoading(false);
    }
  }, [page, loading]);

  return { allCalls, hasMore, loading, loadMore };
};
```

---

## Analytics Integration

### Real-time Analytics Dashboard

```typescript
const CallAnalyticsDashboard = () => {
  const [analyticsData, setAnalyticsData] = useState(null);
  const [timeRange, setTimeRange] = useState('30days');

  const fetchAnalytics = async () => {
    try {
      const response = await apiClient.get(
        `/api/v1/telephony/call-history/analytics/summary?range=${timeRange}`,
        {
          headers: { 'X-Organization-ID': organizationId }
        }
      );
      
      setAnalyticsData(response.data.data);
    } catch (error) {
      console.error('Error fetching analytics:', error);
    }
  };

  return (
    <div className="analytics-dashboard">
      {/* Time Range Selector */}
      <Select
        value={timeRange}
        onChange={setTimeRange}
        options={[
          { value: '7days', label: 'Last 7 Days' },
          { value: '30days', label: 'Last 30 Days' },
          { value: '3months', label: 'Last 3 Months' },
          { value: '1year', label: 'Last Year' }
        ]}
      />

      {/* Enhanced Analytics Display */}
      {analyticsData && (
        <div className="analytics-grid">
          {/* Your existing KPI cards */}
          
          {/* New: Call Distribution Charts */}
          <ChartCard
            title="Calls by Status"
            data={analyticsData.calls_by_status}
            type="donut"
          />
          
          <ChartCard
            title="Call Outcomes"
            data={analyticsData.calls_by_outcome}
            type="bar"
          />
        </div>
      )}
    </div>
  );
};
```

---

## Migration Checklist

### Step 1: Update API Client
- [ ] Add the new CallHistoryAPI class to your utilities
- [ ] Update your existing API client to handle the new endpoints
- [ ] Test authentication headers are properly set

### Step 2: Replace Data Fetching
- [ ] Replace direct Supabase queries with API calls
- [ ] Update your useEffect hooks to use the new fetch functions  
- [ ] Test that pagination still works correctly

### Step 3: Enhance UI Components
- [ ] Add recording and transcript buttons to call rows
- [ ] Update the call details drawer with new information
- [ ] Add the enhanced filter options

### Step 4: Test Performance
- [ ] Verify faster loading times
- [ ] Test with large datasets
- [ ] Confirm no more timeout issues

### Step 5: Add New Features
- [ ] Implement transcript viewing
- [ ] Add recording playback functionality
- [ ] Set up data export capabilities

---

## Common Patterns & Best Practices

### 1. Consistent Error Handling

```typescript
const handleApiError = (error, fallbackMessage = 'An error occurred') => {
  console.error('API Error:', error);
  
  if (error.response?.status === 401) {
    // Handle unauthorized - redirect to login
    window.location.href = '/login';
    return;
  }
  
  if (error.response?.status === 403) {
    return 'You do not have permission to access this data';
  }
  
  if (error.response?.status === 404) {
    return 'Requested data not found';
  }
  
  return error.response?.data?.error || error.message || fallbackMessage;
};
```

### 2. Optimistic Updates

```typescript
const useOptimisticCallUpdates = () => {
  const [calls, setCalls] = useState([]);

  const updateCallOptimistically = (callId, updates) => {
    setCalls(prev => prev.map(call => 
      call.id === callId 
        ? { ...call, ...updates }
        : call
    ));
  };

  const revertOptimisticUpdate = (callId, originalData) => {
    setCalls(prev => prev.map(call => 
      call.id === callId 
        ? originalData
        : call
    ));
  };

  return { updateCallOptimistically, revertOptimisticUpdate };
};
```

### 3. Data Caching Strategy

```typescript
import { useQuery, useQueryClient } from 'react-query';

const useCallHistoryQuery = (organizationId, filters) => {
  const queryClient = useQueryClient();
  
  return useQuery(
    ['callHistory', organizationId, filters],
    () => callHistoryAPI.getCallHistory(filters),
    {
      staleTime: 30000, // Consider data fresh for 30 seconds
      cacheTime: 300000, // Keep in cache for 5 minutes
      refetchOnWindowFocus: false,
      enabled: !!organizationId
    }
  );
};

const useCallStatsQuery = (organizationId, dateRange) => {
  return useQuery(
    ['callStats', organizationId, dateRange],
    () => callHistoryAPI.getCallStats(dateRange),
    {
      staleTime: 60000, // Stats change less frequently
      cacheTime: 600000, // Keep in cache for 10 minutes
      enabled: !!organizationId
    }
  );
};
```

---

## Troubleshooting

### Common Issues & Solutions

#### 1. Slow Loading Persists
- Check if filters are being applied efficiently
- Verify pageSize is not too large (max 100)
- Use the stats endpoint instead of calculating KPIs client-side

#### 2. Authentication Errors
- Ensure `X-Organization-ID` header is included in all requests
- Verify JWT token is still valid
- Check that user has `calls:read` or `calls:read_own` permissions

#### 3. Missing Data
- Some calls may not have recordings or transcripts
- Use the `data_availability` flags to show/hide UI elements
- Provide fallback messages for missing data

#### 4. Search Not Working
- Ensure search queries are properly URL encoded
- Use the dedicated search endpoint for complex queries
- Fall back to filtered queries for simple searches

---

## Advanced Features

### 1. Bulk Operations

```typescript
const useBulkOperations = () => {
  const [selectedCalls, setSelectedCalls] = useState(new Set());

  const getBulkRecordings = async () => {
    if (selectedCalls.size === 0) return;

    try {
      const callIds = Array.from(selectedCalls).join(',');
      const response = await apiClient.get(
        `/api/v1/telephony/call-history/bulk-recordings?callIds=${callIds}`,
        {
          headers: { 'X-Organization-ID': organizationId }
        }
      );

      return response.data.data.recordings;
    } catch (error) {
      console.error('Bulk recordings error:', error);
      throw error;
    }
  };

  return { selectedCalls, setSelectedCalls, getBulkRecordings };
};
```

### 2. Real-time Updates

```typescript
const useRealTimeCallUpdates = (organizationId) => {
  const [socket, setSocket] = useState(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const socketConnection = io('/api/v1/socket.io/', {
      auth: { token: userToken }
    });

    socketConnection.on('call-updated', (data) => {
      if (data.organization_id === organizationId) {
        // Invalidate and refetch call history
        queryClient.invalidateQueries(['callHistory', organizationId]);
      }
    });

    setSocket(socketConnection);

    return () => {
      socketConnection.disconnect();
    };
  }, [organizationId, userToken]);

  return socket;
};
```

### 3. Advanced Filtering UI

```typescript
const AdvancedFilterBuilder = ({ onFiltersChange }) => {
  const [filterRules, setFilterRules] = useState([]);

  const addFilterRule = () => {
    setFilterRules(prev => [...prev, {
      id: Date.now(),
      field: 'status',
      operator: 'equals',
      value: ''
    }]);
  };

  const removeFilterRule = (id) => {
    setFilterRules(prev => prev.filter(rule => rule.id !== id));
  };

  const updateFilterRule = (id, updates) => {
    setFilterRules(prev => prev.map(rule => 
      rule.id === id ? { ...rule, ...updates } : rule
    ));
  };

  const applyFilters = () => {
    const apiFilters = {};
    
    filterRules.forEach(rule => {
      if (rule.value) {
        switch (rule.operator) {
          case 'equals':
            apiFilters[rule.field] = rule.value;
            break;
          case 'greater_than':
            if (rule.field === 'duration') {
              apiFilters.minDuration = parseInt(rule.value);
            }
            break;
          case 'less_than':
            if (rule.field === 'duration') {
              apiFilters.maxDuration = parseInt(rule.value);
            }
            break;
          // Add more operators as needed
        }
      }
    });

    onFiltersChange(apiFilters);
  };

  return (
    <div className="advanced-filter-builder">
      {filterRules.map(rule => (
        <FilterRule
          key={rule.id}
          rule={rule}
          onChange={(updates) => updateFilterRule(rule.id, updates)}
          onRemove={() => removeFilterRule(rule.id)}
        />
      ))}
      
      <button onClick={addFilterRule}>+ Add Filter</button>
      <button onClick={applyFilters}>Apply Filters</button>
    </div>
  );
};
```

---

## Testing Guidelines

### 1. Component Testing

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CallHistory } from './CallHistory';

// Mock the API client
const mockApiClient = {
  get: jest.fn()
};

const mockCallHistoryResponse = {
  data: {
    calls: [
      {
        id: '1',
        call_sid: 'CA123...',
        to_number: '+1234567890',
        duration: 180,
        formatted_duration: '3:00',
        status: 'completed',
        created_at: '2024-01-01T10:00:00Z',
        // ... other fields
      }
    ],
    pagination: {
      page: 1,
      pageSize: 50,
      total: 1,
      totalPages: 1
    }
  }
};

describe('CallHistory Component', () => {
  beforeEach(() => {
    mockApiClient.get.mockClear();
  });

  test('loads call history successfully', async () => {
    mockApiClient.get.mockResolvedValue(mockCallHistoryResponse);

    render(<CallHistory organizationId="org123" apiClient={mockApiClient} />);

    await waitFor(() => {
      expect(screen.getByText('3:00')).toBeInTheDocument();
    });

    expect(mockApiClient.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/telephony/call-history'),
      expect.objectContaining({
        headers: { 'X-Organization-ID': 'org123' }
      })
    );
  });

  test('handles search functionality', async () => {
    // Test your search implementation
  });

  test('handles pagination correctly', async () => {
    // Test pagination logic
  });
});
```

### 2. Integration Testing

```typescript
describe('Call History API Integration', () => {
  test('fetches call history with correct headers', async () => {
    const api = new CallHistoryAPI(apiClient, 'org123');
    
    const result = await api.getCallHistory({
      page: 1,
      pageSize: 10,
      status: 'completed'
    });

    expect(result.data.calls).toBeDefined();
    expect(result.data.pagination).toBeDefined();
  });

  test('handles error responses gracefully', async () => {
    mockApiClient.get.mockRejectedValue(new Error('Network error'));
    
    const api = new CallHistoryAPI(apiClient, 'org123');
    
    await expect(api.getCallHistory()).rejects.toThrow('Network error');
  });
});
```

---

## Security Considerations

### 1. Data Access Control

- All endpoints automatically scope data to the user's organization
- Recording URLs are signed and expire after 1 hour
- Sensitive data is redacted based on user permissions
- Audit logging tracks all data access

### 2. Client-Side Security

```typescript
const secureApiCall = async (endpoint, options = {}) => {
  // Always include organization ID validation
  if (!organizationId) {
    throw new Error('Organization ID is required');
  }

  // Sanitize query parameters
  const sanitizedOptions = {
    ...options,
    headers: {
      ...options.headers,
      'X-Organization-ID': organizationId
    }
  };

  // Add request timeout to prevent hanging
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

  try {
    const response = await apiClient.get(endpoint, {
      ...sanitizedOptions,
      signal: controller.signal
    });
    
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
};
```

---

## Summary of Changes Needed

### Immediate Changes to Your CallHistory Component:

1. **Replace Supabase Calls:**
   - Change from `supabase.from('calls').select('*')` to `GET /api/v1/telephony/call-history`
   - Change KPI calculations to use `GET /api/v1/telephony/call-history/stats`

2. **Update Error Handling:**
   - Replace Supabase error handling with HTTP status code handling
   - Remove the 15-second timeout as the API is much faster

3. **Enhance Data Display:**
   - Use the pre-formatted data fields (`formatted_duration`, `call_type`, etc.)
   - Add recording and transcript availability indicators
   - Show enhanced call information in the details drawer

4. **Improve Search:**
   - Replace simple filter logic with the enhanced search endpoint
   - Add debounced search for better UX

5. **Performance Benefits:**
   - Faster initial loading (optimized queries)
   - Better pagination (server-side processing)
   - Reduced client-side processing (pre-calculated stats)

### The endpoints are now available at:

- **Main Call History:** `GET /api/v1/telephony/call-history`
- **Call Statistics:** `GET /api/v1/telephony/call-history/stats`  
- **Call Details:** `GET /api/v1/telephony/call-history/:callId`
- **Call Recording:** `GET /api/v1/telephony/call-history/:callId/recording`
- **Call Transcript:** `GET /api/v1/telephony/call-history/:callId/transcript`
- **Search:** `GET /api/v1/telephony/call-history/search`
- **Export:** `GET /api/v1/telephony/call-history/export`
- **Analytics:** `GET /api/v1/telephony/call-history/analytics/summary`
- **Filter Options:** `GET /api/v1/telephony/call-history/filters/options`

All endpoints are organization-scoped and will dramatically improve the performance of your CallHistory tab while maintaining the interface and functionality you love.