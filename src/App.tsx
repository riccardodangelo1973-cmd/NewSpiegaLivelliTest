/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  BookOpen, 
  GraduationCap, 
  Send, 
  Trash2, 
  Paperclip, 
  FileText, 
  X, 
  Sparkles, 
  ArrowRight, 
  Check, 
  Loader2, 
  AlertCircle, 
  CornerDownLeft,
  RefreshCw,
  Clock,
  User,
  ExternalLink
} from 'lucide-react';
import Markdown from 'react-markdown';
import { Level, AttachedFile, Message } from './types';

// Suggested topics to stimulate engagement in the high-school curriculum
const EXAMPLES = [
  { text: "La fotosintesi clorofilliana", subject: "Scienze", level: "biennio" },
  { text: "La relatività ristretta di Einstein", subject: "Fisica", level: "triennio" },
  { text: "Dante Alighieri e il Canto di Ulisse", subject: "Italiano", level: "maturita" },
  { text: "La crisi economica del 1929", subject: "Storia", level: "triennio" },
  { text: "La teoria del mondo delle idee di Platone", subject: "Filosofia", level: "maturita" },
  { text: "Il legame chimico covalente", subject: "Chimica", level: "biennio" }
];

export default function App() {
  const [activeLevel, setActiveLevel] = useState<Level>(() => {
    const saved = localStorage.getItem('spiegalivelli_level');
    return (saved as Level) || 'biennio';
  });

  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('spiegalivelli_messages');
    try {
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [inputText, setInputText] = useState('');
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync state to local storage to prevent data loss on browser refresh
  useEffect(() => {
    localStorage.setItem('spiegalivelli_level', activeLevel);
  }, [activeLevel]);

  useEffect(() => {
    localStorage.setItem('spiegalivelli_messages', JSON.stringify(messages));
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Process selected file
  const processFile = (file: File) => {
    setErrorMessage(null);
    if (file.size > 4.5 * 1024 * 1024) {
      setErrorMessage("Il file è troppo grande. Vercel limita gli allegati a un massimo di 4.5 MB.");
      return;
    }

    const mimeType = file.type;
    const isImage = mimeType.startsWith('image/');
    const isPdf = mimeType === 'application/pdf';

    if (!isImage && !isPdf) {
      setErrorMessage("Formato non supportato. Puoi allegare solo immagini o documenti PDF.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const sizeStr = (file.size < 1024 * 1024) 
        ? `${(file.size / 1024).toFixed(1)} KB` 
        : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      setAttachedFile({
        name: file.name,
        size: sizeStr,
        mimeType: mimeType,
        url: URL.createObjectURL(file),
        data: base64String
      });
    };
    reader.onerror = () => {
      setErrorMessage("Si è verificato un errore nel caricamento del file.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const removeAttachedFile = () => {
    if (attachedFile?.url) {
      URL.revokeObjectURL(attachedFile.url);
    }
    setAttachedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleNewConversation = () => {
    if (window.confirm("Vuoi cancellare questa conversazione e iniziarne una nuova?")) {
      messages.forEach(m => {
        if (m.file?.url) {
          URL.revokeObjectURL(m.file.url);
        }
      });
      setMessages([]);
      setAttachedFile(null);
      setErrorMessage(null);
      setInputText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSend = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed && !attachedFile) return;

    setErrorMessage(null);
    setIsLoading(true);

    // 1. Create User Message
    const userMessageId = Date.now().toString();
    const newUserMessage: Message = {
      id: userMessageId,
      role: 'user',
      content: trimmed || `Ho allegato il file "${attachedFile?.name}" per un'analisi.`,
      level: activeLevel,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      file: attachedFile ? { ...attachedFile } : undefined
    };

    // Update messages local state
    const updatedMessages = [...messages, newUserMessage];
    setMessages(updatedMessages);
    
    // Reset inputs
    setInputText('');
    setAttachedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    try {
      // 2. Prepend tag level-specific to the question sent to Gemini:
      // es: [🟢 BIENNIO] la fotosintesi
      const levelTag = activeLevel === 'biennio' ? '[🟢 BIENNIO]' :
                       activeLevel === 'triennio' ? '[🟡 TRIENNIO]' :
                       '[🔴 MATURITÀ]';

      const promptToApi = `${levelTag} ${trimmed || "Analizza questo documento"}`;

      // 3. Request explanation to serverless API
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: promptToApi,
          file: newUserMessage.file ? {
            data: newUserMessage.file.data,
            mimeType: newUserMessage.file.mimeType,
            name: newUserMessage.file.name
          } : undefined,
          // Build history payload omitting file data string representation to save bandwidth
          history: messages.map(m => ({
            role: m.role,
            content: m.role === 'user' ? `${m.level === 'biennio' ? '[🟢 BIENNIO]' : m.level === 'triennio' ? '[🟡 TRIENNIO]' : '[🔴 MATURITÀ]'} ${m.content}` : m.content
          }))
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Errore sconosciuto nella risposta del server.");
      }

      // 4. Create Model Assistant message
      const modelMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content: data.text,
        level: activeLevel,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, modelMessage]);

    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || "Errore di connessione. Verifica che la chiave API di Gemini sia inserita nei Segreti.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(inputText);
    }
  };

  // Get dynamic colors based on educational level
  const getLevelColors = (level: Level) => {
    switch (level) {
      case 'biennio':
        return {
          primary: 'green-600',
          hoverBg: 'hover:bg-green-50/50',
          border: 'border-green-500',
          focusBorder: 'focus-within:border-green-500',
          focusRing: 'focus-within:ring-green-200',
          bgLight: 'bg-green-50/50',
          pillsBg: 'bg-green-100 text-green-800',
          chatBg: 'bg-green-50/10 border-green-100/50',
          btnBg: 'bg-green-500 hover:bg-green-600 text-white',
          textDark: 'text-green-700',
          accentBorder: 'border-green-200'
        };
      case 'triennio':
        return {
          primary: 'amber-600',
          hoverBg: 'hover:bg-amber-50/50',
          border: 'border-amber-500',
          focusBorder: 'focus-within:border-amber-500',
          focusRing: 'focus-within:ring-amber-200',
          bgLight: 'bg-amber-50/50',
          pillsBg: 'bg-amber-100 text-amber-800',
          chatBg: 'bg-amber-50/10 border-amber-100/50',
          btnBg: 'bg-amber-500 hover:bg-amber-600 text-white',
          textDark: 'text-amber-700',
          accentBorder: 'border-amber-200'
        };
      case 'maturita':
        return {
          primary: 'red-600',
          hoverBg: 'hover:bg-red-50/50',
          border: 'border-red-500',
          focusBorder: 'focus-within:border-red-500',
          focusRing: 'focus-within:ring-red-200',
          bgLight: 'bg-red-50/50',
          pillsBg: 'bg-red-100 text-red-800',
          chatBg: 'bg-red-50/10 border-red-100/50',
          btnBg: 'bg-red-500 hover:bg-red-650 text-white',
          textDark: 'text-red-700',
          accentBorder: 'border-red-200'
        };
    }
  };

  const colors = getLevelColors(activeLevel);

  // Dynamic loading messages
  const getLoaderMessage = () => {
    switch (activeLevel) {
      case 'biennio':
        return "Sto elaborando una spiegazione semplice, ricca di analogie reali ed escludendo tecnicismi inutili per renderla subito comprensibile... 🟢";
      case 'triennio':
        return "Sto preparando una spiegazione formale, che fa uso dei termini scientifico-disciplinari corretti e individua collegamenti con le basi già apprese... 🟡";
      case 'maturita':
        return "Sto impostando un discorso maturo e dettagliato, evidenziando riferimenti ad autori, passaggi di teoria specialistica e possibili percorsi d'esame... 🔴";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans selection:bg-blue-100 selection:text-slate-900 relative">
      
      {/* Visual background decorations - Subtle grid lines */}
      <div className="absolute inset-0 paper-pattern opacity-30 pointer-events-none" />

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 sm:px-8 sm:py-10 flex flex-col z-10">

        {/* Elegant Centered Header */}
        <header className="text-center mb-8 relative">
          <div className="inline-flex items-center space-x-2 bg-white px-3 py-1 rounded-full border border-slate-200/80 shadow-xs mb-3 scale-95 transition-all">
            <span className="flex h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[10px] font-semibold text-slate-500 tracking-wider">AISTUDIO DIDATTICA</span>
          </div>
          
          <h1 id="app-title" className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-2">
            SpiegaLivelli
          </h1>
          <p className="text-slate-500 sm:text-lg font-medium max-w-xl mx-auto">
            Scegli il livello della classe e scrivi il concetto da spiegare
          </p>
        </header>

        {/* LEVEL SELECTOR PILLS */}
        <section className="mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Green - BIENNIO Button */}
            <button
              id="level-btn-biennio"
              onClick={() => setActiveLevel('biennio')}
              className={`level-btn flex flex-col items-center p-5 rounded-2xl border-2 shadow-xs cursor-pointer transition-all duration-250 ${
                activeLevel === 'biennio'
                  ? 'border-green-500 bg-green-50 ring-2 ring-green-200 ring-offset-2 scale-[1.02] shadow-sm'
                  : 'border-slate-200 bg-white hover:border-green-200 hover:bg-green-50/30'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xl">🟢</span>
                <span className={`font-bold uppercase tracking-wide text-xs sm:text-sm ${
                  activeLevel === 'biennio' ? 'text-green-700' : 'text-slate-400'
                }`}>Biennio</span>
              </div>
              <p className={`text-xs mb-2.5 font-medium ${
                activeLevel === 'biennio' ? 'text-green-600' : 'text-slate-400'
              }`}>Primo approccio al concetto</p>
              <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${
                activeLevel === 'biennio' ? 'bg-green-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}>14-16 ANNI</span>
            </button>

            {/* Amber - TRIENNIO Button */}
            <button
              id="level-btn-triennio"
              onClick={() => setActiveLevel('triennio')}
              className={`level-btn flex flex-col items-center p-5 rounded-2xl border-2 shadow-xs cursor-pointer transition-all duration-250 ${
                activeLevel === 'triennio'
                  ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-200 ring-offset-2 scale-[1.02] shadow-sm'
                  : 'border-slate-200 bg-white hover:border-amber-200 hover:bg-amber-50/30'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xl">🟡</span>
                <span className={`font-bold uppercase tracking-wide text-xs sm:text-sm ${
                  activeLevel === 'triennio' ? 'text-amber-700' : 'text-slate-400'
                }`}>Triennio</span>
              </div>
              <p className={`text-xs mb-2.5 font-medium text-center ${
                activeLevel === 'triennio' ? 'text-amber-600' : 'text-slate-400'
              }`}>Ha già le basi della materia</p>
              <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${
                activeLevel === 'triennio' ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}>16-18 ANNI</span>
            </button>

            {/* Red - MATURITÀ Button */}
            <button
              id="level-btn-maturita"
              onClick={() => setActiveLevel('maturita')}
              className={`level-btn flex flex-col items-center p-5 rounded-2xl border-2 shadow-xs cursor-pointer transition-all duration-250 ${
                activeLevel === 'maturita'
                  ? 'border-red-500 bg-red-50 ring-2 ring-red-200 ring-offset-2 scale-[1.02] shadow-sm'
                  : 'border-slate-200 bg-white hover:border-red-200 hover:bg-red-50/30'
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xl">🔴</span>
                <span className={`font-bold uppercase tracking-wide text-xs sm:text-sm ${
                  activeLevel === 'maturita' ? 'text-red-700' : 'text-slate-400'
                }`}>Maturità</span>
              </div>
              <p className={`text-xs mb-2.5 font-medium text-center ${
                activeLevel === 'maturita' ? 'text-red-600' : 'text-slate-400'
              }`}>Verso l'esame di stato</p>
              <span className={`text-[10px] font-bold px-3 py-1 rounded-full ${
                activeLevel === 'maturita' ? 'bg-red-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}>QUINTO ANNO</span>
            </button>

          </div>
        </section>

        {/* CHAT CHRONICLE WINDOW */}
        <section className="flex-1 glass rounded-3xl overflow-hidden shadow-xl flex flex-col mb-6 min-h-[400px]">
          
          {/* Header of Chat pane - indicating active caliber */}
          <div className="bg-white/60 backdrop-blur-md px-6 py-4 border-b border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-500">
            <span className="flex items-center space-x-2">
              <span className={`h-2.5 w-2.5 rounded-full ${
                activeLevel === 'biennio' ? 'bg-green-500' : activeLevel === 'triennio' ? 'bg-amber-500' : 'bg-red-500'
              } animate-pulse`} />
              <span>
                Modalità di spiegazione attiva: <strong className={`${
                  activeLevel === 'biennio' ? 'text-green-600' : activeLevel === 'triennio' ? 'text-amber-600' : 'text-red-600'
                } uppercase tracking-wider`}>{activeLevel}</strong>
              </span>
            </span>

            <span className="text-slate-400 font-mono">
              {messages.length} elementi salvati nel diario
            </span>
          </div>

          {/* Messages Loop */}
          <div className="flex-grow p-6 overflow-y-auto space-y-6 select-text bg-white/40">
            {messages.length === 0 ? (
              // Empty State Welcome Board
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-5 max-w-xl mx-auto py-12">
                <div className="p-4 bg-slate-100/80 text-slate-600 rounded-2xl border border-slate-200/50 shadow-inner">
                  <BookOpen className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-lg">Pronto per la spiegazione</h3>
                  <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                    Benvenuto in SpiegaLivelli! Scegli la classe in alto, scrivi un argomento del programma scolastico, oppure carica un estratto di testo o di esercizio per ottenerne la spiegazione concettuale di base.
                  </p>
                </div>

                {/* Recommendations Grid */}
                <div className="w-full pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 block text-center">Spunti di studio rapidi:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                    {EXAMPLES.map((ex, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setActiveLevel(ex.level as Level);
                          setInputText(ex.text);
                        }}
                        className="px-4 py-3 bg-white hover:bg-slate-50 border border-slate-100 rounded-xl transition shadow-2xs text-xs flex flex-col text-left space-y-1 font-medium cursor-pointer group"
                      >
                        <span className="text-slate-800 font-semibold group-hover:text-slate-900 leading-tight">{ex.text}</span>
                        <div className="flex items-center justify-between w-full text-[10px] text-slate-400">
                          <span>Materia: {ex.subject}</span>
                          <span className={`${
                            ex.level === 'biennio' ? 'text-green-600' : ex.level === 'triennio' ? 'text-amber-600' : 'text-red-600'
                          } uppercase font-bold tracking-wider`}>
                            {ex.level === 'biennio' ? 'BIENNIO' : ex.level === 'triennio' ? 'TRIENNIO' : 'MATURITÀ'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

              </div>
            ) : (
              // Active Message Timeline
              <div className="space-y-6">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const msgColors = getLevelColors(msg.level);

                  return (
                    <div 
                      key={msg.id} 
                      className={`flex space-x-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {/* Avatar for Assistant */}
                      {!isUser && (
                        <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs border ${
                          msg.level === 'biennio' ? 'bg-green-50 border-green-200 text-green-600' :
                          msg.level === 'triennio' ? 'bg-amber-50 border-amber-200 text-amber-600' :
                          'bg-red-50 border-red-200 text-red-600'
                        }`}>
                          <Sparkles className="h-4 w-4" />
                        </div>
                      )}

                      {/* Msg Wrap */}
                      <div className={`shadow-xs relative ${
                        isUser 
                          ? 'bg-slate-800 text-white p-4 rounded-2xl rounded-tr-none max-w-[75%] shadow-md' 
                          : `bg-white p-5 rounded-2xl rounded-tl-none max-w-[85%] shadow-xs border border-slate-105`
                      }`}>
                        
                        {/* Meta Category label */}
                        <div className="flex items-center justify-between mb-2 space-x-6 border-b border-dashed pb-1.5 border-slate-200/50">
                          <span className={`text-[10px] font-bold uppercase tracking-wider ${isUser ? 'text-slate-300' : 'text-slate-400'}`}>
                            {isUser ? 'Hai Domandato' : `Spiegazione calibrata`}
                          </span>

                          <span className={`text-[9px] font-mono ${isUser ? 'text-slate-400' : 'text-slate-400'}`}>
                            Classe: {msg.level.toUpperCase()} • {msg.timestamp}
                          </span>
                        </div>

                        {/* Attached document inside the chat bubble */}
                        {msg.file && (
                          <div className={`mb-3.5 p-3 rounded-xl border flex items-center space-x-2 text-xs leading-normal ${
                            isUser 
                              ? 'bg-slate-700 border-slate-600 text-slate-100' 
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}>
                            {msg.file.mimeType.startsWith('image/') ? (
                              <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-slate-250 bg-slate-100 shrink-0">
                                <img 
                                  src={msg.file.url} 
                                  alt={msg.file.name} 
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover" 
                                />
                              </div>
                            ) : (
                              <div className="p-2.5 bg-red-50 text-red-600 rounded-lg shrink-0">
                                <FileText className="h-6 w-6" />
                              </div>
                            )}
                            <div className="overflow-hidden">
                              <p className="font-bold truncate">{msg.file.name}</p>
                              <p className="text-[10px] opacity-80">{msg.file.size} • PDF Documento allegato</p>
                            </div>
                          </div>
                        )}

                        {/* Actual content of the text - rendered in Markdown for the model */}
                        <div className={`break-words leading-relaxed text-sm ${isUser ? 'text-slate-100' : 'text-slate-850'}`}>
                          {isUser ? (
                            <p className="whitespace-pre-wrap font-medium">{msg.content}</p>
                          ) : (
                            <div className="markdown-body font-medium">
                              <Markdown>{msg.content}</Markdown>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Avatar for User */}
                      {isUser && (
                        <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Educational Loading State */}
            {isLoading && (
              <div className="flex space-x-3.5 justify-start animate-fade-in">
                <div className="h-9 w-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 animate-bounce text-slate-400">
                  <GraduationCap className="h-4 w-4" />
                </div>
                
                <div className="max-w-[85%] rounded-2xl rounded-tl-none p-5 bg-white border border-slate-150 text-slate-600 shadow-xs">
                  <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 mb-2">
                    <Loader2 className="h-3 w-3 animate-spin text-slate-500" />
                    <span>ELABORAZIONE CONCETTO DIDATTICO DA PARTE DI SPIEGALIVELLI...</span>
                  </div>
                  <p className="text-xs leading-relaxed italic text-slate-500 font-medium">
                    {getLoaderMessage()}
                  </p>
                  
                  {/* Visual simulated pulse */}
                  <div className="mt-3 flex space-x-1.5 justify-start">
                    <span className={`h-1.5 w-1.5 rounded-full ${activeLevel === 'biennio' ? 'bg-green-400' : activeLevel === 'triennio' ? 'bg-amber-400' : 'bg-red-400'} animate-pulse [animation-delay:-0.3s]`} />
                    <span className={`h-1.5 w-1.5 rounded-full ${activeLevel === 'biennio' ? 'bg-green-400' : activeLevel === 'triennio' ? 'bg-amber-400' : 'bg-red-400'} animate-pulse [animation-delay:-0.15s]`} />
                    <span className={`h-1.5 w-1.5 rounded-full ${activeLevel === 'biennio' ? 'bg-green-400' : activeLevel === 'triennio' ? 'bg-amber-400' : 'bg-red-400'} animate-pulse`} />
                  </div>
                </div>
              </div>
            )}

            {/* Error banner block */}
            {errorMessage && (
              <div className="p-4.5 bg-red-50 border border-red-100 rounded-xl text-red-800 flex items-start space-x-3 animate-fade-in">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <span className="font-bold">Attenzione:</span> {errorMessage}
                  <button 
                    onClick={() => handleSend(inputText)}
                    className="ml-2 underline font-bold hover:text-red-950 cursor-pointer"
                  >
                    Riprova
                  </button>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Core bottom action section */}
          <div className="p-4 border-t border-slate-100 bg-white/60 flex justify-between items-center flex-wrap gap-2.5">
            <button 
              onClick={handleNewConversation}
              className="text-xs font-semibold text-slate-400 hover:text-red-600 flex items-center gap-2 bg-slate-50 hover:bg-red-50/50 border border-slate-100 hover:border-red-100 px-4 py-2 rounded-xl transition-colors cursor-pointer group"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400 group-hover:text-red-500" />
              <span>Nuova conversazione</span>
            </button>
            
            <div className="flex gap-2 items-center text-xs text-slate-400 font-medium">
              Livello attivo: <span className={`font-bold uppercase tracking-wider text-xs ${
                activeLevel === 'biennio' ? 'text-green-600' : activeLevel === 'triennio' ? 'text-amber-500' : 'text-red-500'
              }`}>{activeLevel === 'biennio' ? 'Biennio' : activeLevel === 'triennio' ? 'Triennio' : 'Maturità'}</span>
            </div>
          </div>

        </section>

        {/* INPUT EDITOR AREA */}
        <section 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative rounded-2xl transition-all duration-300 ${
            isDragOver 
              ? 'bg-blue-50/60 border-2 border-dashed border-blue-400 p-2 transform scale-[1.01]' 
              : 'bg-transparent p-0'
          }`}
        >
          {isDragOver && (
            <div className="absolute inset-x-0 bottom-full mb-3 flex justify-center z-20 pointer-events-none">
              <span className="bg-slate-800 text-white font-extrabold text-xs px-4 py-2 rounded-full shadow-lg flex items-center space-x-1.5">
                <Paperclip className="h-3.5 w-3.5 animate-pulse" />
                <span>Rilascia qui il file per l'analisi didattica</span>
              </span>
            </div>
          )}

          {/* Visual attachment preview pane */}
          {attachedFile && (
            <div className="mb-3 bg-white/95 backdrop-blur-md border border-slate-200/80 p-2 rounded-xl flex items-center justify-between max-w-sm shadow-xs animate-fade-in relative z-20">
              <div className="flex items-center space-x-2.5 overflow-hidden">
                {attachedFile.mimeType.startsWith('image/') ? (
                  <div className="relative h-10 w-10 border border-slate-250 rounded-lg overflow-hidden shrink-0 bg-slate-50">
                    <img 
                      src={attachedFile.url} 
                      alt="preview" 
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover" 
                    />
                  </div>
                ) : (
                  <div className="p-2 bg-red-50 text-red-600 rounded-lg shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="text-xs truncate">
                  <p className="font-bold text-slate-800 truncate leading-tight">{attachedFile.name}</p>
                  <p className="text-[10px] text-slate-400 font-bold leading-none mt-1 uppercase">
                    {attachedFile.size} • {attachedFile.mimeType.split('/').pop()}
                  </p>
                </div>
              </div>

              <button
                onClick={removeAttachedFile}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg shrink-0 transition cursor-pointer"
                title="Rimuovi allegato"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Professional Input editor setup: absolute flex layout gap-3 */}
          <div className="relative flex items-center gap-3">
            
            {/* File attachment circular button on left */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*,application/pdf"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-none p-4 rounded-2xl bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition shadow-xs cursor-pointer flex items-center justify-center shrink-0 border border-slate-200"
              title="Allega PDF o Immagine"
            >
              <Paperclip className="h-5 w-5" />
            </button>

            {/* Input wrap container with state-based border match */}
            <div className={`flex-grow flex items-center bg-white rounded-2xl border-2 shadow-sm overflow-hidden pr-2 transition-all duration-200 ${
              activeLevel === 'biennio' ? 'border-green-500 focus-within:ring-2 focus-within:ring-green-100' :
              activeLevel === 'triennio' ? 'border-amber-500 focus-within:ring-2 focus-within:ring-amber-100' :
              'border-red-500 focus-within:ring-2 focus-within:ring-red-100'
            }`}>
              <input 
                type="text" 
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Che concetto vuoi che ti spieghi?" 
                className="flex-1 px-5 py-4 text-slate-700 bg-transparent focus:outline-hidden text-sm"
              />

              {/* Action trigger button */}
              <button 
                type="button"
                onClick={() => handleSend(inputText)}
                disabled={(!inputText.trim() && !attachedFile) || isLoading}
                className={`p-3 rounded-xl shadow-xs transition-all flex items-center justify-center cursor-pointer transform active:scale-95 shrink-0 ${
                  (!inputText.trim() && !attachedFile) || isLoading
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                    : `${
                      activeLevel === 'biennio' ? 'bg-green-500 hover:bg-green-600 text-white shadow-green-100' :
                      activeLevel === 'triennio' ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-100' :
                      'bg-red-500 hover:bg-red-600 text-white shadow-red-100'
                    }`
                }`}
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </button>
            </div>

          </div>

          <p className="text-[10px] text-slate-400 text-center mt-2 font-medium">
            Premi <kbd className="bg-white border border-slate-200 px-1 py-0.5 rounded text-slate-600 shadow-2xs font-mono font-bold">Invio</kbd> per inviare la tua richiesta didattica.
          </p>

        </section>

      </main>

      {/* Scholastic standard footer */}
      <footer className="py-6 px-4 text-center text-xs text-slate-400 border-t border-slate-200 bg-white/50 backdrop-blur-sm z-10 w-full mt-auto">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 font-medium">
          <p>
            SpiegaLivelli &copy; 2026 — Piattaforma Didattica Sperimentale per la Scuola Italiana
          </p>
          <div className="flex items-center space-x-3 text-[10px] tracking-wider uppercase font-bold">
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              <span>Biennio</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              <span>Triennio</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              <span>Maturità</span>
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
