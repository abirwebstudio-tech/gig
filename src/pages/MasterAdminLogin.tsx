import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { Shield, Key } from 'lucide-react';
import { motion } from 'motion/react';

export default function MasterAdminLogin() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { setAdmin } = useAppStore();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password })
      });
      const data = await res.json();
      if (data.success) {
        setAdmin(true);
        localStorage.setItem('abir_master_admin', 'true');
        navigate('/admin');
      } else {
        setError('Invalid master password');
      }
    } catch {
      setError('Connection failed');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden">
      <div className="absolute top-0 inset-x-0 h-[500px] w-full bg-gradient-to-b from-red-900/10 to-transparent pointer-events-none blur-3xl opacity-50" />
      
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-slate-900/50 backdrop-blur-xl border border-slate-800 p-8 rounded-2xl relative z-10"
      >
        <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mb-6 mx-auto border border-red-500/20">
          <Shield className="w-8 h-8 text-red-500" />
        </div>
        <h1 className="text-2xl font-bold text-white text-center mb-2">Master Admin</h1>
        <p className="text-slate-400 text-center mb-8 text-sm">Restricted access to GIG TALK systems</p>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Key className="h-5 w-5 text-slate-500" />
              </div>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter Master Password"
                className="w-full pl-12 pr-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-all outline-none"
              />
            </div>
            {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
          </div>
          <button 
            type="submit"
            className="w-full bg-red-600 hover:bg-red-500 text-white font-medium py-3 rounded-xl transition-all shadow-lg shadow-red-500/20"
          >
            Authenticate
          </button>
        </form>
      </motion.div>
    </div>
  );
}
