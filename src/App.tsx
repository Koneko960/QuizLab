import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Builder from './pages/Builder';
import Dashboard from './pages/Dashboard';
import Host from './pages/Host';
import Join from './pages/Join';
import Lobby from './pages/Lobby';
import Login from './pages/Login';
import Play from './pages/Play';
import Reports from './pages/Reports';
import Simulator from './pages/Simulator';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user && !user.isAnonymous) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<Login />} />
        <Route path="/join" element={<Join />} />
        <Route path="/play/:roomCode" element={<Play />} />
        <Route path="/simulate" element={<Simulator />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/builder/:sessionId" element={<Builder />} />
          <Route path="/lobby/:roomCode" element={<Lobby />} />
          <Route path="/host/:roomCode" element={<Host />} />
          <Route path="/reports" element={<Reports />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
