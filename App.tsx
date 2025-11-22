import React, { useEffect, useRef } from 'react';
import { useLiveAPI } from './hooks/useLiveAPI';
import Visualizer from './components/Visualizer';
import ChatMessage from './components/ChatMessage';
import { ConnectionState } from './types';
import { Mic, MicOff, Info, Sparkles, Activity } from 'lucide-react';

const App: React.FC = () => {
  const { connectionState, connect, disconnect, messages, volume } = useLiveAPI();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleToggleConnect = () => {
    if (connectionState === ConnectionState.CONNECTED) {
      disconnect();
    } else {
      connect();
    }
  };

  const isConnected = connectionState === ConnectionState.CONNECTED;
  const isConnecting = connectionState === ConnectionState.CONNECTING;

  return (
    <div className="min-h-screen w-full bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 via-purple-950 to-black text-white overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6">
      
      {/* Header */}
      <header className="absolute top-6 left-0 w-full px-6 flex justify-between items-center z-10">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-cyan-500/20 rounded-lg border border-cyan-400/30 neon-glow">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <h1 className="font-display font-bold text-xl tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
            Gemini Voice
          </h1>
        </div>
        <button className="p-2 hover:bg-white/5 rounded-full transition-colors">
          <Info className="w-5 h-5 text-slate-400" />
        </button>
      </header>

      {/* Main Glass Card */}
      <main className="relative w-full max-w-md md:max-w-lg lg:max-w-2xl h-[80vh] flex flex-col backdrop-blur-xl bg-white/5 border border-white/10 rounded-3xl shadow-[0_0_40px_rgba(0,0,0,0.5)] overflow-hidden ring-1 ring-white/5">
        
        {/* Status Bar */}
        <div className="flex items-center justify-center py-4 border-b border-white/5 bg-black/20">
          <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${
            isConnected 
              ? 'bg-green-500/10 border-green-500/30 text-green-400' 
              : isConnecting 
                ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-green-500 animate-pulse' : isConnecting ? 'bg-yellow-500 animate-bounce' : 'bg-red-500'
            }`} />
            {isConnected ? 'LIVE CONNECTION' : isConnecting ? 'CONNECTING...' : 'DISCONNECTED'}
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide relative" ref={scrollRef}>
           {messages.length === 0 && (
             <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-slate-500 opacity-50">
               <Activity className="w-12 h-12 mb-4" />
               <p className="text-sm max-w-[200px]">Start the conversation to see real-time transcription and audio.</p>
             </div>
           )}
           {messages.map((msg) => (
             <ChatMessage key={msg.id} message={msg} />
           ))}
        </div>

        {/* Visualizer & Controls */}
        <div className="p-6 bg-gradient-to-t from-black/40 to-transparent space-y-6">
          
          {/* Waveform */}
          <div className="relative">
             <Visualizer isActive={isConnected} volume={volume} />
             <div className="absolute top-2 right-2 text-[10px] text-white/30 uppercase tracking-widest font-bold">
                Audio Stream
             </div>
          </div>

          {/* Control Button */}
          <div className="flex justify-center">
            <button
              onClick={handleToggleConnect}
              disabled={isConnecting}
              className={`group relative flex items-center justify-center w-16 h-16 rounded-full transition-all duration-300 ${
                isConnected 
                  ? 'bg-red-500/20 border-red-500/50 hover:bg-red-500/30' 
                  : 'bg-cyan-500/20 border-cyan-500/50 hover:bg-cyan-500/30'
              } border-2 backdrop-blur-sm shadow-lg`}
            >
              <div className={`absolute inset-0 rounded-full opacity-20 blur-md transition-colors duration-300 ${isConnected ? 'bg-red-500' : 'bg-cyan-400'}`} />
              
              {isConnected ? (
                 <MicOff className="w-6 h-6 text-red-400 group-hover:scale-110 transition-transform" />
              ) : (
                 <Mic className="w-6 h-6 text-cyan-400 group-hover:scale-110 transition-transform" />
              )}
              
              {/* Ripple Effect when connecting */}
              {isConnecting && (
                <span className="absolute inset-0 rounded-full border-2 border-cyan-400/50 animate-ping" />
              )}
            </button>
          </div>
          
          <div className="text-center">
             <p className="text-xs text-slate-500 font-light tracking-wider">
               {isConnected ? 'Tap to end session' : 'Tap to start conversation'}
             </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-8 text-center text-xs text-slate-600">
        <p>Powered by Google Gemini Live API</p>
      </footer>
    </div>
  );
};

export default App;