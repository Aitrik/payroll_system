import { Authenticated, Refine } from "@refinedev/core";
import { DevtoolsPanel, DevtoolsProvider } from "@refinedev/devtools";
import { RefineKbar, RefineKbarProvider } from "@refinedev/kbar";
import routerProvider, {
  CatchAllNavigate,
  DocumentTitleHandler,
  NavigateToResource,
  UnsavedChangesNotifier,
} from "@refinedev/react-router";
import { BrowserRouter, Outlet, Route, Routes } from "react-router-dom";

import "./App.css";
import { Toaster } from "./components/refine-ui/notification/toaster";
import { useNotificationProvider } from "./components/refine-ui/notification/use-notification-provider";
import { ThemeProvider } from "./components/refine-ui/theme/theme-provider";
import { Layout } from "./components/refine-ui/layout/layout";
import { SignInForm } from "./components/refine-ui/form/sign-in-form";
import { SignUpForm } from "./components/refine-ui/form/sign-up-form";
import { authProvider } from "./providers/auth";
import { dataProvider } from "./providers/data";

import Dashboard from "./pages/dashboard/dashboard";
import UsersPage from "./pages/users/users";
import EmployeePage from "./pages/employee/employee";
import AttendancePage from "./pages/attendance/attendance";
import PayrollPage from "./pages/payroll/payroll";
import SalaryStructurePage from "./pages/salary-structure/salary-structure";
import PayrollCalendarPage from "./pages/payroll-calendar/payroll-calendar";
import ReportAnalyticsPage from "./pages/report-analytics/report-analytics";
import SettingsConfigurationPage from "./pages/settings-configuration/settings-configuration";

import {
  Home,
  Users,
  Wallet,
  CalendarDays,
  BarChart3,
  Settings2,
  DollarSign,
  User,
  Layers,
} from "lucide-react";

function App() {
  return (
    <BrowserRouter>
      <RefineKbarProvider>
        <ThemeProvider>
          <DevtoolsProvider>
            <Refine
              authProvider={authProvider}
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
                { name: "dashboard", list: "/", meta: { label: "Dashboard", icon: <Home />, allowedRoles: ["company_admin", "hr", "employee"] } },
                { name: "users", list: "/users", meta: { label: "Users", icon: <Users />, allowedRoles: ["company_admin"] } },
                { name: "employee", list: "/employee", meta: { label: "Employee", icon: <User />, allowedRoles: ["company_admin", "hr"] } },
                { name: "attendance", list: "/attendance", meta: { label: "Attendance", icon: <CalendarDays />, allowedRoles: ["company_admin", "hr", "employee"] } },
                { name: "payroll", list: "/payroll", meta: { label: "Payroll", icon: <DollarSign />, allowedRoles: ["company_admin", "hr"] } },
                { name: "salary-structure", list: "/salary-structure", meta: { label: "Salary Structure", icon: <Layers />, allowedRoles: ["company_admin", "hr"] } },
                { name: "payroll-calendar", list: "/payroll-calendar", meta: { label: "Payroll Calendar", icon: <CalendarDays />, allowedRoles: ["company_admin", "hr"] } },
                { name: "report-analytics", list: "/report-analytics", meta: { label: "Reports & Analytics", icon: <BarChart3 />, allowedRoles: ["company_admin", "hr"] } },
                { name: "settings-configuration", list: "/settings-configuration", meta: { label: "Settings", icon: <Settings2 />, allowedRoles: ["company_admin"] } },
              ]}
            >
              <Routes>
                {/* Protected routes — redirect to /login if not authenticated */}
                <Route
                  element={
                    <Authenticated key="authenticated" fallback={<CatchAllNavigate to="/login" />}>
                      <Layout>
                        <Outlet />
                      </Layout>
                    </Authenticated>
                  }
                >
                  <Route index element={<Dashboard />} />
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/employee" element={<EmployeePage />} />
                  <Route path="/attendance" element={<AttendancePage />} />
                  <Route path="/payroll" element={<PayrollPage />} />
                  <Route path="/salary-structure" element={<SalaryStructurePage />} />
                  <Route path="/payroll-calendar" element={<PayrollCalendarPage />} />
                  <Route path="/report-analytics" element={<ReportAnalyticsPage />} />
                  <Route path="/settings-configuration" element={<SettingsConfigurationPage />} />
                </Route>

                {/* Public routes — redirect to / if already authenticated */}
                <Route
                  element={
                    <Authenticated key="auth-pages" fallback={<Outlet />}>
                      <NavigateToResource />
                    </Authenticated>
                  }
                >
                  <Route path="/login" element={<SignInForm />} />
                  <Route path="/register" element={<SignUpForm />} />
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
    </BrowserRouter>
  );
}

export default App;
