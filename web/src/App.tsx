import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from './components/AppShell';
import { ToastViewport } from './components/ui';
import { useAuthStore } from './store/auth';
import Login from './pages/Login';
import Register from './pages/Register';
import Home from './pages/Home';
import Explore from './pages/Explore';
import Reels from './pages/Reels';
import Create from './pages/Create';
import Messages from './pages/Messages';
import Chat from './pages/Chat';
import PostDetail from './pages/PostDetail';
import Profile from './pages/Profile';
import EditProfile from './pages/EditProfile';
import Friends from './pages/Friends';
import Notifications from './pages/Notifications';
import Groups from './pages/Groups';
import GroupDetail from './pages/GroupDetail';
import Jobs from './pages/Jobs';
import JobDetail from './pages/JobDetail';
import Freelancers from './pages/Freelancers';
import FreelancerProfile from './pages/FreelancerProfile';
import FreelancerStudio from './pages/FreelancerStudio';
import FreelancerOrders from './pages/FreelancerOrders';
import Marketplace from './pages/Marketplace';
import OrderDetail from './pages/OrderDetail';
import ProductDetail from './pages/ProductDetail';
import AgencyList from './pages/AgencyList';
import AgencyDetail from './pages/AgencyDetail';
import AgencyMine from './pages/AgencyMine';
import Monetization from './pages/Monetization';
import Analytics from './pages/Analytics';
import Earnings from './pages/Earnings';
import MoneyLoader from './pages/MoneyLoader';
import Gifts from './pages/Gifts';
import Verification from './pages/Verification';
import Settings from './pages/Settings';
import Privacy from './pages/Privacy';
import NotificationPrefs from './pages/NotificationPrefs';
import Help from './pages/Help';
import Admin from './pages/Admin';
import { Live, LiveRoomPage } from './pages/Live';
import NotFound from './pages/NotFound';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function RequireAuth() {
  const token = useAuthStore((state) => state.token);
  if (!token) return <Navigate to="/login" replace />;
  return <AppShell />;
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((state) => state.token);
  if (token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnly>
                <Login />
              </PublicOnly>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnly>
                <Register />
              </PublicOnly>
            }
          />

          <Route element={<RequireAuth />}>
            <Route index element={<Home />} />
            <Route path="explore" element={<Explore />} />
            <Route path="reels" element={<Reels />} />
            <Route path="create" element={<Create />} />
            <Route path="live" element={<Live />} />
            <Route path="live/:id" element={<LiveRoomPage />} />
            <Route path="messages" element={<Messages />} />
            <Route path="messages/:id" element={<Chat />} />
            <Route path="post/:id" element={<PostDetail />} />
            <Route path="u/:handle" element={<Profile />} />
            <Route path="settings/profile" element={<EditProfile />} />
            <Route path="friends" element={<Friends />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="groups" element={<Groups />} />
            <Route path="groups/:id" element={<GroupDetail />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="jobs/:id" element={<JobDetail />} />
            <Route path="freelancers" element={<Freelancers />} />
            <Route path="freelancers/:handle" element={<FreelancerProfile />} />
            <Route path="freelancer/orders" element={<FreelancerOrders />} />
            <Route path="become-freelancer" element={<FreelancerStudio />} />
            <Route path="settings/freelancer" element={<FreelancerStudio />} />
            <Route path="marketplace" element={<Marketplace />} />
            <Route path="marketplace/orders" element={<Marketplace />} />
            <Route path="marketplace/orders/:id" element={<OrderDetail />} />
            <Route path="marketplace/:id" element={<ProductDetail />} />
            <Route path="agency" element={<AgencyList />} />
            <Route path="agency/mine" element={<AgencyMine />} />
            <Route path="agency/:id" element={<AgencyDetail />} />
            <Route path="monetization" element={<Monetization />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="earnings" element={<Earnings />} />
            <Route path="money-loader" element={<MoneyLoader />} />
            <Route path="gifts" element={<Gifts />} />
            <Route path="settings/verification" element={<Verification />} />
            <Route path="settings" element={<Settings />} />
            <Route path="settings/privacy" element={<Privacy />} />
            <Route path="settings/notifications" element={<NotificationPrefs />} />
            <Route path="help" element={<Help />} />
            <Route path="admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        <ToastViewport />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
