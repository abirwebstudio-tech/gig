import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { loginWithGoogle, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, getDoc, setDoc, onSnapshot, collection, addDoc, query, orderBy, getDocs } from 'firebase/firestore';
import { getSocket } from '../lib/socket';
import Peer from 'simple-peer';
import { Mic, MicOff, Video as VideoIcon, VideoOff, PhoneOff, MessageSquare, Users, Hand, ShieldAlert, MonitorUp, Send } from 'lucide-react';
import clsx from 'clsx';
import { motion, AnimatePresence } from 'motion/react';

// Interfaces
interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}
interface Participant {
  userId: string;
  name: string;
  avatar: string;
  status: string;
  isMuted: boolean;
  isCameraOff: boolean;
  handRaised: boolean;
}

export default function Room() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAppStore();
  
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<{ peerId: string; stream: MediaStream }[]>([]);
  const peersRef = useRef<{ [key: string]: Peer.Instance }>({});
  
  const [roomData, setRoomData] = useState<any>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatMessage, setChatMessage] = useState('');
  
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'participants' | null>(null);
  const [isJoined, setIsJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [myStatus, setMyStatus] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const socket = getSocket();

  // Load Room Data
  useEffect(() => {
    if (!roomId || !user) return;
    const unsub = onSnapshot(doc(db, 'rooms', roomId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setRoomData(data);
        if (user && data.hostId === user.uid) setIsHost(true);
      } else {
        alert("Meeting not found");
        navigate('/');
      }
    }, (error) => {
       handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
    });
    return () => unsub();
  }, [roomId, user, navigate]);

  // Load My Status & Participants
  useEffect(() => {
    if (!roomId || !user) return;
    const unsubMe = onSnapshot(doc(db, 'rooms', roomId, 'participants', user.uid), (docSnap) => {
       if (docSnap.exists()) {
          const status = docSnap.data().status;
          setMyStatus(status);
          if (status === 'joined' && !isJoined) {
             setIsJoined(true);
             setupWebRTC();
          } else if (status === 'removed' || status === 'rejected') {
             alert('You have been removed or rejected.');
             navigate('/');
          }
       }
    }, (error) => {
       handleFirestoreError(error, OperationType.GET, `rooms/${roomId}/participants/${user.uid}`);
    });
    return () => unsubMe();
  }, [roomId, user, isJoined, navigate]);

  // Load all Participants
  useEffect(() => {
    if (!roomId || !user || myStatus === 'waiting') return;

    const unsub = onSnapshot(collection(db, 'rooms', roomId, 'participants'), async (snapshot) => {
      const parts: Participant[] = [];
      for (const d of snapshot.docs) {
        const data = d.data();
        // Get user details
        const uSnap = await getDoc(doc(db, 'users', data.userId));
        const uData = uSnap.data();
        parts.push({
          userId: data.userId,
          name: uData?.name || 'Unknown',
          avatar: uData?.avatar || '',
          status: data.status,
          isMuted: data.isMuted,
          isCameraOff: data.isCameraOff,
          handRaised: data.handRaised
        });
      }
      setParticipants(parts);
    }, (error) => {
       handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/participants`);
    });
    return () => unsub();
  }, [roomId, user, myStatus, isJoined]);

  // Load Messages
  useEffect(() => {
    if (!roomId || !isJoined) return;
    const q = query(collection(db, 'rooms', roomId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Message[];
      // Match senderName
      msgs.forEach(m => {
        const p = participants.find(part => part.userId === m.senderId);
        m.senderName = p?.name || 'User';
      });
      setMessages(msgs);
    }, (error) => {
       handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/messages`);
    });
    return () => unsub();
  }, [roomId, isJoined, participants]);

  // Request Access & Join
  const joinMeeting = async () => {
    if (!user || !roomId) return;
    try {
      const partsSnap = await getDocs(collection(db, 'rooms', roomId, 'participants'));
      const joinedCount = partsSnap.docs.filter(d => d.data().status === 'joined').length;
      
      if (!isHost && roomData?.maxParticipants && joinedCount >= roomData.maxParticipants) {
        alert('Room is full. Maximum participants limit reached.');
        navigate('/');
        return;
      }

      // Create participant entry
      const pRef = doc(db, 'rooms', roomId, 'participants', user.uid);
      await setDoc(pRef, {
        userId: user.uid,
        status: isHost ? 'joined' : (roomData?.isLocked ? 'waiting' : 'joined'),
        isMuted: false,
        isCameraOff: false,
        handRaised: false,
        joinedAt: Date.now()
      });

      if (roomData?.isLocked && !isHost) {
        // Just sets to waiting, the onSnapshot will catch 'waiting' state
        return;
      }
      // If not locked, status is 'joined' and onSnapshot will call setupWebRTC
    } catch (e) {
      console.error(e);
      handleFirestoreError(e, OperationType.CREATE, `rooms/${roomId}/participants/${user.uid}`);
    }
  };

  const setupWebRTC = async () => {
    if (!user || !roomId) return;
    try {
      const ms = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(ms);
      if (localVideoRef.current) localVideoRef.current.srcObject = ms;

      socket.emit('join-room', roomId, user.uid);

      socket.on('user-connected', (userId) => {
        // Connect to new user
        const peer = new Peer({
          initiator: true,
          trickle: false,
          stream: ms,
        });

        peer.on('signal', signal => {
          socket.emit('signal', { to: userId, signal, senderId: user.uid });
        });

        peer.on('stream', userStream => {
          setPeers(prev => [...prev, { peerId: userId, stream: userStream }]);
        });

        peersRef.current[userId] = peer;
      });

      socket.on('signal', data => {
        if (data.userId === user.uid) return; // ignore own signals
        if (!peersRef.current[data.userId]) {
          const peer = new Peer({
            initiator: false,
            trickle: false,
            stream: ms,
          });

          peer.on('signal', signal => {
             socket.emit('signal', { to: data.from, signal, senderId: user.uid });
          });

          peer.on('stream', userStream => {
             setPeers(prev => {
                // Avoid duplicates
                if (prev.find(p => p.peerId === data.userId)) return prev;
                return [...prev, { peerId: data.userId, stream: userStream }];
             });
          });

          peer.signal(data.signal);
          peersRef.current[data.userId] = peer;
        } else {
          peersRef.current[data.userId].signal(data.signal);
        }
      });

      socket.on('user-disconnected', (userId) => {
        if (peersRef.current[userId]) {
          peersRef.current[userId].destroy();
          delete peersRef.current[userId];
        }
        setPeers(prev => prev.filter(p => p.peerId !== userId));
      });

    } catch (err) {
      console.error(err);
      alert("Please allow camera and microphone access");
    }
  };

  const leaveMeeting = () => {
     if (stream) {
       stream.getTracks().forEach(track => track.stop());
     }
     socket.disconnect();
     navigate('/');
  };

  const toggleMic = () => {
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
        if (roomId && user) {
          setDoc(doc(db, 'rooms', roomId, 'participants', user.uid), { isMuted: !audioTrack.enabled }, { merge: true }).catch(e => {
             handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}/participants/${user.uid}`);
          });
        }
      }
    }
  };

  const toggleCamera = () => {
    if (stream) {
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
        if (roomId && user) {
          setDoc(doc(db, 'rooms', roomId, 'participants', user.uid), { isCameraOff: !videoTrack.enabled }, { merge: true }).catch(e => {
             handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}/participants/${user.uid}`);
          });
        }
      }
    }
  };

  const toggleHand = () => {
    setHandRaised(!handRaised);
    if (roomId && user) {
       setDoc(doc(db, 'rooms', roomId, 'participants', user.uid), { handRaised: !handRaised }, { merge: true }).catch(e => {
             handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}/participants/${user.uid}`);
       });
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim() || !user || !roomId) return;
    try {
      await addDoc(collection(db, 'rooms', roomId, 'messages'), {
        roomId,
        senderId: user.uid,
        text: chatMessage.trim(),
        createdAt: Date.now()
      });
      setChatMessage('');
    } catch(e) {
        handleFirestoreError(e, OperationType.CREATE, `rooms/${roomId}/messages`);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <h1 className="text-3xl font-bold text-white mb-6">Login required to join</h1>
        <button onClick={loginWithGoogle} className="bg-blue-600 px-6 py-3 rounded-lg text-white font-medium hover:bg-blue-500 transition">
          Sign In
        </button>
      </div>
    );
  }

  if (myStatus === 'waiting') {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-6" />
        <h2 className="text-2xl font-bold text-white mb-2">Waiting for Host</h2>
        <p className="text-slate-400">The meeting host will let you in soon.</p>
      </div>
    );
  }

  if (!isJoined) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center">
          <h2 className="text-2xl font-bold text-white mb-2">Ready to join?</h2>
          <p className="text-slate-400 mb-8">Room ID: {roomId}</p>
          <button 
            onClick={joinMeeting}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-medium py-3 rounded-xl transition-all shadow-lg shadow-blue-500/20"
          >
            Ask to Join
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#020617] text-slate-100 flex flex-col font-sans overflow-hidden relative">
      {/* Mesh Background Elements */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[20%] -left-[10%] w-[600px] h-[600px] bg-indigo-600/20 rounded-full blur-[120px]"></div>
        <div className="absolute top-[40%] -right-[10%] w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[120px]"></div>
        <div className="absolute -bottom-[10%] left-[20%] w-[700px] h-[700px] bg-violet-600/15 rounded-full blur-[120px]"></div>
      </div>
      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between px-8 py-4 bg-white/5 backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/30">G</div>
            <span className="font-bold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">GIG TALK</span>
          </div>
          <div className="h-6 w-[1px] bg-white/20 mx-2"></div>
          <div className="flex flex-col">
             <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest">Meeting ID</span>
             <span className="text-sm font-medium">{roomId}</span>
          </div>
           {isHost && (
             <button
                onClick={() => {
                  if (roomId) {
                    setDoc(doc(db, 'rooms', roomId), { isLocked: !roomData?.isLocked }, { merge: true }).catch(e => {
                      handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}`);
                    });
                  }
                }}
                className={clsx("ml-4 px-3 py-1 rounded text-xs font-semibold uppercase tracking-wide", roomData?.isLocked ? "bg-red-500/20 text-red-500" : "bg-emerald-500/20 text-emerald-500")}
             >
                {roomData?.isLocked ? 'Room Locked' : 'Room Unlocked'}
             </button>
           )}
        </div>
        <div className="flex items-center gap-6">
          {isHost && (
            <div className="flex bg-white/10 px-3 py-1.5 rounded-lg text-sm text-slate-300 font-medium">
              <ShieldAlert className="w-4 h-4 mr-2 text-indigo-400" /> Host
            </div>
          )}
          <div className="flex items-center gap-2 text-sm text-emerald-400 font-medium bg-emerald-400/10 px-3 py-1 rounded-full">
            <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
            Live
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex flex-1 overflow-hidden p-6 gap-6">
        {/* Video Grid */}
        <div className="flex-1 flex items-center justify-center relative">
           <div className={clsx(
              "w-full h-full grid gap-2", 
              peers.length === 0 ? "grid-cols-1" :
              peers.length === 1 ? "grid-cols-1 md:grid-cols-2" :
              peers.length <= 3 ? "grid-cols-2" :
              "grid-cols-2 md:grid-cols-3"
           )}>
               {/* Local Video */}
               <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-white/10 group shadow-2xl h-full max-h-full">
                  <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
                  <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
                    <span className="text-xs font-semibold">{user.displayName} (You)</span>
                    {isMuted && <MicOff className="w-3.5 h-3.5 text-red-500" />}
                    {!isMuted && <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></div>}
                  </div>
               </div>

               {/* Remote Videos */}
               {peers.map((peer) => (
                 <RemoteStream key={peer.peerId} stream={peer.stream} participant={participants.find(p => p.userId === peer.peerId)} />
               ))}
           </div>
        </div>

        {/* Sidebar */}
        <AnimatePresence>
          {activeTab && (
            <motion.div 
               initial={{ width: 0, opacity: 0 }}
               animate={{ width: 320, opacity: 1 }}
               exit={{ width: 0, opacity: 0 }}
               className="w-80 h-full flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl shrink-0 overflow-hidden ml-6"
            >
               <div className="flex items-center justify-between p-4 border-b border-white/10">
                  <h3 className="font-semibold text-white capitalize text-sm uppercase tracking-tighter">{activeTab}</h3>
                  <button onClick={() => setActiveTab(null)} className="text-slate-400 hover:text-white">x</button>
               </div>
               
               {activeTab === 'chat' && (
                 <div className="flex-1 flex flex-col h-full">
                    <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-4">
                      {messages.map(msg => (
                         <div key={msg.id} className={clsx("flex flex-col gap-1 max-w-[85%]", msg.senderId === user.uid ? "self-end items-end" : "self-start items-start")}>
                            <div className="flex items-center gap-2">
                              <span className={clsx("text-[10px] font-bold uppercase", msg.senderId === user.uid ? "text-indigo-400" : "text-emerald-400")}>{msg.senderName}</span>
                            </div>
                            <div className={clsx("p-3 text-sm border border-white/5", msg.senderId === user.uid ? "bg-indigo-500/20 rounded-tl-xl rounded-tr-xl rounded-bl-xl text-white" : "bg-white/5 rounded-tr-xl rounded-br-xl rounded-bl-xl text-slate-200")}>
                              {msg.text}
                            </div>
                         </div>
                      ))}
                    </div>
                    <form onSubmit={sendMessage} className="p-4 border-t border-white/10 relative flex items-center justify-between gap-2">
                       <input 
                         type="text" 
                         value={chatMessage}
                         onChange={(e) => setChatMessage(e.target.value)}
                         placeholder="Send message..."
                         className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 placeholder-slate-500 transition"
                       />
                       <button type="submit" disabled={!chatMessage.trim()} className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed">
                         <Send className="w-5 h-5 ml-[2px]" />
                       </button>
                    </form>
                 </div>
               )}

               {activeTab === 'participants' && (
                 <div className="flex-1 overflow-y-auto p-4">
                    {participants.map(p => (
                       <div key={p.userId} className="flex items-center justify-between py-3 border-b border-white/5">
                          <div className="flex items-center gap-3">
                            <img src={p.avatar} alt="" className="w-8 h-8 rounded-full" />
                            <div className="flex flex-col">
                              <span className="text-sm font-medium text-slate-300">{p.name} {p.userId === user.uid && '(You)'}</span>
                              {p.status === 'waiting' && <span className="text-[10px] uppercase font-bold text-yellow-500">Waiting</span>}
                            </div>
                          </div>
                          <div className="flex gap-2 text-slate-500">
                             {isHost && p.status === 'waiting' && (
                                <div className="flex gap-1">
                                   <button onClick={() => {
                                      if (roomId) {
                                        setDoc(doc(db, 'rooms', roomId, 'participants', p.userId), { status: 'joined' }, { merge: true }).catch(e => {
                                          handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}/participants/${p.userId}`);
                                        });
                                      }
                                   }} className="bg-emerald-500/20 text-emerald-500 px-2 py-1 rounded text-xs hover:bg-emerald-500/30">Admit</button>
                                   <button onClick={() => {
                                      if (roomId) {
                                        setDoc(doc(db, 'rooms', roomId, 'participants', p.userId), { status: 'rejected' }, { merge: true }).catch(e => {
                                          handleFirestoreError(e, OperationType.UPDATE, `rooms/${roomId}/participants/${p.userId}`);
                                        });
                                      }
                                   }} className="bg-red-500/20 text-red-500 px-2 py-1 rounded text-xs hover:bg-red-500/30">Deny</button>
                                </div>
                             )}
                            {p.handRaised && <Hand className="w-4 h-4 text-yellow-500" />}
                            {p.isMuted && <MicOff className="w-4 h-4" />}
                          </div>
                       </div>
                    ))}
                 </div>
               )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Control Bar */}
      <footer className="relative z-20 pb-8 flex justify-center mt-auto">
        <div className="flex items-center gap-4 bg-slate-900/80 backdrop-blur-2xl px-6 py-4 rounded-full border border-white/15 shadow-[0_15px_50px_-10px_rgba(0,0,0,0.5)]">
           <button onClick={toggleMic} className={clsx("w-12 h-12 rounded-full flex items-center justify-center border transition-all", isMuted ? "bg-red-500/20 border-red-500/50 text-red-500 shadow-lg shadow-red-500/20" : "bg-white/5 hover:bg-white/10 border-white/10 text-white")}>
             {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
           </button>
           <button onClick={toggleCamera} className={clsx("w-12 h-12 rounded-full flex items-center justify-center border transition-all", isCameraOff ? "bg-red-500/20 border-red-500/50 text-red-500 shadow-lg shadow-red-500/20" : "bg-white/5 hover:bg-white/10 border-white/10 text-white")}>
             {isCameraOff ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
           </button>
           <button onClick={toggleHand} className={clsx("w-12 h-12 rounded-full flex items-center justify-center border transition-all", handRaised ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-500 shadow-lg shadow-yellow-500/20" : "bg-white/5 hover:bg-white/10 border-white/10 text-white")}>
             <Hand className="w-5 h-5" />
           </button>
           
           <div className="h-8 w-[1px] bg-white/20 mx-2" />
           
           <button onClick={() => setActiveTab(activeTab === 'participants' ? null : 'participants')} className={clsx("w-12 h-12 rounded-full flex items-center justify-center border transition-all", activeTab === 'participants' ? "bg-indigo-500 hover:bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-500/20" : "bg-white/5 hover:bg-white/10 border-white/10 text-white")}>
             <Users className="w-5 h-5" />
           </button>
           <button onClick={() => setActiveTab(activeTab === 'chat' ? null : 'chat')} className={clsx("w-12 h-12 rounded-full flex items-center justify-center border transition-all", activeTab === 'chat' ? "bg-indigo-500 hover:bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-500/20" : "bg-white/5 hover:bg-white/10 border-white/10 text-white")}>
             <MessageSquare className="w-5 h-5" />
           </button>

           <button onClick={leaveMeeting} className="ml-4 px-6 h-12 rounded-full flex items-center justify-center bg-red-500 hover:bg-red-600 border border-red-400 text-white font-bold text-sm transition-all shadow-lg shadow-red-500/20 gap-2 uppercase tracking-wide">
             <PhoneOff className="w-4 h-4" /> LEAVE CALL
           </button>
        </div>
      </footer>
    </div>
  );
}

// Separate component for remote streams to handle ref
function RemoteStream({ stream, participant }: { key?: string, stream: MediaStream, participant?: Participant }) {
   const ref = useRef<HTMLVideoElement>(null);
   useEffect(() => {
     if (ref.current) ref.current.srcObject = stream;
   }, [stream]);
   
   return (
       <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-white/10 shadow-2xl h-full max-h-full">
          <video ref={ref} autoPlay playsInline className="w-full h-full object-cover" />
          <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
             <span className="text-xs font-semibold">{participant?.name || 'Joining...'}</span>
             {participant?.isMuted && <MicOff className="w-3.5 h-3.5 text-red-500" />}
             {!participant?.isMuted && <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></div>}
          </div>
       </div>
   );
}
