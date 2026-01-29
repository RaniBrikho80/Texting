import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  Activity,
  Building2,
  DollarSign,
  Settings,
  Database,
  Server,
  Menu,
  X,
  Home,
  Plus,
  BarChart3,
  PhoneCall,
  Users,
  PhoneForwarded,
  PhoneIncoming,
  Phone,
  MessageSquare,
  Tag,
  CheckCircle2,
  Mail,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { ThemeToggle } from "../components/ThemeToggle";
import SystemOverview from "./MasterAdmin/Dashboard/SystemOverview";
import OrganizationsList from "./MasterAdmin/Organizations/OrganizationsList";
import CreateOrganizationWizard from "./MasterAdmin/Organizations/CreateOrganizationWizard";
import OrganizationApprovals from "./MasterAdmin/Organizations/OrganizationApprovals";
import ServerAnalytics from "./MasterAdmin/Analytics/ServerAnalytics";
import LiveCampaignMonitor from "./MasterAdmin/Analytics/LiveCampaignMonitor";
import CampaignManagement from "./MasterAdmin/Campaigns/CampaignManagement";
import ReceptionistManagement from "./MasterAdmin/Receptionists/ReceptionistManagement";
import SystemUsersManager from "./MasterAdmin/Users/SystemUsersManager";
import TransferEventLogsDashboard from "./MasterAdmin/Telephony/TransferEventLogsDashboard";
import CPSManagement from "./MasterAdmin/Telephony/CPSManagement";
import CallTransferMetrics from "./MasterAdmin/Telephony/CallTransferMetrics";
import DIDManager from "../components/admin/DIDManager";
import AITextingOversight from "./MasterAdmin/Texting/AITextingOversight";
import PromotionalCodesManager from "./MasterAdmin/Billing/PromotionalCodesManager";
import BillingManagement from "./MasterAdmin/Billing/BillingManagement";
import TestEmailPanel from "./MasterAdmin/Notifications/TestEmailPanel";

interface SidebarItem {
  id: string;
  label: string;
  icon: any;
  description: string;
  color: string;
  section:
    | "dashboard"
    | "organizations"
    | "agent-management"
    | "analytics"
    | "system"
    | "users"
    | "telephony"
    | "texting";
}

const sidebarItems: SidebarItem[] = [
  // Dashboard Section
  {
    id: "overview",
    label: "System Overview",
    icon: Activity,
    description: "Master control center",
    color: "purple",
    section: "dashboard",
  },
  // Organizations Section
  {
    id: "organizations",
    label: "Organizations",
    icon: Building2,
    description: "Manage all organizations",
    color: "blue",
    section: "organizations",
  },
  {
    id: "create-org",
    label: "Create Organization",
    icon: Plus,
    description: "Add new organization",
    color: "green",
    section: "organizations",
  },
  {
    id: "org-approvals",
    label: "Organization Approvals",
    icon: CheckCircle2,
    description: "Approve pending orgs & enterprise inquiries",
    color: "amber",
    section: "organizations",
  },
  // Agent Management Section
  {
    id: "campaigns",
    label: "Campaigns",
    icon: PhoneCall,
    description: "Manage campaign assignments",
    color: "purple",
    section: "agent-management",
  },
  {
    id: "receptionists",
    label: "Receptionists",
    icon: PhoneIncoming,
    description: "Manage receptionist assignments",
    color: "violet",
    section: "agent-management",
  },
  // AI Texting Section
  {
    id: "texting-oversight",
    label: "AI Texting Oversight",
    icon: MessageSquare,
    description: "Manage drip approvals and compliance",
    color: "emerald",
    section: "texting",
  },
  // User Management Section
  {
    id: "users",
    label: "Users",
    icon: Users,
    description: "Manage user accounts and roles",
    color: "indigo",
    section: "users",
  },
  // Analytics Section
  {
    id: "live-monitor",
    label: "Live Campaign Monitor",
    icon: Activity,
    description: "Real-time campaign tracking",
    color: "purple",
    section: "analytics",
  },
  {
    id: "analytics",
    label: "Server Analytics",
    icon: BarChart3,
    description: "System-wide metrics",
    color: "yellow",
    section: "analytics",
  },
  {
    id: "billing",
    label: "Billing Overview",
    icon: DollarSign,
    description: "Revenue and subscriptions",
    color: "emerald",
    section: "analytics",
  },
  {
    id: "promo-codes",
    label: "Promotional Codes",
    icon: Tag,
    description: "Manage promo codes",
    color: "amber",
    section: "analytics",
  },
  // System Section
  {
    id: "database",
    label: "Database Manager",
    icon: Database,
    description: "Manage database and backups",
    color: "cyan",
    section: "system",
  },
  {
    id: "servers",
    label: "Server Status",
    icon: Server,
    description: "Infrastructure monitoring",
    color: "pink",
    section: "system",
  },
  {
    id: "settings",
    label: "System Settings",
    icon: Settings,
    description: "Global configuration",
    color: "slate",
    section: "system",
  },
  // Telephony Section
  {
    id: "did-management",
    label: "DID Management",
    icon: Phone,
    description: "Manage phone numbers across all accounts",
    color: "blue",
    section: "telephony",
  },
  {
    id: "transfer-logs",
    label: "Transfer Event Logs",
    icon: PhoneForwarded,
    description: "Monitor call transfers",
    color: "violet",
    section: "telephony",
  },
  {
    id: "cps-management",
    label: "CPS Management",
    icon: Activity,
    description: "Manage calls-per-second limits",
    color: "orange",
    section: "telephony",
  },
  {
    id: "test-emails",
    label: "Test Emails",
    icon: Mail,
    description: "Test notification email templates",
    color: "cyan",
    section: "system",
  },
  {
    id: "call-transfer-metrics",
    label: "Call Transfer Metrics",
    icon: BarChart3,
    description: "Analyze call transfers with dual recordings",
    color: "purple",
    section: "telephony",
  },
];

const SECTION_ROUTES: { id: string; path: string }[] = [
  { id: "create-org", path: "/master-admin/organizations/create" },
  { id: "org-approvals", path: "/master-admin/organizations/approvals" },
  { id: "organizations", path: "/master-admin/organizations" },
  { id: "live-monitor", path: "/master-admin/analytics/live-monitor" },
  { id: "analytics", path: "/master-admin/analytics/server" },
  { id: "billing", path: "/master-admin/analytics/billing" },
  { id: "promo-codes", path: "/master-admin/analytics/promo-codes" },
  { id: "database", path: "/master-admin/system/database" },
  { id: "servers", path: "/master-admin/system/servers" },
  { id: "settings", path: "/master-admin/system/settings" },
  { id: "did-management", path: "/master-admin/telephony/did-management" },
  { id: "transfer-logs", path: "/master-admin/telephony/transfer-logs" },
  { id: "cps-management", path: "/master-admin/telephony/cps-management" },
  {
    id: "call-transfer-metrics",
    path: "/master-admin/telephony/call-transfer-metrics",
  },
  { id: "texting-oversight", path: "/master-admin/texting/oversight" },
  { id: "overview", path: "/master-admin/overview" },
  { id: "campaigns", path: "/master-admin/campaigns" },
  { id: "receptionists", path: "/master-admin/receptionists" },
  { id: "users", path: "/master-admin/users" },
  { id: "test-emails", path: "/master-admin/system/test-emails" },
];

const pathToSection = (pathname: string): string => {
  const route = SECTION_ROUTES.find((r) => pathname.startsWith(r.path));
  return route ? route.id : "overview";
};

const sectionToPath = (sectionId: string): string => {
  const route = SECTION_ROUTES.find((r) => r.id === sectionId);
  return route ? route.path : "/master-admin/overview";
};

const MasterAdminPanel: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isMasterAdmin, loading: authLoading, adminLoading } = useAuth();
  const [activeSection, setActiveSection] = useState(() =>
    pathToSection(location.pathname),
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Combined loading state - must wait for both auth AND admin status to be resolved
  const isLoading = authLoading || adminLoading;

  useEffect(() => {
    // Sync activeSection with URL pathname
    const sectionFromPath = pathToSection(location.pathname);
    if (sectionFromPath !== activeSection) {
      setActiveSection(sectionFromPath);
    }
  }, [location.pathname]);

  useEffect(() => {
    // Redirect if not master admin - only after BOTH auth and admin loading are complete
    if (!isLoading && !isMasterAdmin) {
      navigate("/select-org");
    }
  }, [isMasterAdmin, isLoading, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center admin-surface">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
      </div>
    );
  }

  if (!isMasterAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center admin-surface">
        <div className="text-center">
          <Shield className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-theme-primary mb-2">Access Denied</h2>
          <p className="text-theme-secondary mb-6">
            Master Admin privileges required
          </p>
          <button
            onClick={() => navigate("/")}
            className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl transition-colors"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeSection) {
      case "overview":
        return <SystemOverview />;
      case "organizations":
        return (
          <OrganizationsList
            onNavigateToCreateOrg={() =>
              navigate("/master-admin/organizations/create")
            }
          />
        );
      case "create-org":
        return <CreateOrganizationWizard />;
      case "org-approvals":
        return <OrganizationApprovals />;
      case "campaigns":
        return <CampaignManagement />;
      case "receptionists":
        return <ReceptionistManagement />;
      case "texting-oversight":
        return <AITextingOversight />;
      case "users":
        return <SystemUsersManager />;
      case "live-monitor":
        return <LiveCampaignMonitor />;
      case "analytics":
        return <ServerAnalytics />;
      case "billing":
        return <BillingManagement />;
      case "promo-codes":
        return <PromotionalCodesManager />;
      case "database":
        return <DatabaseManager />;
      case "servers":
        return <ServerStatus />;
      case "settings":
        return <SystemSettings />;
      case "did-management":
        return <DIDManager />;
      case "transfer-logs":
        return <TransferEventLogsDashboard />;
      case "cps-management":
        return <CPSManagement />;

      case "test-emails":
        return <TestEmailPanel />;

      case "call-transfer-metrics":
        return <CallTransferMetrics />;

      default:
        return <SystemOverview />;
    }
  };

  const getSectionItems = (section: string) => {
    return sidebarItems.filter((item) => item.section === section);
  };

  return (
    <div className="min-h-screen admin-surface">
      {/* Sidebar */}
      <motion.aside
        initial={{ x: -300 }}
        animate={{ x: 0 }}
        className={`fixed top-0 left-0 h-screen admin-card backdrop-blur-xl admin-border border-r z-40 transition-all duration-300 flex flex-col ${
          isSidebarCollapsed ? "w-20" : "w-72"
        } hidden lg:block`}
      >
        {/* Logo Section */}
        <div className="p-6 admin-border border-b shrink-0">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="absolute inset-0 bg-purple-600 blur-xl opacity-50 dark:opacity-50" />
              <Shield className="w-10 h-10 text-purple-500 relative" />
            </div>
            {!isSidebarCollapsed && (
              <div>
                <h1 className="text-xl font-bold text-theme-primary">Master Admin</h1>
                <p className="text-xs text-theme-secondary">lojiq Control Panel</p>
              </div>
            )}
          </div>
        </div>

        {/* Navigation */}
        <div
          className="flex-1 overflow-y-auto py-4"
          style={{ maxHeight: "calc(100vh - 100px)" }}
        >
          {/* Dashboard Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Dashboard
              </p>
            </div>
          )}
          {getSectionItems("dashboard").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* Organizations Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Organizations
              </p>
            </div>
          )}
          {getSectionItems("organizations").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* Agent Management Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Agent Management
              </p>
            </div>
          )}
          {getSectionItems("agent-management").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* AI Texting Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                AI Texting
              </p>
            </div>
          )}
          {getSectionItems("texting").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* User Management Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Users
              </p>
            </div>
          )}
          {getSectionItems("users").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* Analytics Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Analytics
              </p>
            </div>
          )}
          {getSectionItems("analytics").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* System Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                System
              </p>
            </div>
          )}
          {getSectionItems("system").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}

          {/* Telephony Section */}
          {!isSidebarCollapsed && (
            <div className="px-4 py-2 mt-4">
              <p className="text-xs font-semibold text-theme-tertiary uppercase tracking-wider">
                Telephony
              </p>
            </div>
          )}
          {getSectionItems("telephony").map((item) => (
            <SidebarButton
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isSidebarCollapsed}
              onClick={() => navigate(sectionToPath(item.id))}
            />
          ))}
        </div>

        {/* Collapse Button */}
        <div className="p-4 admin-border border-t">
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="w-full flex items-center justify-center p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <Menu className="w-5 h-5 text-theme-secondary" />
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <div
        className={`transition-all duration-300 ${isSidebarCollapsed ? "lg:ml-20" : "lg:ml-72"}`}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-30 admin-card backdrop-blur-xl admin-border border-b">
          <div className="flex items-center justify-between p-4">
            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Menu className="w-6 h-6 text-theme-secondary" />
            </button>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Theme Toggle and Exit Button */}
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <button
                onClick={() => navigate("/select-org")}
                className="flex items-center gap-2 px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-theme-primary rounded-xl transition-colors"
              >
                <Home className="w-5 h-5" />
                <span className="hidden sm:block">Exit Master Admin</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              {renderContent()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 admin-modal backdrop-blur-xl">
          <div className="p-4">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-theme-primary">
                Master Admin Menu
              </h2>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-6 h-6 text-theme-secondary" />
              </button>
            </div>
            <div className="space-y-2">
              {sidebarItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    navigate(sectionToPath(item.id));
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl transition-all ${
                    activeSection === item.id
                      ? "bg-purple-600 text-white"
                      : "hover:bg-slate-200 dark:hover:bg-slate-800 text-theme-secondary"
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <div className="text-left">
                    <p className="font-medium">{item.label}</p>
                    <p className="text-xs opacity-75">{item.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Sidebar Button Component
const SidebarButton: React.FC<{
  item: SidebarItem;
  isActive: boolean;
  isCollapsed: boolean;
  onClick: () => void;
}> = ({ item, isActive, isCollapsed, onClick }) => {
  const Icon = item.icon;

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 mx-2 my-1 rounded-xl transition-all ${
        isActive
          ? `bg-gradient-to-r from-${item.color}-500/20 to-${item.color}-600/20 text-theme-primary border border-${item.color}-500/50`
          : "hover:bg-slate-200 dark:hover:bg-slate-800 text-theme-secondary hover:text-theme-primary"
      }`}
    >
      <Icon
        className={`w-5 h-5 flex-shrink-0 ${isActive ? `text-${item.color}-400` : ""}`}
      />
      {!isCollapsed && (
        <div className="text-left">
          <p className="font-medium text-sm">{item.label}</p>
          <p className="text-xs opacity-75">{item.description}</p>
        </div>
      )}
    </motion.button>
  );
};

// Placeholder Components - These will be replaced with real implementations

const DatabaseManager = () => (
  <div className="text-white">
    <h2 className="text-3xl font-bold mb-4">Database Manager</h2>
    <p className="text-slate-400">
      Database manager implementation coming soon...
    </p>
  </div>
);

const ServerStatus = () => (
  <div className="text-white">
    <h2 className="text-3xl font-bold mb-4">Server Status</h2>
    <p className="text-slate-400">
      Server status implementation coming soon...
    </p>
  </div>
);

const SystemSettings = () => (
  <div className="text-white">
    <h2 className="text-3xl font-bold mb-4">System Settings</h2>
    <p className="text-slate-400">
      System settings implementation coming soon...
    </p>
  </div>
);

export default MasterAdminPanel;
