import { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { ConnectionState, ChatMessage, TurnSource } from '../types';
import { createPcmBlob, base64ToBytes, decodeAudioData } from '../utils/audioUtils';

const API_KEY = process.env.API_KEY as string;
const MODEL_NAME = 'gemini-2.5-flash-native-audio-preview-09-2025';

// Config constants
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const BUFFER_SIZE = 4096;

export const useLiveAPI = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [volume, setVolume] = useState<number>(0);
  
  // Audio Contexts and Nodes
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  
  // State needed for audio scheduling
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  
  // Session and Streams
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Helper to update or add message
  const updateMessages = useCallback((text: string, source: TurnSource, isFinal: boolean) => {
    setMessages((prev) => {
      const lastMsg = prev[prev.length - 1];
      // If the last message is from the same source and not final, update it
      if (lastMsg && lastMsg.source === source && !lastMsg.isFinal) {
        return [
          ...prev.slice(0, -1),
          { ...lastMsg, text: text || lastMsg.text, isFinal } // Keep old text if new text is empty/chunk
        ];
      }
      // Otherwise add new message
      if (text) {
        return [
          ...prev,
          {
            id: Date.now().toString(),
            text,
            source,
            timestamp: new Date(),
            isFinal,
          },
        ];
      }
      return prev;
    });
  }, []);

  const connect = useCallback(async () => {
    if (!API_KEY) {
      console.error("API Key not found");
      setConnectionState(ConnectionState.ERROR);
      return;
    }

    try {
      setConnectionState(ConnectionState.CONNECTING);
      const ai = new GoogleGenAI({ apiKey: API_KEY });

      // Initialize Audio Contexts
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: INPUT_SAMPLE_RATE
      });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: OUTPUT_SAMPLE_RATE
      });

      // Initialize Analysers for visualization
      inputAnalyserRef.current = inputAudioContextRef.current.createAnalyser();
      inputAnalyserRef.current.fftSize = 256;
      outputAnalyserRef.current = outputAudioContextRef.current.createAnalyser();
      outputAnalyserRef.current.fftSize = 256;

      // Get User Media
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Initialize Session
      const sessionPromise = ai.live.connect({
        model: MODEL_NAME,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: "You are a helpful, futuristic voice assistant. Keep responses concise and conversational.",
        },
        callbacks: {
          onopen: () => {
            setConnectionState(ConnectionState.CONNECTED);
            
            // Setup Input Processing
            if (!inputAudioContextRef.current || !mediaStreamRef.current) return;
            
            const source = inputAudioContextRef.current.createMediaStreamSource(mediaStreamRef.current);
            const processor = inputAudioContextRef.current.createScriptProcessor(BUFFER_SIZE, 1, 1);
            
            // Connect source -> analyser -> processor -> dest
            source.connect(inputAnalyserRef.current!);
            inputAnalyserRef.current!.connect(processor);
            processor.connect(inputAudioContextRef.current.destination);

            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createPcmBlob(inputData);
              
              // Send to Gemini
              sessionPromise.then((session: any) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
          },
          onmessage: async (msg: LiveServerMessage) => {
            const { serverContent } = msg;

            // Handle Transcription (User & AI)
            if (serverContent?.inputTranscription) {
                // We append text accumulatively in the UI helper, but the API sends chunks
                // Simulating full text update for smoother UI for now or handling chunks
                // Note: Input transcription events usually signify the user finished speaking or is speaking
                 updateMessages(serverContent.inputTranscription.text, TurnSource.USER, !!serverContent.turnComplete);
            }
            
            if (serverContent?.outputTranscription) {
               updateMessages(serverContent.outputTranscription.text, TurnSource.AI, !!serverContent.turnComplete);
            }

            // Handle Audio Output
            const audioData = serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData && outputAudioContextRef.current && outputAnalyserRef.current) {
              const ctx = outputAudioContextRef.current;
              const bytes = base64ToBytes(audioData);
              const audioBuffer = await decodeAudioData(bytes, ctx, OUTPUT_SAMPLE_RATE, 1);

              // Scheduling
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputAnalyserRef.current); // Connect to visualizer
              outputAnalyserRef.current.connect(ctx.destination);
              
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              
              sourcesRef.current.add(source);
              source.onended = () => sourcesRef.current.delete(source);
            }

            // Handle Interruption
            if (serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onclose: () => {
            setConnectionState(ConnectionState.DISCONNECTED);
          },
          onerror: (err) => {
            console.error(err);
            setConnectionState(ConnectionState.ERROR);
          }
        }
      });

      sessionPromiseRef.current = sessionPromise;

    } catch (error) {
      console.error("Connection failed:", error);
      setConnectionState(ConnectionState.ERROR);
    }
  }, [updateMessages]);

  const disconnect = useCallback(() => {
    if (sessionPromiseRef.current) {
      // There is no direct .close() on the promise itself in the snippet, 
      // but typically we stop sending and close contexts.
      // The library might not expose a clean close method on the promise result directly in all versions,
      // but standard WebSocket behavior applies.
      // Re-implementing strict cleanup:
      mediaStreamRef.current?.getTracks().forEach(t => t.stop());
      inputAudioContextRef.current?.close();
      outputAudioContextRef.current?.close();
      sourcesRef.current.forEach(s => s.stop());
      
      setConnectionState(ConnectionState.DISCONNECTED);
      sessionPromiseRef.current = null;
    }
  }, []);

  // Animation Loop for Volume Visualizer
  useEffect(() => {
    let animationFrameId: number;
    
    const updateVolume = () => {
      let maxVol = 0;
      
      // Check Input Volume
      if (inputAnalyserRef.current) {
        const data = new Uint8Array(inputAnalyserRef.current.frequencyBinCount);
        inputAnalyserRef.current.getByteFrequencyData(data);
        const vol = data.reduce((a, b) => a + b) / data.length;
        if (vol > maxVol) maxVol = vol;
      }

      // Check Output Volume
      if (outputAnalyserRef.current) {
        const data = new Uint8Array(outputAnalyserRef.current.frequencyBinCount);
        outputAnalyserRef.current.getByteFrequencyData(data);
        const vol = data.reduce((a, b) => a + b) / data.length;
        // AI voice usually clearer, give it a boost in visualization presence
        if (vol > maxVol) maxVol = vol; 
      }

      setVolume(maxVol / 255); // Normalize 0-1
      animationFrameId = requestAnimationFrame(updateVolume);
    };

    updateVolume();

    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return {
    connectionState,
    connect,
    disconnect,
    messages,
    volume
  };
};