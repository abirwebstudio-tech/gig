import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { Shield, Users, Video, Clock, Activity, Search } from 'lucide-react';
import clsx from 'clsx';

import { doc, setDoc } from 'firebase/firestore';

export default function AdminDashboard() {
  const { isAdmin, user } = useAppStore();
  const navigate = useNavigate();

  const [users, setUsers] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);

  const handleForceEnd = async (roomId: string) => {
     if (confirm('Are you sure you want to end this meeting?')) {
        try {
           await setDoc(doc(db, 'rooms', roomId), { status: 'ended', endedAt: Date.now() }, { merge: true });
        } catch (e) {
           handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}`);
        }
     }
  };

  const handleSuspendUser = async (userId: string, currentStatus: string) => {
     const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
     try {
        await setDoc(doc(db, 'users', userId), { status: newStatus, updatedAt: Date.now() }, { merge: true });
     } catch (e) {
        handleFirestoreError(e, OperationType.UPDATE, `users/${userId}`);
     }
  };

  useEffect(() => {
    if (!isAdmin) {
      navigate('/admin/login');
      return;
    }
    if (!user) return; // Wait for firebase auth to be established

    const unsubUsers = onSnapshot(collection(db, 'users'), snapshot => {
       setUsers(snapshot.docs.map(d => d.data()));
    }, error => {
       handleFirestoreError(error, OperationType.LIST, 'users');
    });
    
    const unsubRooms = onSnapshot(collection(db, 'rooms'), snapshot => {
       setRooms(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, error => {
       handleFirestoreError(error, OperationType.LIST, 'rooms');
    });

    return () => { unsubUsers(); unsubRooms(); };
  }, [isAdmin, user, navigate]);

  if (!isAdmin) return null;

  return (
    <div className="min-h-screen bg-[#020617] flex flex-col font-sans text-slate-200 relative overflow-hidden">
      {/* Mesh Background Elements */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[20%] -left-[10%] w-[600px] h-[600px] bg-indigo-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute top-[40%] -right-[10%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[120px]"></div>
        <div className="absolute -bottom-[10%] left-[20%] w-[700px] h-[700px] bg-violet-600/15 rounded-full blur-[120px]"></div>
      </div>

      <header className="relative z-10 h-16 flex items-center justify-between px-8 bg-white/5 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-red-500" />
          <span className="font-bold text-xl tracking-tight text-white bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">MASTER ADMIN</span>
        </div>
        <button onClick={() => { localStorage.removeItem('abir_master_admin'); navigate('/'); }} className="text-slate-400 hover:text-white text-sm font-medium transition-colors">
          Exit Dashboard
        </button>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl mx-auto w-full p-6 space-y-6">
         {/* Stats */}
         <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <StatCard title="Total Users" value={users.length} icon={Users} color="text-blue-500" bg="bg-blue-500/10" />
            <StatCard title="Total Meetings" value={rooms.length} icon={Video} color="text-emerald-500" bg="bg-emerald-500/10" />
            <StatCard title="Active Meetings" value={rooms.filter(r => r.status === 'active').length} icon={Activity} color="text-amber-500" bg="bg-amber-500/10" />
            <StatCard title="Uptime" value="100%" icon={Clock} color="text-purple-500" bg="bg-purple-500/10" />
         </div>

         {/* Tables */}
         <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-xl overflow-hidden flex flex-col">
               <div className="p-5 border-b border-white/10 flex items-center justify-between">
                  <h2 className="font-semibold text-white uppercase text-xs tracking-widest">Recent Users</h2>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input type="text" placeholder="Search..." className="bg-white/5 border border-white/10 focus:border-indigo-500 rounded-xl pl-9 pr-3 py-2 text-sm outline-none w-48 transition-all text-white placeholder-slate-500" />
                  </div>
               </div>
               <div className="overflow-auto max-h-[400px]">
                 <table className="w-full text-left text-sm">
                   <thead className="bg-white/5 text-slate-400 text-xs uppercase font-medium sticky top-0 backdrop-blur-md">
                     <tr>
                       <th className="px-5 py-4 font-medium">User</th>
                       <th className="px-5 py-4 font-medium">Email</th>
                       <th className="px-5 py-4 font-medium text-right">Status</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-white/5">
                     {users.map(u => (
                        <tr key={u.uid} className="hover:bg-white/5 transition-colors">
                           <td className="px-5 py-4 flex items-center gap-3">
                             <img src={u.avatar} className="w-8 h-8 rounded-full border border-white/10" />
                             <span className="font-medium text-slate-200">{u.name}</span>
                           </td>
                           <td className="px-5 py-4 text-slate-400">{u.email}</td>
                           <td className="px-5 py-4 flex justify-end">
                              <span className={clsx("px-3 py-1 select-none flex w-fit items-center text-[10px] uppercase font-bold tracking-widest rounded-md border", u.status === 'active' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-red-500/10 text-red-400 border-red-500/20")}>
                                {u.status}
                              </span>
                           </td>
                        </tr>
                     ))}
                   </tbody>
                 </table>
               </div>
            </div>

            <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-xl overflow-hidden flex flex-col">
               <div className="p-5 border-b border-white/10">
                  <h2 className="font-semibold text-white uppercase text-xs tracking-widest">Active Rooms</h2>
               </div>
               <div className="overflow-auto max-h-[400px]">
                 <table className="w-full text-left text-sm">
                   <thead className="bg-white/5 text-slate-400 text-xs uppercase font-medium sticky top-0 backdrop-blur-md">
                     <tr>
                       <th className="px-5 py-4 font-medium">Room ID</th>
                       <th className="px-5 py-4 font-medium">Status</th>
                       <th className="px-5 py-4 font-medium text-right">Actions</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-white/5">
                     {rooms.map(r => (
                        <tr key={r.id} className="hover:bg-white/5 transition-colors">
                           <td className="px-5 py-4 font-mono text-slate-300">{r.id || 'N/A'}</td>
                           <td className="px-5 py-4">
                              <span className={clsx("px-3 py-1 select-none flex w-fit items-center text-[10px] uppercase font-bold tracking-widest rounded-md border", r.status === 'active' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-slate-500/10 text-slate-400 border-slate-500/20")}>
                                {r.status}
                              </span>
                           </td>
                           <td className="px-5 py-4 text-right">
                              <button onClick={() => handleForceEnd(r.id)} className="text-red-400 hover:text-red-300 hover:bg-red-500/10 px-3 py-1.5 rounded-lg transition-colors text-xs font-semibold uppercase tracking-wider">Force End</button>
                           </td>
                        </tr>
                     ))}
                   </tbody>
                 </table>
               </div>
            </div>
         </div>
      </main>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color, bg }: any) {
  return (
     <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-xl p-5 flex items-center justify-between">
        <div>
           <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">{title}</p>
           <p className="text-3xl font-bold text-white">{value}</p>
        </div>
        <div className={clsx("w-14 h-14 rounded-xl flex items-center justify-center border border-white/5 shadow-inner", bg)}>
           <Icon className={clsx("w-7 h-7", color)} />
        </div>
     </div>
  );
}
