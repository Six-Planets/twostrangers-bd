import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { FriendsModal } from './components/FriendsModal';
import { NeedVerificationModal } from './components/NeedVerificationModal';
import { HomePage } from './pages/HomePage';

const VerifiedPerksModal = lazy(() =>
  import('./components/VerifiedPerksModal').then((m) => ({ default: m.VerifiedPerksModal }))
);
const FaceVerificationModal = lazy(() =>
  import('./components/FaceVerificationModal').then((m) => ({ default: m.FaceVerificationModal }))
);
const EarningsWalletModal = lazy(() =>
  import('./components/EarningsWalletModal').then((m) => ({ default: m.EarningsWalletModal }))
);
const TrueLoveProfileModal = lazy(() =>
  import('./components/TrueLoveProfileModal').then((m) => ({ default: m.TrueLoveProfileModal }))
);
const ShopModal = lazy(() =>
  import('./components/ShopModal').then((m) => ({ default: m.ShopModal }))
);

const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const HelpPage = lazy(() =>
  import('./pages/HelpPage').then((m) => ({ default: m.HelpPage }))
);
const FeedbackPage = lazy(() =>
  import('./pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage }))
);
const SafetyPage = lazy(() =>
  import('./pages/SafetyPage').then((m) => ({ default: m.SafetyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage }))
);
const BangladeshSeoPage = lazy(() =>
  import('./pages/BangladeshSeoPage').then((m) => ({ default: m.BangladeshSeoPage }))
);
const MatrimonialPage = lazy(() =>
  import('./pages/MatrimonialPage').then((m) => ({ default: m.MatrimonialPage }))
);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppProvider>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/feedback" element={<FeedbackPage />} />
            <Route path="/safety" element={<SafetyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/matrimonial" element={<MatrimonialPage />} />
            <Route path="/2-strangers-bd" element={<BangladeshSeoPage topic="2-strangers-bd" />} />
            <Route
              path="/bangladesh-stranger-chat"
              element={<BangladeshSeoPage topic="bangladesh-stranger-chat" />}
            />
            <Route
              path="/bangla-random-chat"
              element={<BangladeshSeoPage topic="bangla-random-chat" />}
            />
          </Routes>

          <VerifiedPerksModal />
          <FaceVerificationModal />
          <EarningsWalletModal />
          <TrueLoveProfileModal />
          <ShopModal />
        </Suspense>

        <FriendsModal />
        <NeedVerificationModal />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
