import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { loginWithGoogle, logout, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Video, Keyboard, LogIn, LogOut, VideoIcon, Plus, Shield, Users, Globe, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function Home() {
  const { user } = useAppStore();
  const navigate = useNavigate();
  const [roomIdInput, setRoomIdInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [maxParticipants, setMaxParticipants] = useState<number>(100);

  const generateRoomId = () => {
    return Math.random().toString(36).substring(2, 7) + '-' + Math.random().toString(36).substring(2, 6);
  };

  const handleCreateMeeting = async () => {
    if (!user) return alert('Please login to create a meeting');
    if (maxParticipants < 1 || maxParticipants > 200) {
      return alert('Max participants must be between 1 and 200');
    }
    setIsCreating(true);
    const roomId = generateRoomId();
    try {
      await setDoc(doc(db, 'rooms', roomId), {
        hostId: user.uid,
        status: 'active',
        isLocked: false,
        createdAt: Date.now(),
        maxParticipants: maxParticipants
      });
      navigate(`/room/${roomId}`);
    } catch (e) {
      console.error(e);
      handleFirestoreError(e, OperationType.CREATE, `rooms/${roomId}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomIdInput.trim()) return;
    navigate(`/room/${roomIdInput.trim()}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-slate-100 overflow-hidden relative font-sans">
      {/* Mesh Background Elements */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[20%] -left-[10%] w-[600px] h-[600px] bg-indigo-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute top-[40%] -right-[10%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[120px]"></div>
        <div className="absolute -bottom-[10%] left-[20%] w-[700px] h-[700px] bg-violet-600/15 rounded-full blur-[120px]"></div>
        {/* Added extra mesh background */}
        <div className="absolute top-[10%] left-[40%] w-[400px] h-[400px] bg-blue-500/10 rounded-full blur-[100px]"></div>
      </div>
      
      {/* Navbar */}
      <header className="flex items-center justify-between p-6 relative z-10 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/30 border border-white/10">
            <Video className="w-6 h-6 text-white" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-white bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">GIG TALK</span>
        </div>
        <div>
          {user ? (
            <div className="relative">
              <button 
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full py-1 pl-1 pr-4 transition-all"
              >
                <img src={user.photoURL || ''} alt="avatar" className="w-9 h-9 rounded-full ring-2 ring-indigo-500/50" />
                <span className="text-sm font-medium text-slate-200 hidden sm:block">{user.displayName?.split(' ')[0]}</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>

              <AnimatePresence>
                {isProfileMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-3 w-64 bg-[#0f172a] border border-white/10 rounded-2xl shadow-2xl p-4 z-50 backdrop-blur-xl"
                  >
                    <div className="flex flex-col items-center pb-4 border-b border-white/10 mb-4">
                      <img src={user.photoURL || ''} alt="avatar" className="w-16 h-16 rounded-full ring-4 ring-indigo-500/30 mb-3" />
                      <div className="text-center w-full truncate">
                        <h3 className="font-semibold text-white whitespace-nowrap overflow-hidden text-ellipsis px-2">{user.displayName}</h3>
                        <p className="text-xs text-slate-400 mt-1 whitespace-nowrap overflow-hidden text-ellipsis px-2">{user.email}</p>
                      </div>
                    </div>
                    <button 
                      onClick={logout}
                      className="w-full flex items-center justify-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 py-2.5 rounded-xl transition-colors font-medium text-sm"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button 
              onClick={loginWithGoogle}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-indigo-500/20"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex items-center relative z-10 max-w-7xl mx-auto w-full px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24 py-12 lg:py-0">
        <div className="flex flex-col justify-center max-w-2xl relative">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 w-fit mb-6 text-sm font-medium"
          >
            <Shield className="w-4 h-4" /> Secure & Private Meetings
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-5xl lg:text-7xl font-bold leading-tight tracking-tight text-white mb-6"
          >
            Premium video meetings. <br/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-violet-500">
              For everyone.
            </span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-xl text-slate-400 mb-10 max-w-xl leading-relaxed"
          >
            Connect, collaborate, and celebrate from anywhere with GIG TALK. High-quality video and audio, completely free.
          </motion.p>
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <button 
                onClick={handleCreateMeeting}
                disabled={isCreating}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white px-8 py-4 rounded-xl font-medium transition-all shadow-xl shadow-indigo-500/20 disabled:opacity-70 disabled:cursor-not-allowed text-lg border border-white/10"
              >
                <Plus className="w-6 h-6" />
                {isCreating ? 'Creating...' : 'New Meeting'}
              </button>
              <form onSubmit={handleJoinMeeting} className="w-full sm:w-auto relative flex items-center">
                <div className="relative w-full sm:w-80">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Keyboard className="h-6 w-6 text-slate-500" />
                  </div>
                  <input 
                    type="text" 
                    value={roomIdInput}
                    onChange={(e) => setRoomIdInput(e.target.value)}
                    placeholder="Enter a code or link"
                    className="block w-full pl-12 pr-12 py-4 bg-white/5 border border-white/10 rounded-xl text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none text-lg backdrop-blur-md hover:bg-white/10"
                  />
                </div>
                {roomIdInput.trim() && (
                  <button 
                    type="submit"
                    className="absolute right-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg font-medium transition-colors backdrop-blur-md"
                  >
                    Join
                  </button>
                )}
              </form>
            </div>
            
            <div className="flex items-center gap-3">
              <label htmlFor="maxParticipants" className="text-sm text-slate-400 font-medium">Participant Limit:</label>
              <input
                id="maxParticipants"
                type="number"
                min="1"
                max="200"
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(parseInt(e.target.value) || 100)}
                className="w-24 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </motion.div>
        </div>
        
        <div className="hidden lg:flex justify-center items-center relative">
          {/* Floating Elements for advanced UI look */}
          <motion.div 
            animate={{ y: [0, -10, 0] }} 
            transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
            className="absolute -top-10 -right-10 bg-white/5 border border-white/10 backdrop-blur-md p-4 rounded-2xl shadow-xl flex items-center gap-3 z-20"
          >
            <div className="w-10 h-10 bg-emerald-500/20 rounded-full flex items-center justify-center">
              <Users className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Up to 100</p>
              <p className="text-xs text-slate-400">Participants</p>
            </div>
          </motion.div>

          <motion.div 
            animate={{ y: [0, 10, 0] }} 
            transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut', delay: 1 }}
            className="absolute -bottom-10 -left-10 bg-white/5 border border-white/10 backdrop-blur-md p-4 rounded-2xl shadow-xl flex items-center gap-3 z-20"
          >
            <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center">
              <Globe className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Global Edge</p>
              <p className="text-xs text-slate-400">Low Latency</p>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="grid grid-cols-2 gap-4 w-full aspect-square z-10"
          >
            <div className="bg-slate-900 rounded-3xl border border-white/10 overflow-hidden flex flex-col items-center justify-center shadow-[0_0_40px_rgba(79,70,229,0.1)] relative group">
               <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 to-violet-500/10 z-0"></div>
               <VideoIcon className="w-16 h-16 text-indigo-400 mb-4 drop-shadow-lg z-10 group-hover:scale-110 transition-transform duration-500" />
               <div className="h-2 w-24 bg-white/20 rounded-full z-10" />
            </div>
            <div className="grid grid-rows-2 gap-4">
               <div className="bg-slate-800 rounded-3xl border border-white/10 overflow-hidden relative shadow-lg group">
                  <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400')] bg-cover bg-center opacity-40 group-hover:opacity-60 transition-opacity duration-500"></div>
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#020617] to-transparent"></div>
               </div>
               <div className="bg-slate-800 rounded-3xl border border-white/10 overflow-hidden relative shadow-lg group">
                  <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?auto=format&fit=crop&q=80&w=400')] bg-cover bg-center opacity-40 group-hover:opacity-60 transition-opacity duration-500"></div>
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#020617] to-transparent"></div>
               </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
