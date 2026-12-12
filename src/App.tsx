import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useThemeSync } from './hooks';
import { AppShellLayout, PublicLayout } from './layouts';
import {
  AcademyPage,
  DashboardPage,
  DevicesPage,
  DocumentationPage,
  ForgotPasswordPage,
  GponStudioPage,
  LabsPage,
  LandingPage,
  LoginPage,
  MonitoringPage,
  ProfilePage,
  ProjectsPage,
  ResetPasswordPage,
  SettingsPage,
  SignupPage,
  SimulationPage,
  TemplatesPage,
  ToolkitPage,
  TroubleshootingPage,
  WorkspacePage,
} from './pages';
import { useLearningStore, useProjectsStore } from './store';

function AppRoutes() {
  useThemeSync();
  const hydrateFromStorage = useProjectsStore((state) => state.hydrateFromStorage);
  const hydrateLearningFromIndexedDb = useLearningStore(
    (state) => state.hydrateLearningFromIndexedDb,
  );

  useEffect(() => {
    void hydrateFromStorage();
    void hydrateLearningFromIndexedDb();
  }, [hydrateFromStorage, hydrateLearningFromIndexedDb]);

  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
      </Route>

      <Route path="login" element={<LoginPage />} />
      <Route path="signup" element={<SignupPage />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="reset-password" element={<ResetPasswordPage />} />

      <Route element={<AppShellLayout />}>
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="workspace" element={<WorkspacePage />} />
        <Route path="devices" element={<DevicesPage />} />
        <Route path="templates" element={<TemplatesPage />} />
        <Route path="simulation" element={<SimulationPage />} />
        <Route path="monitoring" element={<MonitoringPage />} />
        <Route path="gpon" element={<GponStudioPage />} />
        <Route path="academy" element={<AcademyPage />} />
        <Route path="labs" element={<LabsPage initialMode="guided" />} />
        <Route path="challenges" element={<LabsPage initialMode="challenge" />} />
        <Route path="troubleshooting" element={<TroubleshootingPage />} />
        <Route path="tools" element={<ToolkitPage />} />
        <Route path="docs" element={<DocumentationPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
