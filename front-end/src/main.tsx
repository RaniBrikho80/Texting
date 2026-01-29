import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { preloadCriticalImages } from "./lib/imagePreloader";

preloadCriticalImages();
import { SubscriptionGate } from "./components/subscription/SubscriptionGate.tsx";
import { TermsGate } from "./components/legal/TermsGate.tsx";
import { UserDashboard } from "./pages/UserDashboard.tsx";
import { PotentialDeals } from "./pages/PotentialDeals.tsx";
import { Clients } from "./pages/Clients.tsx";
import { Scheduler } from "./pages/Scheduler.tsx";
import { DocumentCollection } from "./pages/DocumentCollection.tsx";
import { DutchieConnectPage } from "./pages/DutchieConnectPage.tsx";
import { LoyaltyEnrollmentsPage } from "./pages/LoyaltyEnrollmentsPage.tsx";
import { ReviewBoosterPage } from "./pages/ReviewBoosterPage.tsx";
import { OrderReadyCurbsidePage } from "./pages/OrderReadyCurbsidePage.tsx";
import { OutboundCallingPage } from "./pages/OutboundCallingPage.tsx";
import { InboundCallingPage } from "./pages/InboundCallingPage.tsx";
import { UserManagementPage } from "./pages/UserManagementPage.tsx";
import { AdminPanel } from "./pages/AdminPanel.tsx";
import { Agent } from "./components/Agent.tsx";
import { Login } from "./pages/Login.tsx";
import { AuthProvider } from "./components/AuthProvider.tsx";
import MasterAdminPanel from "./pages/MasterAdminPanel.tsx";
import { ProtectedRoute } from "./components/ProtectedRoute.tsx";
import { DeveloperPage } from "./pages/DeveloperPage.tsx";
import { OrganizationProvider } from "./components/OrganizationProvider.tsx";
import { AnimatePresence } from "framer-motion";
import { OrganizationSelect } from "./pages/OrganizationSelect.tsx";
import { PortalLayout } from "./components/portal/PortalLayout";
import { Pipeline } from "./components/portal/Pipeline";
import { MyDay } from "./components/portal/MyDay";
import { Analytics } from "./components/portal/Analytics";

import { Settings } from "./components/portal/Settings";
import { CRM } from "./pages/CRM";
import { InboundLeads } from "./pages/InboundLeads";

import OrganizationsList from "./pages/MasterAdmin/Organizations/OrganizationsList.tsx";
import CreateOrganizationWizard from "./pages/MasterAdmin/Organizations/CreateOrganizationWizard.tsx";
import { PromptEngineerWorkspace } from "./pages/PromptEngineerWorkspace.tsx";
import { AgentLibrary } from "./pages/AgentLibrary.tsx";
import { NotificationProvider } from "./components/NotificationSystem.tsx";
import StaffSupportPortal from "./pages/StaffSupportPortal.tsx";
import { ThemeProvider } from "./contexts/ThemeContext.tsx";
import { StaffNotificationProvider } from "./contexts/StaffNotificationContext.tsx";
import { WizardNavigationProvider } from "./contexts/WizardNavigationContext.tsx";
import { TextingPage } from "./pages/TextingPage.tsx";
import UserProfile from "./pages/UserProfile.tsx";
import { EmployeesPage } from "./pages/EmployeesPage.tsx";

import "./index.css";
import "./styles/design-system.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <Router>
        <AuthProvider>
          <OrganizationProvider>
            <NotificationProvider>
              <StaffNotificationProvider>
              <WizardNavigationProvider>
              <AnimatePresence mode="wait" initial={false}>
                <Routes>
                  <Route path="/login" element={<Login />} />

                  {/* All protected routes wrapped with TermsGate and SubscriptionGate */}
                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
                        <TermsGate>
                          <SubscriptionGate
                            onSubscriptionComplete={() =>
                              window.location.reload()
                            }
                          >
                          <Routes>
                            <Route
                              path="/select-org"
                              element={<OrganizationSelect />}
                            />
                            <Route
                              path="/prompt-engineer"
                              element={<PromptEngineerWorkspace />}
                            />
                            <Route
                              path="/staff-support"
                              element={<StaffSupportPortal />}
                            />
                            <Route
                              path="/agent-library"
                              element={<AgentLibrary />}
                            />
                            <Route path="/profile" element={<UserProfile />} />
                            <Route
                              path="/"
                              element={<Navigate to="/dashboard" replace />}
                            />
                            <Route
                              path="/dashboard"
                              element={<UserDashboard />}
                            />
                            <Route path="/agent" element={<Agent />} />
                            <Route
                              path="/potential-deals"
                              element={<PotentialDeals />}
                            />
                            <Route path="/clients" element={<Clients />} />
                            <Route path="/employees" element={<EmployeesPage />} />
                            <Route path="/scheduler" element={<Scheduler />} />
                            <Route
                              path="/document-collection"
                              element={<DocumentCollection />}
                            />
                            <Route
                              path="/dutchie-connect"
                              element={<DutchieConnectPage />}
                            />
                            <Route
                              path="/loyalty-enrollments"
                              element={<LoyaltyEnrollmentsPage />}
                            />
                            <Route
                              path="/review-booster"
                              element={<ReviewBoosterPage />}
                            />
                            <Route
                              path="/ai-receptionists"
                              element={<InboundCallingPage />}
                            />
                            <Route
                              path="/agentic-calling/outbound"
                              element={<OutboundCallingPage />}
                            />
                            <Route
                              path="/agentic-calling/inbound"
                              element={<InboundCallingPage />}
                            />
                            <Route
                              path="/texting"
                              element={
                                <Navigate to="/texting/campaigns" replace />
                              }
                            />
                            <Route
                              path="/texting/campaigns"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/campaigns/drip"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/campaigns/ai-journeys"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/conversations"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/schedule"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/settings"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/settings/dnc"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/analytics"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/order-ready-curbside"
                              element={<OrderReadyCurbsidePage />}
                            />
                            <Route
                              path="/users"
                              element={<UserManagementPage />}
                            />
                            <Route
                              path="/developer"
                              element={<DeveloperPage />}
                            />
                            <Route
                              path="/master-admin"
                              element={
                                <Navigate to="/master-admin/overview" replace />
                              }
                            />
                            <Route
                              path="/master-admin/*"
                              element={<MasterAdminPanel />}
                            />
                            <Route path="/admin" element={<AdminPanel />} />
                            <Route
                              path="/admin/master-organizations"
                              element={<OrganizationsList />}
                            />
                            <Route
                              path="/admin/master-organizations/new"
                              element={<CreateOrganizationWizard />}
                            />
                            <Route path="/portal" element={<PortalLayout />}>
                              <Route index element={<Pipeline />} />
                              <Route path="crm" element={<CRM />} />
                              <Route path="my-day" element={<MyDay />} />
                              <Route path="analytics" element={<Analytics />} />
                              <Route path="inbound-leads" element={<InboundLeads />} />
                            </Route>
                          </Routes>
                          </SubscriptionGate>
                        </TermsGate>
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </AnimatePresence>
              </WizardNavigationProvider>
              </StaffNotificationProvider>
              </NotificationProvider>
          </OrganizationProvider>
        </AuthProvider>
      </Router>
    </ThemeProvider>
  </StrictMode>,
);
