import { GitHubBanner, Refine, WelcomePage } from "@refinedev/core";
import { DevtoolsPanel, DevtoolsProvider } from "@refinedev/devtools";
import { RefineKbar, RefineKbarProvider } from "@refinedev/kbar";
import Dashboard from "./pages/dashboard/dashboard";

import routerProvider, {
  DocumentTitleHandler,
  UnsavedChangesNotifier,
} from "@refinedev/react-router";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";
import "./App.css";
import { Toaster } from "./components/refine-ui/notification/toaster";
import { useNotificationProvider } from "./components/refine-ui/notification/use-notification-provider";
import { ThemeProvider } from "./components/refine-ui/theme/theme-provider";
import { dataProvider } from "./providers/data";
import { Home, Users, Wallet, CalendarDays, BarChart3, Settings2, DollarSign, User } from "lucide-react";
import { Layout } from "./components/refine-ui/layout/layout";
import UsersPage from "./pages/users/users";
import EmployeePage from "./pages/employee/employee";
import AttendancePage from "./pages/attendance/attendance";
import PayrollPage from "./pages/payroll/payroll";
import PayrollCalendarPage from "./pages/payroll-calendar/payroll-calendar";
import ReportAnalyticsPage from "./pages/report-analytics/report-analytics";
import SettingsConfigurationPage from "./pages/settings-configuration/settings-configuration";

function App() {
  return (
    <BrowserRouter>
      <RefineKbarProvider>
        <ThemeProvider>
          <DevtoolsProvider>
            <Refine
              dataProvider={dataProvider}
              notificationProvider={useNotificationProvider()}
              routerProvider={routerProvider}
              options={{
                syncWithLocation: true,
                warnWhenUnsavedChanges: true,
                projectId: "iFGx6D-MlAgZ4-gqE014",
                title: { text: "Kompkons Payroll System", icon: <Wallet className="w-5 h-5" /> },
              }}
              resources={[
                { name: "dashboard", list: "/", meta: { label: "Dashboard", icon: <Home /> } },
                { name: "users", list: "/users", meta: { label: "Users", icon: <Users /> } },
                { name: "employee", list: "/employee", meta: { label: "Employee", icon: <User /> } },
                { name: "attendance", list: "/attendance", meta: { label: "Attendance", icon: <CalendarDays /> } },
                { name: "payroll", list: "/payroll", meta: { label: "Payroll", icon: <DollarSign /> } },
                { name: "payroll-calendar", list: "/payroll-calendar", meta: { label: "Payroll calendar", icon: <CalendarDays /> } },
                { name: "report-analytics", list: "/report-analytics", meta: { label: "Report and Analytics", icon: <BarChart3 /> } },
                { name: "settings-configuration", list: "/settings-configuration", meta: { label: "Settings & Configuration", icon: <Settings2 /> } },
              ]}
            >
              <Routes>
                <Route element={
                  <Layout>
                    <Outlet />
                  </Layout>
                }>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/employee" element={<EmployeePage />} />
                  <Route path="/attendance" element={<AttendancePage />} />
                  <Route path="/payroll" element={<PayrollPage />} />
                  <Route path="/payroll-calendar" element={<PayrollCalendarPage />} />
                  <Route path="/report-analytics" element={<ReportAnalyticsPage />} />
                  <Route path="/settings-configuration" element={<SettingsConfigurationPage />} />
                </Route>

              </Routes>

              <Toaster />
              <RefineKbar />
              <UnsavedChangesNotifier />
              <DocumentTitleHandler />
            </Refine>
          </DevtoolsProvider>
        </ThemeProvider>
      </RefineKbarProvider>
    </BrowserRouter >
  );
}

export default App;
