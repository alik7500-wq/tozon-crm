import { ResettlementsPage } from './features/resettlement/ResettlementsPage';
import { ActivityPage } from './features/activity/ActivityPage';
import { RkoBookPage } from './features/finance/RkoBookPage';
import { ContractCongratulationsModal } from './components/sms/ContractCongratulationsModal';
import React from 'react';
import { ConstructionPage } from './features/construction/ConstructionPage';
import { BlockCostsPage } from './features/costs/BlockCostsPage';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './features/auth/AuthContext';
import { I18nProvider } from './context/i18nContext';
import { ProtectedRoute, PermissionGuard } from './features/auth/ProtectedRoute';
import { LoginPage } from './features/auth/LoginPage';
import { MainLayout } from './layouts/MainLayout';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ShowroomPage } from './features/projects/ShowroomPage';
import { ProjectsPage } from './features/projects/ProjectsPage';
import { ProjectDetailPage } from './features/projects/ProjectDetailPage';
import { LeadsPage } from './features/leads/LeadsPage';
import { DealsPage } from './features/deals/DealsPage';
import { PaymentsPage } from './features/payments/PaymentsPage';
import { MessageSettingsPage } from './features/settings/MessageSettingsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ApartmentsPage } from './features/apartments/ApartmentsPage';
import { TasksPage } from './features/tasks/TasksPage';
import { ContractsPage } from './features/contracts/ContractsPage';
import { PaymentCalendarPage } from './features/finance/PaymentCalendarPage';
import { DebtorsPage } from './features/finance/DebtorsPage';
import { IncomePage } from './features/finance/IncomePage';
import { CustomerPkoBookPage } from './features/finance/CustomerPkoBookPage';
import { ExpensesPage } from './features/finance/ExpensesPage';
import { CashflowPage } from './features/finance/CashflowPage';
import { PlanFactPage } from './features/finance/PlanFactPage';
import { MarketingCommissionsPage } from './features/finance/MarketingCommissionsPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import { UsersPage } from './features/users/UsersPage';
import { AutomationPage } from './features/automation/AutomationPage';
import { InstagramInboxPage } from './features/instagram/InstagramInboxPage';
import { ClientsPage } from './features/crm/ClientsPage';
import BuyerInvitationsPage from './features/buyer/BuyerInvitationsPage';
import { SmsNotificationsPage } from './features/crm/SmsNotificationsPage';
import { SmsTemplatesPage } from './features/crm/SmsTemplatesPage';
import { AnalyticsOnePage } from './features/analytics/AnalyticsOnePage';
import { AnalyticsTwoPage } from './features/analytics/AnalyticsTwoPage';
import { AnalyticsThreePage } from './features/analytics/AnalyticsThreePage';
import { SalesAnalyticsPage } from './features/analytics/SalesAnalyticsPage';
import { ApartmentSalesReportPage } from './features/analytics/ApartmentSalesReportPage';
import { MarketingDashboardPage } from './features/marketing/MarketingDashboardPage';
import { ErrorBoundary } from './components/ErrorBoundary';
const BuyerEntryPage=React.lazy(()=>import('./features/buyer/BuyerEntryPage'));
const PrivacyPolicyPage=React.lazy(()=>import('./features/legal/PrivacyPolicyPage'));
const FinancialAnalyticsPreview=React.lazy(()=>import('./features/marketing/components/FinancialAnalyticsSection'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  // Buyer entry & public Privacy Policy run without employee auth refresh, CRM layout, API calls or cookies.
  const normalizedPath = window.location.pathname.replace(/\/$/, '');
  if(normalizedPath==='/buyer')return <ErrorBoundary><React.Suspense fallback={<p role="status">TOZON…</p>}><BuyerEntryPage/></React.Suspense></ErrorBoundary>;
  if(normalizedPath==='/privacy-policy')return <ErrorBoundary><React.Suspense fallback={<p role="status">TOZON PLAZA…</p>}><PrivacyPolicyPage/></React.Suspense></ErrorBoundary>;
  if(import.meta.env.DEV && normalizedPath==='/sandbox-financial-preview')return <ErrorBoundary><div className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-7xl"><React.Suspense fallback={<p role="status">Loading Sandbox…</p>}><FinancialAnalyticsPreview/></React.Suspense></div></div></ErrorBoundary>;
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <AuthProvider>
            <BrowserRouter>
              <ContractCongratulationsModal />
              <Routes>
              {/* Public routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/privacy-policy" element={<React.Suspense fallback={<p role="status">TOZON PLAZA…</p>}><PrivacyPolicyPage /></React.Suspense>} />

              {/* Protected CRM routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/projects/showroom" element={<PermissionGuard requiredPermission="inventory.view"><ShowroomPage /></PermissionGuard>} />
                <Route element={<MainLayout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:id" element={<ProjectDetailPage />} />
                  <Route path="/apartments" element={<ApartmentsPage />} />
                  <Route path="/leads" element={<LeadsPage />} />
                  <Route path="/instagram/inbox" element={<InstagramInboxPage />} />
                  <Route path="/pipeline" element={<Navigate to="/leads" replace />} />
                  <Route path="/clients" element={<ClientsPage />} />
                  <Route path="/settings/messages" element={<PermissionGuard requiredPermission="settings.manage"><MessageSettingsPage /></PermissionGuard>} />
                  <Route path="/crm/buyer-invitations" element={<PermissionGuard requiredPermission="automation.manage"><BuyerInvitationsPage /></PermissionGuard>} />
                  <Route path="/crm/sms-notifications" element={<SmsNotificationsPage />} />
                  <Route path="/crm/sms-templates" element={<SmsTemplatesPage />} />
                  <Route path="/tasks" element={<TasksPage />} />
                  <Route path="/deals" element={<DealsPage />} />
                  <Route path="/contracts" element={<ContractsPage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/payments/plan-fact" element={<PlanFactPage />} />
                  <Route path="/payments/fact" element={<PlanFactPage />} />
                  <Route path="/payments/income-orders" element={<IncomePage />} />
                  <Route path="/payments/expense-orders" element={<ExpensesPage />} />
                  <Route path="/finance/construction" element={<ConstructionPage />} />
                  <Route path="/finance/costs" element={<PermissionGuard requiredPermission="finance.costs"><BlockCostsPage /></PermissionGuard>} />
                  <Route path="/finance/calendar" element={<PaymentCalendarPage />} />
                  <Route path="/finance/debtors" element={<DebtorsPage />} />
                  <Route path="/finance/income" element={<IncomePage />} />
                  <Route path="/finance/customer-pko-book" element={<PermissionGuard requiredPermission="finance.payments"><CustomerPkoBookPage /></PermissionGuard>} />
                  <Route path="/finance/rko-book" element={<PermissionGuard requiredPermission="finance.expenses"><RkoBookPage /></PermissionGuard>} />
                  <Route path="/finance/expenses" element={<ExpensesPage />} />
                  <Route path="/finance/cashflow" element={<CashflowPage />} />
                  <Route path="/finance/marketing-commissions" element={<MarketingCommissionsPage />} />
                  <Route path="/resettlements" element={<ResettlementsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/analytics/apartment-sales" element={<ApartmentSalesReportPage />} />
                  <Route path="/analytics/1" element={<AnalyticsOnePage />} />
                  <Route path="/analytics/2" element={<AnalyticsTwoPage />} />
                  <Route path="/analytics/3" element={<AnalyticsThreePage />} />
                  <Route path="/analytics/sales" element={<SalesAnalyticsPage />} />
                  <Route
                    path="/marketing"
                    element={
                      <PermissionGuard requiredPermission="marketing.view">
                        <MarketingDashboardPage />
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/automation"
                    element={
                      <PermissionGuard requiredPermission="automation.manage">
                        <AutomationPage />
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/crm-rules"
                    element={
                      <PermissionGuard requiredPermission="automation.manage">
                        <AutomationPage initialTab="CRM_RULES" />
                      </PermissionGuard>
                    }
                  />
                  <Route path="/activity" element={<ActivityPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route
                    path="/users"
                    element={
                      <PermissionGuard requiredPermission="users.manage">
                        <UsersPage />
                      </PermissionGuard>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <PermissionGuard requiredPermission="settings.manage">
                        <SettingsPage />
                      </PermissionGuard>
                    }
                  />
                </Route>
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  </ErrorBoundary>
  );

}

export default App;
