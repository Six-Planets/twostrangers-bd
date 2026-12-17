import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { FriendsModal } from './components/FriendsModal';
import { VerifiedPerksModal } from './components/VerifiedPerksModal';
import { FaceVerificationModal } from './components/FaceVerificationModal';
import { EarningsWalletModal } from './components/EarningsWalletModal';
import { TrueLoveProfileModal } from './components/TrueLoveProfileModal';
import { HomePage } from './pages/HomePage';
import { HistoryPage } from './pages/HistoryPage';
import { AdminPage } from './pages/AdminPage';
import { HelpPage } from './pages/HelpPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { SafetyPage } from './pages/SafetyPage';
import { TermsPage } from './pages/TermsPage';
import { PrivacyPage } from './pages/PrivacyPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
        </Routes>

        <FriendsModal />
        <VerifiedPerksModal />
        <FaceVerificationModal />
        <EarningsWalletModal />
        <TrueLoveProfileModal />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
