import React, { useState, useRef, useEffect } from 'react';
import { fetchGeminiAudioData } from '../services/ttsService';
import { audioManager } from '../services/audioManager';

interface AudioButtonProps {
  text: string;
  autoPlay?: boolean;
}

type AudioState = 'idle' | 'loading' | 'playing';

const AudioButton: React.FC<AudioButtonProps> = ({ text, autoPlay = false }) => {
  const [status, setStatus] = useState<AudioState>('idle');
  const audioDataRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    audioDataRef.current = null;
  }, [text]);

  const playNativeFallback = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'th-TH'; 
        utterance.rate = 0.9;
        utterance.onstart = () => { if(mountedRef.current) setStatus('playing'); };
        utterance.onend = () => { if(mountedRef.current) setStatus('idle'); };
        utterance.onerror = () => { if(mountedRef.current) setStatus('idle'); };
        window.speechSynthesis.speak(utterance);
        
        // Safety timeout in case onend doesn't fire
        setTimeout(() => {
            if (mountedRef.current && status === 'playing') setStatus('idle');
        }, 3000);
    } catch (e) {
        if(mountedRef.current) setStatus('idle');
    }
  };

  const handlePlayClick = async (isUserInteraction: boolean) => {
    if (status === 'playing' || status === 'loading') return;

    if(mountedRef.current) setStatus('loading');

    // 1. Start Keep-Alive Oscillator IMMEDIATELY (if user clicked)
    // This holds the audio session open during the network fetch
    let stopKeepAlive = () => {};
    if (isUserInteraction) {
        // Also ensures context is resumed
        stopKeepAlive = audioManager.startKeepAlive();
    }

    try {
        let dataUri = audioDataRef.current;

        // 2. Fetch if not cached
        if (!dataUri) {
            dataUri = await fetchGeminiAudioData(text);
            audioDataRef.current = dataUri;
        }

        // 3. Play
        if (mountedRef.current) setStatus('playing');
        
        // Stop the silent oscillator just before playing the real audio
        stopKeepAlive(); 
        
        // Play the actual audio via Web Audio API
        await audioManager.playDataUri(dataUri);

        if (mountedRef.current) setStatus('idle');

    } catch (error) {
        console.warn("Web Audio playback failed:", error);
        stopKeepAlive(); // Ensure we stop the noise
        
        // 4. Fallback to Native TTS
        // We do NOT use Google Translate TTS here because if Gemini failed due to 
        // network/policy, Google TTS likely will too. Native is safest.
        playNativeFallback();
    }
  };

  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation(); 
        handlePlayClick(true);
      }}
      disabled={status === 'loading' || status === 'playing'}
      type="button" 
      className={`
        flex items-center justify-center gap-2 px-6 py-4 rounded-full text-white font-medium shadow-lg transition-all transform active:scale-95
        ${status === 'loading' ? 'bg-indigo-400 cursor-wait' : 
          status === 'playing' ? 'bg-green-500 cursor-default' :
          'bg-indigo-600 hover:bg-indigo-700 hover:shadow-xl'}
      `}
    >
      {status === 'loading' ? (
        <span className="flex space-x-1">
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_0ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_200ms]"></span>
          <span className="w-1 h-4 bg-white animate-[bounce_1s_infinite_400ms]"></span>
        </span>
      ) : status === 'playing' ? (
        <>
           <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 animate-pulse">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 011.06-1.06 4.25 4.25 0 010 6.014.75.75 0 01-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 010-1.06z" />
          </svg>
          <span>재생 중...</span>
        </>
      ) : (
        <>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
            <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 001.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06zM18.584 5.106a.75.75 0 011.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 11-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 011.06-1.06 4.25 4.25 0 010 6.014.75.75 0 01-1.06-1.06 2.75 2.75 0 000-3.892.75.75 0 010-1.06z" />
            <path d="M16.463 8.288a.75.75 0 011.06 0 2.75 2.75 0 010 3.892.75.75 0 01-1.06-1.06 1.25 1.25 0 000-1.772.75.75 0 010-1.06z" />
          </svg>
          <span>듣기</span>
        </>
      )}
    </button>
  );
};

export default AudioButton;