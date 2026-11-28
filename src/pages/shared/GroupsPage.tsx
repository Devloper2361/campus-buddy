import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  Lock,
  Paperclip,
  Plus,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import type { AuthUser, CampusGroup, GroupFileAttachment } from '../../types/campus';

interface GroupsPageProps {
  user: AuthUser;
  initialGroupId?: string | null;
  onSyncOverview: () => Promise<void>;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function GroupsPage({ user, initialGroupId, onSyncOverview }: GroupsPageProps) {
  const [groups, setGroups] = useState<CampusGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [listTab, setListTab] = useState<'joined' | 'discover'>('joined');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(initialGroupId ?? null);
  const [showMembers, setShowMembers] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');

  // Composer state
  const [messageText, setMessageText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<GroupFileAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Create group modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<CampusGroup['category']>('Discussion');
  const [newOfficial, setNewOfficial] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getGroups();
      setGroups(res.groups);
      setSelectedGroupId((current) => {
        if (initialGroupId && res.groups.some((g) => g.id === initialGroupId)) {
          return initialGroupId;
        }
        if (current && res.groups.some((g) => g.id === current)) {
          return current;
        }
        const firstJoined = res.groups.find((g) => g.isMember) ?? res.groups[0];
        return firstJoined?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load campus groups.');
    } finally {
      setLoading(false);
    }
  }, [initialGroupId]);

  useEffect(() => {
    void fetchGroups();
  }, [fetchGroups]);

  useEffect(() => {
    if (initialGroupId && groups.some((g) => g.id === initialGroupId)) {
      setSelectedGroupId(initialGroupId);
      setListTab('joined');
    }
  }, [initialGroupId, groups]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  // Scroll to bottom when switching or sending messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedGroup?.id, selectedGroup?.messages.length]);

  const handleSelectGroup = async (grp: CampusGroup) => {
    setSelectedGroupId(grp.id);
    setComposerError(null);
    if (grp.isMember && grp.unreadCount > 0) {
      try {
        await apiClient.markGroupRead(grp.id);
        setGroups((prev) =>
          prev.map((item) => (item.id === grp.id ? { ...item, unreadCount: 0 } : item))
        );
        void onSyncOverview();
      } catch {
        // Ignore non-critical read marker failure
      }
    }
  };

  const handleJoinToggle = async (grp: CampusGroup) => {
    setComposerError(null);
    const action = grp.isMember ? 'leave' : 'join';
    try {
      const res = await apiClient.toggleGroupMembership(grp.id, action);
      setGroups(res.groups);
      if (action === 'join') {
        setListTab('joined');
        setSelectedGroupId(grp.id);
      }
      void onSyncOverview();
    } catch (err) {
      setComposerError(err instanceof ApiError ? err.message : 'Could not update group membership.');
    }
  };

  const handleAttachFile = (file: File | undefined) => {
    setComposerError(null);
    if (!file) return;
    const allowedMimes = new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'text/plain',
    ]);
    if (!allowedMimes.has(file.type)) {
      setComposerError('Only PDF, PNG, JPG, WEBP, or TXT files can be shared in groups.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setComposerError('File is too large. Please attach a file under 2.5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setComposerError('Could not read the selected file.');
        return;
      }
      const sizeLabel =
        file.size >= 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      setPendingAttachment({
        name: file.name,
        mimeType: file.type,
        sizeLabel,
        dataUrl,
      });
    };
    reader.onerror = () => setComposerError('Failed to read selected attachment.');
    reader.readAsDataURL(file);
  };

  const handleDownloadAttachment = (att: GroupFileAttachment) => {
    try {
      const anchor = document.createElement('a');
      anchor.href = att.dataUrl;
      anchor.download = att.name;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      setComposerError('Unable to download attachment right now.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || (!messageText.trim() && !pendingAttachment) || sending) return;

    setSending(true);
    setComposerError(null);
    try {
      const res = await apiClient.sendGroupMessage(
        selectedGroup.id,
        messageText.trim(),
        pendingAttachment ?? undefined
      );
      setGroups(res.groups);
      setMessageText('');
      setPendingAttachment(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      void onSyncOverview();
    } catch (err) {
      setComposerError(err instanceof ApiError ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (newName.trim().length < 3) {
      setCreateError('Group name must be at least 3 characters.');
      return;
    }
    if (newDesc.trim().length < 5) {
      setCreateError('Please add a brief group description.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiClient.createGroup({
        name: newName.trim(),
        description: newDesc.trim(),
        category: newCategory,
        isOfficial: user.role !== 'student' ? newOfficial : false,
      });
      setGroups((prev) => [res.group, ...prev]);
      setSelectedGroupId(res.group.id);
      setListTab('joined');
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setNewOfficial(false);
      void onSyncOverview();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Unable to create group.');
    } finally {
      setCreating(false);
    }
  };

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((g) => {
      if (listTab === 'joined' && !g.isMember) return false;
      if (listTab === 'discover' && g.isMember) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [groups, listTab, searchQuery]);

  const visibleMessages = useMemo(() => {
    if (!selectedGroup) return [];
    const q = threadSearchQuery.trim().toLowerCase();
    if (!q) return selectedGroup.messages;
    return selectedGroup.messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        (m.attachment?.name.toLowerCase().includes(q) ?? false)
    );
  }, [selectedGroup, threadSearchQuery]);

  const canPostInSelected =
    selectedGroup &&
    selectedGroup.isMember &&
    (!selectedGroup.isOfficial || user.role === 'faculty' || user.role === 'admin');

  if (loading) {
    return (
      <div className="h-[640px] rounded-xl border border-slate-200 bg-white animate-pulse" />
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Two-Panel Messaging Shell */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-12 h-[calc(100vh-145px)] min-h-[580px]">
        {/* LEFT PANEL: Groups Directory & Search */}
        <aside className="flex flex-col border-b border-slate-200 lg:col-span-4 lg:border-b-0 lg:border-r bg-slate-50/40 min-h-0">
          <div className="border-b border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-base font-bold text-navy-900">Campus Groups</h1>
                <p className="text-[11px] text-slate-500">
                  Persisted demo messaging · Local server storage
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Group</span>
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search groups or topics..."
                aria-label="Search campus groups"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setListTab('joined')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  listTab === 'joined' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                Joined ({groups.filter((g) => g.isMember).length})
              </button>
              <button
                type="button"
                onClick={() => setListTab('discover')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  listTab === 'discover' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                Discover ({groups.filter((g) => !g.isMember).length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredGroups.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-slate-500">
                {listTab === 'discover'
                  ? 'You have joined all available campus groups.'
                  : 'No groups match your search.'}
              </div>
            ) : (
              filteredGroups.map((grp) => {
                const active = grp.id === selectedGroup?.id;
                const lastMsg = grp.messages[grp.messages.length - 1];
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => void handleSelectGroup(grp)}
                    className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                      active ? 'bg-blue-50/75' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-display text-xs font-bold ${
                        grp.isOfficial
                          ? 'bg-navy-900 text-white'
                          : 'bg-slate-200/80 text-navy-900'
                      }`}
                    >
                      {getInitials(grp.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-navy-900">{grp.name}</p>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                          {lastMsg?.timestamp ?? 'New'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {lastMsg ? `${lastMsg.senderName.split(' ')[0]}: ${lastMsg.text}` : grp.description}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[11px]">
                        <span className={grp.isOfficial ? 'font-medium text-navy-800' : 'text-slate-400'}>
                          {grp.isOfficial ? 'Official' : 'Unofficial'} · {grp.members.length} members
                        </span>
                        {grp.unreadCount > 0 && (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-electric-600 px-1.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                            {grp.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANEL: Active Conversation Thread */}
        <section className="flex flex-col lg:col-span-8 min-h-0 bg-white">
          {!selectedGroup ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Users className="h-8 w-8 text-slate-300" />
              <p className="mt-3 font-display text-sm font-semibold text-navy-900">
                Select a group to open the conversation
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Browse Official class channels or create an Unofficial study group.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-base font-bold text-navy-900">
                      {selectedGroup.name}
                    </h2>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        selectedGroup.isOfficial ? 'text-navy-900' : 'text-electric-600'
                      }`}
                    >
                      · {selectedGroup.isOfficial ? 'Official Channel' : 'Unofficial Group'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{selectedGroup.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowThreadSearch((v) => !v);
                      if (showThreadSearch) setThreadSearchQuery('');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      showThreadSearch
                        ? 'border-electric-600 bg-blue-50 text-navy-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                    aria-label="Search messages in this group"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Search</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowMembers((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      showMembers
                        ? 'border-electric-600 bg-blue-50 text-navy-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{selectedGroup.members.length} Members</span>
                  </button>

                  {!selectedGroup.isMember ? (
                    <button
                      type="button"
                      onClick={() => void handleJoinToggle(selectedGroup)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Join Group</span>
                    </button>
                  ) : (
                    !selectedGroup.isOfficial && (
                      <button
                        type="button"
                        onClick={() => void handleJoinToggle(selectedGroup)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-red-200 hover:text-red-700"
                      >
                        Leave
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* In-Thread Message Search Bar */}
              {showThreadSearch && (
                <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="search"
                    value={threadSearchQuery}
                    onChange={(e) => setThreadSearchQuery(e.target.value)}
                    placeholder="Search messages, senders, or shared filenames in this channel..."
                    className="flex-1 bg-transparent text-xs text-navy-900 placeholder:text-slate-400 focus:outline-none"
                    autoFocus
                  />
                  {threadSearchQuery && (
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {visibleMessages.length} found
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setThreadSearchQuery('');
                      setShowThreadSearch(false);
                    }}
                    className="rounded p-1 text-slate-400 hover:text-navy-900"
                    aria-label="Close message search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Optional Collapsible Members Bar */}
              {showMembers && (
                <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-navy-900">
                      Group Members ({selectedGroup.members.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMembers(false)}
                      className="text-slate-400 hover:text-slate-700"
                      aria-label="Close members list"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedGroup.members.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      >
                        <span className="font-semibold text-navy-900">{m.fullName}</span>
                        <span className="ml-1.5 text-[11px] text-slate-500 capitalize">
                          · {m.role} ({m.department})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto bg-slate-50/50 p-5 space-y-4">
                {visibleMessages.length === 0 ? (
                  <p className="py-16 text-center text-xs text-slate-500">
                    {threadSearchQuery
                      ? `No messages match "${threadSearchQuery}" in this channel.`
                      : 'No messages yet. Start the conversation below.'}
                  </p>
                ) : (
                  visibleMessages.map((msg) => {
                    const isSelf = msg.senderId === user.id;
                    const isImageAtt = msg.attachment?.mimeType.startsWith('image/');
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                      >
                        {!isSelf && (
                          <span className="mb-1 text-[11px] font-medium text-slate-500">
                            <span className="font-semibold text-navy-900">{msg.senderName}</span>
                            {msg.senderRole !== 'student' && (
                              <span className="ml-1.5 text-electric-600 capitalize">
                                · {msg.senderRole}
                              </span>
                            )}
                          </span>
                        )}
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                            isSelf
                              ? 'bg-navy-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.text}</p>

                          {msg.attachment && (
                            <div className="mt-2.5">
                              {isImageAtt ? (
                                <div className="space-y-2">
                                  <img
                                    src={msg.attachment.dataUrl}
                                    alt={msg.attachment.name}
                                    className="max-h-56 rounded-lg border border-white/15 object-contain"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadAttachment(msg.attachment!)}
                                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold underline ${
                                      isSelf ? 'text-blue-200' : 'text-electric-600'
                                    }`}
                                  >
                                    <Download className="h-3 w-3" />
                                    {msg.attachment.name} ({msg.attachment.sizeLabel})
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadAttachment(msg.attachment!)}
                                  className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                    isSelf
                                      ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                                      : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-slate-100'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <FileText className="h-4 w-4 shrink-0" />
                                    <span className="truncate font-medium">{msg.attachment.name}</span>
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] opacity-80">
                                    {msg.attachment.sizeLabel}
                                    <Download className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <span className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
                          {msg.timestamp}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer or Permission Banner */}
              <div className="border-t border-slate-200 bg-white p-4">
                {composerError && (
                  <p className="mb-2 text-xs font-medium text-red-700">{composerError}</p>
                )}

                {!selectedGroup.isMember ? (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs text-slate-600">
                      Join <strong className="text-navy-900">{selectedGroup.name}</strong> to participate in this conversation.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleJoinToggle(selectedGroup)}
                      className="rounded-lg bg-electric-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                    >
                      Join Group
                    </button>
                  </div>
                ) : !canPostInSelected ? (
                  <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    <Lock className="h-4 w-4 shrink-0 text-navy-900" />
                    <span>
                      This is an <strong className="text-navy-900">Official Channel</strong> managed by faculty and administrators. Only faculty and admins can post announcements here.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {pendingAttachment && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-navy-900">
                        <span className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-electric-600" />
                          <span className="truncate font-medium">{pendingAttachment.name}</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            ({pendingAttachment.sizeLabel})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingAttachment(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="rounded p-0.5 text-slate-500 hover:text-red-600"
                          aria-label="Remove attachment"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain"
                        onChange={(e) => handleAttachFile(e.target.files?.[0])}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach PDF, image, or text notes (max 2.5MB)"
                        aria-label="Attach document or image"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2.5 text-slate-600 hover:border-electric-600 hover:text-electric-600 transition-colors"
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        value={messageText}
                        onChange={(e) => setMessageText(e.target.value)}
                        placeholder={
                          pendingAttachment
                            ? 'Add an optional caption for this file...'
                            : `Message ${selectedGroup.name}...`
                        }
                        aria-label="Write group message"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                      />
                      <button
                        type="submit"
                        disabled={sending || (!messageText.trim() && !pendingAttachment)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{sending ? 'Sending...' : 'Send'}</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create Group Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create new group"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-bold text-navy-900">
                Create {user.role === 'student' ? 'Unofficial Student Group' : 'Campus Group'}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="mt-4 space-y-4">
              <div>
                <label htmlFor="grp-name" className="block text-xs font-medium text-slate-700">
                  Group Name
                </label>
                <input
                  id="grp-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., DBMS Exam Prep Squad"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="grp-desc" className="block text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  id="grp-desc"
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="What will members discuss or coordinate here?"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-navy-900 focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="grp-cat" className="block text-xs font-medium text-slate-700">
                  Category
                </label>
                <select
                  id="grp-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as CampusGroup['category'])}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-navy-900"
                >
                  <option value="Discussion">Academic Discussion</option>
                  <option value="Hackathon">Hackathon & Projects</option>
                  <option value="Hostel">Hostel & Campus Life</option>
                  {user.role !== 'student' && <option value="Official Class">Official Class</option>}
                </select>
              </div>

              {user.role !== 'student' && (
                <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newOfficial}
                    onChange={(e) => setNewOfficial(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-electric-600"
                  />
                  <ShieldCheck className="h-4 w-4 text-navy-900 shrink-0" />
                  <span className="font-medium text-navy-900">
                    Mark as Official Faculty/Admin Announcement Channel
                  </span>
                </label>
              )}

              {createError && <p className="text-xs font-medium text-red-700">{createError}</p>}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-electric-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
