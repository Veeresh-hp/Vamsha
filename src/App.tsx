import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppLayout } from './components/AppLayout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, SignUpPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { FamilyTreePage } from './pages/FamilyTreePage';
import { RelationshipFinderPage } from './pages/RelationshipFinderPage';
import { MemberFormPage } from './pages/MemberFormPage';
import { MemberProfilePage } from './pages/MemberProfilePage';
import { EventsRemindersPage, TimelinePage } from './pages/TimelineAndEventsPages';
import { BranchesPage, GalleryPage } from './pages/GalleryAndBranchesPages';
import {
  AdminDashboardPage,
  FamilySettingsPage,
  HeritageReportPage,
  UserManagementPage,
} from './pages/ReportAndSettingsPages';
import { AcceptInvitePage, SharedTreePage } from './pages/SharedTreePage';

const WorkspaceRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F2] text-sm text-[#414845] dark:bg-[#101613] dark:text-[#C1C8C3]">
        Loading Vamsha...
      </div>
    );
  }
  return <AppLayout>{children}</AppLayout>;
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/share/:token" element={<SharedTreePage />} />
          <Route path="/invite/:token" element={<AcceptInvitePage />} />

          <Route path="/dashboard" element={<WorkspaceRoute><DashboardPage /></WorkspaceRoute>} />
          <Route path="/tree" element={<WorkspaceRoute><FamilyTreePage /></WorkspaceRoute>} />
          <Route path="/relationships" element={<WorkspaceRoute><RelationshipFinderPage /></WorkspaceRoute>} />
          <Route path="/members/new" element={<WorkspaceRoute><MemberFormPage mode="add" /></WorkspaceRoute>} />
          <Route path="/members/:memberId/edit" element={<WorkspaceRoute><MemberFormPage mode="edit" /></WorkspaceRoute>} />
          <Route path="/members/:memberId" element={<WorkspaceRoute><MemberProfilePage /></WorkspaceRoute>} />
          <Route path="/timeline" element={<WorkspaceRoute><TimelinePage /></WorkspaceRoute>} />
          <Route path="/gallery" element={<WorkspaceRoute><GalleryPage /></WorkspaceRoute>} />
          <Route path="/branches" element={<WorkspaceRoute><BranchesPage /></WorkspaceRoute>} />
          <Route path="/events" element={<WorkspaceRoute><EventsRemindersPage /></WorkspaceRoute>} />
          <Route path="/report" element={<WorkspaceRoute><HeritageReportPage /></WorkspaceRoute>} />
          <Route path="/settings" element={<WorkspaceRoute><FamilySettingsPage /></WorkspaceRoute>} />
          <Route path="/users" element={<WorkspaceRoute><UserManagementPage /></WorkspaceRoute>} />
          <Route path="/admin" element={<WorkspaceRoute><AdminDashboardPage /></WorkspaceRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
