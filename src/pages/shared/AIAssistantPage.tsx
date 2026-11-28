import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FileUp,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import type {
  AuthUser,
  ChatMessage,
  PdfStudyResponse,
  QuizGenerateResponse,
} from '../../types/campus';

type WorkspaceTab = 'tutor' | 'assignment' | 'pdf' | 'quiz';

const SUBJECT_OPTIONS = [
  'General & Personal Academics',
  'Design & Analysis of Algorithms (CSE 3101)',
  'Database Management Systems (CSE 3108)',
  'Operating Systems (CSE 3104)',
  'Computer Networks (CSE 3112)',
  'Java & Object-Oriented Programming',
  'Engineering Mathematics',
];

const PERSONAL_PROMPTS = [
  'What is my overall attendance right now and which subject needs recovery for 75%?',
  'Which assignments are pending and what should I prioritize first?',
  'What university notices or exam dates do I need to watch this week?',
  'Review my syllabus completion and recommend a 4-day study plan for upcoming exams.',
  'Which upcoming ITER campus events match my CSE 5th Sem profile?',
];

const ACADEMIC_PROMPTS = [
  'Explain Dynamic Programming vs. Greedy Algorithms with a concise code example.',
  'Walk through B+ Tree insertion and why databases prefer B+ Trees over BSTs.',
  'Explain Deadlock avoidance using Banker’s Algorithm with a small numerical example.',
];

export interface AiInitialPrompt {
  tab: 'tutor' | 'assignment';
  subject?: string;
  prompt: string;
  nonce: number;
}

/**
 * Clean safe JSX formatter for AI responses (no dangerouslySetInnerHTML).
 * Renders fenced code blocks, numbered/bullet lists, headings, and inline bold segments.
 */
function FormattedAiText({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const segments: Array<{ type: 'code' | 'text'; lang?: string; content: string }> = [];
    const codeRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = codeRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ type: 'text', content: text.slice(lastIndex, match.index) });
      }
      segments.push({ type: 'code', lang: match[1] || 'code', content: match[2].trimEnd() });
      lastIndex = codeRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      segments.push({ type: 'text', content: text.slice(lastIndex) });
    }
    return segments;
  }, [text]);

  const renderInlineBold = (line: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-navy-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[12px] text-navy-900"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <div key={bIdx} className="overflow-hidden rounded-lg border border-slate-200 bg-navy-950">
              <div className="border-b border-white/10 px-3 py-1 font-mono text-[11px] text-slate-300">
                {block.lang}
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-slate-100">
                <code>{block.content}</code>
              </pre>
            </div>
          );
        }

        const lines = block.content.split('\n');
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trim();
              if (!line) return <div key={lIdx} className="h-1" />;

              if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
                const headingText = line.replace(/^#{1,3}\s+/, '');
                return (
                  <p key={lIdx} className="pt-1 font-display text-sm font-bold text-navy-900">
                    {renderInlineBold(headingText)}
                  </p>
                );
              }

              if (/^[-*•]\s+/.test(line)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-electric-600" />
                    <span className="flex-1">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }

              if (/^\d+\.\s+/.test(line)) {
                const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
                if (numMatch) {
                  return (
                    <div key={lIdx} className="flex items-start gap-2 pl-1">
                      <span className="font-mono text-xs font-semibold text-electric-600 pt-0.5 shrink-0">
                        {numMatch[1]}
                      </span>
                      <span className="flex-1">{renderInlineBold(numMatch[2])}</span>
                    </div>
                  );
                }
              }

              return <p key={lIdx}>{renderInlineBold(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export function AIAssistantPage({
  user,
  initialPrompt,
  onClearInitialPrompt,
}: {
  user: AuthUser;
  initialPrompt?: AiInitialPrompt | null;
  onClearInitialPrompt?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('tutor');

  // 1. Tutor & Personal Assistant State
  const [selectedSubject, setSelectedSubject] = useState(SUBJECT_OPTIONS[0]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      sender: 'assistant',
      text: `Hello ${user.fullName.split(' ')[0]}. I am your Campus Buddy Academic AI powered by Gemini. I have read-only access to your live ITER attendance, syllabus progress, assignments, exams, timetable, notices, and campus events — ask any personal academic or engineering question to begin.`,
      timestamp: 'Now',
      modeLabel: 'Academic Tutor',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // 2. Assignment Solver State
  const [assignSubject, setAssignSubject] = useState(SUBJECT_OPTIONS[1]);
  const [assignQuestion, setAssignQuestion] = useState('');
  const [assignAttempt, setAssignAttempt] = useState('');
  const [assignSolution, setAssignSolution] = useState<string | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // 3. PDF Study Assistant State
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [pdfSizeLabel, setPdfSizeLabel] = useState<string>('');
  const [pdfFocus, setPdfFocus] = useState('');
  const [pdfResult, setPdfResult] = useState<PdfStudyResponse | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // 4. Quiz Generator State
  const [quizTopic, setQuizTopic] = useState('Dynamic Programming, Graph Shortest Paths, and B+ Trees');
  const [quizCount, setQuizCount] = useState(5);
  const [useUploadedPdfForQuiz, setUseUploadedPdfForQuiz] = useState(false);
  const [quizData, setQuizData] = useState<QuizGenerateResponse | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialPrompt) return;
    setActiveTab(initialPrompt.tab);
    if (initialPrompt.tab === 'assignment') {
      if (initialPrompt.subject) {
        const matched = SUBJECT_OPTIONS.find((s) =>
          s.toLowerCase().includes(initialPrompt.subject!.split(' ')[0].toLowerCase())
        );
        if (matched) setAssignSubject(matched);
      }
      setAssignQuestion(initialPrompt.prompt);
    } else {
      if (initialPrompt.subject) {
        const matched = SUBJECT_OPTIONS.find((s) =>
          s.toLowerCase().includes(initialPrompt.subject!.split(' ')[0].toLowerCase())
        );
        if (matched) setSelectedSubject(matched);
      }
      setChatInput(initialPrompt.prompt);
    }
    onClearInitialPrompt?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt?.nonce]);

  const sendChatMessage = async (
    promptText: string,
    mode: 'qa' | 'assignment' | 'personal' = 'qa',
    subjectOverride?: string
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    const currentHistory = messages.map((m) => ({ sender: m.sender, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatError(null);
    setChatLoading(true);

    try {
      const res = await apiClient.sendAiChatMessage(trimmed, currentHistory, {
        mode,
        subject: subjectOverride ?? selectedSubject,
      });

      if (!res || typeof res.reply !== 'string' || !res.reply.trim()) {
        throw new ApiError('Received an empty response from Campus Buddy AI. Please retry.', 502);
      }

      const replyText = res.reply.trim();
      const replyTimestamp =
        typeof res.timestamp === 'string' && res.timestamp.trim()
          ? res.timestamp
          : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'assistant',
          text: replyText,
          timestamp: replyTimestamp,
          modeLabel: mode === 'personal' ? 'Personal Advisor' : mode === 'assignment' ? 'Assignment Solver' : 'Academic Tutor',
        },
      ]);
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : 'Could not reach the Gemini AI service.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSolveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (assignQuestion.trim().length < 8) {
      setAssignError('Please enter your assignment question (at least 8 characters).');
      return;
    }
    setAssignError(null);
    setAssignLoading(true);
    setAssignSolution(null);

    const combinedPrompt = assignAttempt.trim()
      ? `Assignment Question (${assignSubject}):\n${assignQuestion.trim()}\n\nMy Current Attempt / Notes:\n${assignAttempt.trim()}`
      : `Assignment Question (${assignSubject}):\n${assignQuestion.trim()}`;

    try {
      const res = await apiClient.sendAiChatMessage(combinedPrompt, [], {
        mode: 'assignment',
        subject: assignSubject,
      });
      if (!res || typeof res.reply !== 'string') {
        throw new ApiError('Received an empty response from Gemini.', 502);
      }
      setAssignSolution(res.reply.trim());
    } catch (err) {
      setAssignError(err instanceof ApiError ? err.message : 'Unable to solve assignment right now.');
    } finally {
      setAssignLoading(false);
    }
  };

  const handleMoveSolutionToFollowUp = () => {
    if (!assignSolution) return;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      {
        id: `user-asg-${Date.now()}`,
        sender: 'user',
        text: `[${assignSubject}] ${assignQuestion.trim()}`,
        timestamp: nowTime,
      },
      {
        id: `ai-asg-${Date.now() + 1}`,
        sender: 'assistant',
        text: assignSolution,
        timestamp: nowTime,
        modeLabel: 'Assignment Solver',
      },
    ]);
    setActiveTab('tutor');
  };

  const handlePdfFileSelect = (file: File | undefined) => {
    setPdfError(null);
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Please select a valid PDF document (.pdf).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setPdfError('PDF file exceeds 6MB. Please upload a smaller study file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setPdfError('Could not read the selected PDF file.');
        return;
      }
      setPdfFileName(file.name);
      setPdfBase64(result);
      setPdfSizeLabel(`${(file.size / 1024).toFixed(1)} KB`);
      setPdfResult(null);
    };
    reader.onerror = () => setPdfError('Failed to read PDF file.');
    reader.readAsDataURL(file);
  };

  const handleAnalyzePdf = async () => {
    if (!pdfBase64 || !pdfFileName) {
      setPdfError('Upload a PDF document first.');
      return;
    }
    setPdfError(null);
    setPdfLoading(true);
    try {
      const res = await apiClient.analyzePdfStudyMaterial({
        fileName: pdfFileName,
        base64Data: pdfBase64,
        focusPrompt: pdfFocus.trim() || undefined,
      });
      setPdfResult(res);
    } catch (err) {
      setPdfError(err instanceof ApiError ? err.message : 'Unable to summarize PDF right now.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleGenerateQuiz = async (fromPdf = false) => {
    setQuizError(null);
    const shouldUsePdf = fromPdf || (useUploadedPdfForQuiz && Boolean(pdfBase64));
    if (!shouldUsePdf && quizTopic.trim().length < 4) {
      setQuizError('Enter a topic or paste study notes (at least 4 characters), or attach a PDF.');
      return;
    }

    setQuizLoading(true);
    setQuizSubmitted(false);
    setSelectedAnswers({});
    setQuizData(null);

    try {
      const res = await apiClient.generatePracticeQuiz({
        topicOrContent: shouldUsePdf ? pdfFileName ?? quizTopic : quizTopic.trim(),
        pdfBase64: shouldUsePdf && pdfBase64 ? pdfBase64 : undefined,
        questionCount: quizCount,
      });
      setQuizData(res);
    } catch (err) {
      setQuizError(err instanceof ApiError ? err.message : 'Unable to generate quiz right now.');
    } finally {
      setQuizLoading(false);
    }
  };

  const quizScore = useMemo(() => {
    if (!quizData || !quizSubmitted) return null;
    const correct = quizData.questions.filter((q) => selectedAnswers[q.id] === q.correctIndex).length;
    return {
      correct,
      total: quizData.questions.length,
      percent: Math.round((correct / quizData.questions.length) * 100),
    };
  }, [quizData, quizSubmitted, selectedAnswers]);

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'tutor', label: 'AI Tutor & Personal Advisor', icon: Sparkles },
    { id: 'assignment', label: 'Assignment Solver', icon: BookOpen },
    { id: 'pdf', label: 'PDF Study Assistant', icon: FileText },
    { id: 'quiz', label: 'Quiz Generator', icon: ClipboardCheck },
  ];

  return (
    <div className="space-y-5">
      {/* Learning Workspace Header + Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-medium text-electric-600">
              Gemini Academic Workspace · Connected to Live Student Profile
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
              Campus Buddy Academic AI
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Concept tutoring, step-by-step assignment help, PDF study notes, interactive quizzes, and live attendance, exam, syllabus, and notice intelligence.
            </p>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Grounded in your live Campus Buddy portal records. AI guidance is advisory and never replaces official ITER university records.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-100 p-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    active ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  <tab.icon className={`h-3.5 w-3.5 ${active ? 'text-electric-600' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: AI TUTOR & PERSONAL ACADEMIC ASSISTANT */}
      {activeTab === 'tutor' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Academic Tools Rail */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <label htmlFor="ai-subject" className="block text-xs font-semibold text-navy-900">
                Active Focus Subject
              </label>
              <select
                id="ai-subject"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-navy-900 focus:border-electric-600 focus:bg-white focus:outline-none"
              >
                {SUBJECT_OPTIONS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>

              <div className="mt-5">
                <p className="text-xs font-semibold text-navy-900">Ask About Your Live Record</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Uses your actual ITER attendance, deadlines & timetable.
                </p>
                <div className="mt-2.5 space-y-2">
                  {PERSONAL_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => void sendChatMessage(q, 'personal', 'Personal Academic Data')}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left text-xs leading-snug text-slate-700 hover:border-electric-600 hover:bg-white disabled:opacity-50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-navy-900">Engineering Concept Prompts</p>
                <div className="mt-2.5 space-y-2">
                  {ACADEMIC_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => void sendChatMessage(q, 'qa', selectedSubject)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-left text-xs leading-snug text-slate-700 hover:border-electric-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Right Conversation Canvas */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8 min-h-[560px]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <GraduationCap className="h-4 w-4 text-electric-600" />
                <span className="font-semibold text-navy-900">{selectedSubject}</span>
                <span>·</span>
                <span>Multi-turn memory active</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMessages(messages.slice(0, 1));
                  setChatError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Chat</span>
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 max-h-[520px]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-4 py-3.5 ${
                      msg.sender === 'user'
                        ? 'bg-navy-900 text-sm text-white leading-relaxed'
                        : 'border border-slate-200 bg-slate-50/80'
                    }`}
                  >
                    {msg.sender === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <FormattedAiText text={msg.text} />
                    )}
                  </div>
                  <span className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                    {msg.sender === 'user'
                      ? user.fullName.split(' ')[0]
                      : msg.modeLabel || 'Campus Buddy AI'}{' '}
                    · {msg.timestamp}
                  </span>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 w-fit">
                  <Sparkles className="h-4 w-4 text-electric-600 animate-spin" />
                  <span>Thinking with Gemini...</span>
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                  <span>{chatError}</span>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const isPersonal =
                  selectedSubject.includes('Personal') ||
                  /\b(my attendance|my assignments|my timetable|75%|lowest attendance|revision plan)\b/i.test(
                    chatInput
                  );
                void sendChatMessage(chatInput, isPersonal ? 'personal' : 'qa', selectedSubject);
              }}
              className="flex items-center gap-2.5 border-t border-slate-200 p-4"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask an engineering concept, follow-up question, or query your attendance..."
                aria-label="Ask Campus Buddy Academic AI"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: ASSIGNMENT SOLVER */}
      {activeTab === 'assignment' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSolveAssignment}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-navy-900">
                Step-by-Step Assignment Solver
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Paste a problem from DSA, DBMS, OS, Java, or Mathematics for a structured conceptual walkthrough.
              </p>
            </div>

            <div>
              <label htmlFor="asg-sub" className="block text-xs font-medium text-slate-700">
                Course / Subject
              </label>
              <select
                id="asg-sub"
                value={assignSubject}
                onChange={(e) => setAssignSubject(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
              >
                {SUBJECT_OPTIONS.slice(1).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="asg-q" className="block text-xs font-medium text-slate-700">
                Assignment Question / Problem Statement
              </label>
              <textarea
                id="asg-q"
                rows={5}
                value={assignQuestion}
                onChange={(e) => setAssignQuestion(e.target.value)}
                placeholder="e.g., Given weights w = [2, 3, 4, 5], values v = [3, 4, 5, 6] and knapsack capacity W = 5, build the DP table step-by-step and state the optimal subset and time complexity."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-xs leading-relaxed text-navy-900 focus:border-electric-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="asg-attempt" className="block text-xs font-medium text-slate-700">
                Your Attempt or Stuck Point (Optional)
              </label>
              <textarea
                id="asg-attempt"
                rows={3}
                value={assignAttempt}
                onChange={(e) => setAssignAttempt(e.target.value)}
                placeholder="Share where you got stuck so Gemini can pinpoint the exact conceptual gap..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
              />
            </div>

            {assignError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{assignError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={assignLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              <span>{assignLoading ? 'Solving step-by-step...' : 'Generate Step-by-Step Solution'}</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-navy-900">
                  Worked Solution & Concept Breakdown
                </h3>
                <p className="text-xs text-slate-500">{assignSubject}</p>
              </div>
              {assignSolution && (
                <button
                  type="button"
                  onClick={handleMoveSolutionToFollowUp}
                  className="rounded-lg border border-electric-600 px-3 py-1.5 text-xs font-semibold text-electric-600 hover:bg-blue-50 transition-colors whitespace-nowrap"
                >
                  Ask Follow-Up in Tutor Chat
                </button>
              )}
            </div>

            <div className="mt-5">
              {assignLoading && (
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 w-2/3 rounded bg-slate-100" />
                  <div className="h-3 w-full rounded bg-slate-100" />
                  <div className="h-24 w-full rounded-lg bg-slate-50" />
                  <div className="h-16 w-full rounded-lg bg-slate-50" />
                </div>
              )}

              {!assignLoading && !assignSolution && (
                <div className="py-16 text-center">
                  <HelpCircle className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-navy-900">
                    Submit an assignment problem to see a step-by-step walkthrough
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                    Gemini breaks down core concepts, intermediate derivations, code or math steps, and verification checks.
                  </p>
                </div>
              )}

              {!assignLoading && assignSolution && <FormattedAiText text={assignSolution} />}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PDF STUDY ASSISTANT */}
      {activeTab === 'pdf' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <div>
              <h2 className="font-display text-base font-semibold text-navy-900">
                Upload Study PDF
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Upload lecture slides, lab manuals, or chapter notes (PDF up to 6MB). Sent directly to Gemini for summarization and revision notes.
              </p>
            </div>

            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => handlePdfFileSelect(e.target.files?.[0])}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-5 py-8 text-center hover:border-electric-600 hover:bg-blue-50/30 transition-colors"
            >
              <Upload className="h-6 w-6 text-electric-600" />
              <p className="mt-2.5 text-sm font-semibold text-navy-900">
                {pdfFileName ? pdfFileName : 'Choose a PDF file to analyze'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {pdfSizeLabel ? `Selected · ${pdfSizeLabel} · Click to replace` : 'Supports lecture handouts & notes (.pdf, max 6MB)'}
              </p>
            </button>

            <div>
              <label htmlFor="pdf-focus" className="block text-xs font-medium text-slate-700">
                Focus Area (Optional)
              </label>
              <input
                id="pdf-focus"
                type="text"
                value={pdfFocus}
                onChange={(e) => setPdfFocus(e.target.value)}
                placeholder="e.g., Focus on formulas and time complexity proofs"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 focus:border-electric-600 focus:outline-none"
              />
            </div>

            {pdfError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{pdfError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={!pdfBase64 || pdfLoading}
              onClick={() => void handleAnalyzePdf()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <FileUp className="h-4 w-4" />
              <span>{pdfLoading ? 'Analyzing PDF with Gemini...' : 'Generate Summary & Revision Notes'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-semibold text-navy-900">
                  Study Summary & Revision Guide
                </h3>
                <p className="text-xs text-slate-500">
                  {pdfResult ? pdfResult.fileName : 'Awaiting PDF upload'}
                </p>
              </div>
              {pdfResult && (
                <button
                  type="button"
                  onClick={() => {
                    setUseUploadedPdfForQuiz(true);
                    setActiveTab('quiz');
                    void handleGenerateQuiz(true);
                  }}
                  className="rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 transition-colors whitespace-nowrap"
                >
                  Generate Quiz from this PDF
                </button>
              )}
            </div>

            {pdfLoading && (
              <div className="mt-6 space-y-3 animate-pulse">
                <div className="h-4 w-3/4 rounded bg-slate-100" />
                <div className="h-16 w-full rounded-lg bg-slate-50" />
                <div className="h-28 w-full rounded-lg bg-slate-50" />
              </div>
            )}

            {!pdfLoading && !pdfResult && (
              <div className="py-16 text-center">
                <FileText className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-navy-900">No PDF analyzed yet</p>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Upload any PDF lecture note to extract concise summaries, key exam topics, and structured revision points.
                </p>
              </div>
            )}

            {!pdfLoading && pdfResult && (
              <div className="mt-5 space-y-6">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Concise Summary
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-slate-800">{pdfResult.summary}</p>
                </div>

                {pdfResult.keyTopics.length > 0 && (
                  <div className="border-t border-slate-100 pt-4">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Important Extracted Topics
                    </h4>
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {pdfResult.keyTopics.map((topic, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-navy-900"
                        >
                          <span className="font-mono text-electric-600">{String(idx + 1).padStart(2, '0')}.</span>
                          <span>{topic}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pdfResult.revisionNotes.length > 0 && (
                  <div className="border-t border-slate-100 pt-4 space-y-4">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Structured Revision Notes
                    </h4>
                    {pdfResult.revisionNotes.map((section, sIdx) => (
                      <div key={sIdx} className="rounded-lg border border-slate-200 p-4">
                        <p className="font-display text-sm font-semibold text-navy-900">
                          {section.heading}
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                          {section.points.map((pt, pIdx) => (
                            <li key={pIdx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-electric-600" />
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {pdfResult.examTips.length > 0 && (
                  <div className="border-t border-slate-100 pt-4">
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Exam Preparation Pointers
                    </h4>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                      {pdfResult.examTips.map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: QUIZ GENERATOR */}
      {activeTab === 'quiz' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 h-fit">
            <div>
              <h2 className="font-display text-base font-semibold text-navy-900">
                MCQ Quiz Generator
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Generate exam-ready 4-option MCQs from any topic, study notes, or your uploaded PDF.
              </p>
            </div>

            {pdfBase64 && pdfFileName && (
              <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={useUploadedPdfForQuiz}
                  onChange={(e) => setUseUploadedPdfForQuiz(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-electric-600"
                />
                <span className="text-navy-900 font-medium truncate">
                  Use uploaded PDF ({pdfFileName})
                </span>
              </label>
            )}

            <div>
              <label htmlFor="quiz-topic" className="block text-xs font-medium text-slate-700">
                Topic or Study Material
              </label>
              <textarea
                id="quiz-topic"
                rows={4}
                disabled={useUploadedPdfForQuiz && Boolean(pdfBase64)}
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                placeholder="Paste syllabus topics, lecture definitions, or algorithms to test yourself..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900 disabled:bg-slate-100 focus:border-electric-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="quiz-count" className="block text-xs font-medium text-slate-700">
                Number of Questions
              </label>
              <select
                id="quiz-count"
                value={quizCount}
                onChange={(e) => setQuizCount(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
              >
                <option value={4}>4 Questions (Quick Drill)</option>
                <option value={5}>5 Questions (Standard)</option>
                <option value={6}>6 Questions (Extended)</option>
              </select>
            </div>

            {quizError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{quizError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={quizLoading}
              onClick={() => void handleGenerateQuiz(false)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{quizLoading ? 'Generating MCQs with Gemini...' : 'Generate Practice Quiz'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
            {quizLoading && (
              <div className="space-y-4 animate-pulse">
                <div className="h-5 w-1/2 rounded bg-slate-100" />
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-32 rounded-xl bg-slate-50" />
                ))}
              </div>
            )}

            {!quizLoading && !quizData && (
              <div className="py-16 text-center">
                <ClipboardCheck className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-navy-900">Ready to test your understanding</p>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Enter any course topic or paste revision notes on the left to generate a graded 4-option multiple-choice quiz with explanations.
                </p>
              </div>
            )}

            {!quizLoading && quizData && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-navy-900">{quizData.title}</h3>
                    <p className="text-xs text-slate-500">
                      {quizData.questions.length} multiple-choice questions · Select one option per question
                    </p>
                  </div>
                  {quizScore && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-right">
                      <p className="text-[11px] font-medium text-slate-500">Final Score</p>
                      <p className="font-mono text-lg font-bold text-navy-900 tabular-nums">
                        {quizScore.correct} / {quizScore.total} ({quizScore.percent}%)
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-5">
                  {quizData.questions.map((q, qIdx) => {
                    const picked = selectedAnswers[q.id];
                    const isCorrect = picked === q.correctIndex;
                    return (
                      <div key={q.id} className="rounded-xl border border-slate-200 p-4">
                        <p className="text-sm font-semibold text-navy-900">
                          <span className="mr-2 font-mono text-electric-600">{qIdx + 1}.</span>
                          {q.question}
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = picked === optIdx;
                            let btnStyle = 'border-slate-200 bg-white text-slate-700 hover:border-slate-300';
                            if (quizSubmitted) {
                              if (optIdx === q.correctIndex) {
                                btnStyle = 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold';
                              } else if (isSelected && optIdx !== q.correctIndex) {
                                btnStyle = 'border-red-300 bg-red-50 text-red-900';
                              }
                            } else if (isSelected) {
                              btnStyle = 'border-electric-600 bg-blue-50/70 text-navy-900 font-semibold';
                            }

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                }
                                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${btnStyle}`}
                              >
                                <span className="font-mono font-semibold shrink-0">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>

                        {quizSubmitted && (
                          <div
                            className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-xs ${
                              isCorrect ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950'
                            }`}
                          >
                            {isCorrect ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                            )}
                            <div>
                              <span className="font-semibold">
                                {isCorrect
                                  ? 'Correct.'
                                  : `Incorrect — Correct answer: ${String.fromCharCode(65 + q.correctIndex)}.`}{' '}
                              </span>
                              <span>{q.explanation}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500 tabular-nums">
                    Answered {Object.keys(selectedAnswers).length} of {quizData.questions.length}
                  </p>
                  {!quizSubmitted ? (
                    <button
                      type="button"
                      disabled={Object.keys(selectedAnswers).length < quizData.questions.length}
                      onClick={() => setQuizSubmitted(true)}
                      className="rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50 transition-colors"
                    >
                      Submit & Evaluate Answers
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleGenerateQuiz(useUploadedPdfForQuiz)}
                      className="rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                    >
                      Generate Another Quiz
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
