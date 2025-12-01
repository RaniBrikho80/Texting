import { useState, useEffect, useRef } from "react";
import { Phone, User, Eye } from "lucide-react";
import { io, Socket } from 'socket.io-client';

interface ActiveCall {
  id: string;
  leadName?: string;
  phoneNumber: string;
  status: "initiated" | "ringing" | "in-progress" | "queued";
  duration: string;
  callSid?: string;
  startTime?: string;
  createdAt?: number; // Unix timestamp for client-side duration calculation
}

interface ActiveCallsDisplayProps {
  onViewAllActiveCalls?: (calls: ActiveCall[]) => void;
  organizationId?: string;
}

export default function ActiveCallsDisplay({
  onViewAllActiveCalls,
  organizationId,
}: ActiveCallsDisplayProps) {
  const [activeCalls, setActiveCalls] = useState<ActiveCall[]>([]);
  const [isLoadingCalls, setIsLoadingCalls] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const transformCallData = (call: any): ActiveCall => {
    const rawCreatedAt = call.startTime || call.created_at || call.createdAt;
    const createdAtTimestamp = rawCreatedAt ? new Date(rawCreatedAt).getTime() : Date.now();
    
    return {
      id: call.call_sid || call.callSid || call.id || Math.random().toString(),
      leadName:
        call.leadName ||
        call.lead_name ||
        (call.leadData && call.leadData.full_name) ||
        "Unknown",
      phoneNumber:
        call.phoneNumber ||
        call.phone_number ||
        call.to_number ||
        (call.leadData && call.leadData.phone_number) ||
        "Unknown",
      status: (call.status || call.callStatus || "unknown").toLowerCase(),
      duration: "0:00", // Will be calculated by client-side timer
      callSid: call.call_sid || call.callSid || call.id,
      startTime: rawCreatedAt
        ? new Date(rawCreatedAt).toLocaleTimeString()
        : new Date().toLocaleTimeString(),
      createdAt: createdAtTimestamp,
    };
  };

  const fetchActiveCalls = async () => {
    if (!organizationId) {
      setIsLoadingCalls(false);
      return;
    }

    try {
      const token = localStorage.getItem("jwt_token");

      if (!token) {
        console.error("No authentication token found");
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/autodialer/active-calls`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Organization-ID": organizationId,
            Accept: "application/json",
          },
        },
      );

      if (!response.ok) {
        console.error(`Failed to fetch active calls: ${response.status}`);
        return;
      }

      const data = await response.json();

      // Transform API data to match our interface
      const transformedCalls = (
        Array.isArray(data) ? data : data.calls || []
      ).map(transformCallData);

      setActiveCalls(transformedCalls);
    } catch (error) {
      console.error("Error fetching active calls:", error);
    } finally {
      setIsLoadingCalls(false);
    }
  };

  // Socket.IO connection for real-time updates
  useEffect(() => {
    if (!organizationId) return;

    const token = localStorage.getItem("jwt_token");
    if (!token) return;

    console.log('[ActiveCallsDisplay] Connecting to Socket.IO...');

    // For Socket.IO connection:
    // - If VITE_API_BASE_URL is set (production), use it directly
    // - If not set (dev), connect without URL to use same origin + Vite proxy
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
    const socketConfig: any = {
      path: '/api/v1/socket.io/',
      auth: { token },
      transports: ['polling', 'websocket'], // Start with polling, upgrade to websocket
      timeout: 10000,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    };
    
    // Connect to explicit URL if provided, otherwise use current origin
    const socket = apiBaseUrl ? io(apiBaseUrl, socketConfig) : io(socketConfig);

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[ActiveCallsDisplay] Socket.IO connected');
      setSocketConnected(true);
      // Join organization room for active calls updates
      console.log('[ActiveCallsDisplay] Joining organization room:', organizationId);
      socket.emit('join-organization', { organizationId });
    });

    socket.on('organization:joined', (data) => {
      console.log('[ActiveCallsDisplay] Successfully joined organization room:', data);
    });

    socket.on('organization:join-error', (data) => {
      console.error('[ActiveCallsDisplay] Failed to join organization room:', data);
    });

    socket.on('disconnect', (reason) => {
      console.log('[ActiveCallsDisplay] Socket.IO disconnected:', reason);
      setSocketConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('[ActiveCallsDisplay] Socket.IO connection error:', error);
      setSocketConnected(false);
    });

    // Listen for active calls updates
    socket.on('active-calls:update', (data) => {
      console.log('[ActiveCallsDisplay] Received active calls update:', data);
      if (data.organizationId === organizationId) {
        const transformedCalls = (data.activeCalls || []).map(transformCallData);
        setActiveCalls(transformedCalls);
      }
    });

    // Listen for individual call status updates (real-time from Twilio webhooks)
    socket.on('call:status-updated', (data) => {
      console.log('[ActiveCallsDisplay] Received call status update:', data);
      
      setActiveCalls((prevCalls) => {
        // If call is in a terminal state, remove it from active calls immediately
        const terminalStates = ['completed', 'failed', 'busy', 'no-answer', 'canceled'];
        if (terminalStates.includes(data.status?.toLowerCase())) {
          console.log('[ActiveCallsDisplay] Removing completed call:', data.callSid);
          return prevCalls.filter((call) => call.callSid !== data.callSid);
        }
        
        // Update existing call or add new one
        const existingCallIndex = prevCalls.findIndex((call) => call.callSid === data.callSid);
        
        if (existingCallIndex >= 0) {
          // Update existing call status
          const updatedCalls = [...prevCalls];
          updatedCalls[existingCallIndex] = {
            ...updatedCalls[existingCallIndex],
            status: data.status.toLowerCase(),
          };
          return updatedCalls;
        } else if (data.status === 'initiated' || data.status === 'ringing' || data.status === 'in-progress') {
          // Add new active call
          return [...prevCalls, transformCallData(data)];
        }
        
        return prevCalls;
      });
    });

    // Cleanup on unmount
    return () => {
      console.log('[ActiveCallsDisplay] Disconnecting Socket.IO');
      if (organizationId) {
        socket.emit('leave-organization', { organizationId });
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [organizationId]);

  // Client-side duration timer - updates every second for smooth UX
  useEffect(() => {
    if (activeCalls.length === 0) return;

    const durationInterval = setInterval(() => {
      setActiveCalls((prevCalls) =>
        prevCalls.map((call) => {
          if (call.createdAt) {
            const elapsedSeconds = Math.floor((Date.now() - call.createdAt) / 1000);
            return {
              ...call,
              duration: formatDuration(elapsedSeconds),
            };
          }
          return call;
        })
      );
    }, 1000);

    return () => clearInterval(durationInterval);
  }, [activeCalls.length > 0]); // Only re-run when we go from 0 to some calls or vice versa

  // Initial fetch on mount
  useEffect(() => {
    if (organizationId) {
      setIsLoadingCalls(true);
      fetchActiveCalls();
    } else {
      setIsLoadingCalls(false);
    }
  }, [organizationId]);

  // Fallback polling ONLY if Socket.IO is disconnected (every 5 seconds for responsive updates)
  useEffect(() => {
    if (!organizationId || socketConnected) return;

    console.log('[ActiveCallsDisplay] Socket.IO disconnected, using fallback polling every 5s');
    const interval = setInterval(() => {
      fetchActiveCalls();
    }, 5000); // 5 seconds fallback when socket fails

    return () => clearInterval(interval);
  }, [organizationId, socketConnected]);

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "in-progress":
        return "theme-badge-success";
      case "ringing":
        return "theme-badge-warning";
      case "initiated":
        return "theme-badge-info";
      case "queued":
        return "theme-badge-info";
      default:
        return "theme-badge-neutral";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "in-progress":
        return "In Progress";
      case "ringing":
        return "Ringing";
      case "initiated":
        return "Initiated";
      case "queued":
        return "Queued";
      default:
        return status;
    }
  };

  const isPreviewMode = activeCalls.length >= 5;
  const displayedCalls = isPreviewMode ? activeCalls.slice(0, 5) : activeCalls;

  return (
    <div className="theme-table-card backdrop-blur-xl rounded-3xl overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 theme-table-header">
        <h2
          className="text-lg font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          Active Calls
        </h2>
      </div>

      {/* Preview Mode Notice */}
      {isPreviewMode && (
        <div className="px-6 py-3 theme-badge-info border-b">
          <div className="flex items-center gap-2 text-sm">
            <div
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: "var(--badge-info-text)" }}
            ></div>
            Showing preview mode - Click "View All Calls\" to see all{" "}
            {activeCalls.length} active calls
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="theme-table-header border-b">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider">
                Lead Name
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider">
                Phone Number
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-4 text-left text-sm font-bold uppercase tracking-wider">
                Duration
              </th>
            </tr>
          </thead>
          <tbody
            className="divide-y"
            style={{ borderColor: "var(--table-border)" }}
          >
            {isLoadingCalls ? (
              <>
                {[1, 2, 3].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-8 rounded-xl"
                          style={{ backgroundColor: "var(--table-header-bg)" }}
                        ></div>
                        <div
                          className="h-5 rounded w-32"
                          style={{ backgroundColor: "var(--table-header-bg)" }}
                        ></div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div
                        className="h-10 rounded-lg w-40"
                        style={{ backgroundColor: "var(--table-row-hover)" }}
                      ></div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div
                        className="h-8 rounded-full w-24"
                        style={{ backgroundColor: "var(--table-header-bg)" }}
                      ></div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div
                        className="h-10 rounded-lg w-20 mx-auto"
                        style={{ backgroundColor: "var(--table-row-hover)" }}
                      ></div>
                    </td>
                  </tr>
                ))}
              </>
            ) : displayedCalls.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
                    style={{
                      backgroundColor: "var(--table-header-bg)",
                      boxShadow: "var(--card-shadow)",
                    }}
                  >
                    <Phone
                      className="w-8 h-8"
                      style={{ color: "var(--text-tertiary)" }}
                    />
                  </div>
                  <p
                    className="text-lg font-medium"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    No active calls
                  </p>
                </td>
              </tr>
            ) : (
              displayedCalls.map((call) => (
                <tr
                  key={call.id}
                  className="transition-all duration-200"
                  style={{ backgroundColor: "var(--table-row-even)" }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor =
                      "var(--table-row-hover)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor =
                      "var(--table-row-even)")
                  }
                >
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-8 h-8 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                                   rounded-xl flex items-center justify-center
                                   shadow-[0_4px_12px_rgba(59,130,246,0.2)]"
                      >
                        <User className="w-4 h-4 text-blue-600" />
                      </div>
                      <span
                        className="text-base font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {call.leadName || "Unknown"}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div
                      className="font-mono font-semibold text-base
                                 px-3 py-2 rounded-lg border"
                      style={{
                        color: "var(--text-secondary)",
                        backgroundColor: "var(--table-row-hover)",
                        borderColor: "var(--table-border)",
                      }}
                    >
                      {call.phoneNumber}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-3 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(call.status)}`}
                    >
                      {getStatusText(call.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div
                      className="font-mono font-semibold text-lg
                                 px-3 py-2 rounded-lg border text-center min-w-[80px]"
                      style={{
                        color: "var(--text-secondary)",
                        backgroundColor: "var(--table-row-hover)",
                        borderColor: "var(--table-border)",
                      }}
                    >
                      {call.duration}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 theme-table-header border-t flex items-center justify-between">
        <div
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {isPreviewMode
            ? `Showing ${displayedCalls.length} of ${activeCalls.length} active calls`
            : `Showing ${activeCalls.length} active call${activeCalls.length !== 1 ? "s" : ""}`}
        </div>

        {/* View All Calls Button */}
        {isPreviewMode && onViewAllActiveCalls && (
          <button
            onClick={() => onViewAllActiveCalls(activeCalls)}
            className="theme-btn-primary inline-flex items-center gap-2 px-4 py-2
                     text-sm font-semibold rounded-lg 
                     transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
          >
            <Eye className="w-4 h-4" />
            View All Calls
          </button>
        )}
      </div>
    </div>
  );
}
