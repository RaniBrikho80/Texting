import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { AuthProvider } from "./components/AuthProvider.tsx";
import { OrganizationProvider } from "./components/OrganizationProvider.tsx";
import { NotificationProvider } from "./components/NotificationSystem.tsx";
import { ThemeProvider } from "./contexts/ThemeContext.tsx";
import { SocketProvider } from "./contexts/SocketContext.tsx";
import { ProtectedRoute } from "./components/ProtectedRoute.tsx";
import { SubscriptionGate } from "./components/subscription/SubscriptionGate.tsx";
import { AnimatePresence } from "framer-motion";

import "./index.css";
import "./styles/design-system.css";

const Login = lazy(() => import("./pages/Login.tsx").then(m => ({ default: m.Login })));
const UserDashboard = lazy(() => import("./pages/UserDashboard.tsx").then(m => ({ default: m.UserDashboard })));
const PotentialDeals = lazy(() => import("./pages/PotentialDeals.tsx").then(m => ({ default: m.PotentialDeals })));
const Scheduler = lazy(() => import("./pages/Scheduler.tsx").then(m => ({ default: m.Scheduler })));
const DocumentCollection = lazy(() => import("./pages/DocumentCollection.tsx").then(m => ({ default: m.DocumentCollection })));
const DutchieConnectPage = lazy(() => import("./pages/DutchieConnectPage.tsx").then(m => ({ default: m.DutchieConnectPage })));
const LoyaltyEnrollmentsPage = lazy(() => import("./pages/LoyaltyEnrollmentsPage.tsx").then(m => ({ default: m.LoyaltyEnrollmentsPage })));
const ReviewBoosterPage = lazy(() => import("./pages/ReviewBoosterPage.tsx").then(m => ({ default: m.ReviewBoosterPage })));
const OrderReadyCurbsidePage = lazy(() => import("./pages/OrderReadyCurbsidePage.tsx").then(m => ({ default: m.OrderReadyCurbsidePage })));
const OutboundCallingPage = lazy(() => import("./pages/OutboundCallingPage.tsx").then(m => ({ default: m.OutboundCallingPage })));
const InboundCallingPage = lazy(() => import("./pages/InboundCallingPage.tsx").then(m => ({ default: m.InboundCallingPage })));
const UserManagementPage = lazy(() => import("./pages/UserManagementPage.tsx").then(m => ({ default: m.UserManagementPage })));
const AdminPanel = lazy(() => import("./pages/AdminPanel.tsx").then(m => ({ default: m.AdminPanel })));
const Agent = lazy(() => import("./components/Agent.tsx").then(m => ({ default: m.Agent })));
const MasterAdminPanel = lazy(() => import("./pages/MasterAdminPanel.tsx"));
const DeveloperPage = lazy(() => import("./pages/DeveloperPage.tsx").then(m => ({ default: m.DeveloperPage })));
const OrganizationSelect = lazy(() => import("./pages/OrganizationSelect.tsx").then(m => ({ default: m.OrganizationSelect })));
const PortalLayout = lazy(() => import("./components/portal/PortalLayout").then(m => ({ default: m.PortalLayout })));
const Pipeline = lazy(() => import("./components/portal/Pipeline").then(m => ({ default: m.Pipeline })));
const MyDay = lazy(() => import("./components/portal/MyDay").then(m => ({ default: m.MyDay })));
const Analytics = lazy(() => import("./components/portal/Analytics").then(m => ({ default: m.Analytics })));
const Settings = lazy(() => import("./components/portal/Settings").then(m => ({ default: m.Settings })));
const OrganizationsList = lazy(() => import("./pages/MasterAdmin/Organizations/OrganizationsList.tsx"));
const CreateOrganizationWizard = lazy(() => import("./pages/MasterAdmin/Organizations/CreateOrganizationWizard.tsx"));
const PromptEngineerWorkspace = lazy(() => import("./pages/PromptEngineerWorkspace.tsx").then(m => ({ default: m.PromptEngineerWorkspace })));
const AgentLibrary = lazy(() => import("./pages/AgentLibrary.tsx").then(m => ({ default: m.AgentLibrary })));
const StaffSupportPortal = lazy(() => import("./pages/StaffSupportPortal.tsx"));
const TextingPage = lazy(() => import("./pages/TextingPage.tsx").then(m => ({ default: m.TextingPage })));

const LoadingFallback = () => (
  <div className="min-h-screen bg-slate-900" />
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <Router>
        <AuthProvider>
          <OrganizationProvider>
            <SocketProvider>
              <NotificationProvider>
                <Suspense fallback={<LoadingFallback />}>
                  <AnimatePresence mode="wait" initial={false}>
                    <Routes>
                      <Route path="/login" element={<Login />} />

                  {/* All protected routes wrapped with SubscriptionGate */}
                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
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
                            <Route
                              path="/"
                              element={<Navigate to="/transfers" replace />}
                            />
                            <Route
                              path="/transfers"
                              element={<UserDashboard />}
                            />
                            <Route path="/agent" element={<Agent />} />
                            <Route
                              path="/potential-deals"
                              element={<PotentialDeals />}
                            />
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
                              path="/texting/conversations"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/dnc"
                              element={<TextingPage />}
                            />
                            <Route
                              path="/texting/settings"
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
                              element={<Navigate to="/master-admin/overview" replace />}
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
                              <Route path="my-day" element={<MyDay />} />
                              <Route path="analytics" element={<Analytics />} />
                            </Route>
                          </Routes>
                        </SubscriptionGate>
                      </ProtectedRoute>
                    }
                  />
                    </Routes>
                  </AnimatePresence>
                </Suspense>
              </NotificationProvider>
            </SocketProvider>
          </OrganizationProvider>
        </AuthProvider>
      </Router>
    </ThemeProvider>
  </StrictMode>,
);
