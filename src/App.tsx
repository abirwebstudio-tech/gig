import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import Room from './pages/Room';
import AdminDashboard from './pages/AdminDashboard';
import MasterAdminLogin from './pages/MasterAdminLogin';
import { useEffect, useState } from 'react';
import { auth } from './lib/firebase';
import { useAppStore } from './store/useAppStore';
import { onAuthStateChanged } from 'firebase/auth';

export default function App() {
  const { setUser, setAdmin } = useAppStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    const isMasterAdmin = localStorage.getItem('abir_master_admin') === 'true';
    if (isMasterAdmin) setAdmin(true);

    return () => unsubscribe();
  }, [setUser, setAdmin]);

  if (loading) {
    return <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">Loading GIG TALK...</div>;
  }

  return (
    <Router>
      <div className="min-h-screen bg-slate-950 font-sans text-slate-200">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/room/:roomId" element={<Room />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/login" element={<MasterAdminLogin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Router>
  );
}
