import { useState, useEffect, useRef, useCallback } from 'react';
import stampBengali from '../assets/stamp_bengali.svg';
import './TodoBoard.css';

/* ================================================================
   Types
   ================================================================ */
export interface TodoBoardProps {
  isLoggedIn: boolean;
  executiveRole: string | null;
  onOpenLogin: () => void;
  onOpenProfile: () => void;
}

interface Card {
  id: string;
  tab: string;
  title: string;
  desc?: string;
  assignee?: string;
  column: string;
  due?: string;
}

interface Tab {
  id: string;
  name: string;
  role: 'all' | 'committee';
}

interface BoardState {
  members: string[];
  tabs: Tab[];
  cards: Card[];
}

/* ================================================================
   Constants
   ================================================================ */
const COLUMNS = ['Backlog', 'To Do', 'In Progress', 'Blocked', 'Done'];
const ASSIGNEE_VIEW = '__assignee';
const EMPTY_BOARD: BoardState = { members: [], tabs: [], cards: [] };

/* ================================================================
   Helpers
   ================================================================ */
function idc() {
  return 'c' + Math.random().toString(36).slice(2, 9);
}

function esc(s: string | undefined | null) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(name: string | undefined | null) {
  if (!name) return '?';
  const p = name.replace(/&/g, ' ').trim().split(/\s+/);
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[1][0]).toUpperCase();
}

const PALETTE = [
  '#D4AF37', '#5AB0A0', '#6C8FD6', '#B07FD6',
  '#D98C5F', '#5FB37E', '#D06A8A', '#C9A24B',
];

function colorFor(name: string | undefined | null) {
  let h = 0;
  for (let i = 0; i < (name || '').length; i++)
    h = (h * 31 + (name!.charCodeAt(i))) >>> 0;
  return PALETTE[h % PALETTE.length];
}

function dueSoon(d: string | undefined | null) {
  if (!d) return false;
  return (new Date(d).getTime() - Date.now()) / 86400000 <= 3;
}

function fmtDue(d: string | undefined | null) {
  if (!d) return '';
  return new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
    month: 'short', day: 'numeric',
  });
}

/* ================================================================
   Main Component
   ================================================================ */
export default function TodoBoard({ isLoggedIn, executiveRole, onOpenLogin, onOpenProfile }: TodoBoardProps) {
  const isCommittee = isLoggedIn && !!executiveRole;

  /* ---------- Board state ---------- */
  const [state, setState] = useState<BoardState>(EMPTY_BOARD);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  /* ---------- Conn indicator ---------- */
  const [conn, setConn] = useState<'connecting' | 'live' | 'off'>('connecting');

  /* ---------- Drag ---------- */
  const draggingRef = useRef(false);
  const dragCardIdRef = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  /* ---------- Timers ---------- */
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ---------- Modals ---------- */
  const [cardModal, setCardModal] = useState(false);
  const [cardEdit, setCardEdit] = useState<Partial<Card>>({});
  const [editingCardId, setEditingCardId] = useState<string | null>(null);

  const [boardModal, setBoardModal] = useState(false);
  const [boardEdit, setBoardEdit] = useState<Partial<Tab>>({});
  const [editingBoardId, setEditingBoardId] = useState<string | null>(null);

  const [adminModal, setAdminModal] = useState(false);
  const [memberModal, setMemberModal] = useState(false);
  const [newMember, setNewMember] = useState('');

  /* ---------- Filter ---------- */
  const [filterAssignee, setFilterAssignee] = useState('');

  const anyModalOpen = cardModal || boardModal || adminModal || memberModal;

  /* ================================================================
     API helpers
     ================================================================ */
  const loadBoard = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const pw = isCommittee ? import.meta.env.VITE_BOARD_COMMITTEE_PASSWORD : import.meta.env.VITE_BOARD_VOLUNTEER_PASSWORD;
      const res = await fetch('https://nttebrjxogmgaulhnghi.supabase.co/functions/v1/board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'load', password: pw }),
      });
      if (res.ok) {
        const body = await res.json();
        const loaded: BoardState = body.data || EMPTY_BOARD;
        setState(loaded);
        setActiveTab((cur) => {
          if (cur === ASSIGNEE_VIEW) return cur;
          if (!loaded.tabs.find((t) => t.id === cur))
            return loaded.tabs.length ? loaded.tabs[0].id : null;
          return cur;
        });
        setConn('live');
        setLoadError(null);
      } else {
        setConn('off');
        if (!quiet) setLoadError('Could not load board.');
      }
    } catch {
      setConn('off');
      if (!quiet) setLoadError('Network error. Please try again.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [isCommittee]);

  const scheduleStop = useCallback((newState: BoardState) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      saveTimerRef.current = null;
      try {
        const pw = isCommittee ? import.meta.env.VITE_BOARD_COMMITTEE_PASSWORD : import.meta.env.VITE_BOARD_VOLUNTEER_PASSWORD;
        const res = await fetch('https://nttebrjxogmgaulhnghi.supabase.co/functions/v1/board', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save', password: pw, data: newState }),
        });
        setConn(res.ok ? 'live' : 'off');
      } catch {
        setConn('off');
      }
    }, 350);
  }, [isCommittee]);

  /* ================================================================
     Load on mount + poll
     ================================================================ */
  useEffect(() => {
    if (!isLoggedIn) return;
    loadBoard();
  }, [isLoggedIn, loadBoard]);

  useEffect(() => {
    if (!isLoggedIn) return;
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => {
      if (draggingRef.current || saveTimerRef.current || anyModalOpen) return;
      loadBoard(true);
    }, 7000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [isLoggedIn, anyModalOpen, loadBoard]);

  /* ================================================================
     Mutation helper
     ================================================================ */
  function mutate(fn: (draft: BoardState) => BoardState) {
    setState((prev) => {
      const next = fn(JSON.parse(JSON.stringify(prev)));
      scheduleStop(next);
      return next;
    });
  }

  /* ================================================================
     Unique assignees
     ================================================================ */
  function uniqueAssignees() {
    const seen: Record<string, true> = {};
    state.cards.forEach((c) => { 
      if (c.assignee) {
        if (!isCommittee) {
          const tab = state.tabs.find(t => t.id === c.tab);
          if (tab?.role === 'committee') return;
        }
        seen[c.assignee] = true; 
      } 
    });
    (state.members || []).forEach((m) => { seen[m] = true; });
    return Object.keys(seen).sort();
  }

  /* ================================================================
     Card modal
     ================================================================ */
  function openCard(cid: string | null, col?: string) {
    if (cid) {
      const c = state.cards.find((x) => x.id === cid)!;
      setCardEdit({ ...c });
      setEditingCardId(cid);
    } else {
      setCardEdit({ title: '', desc: '', assignee: '', column: col || 'To Do', due: '' });
      setEditingCardId(null);
    }
    setCardModal(true);
  }

  function saveCard() {
    const title = (cardEdit.title || '').trim();
    if (!title) return;
    mutate((s) => {
      if (editingCardId) {
        const idx = s.cards.findIndex((x) => x.id === editingCardId);
        if (idx !== -1) s.cards[idx] = { ...s.cards[idx], ...cardEdit, title };
      } else {
        s.cards.push({
          id: idc(),
          tab: activeTab!,
          title,
          desc: cardEdit.desc || '',
          assignee: cardEdit.assignee || '',
          column: cardEdit.column || 'To Do',
          due: cardEdit.due || '',
        });
      }
      return s;
    });
    setCardModal(false);
    setEditingCardId(null);
  }

  function deleteCard() {
    if (editingCardId && window.confirm('Delete this card?')) {
      mutate((s) => {
        s.cards = s.cards.filter((x) => x.id !== editingCardId);
        return s;
      });
      setCardModal(false);
      setEditingCardId(null);
    }
  }

  /* ================================================================
     Board modal (committee)
     ================================================================ */
  function openBoard(bid: string | null) {
    if (!isCommittee) return;
    if (bid) {
      setBoardEdit({ ...state.tabs.find((t) => t.id === bid) });
      setEditingBoardId(bid);
    } else {
      setBoardEdit({ name: '', role: 'committee' });
      setEditingBoardId(null);
    }
    setBoardModal(true);
  }

  function saveBoard() {
    const name = (boardEdit.name || '').trim();
    if (!name) return;
    const r = boardEdit.role || 'committee';
    mutate((s) => {
      if (editingBoardId) {
        const t = s.tabs.find((x) => x.id === editingBoardId)!;
        t.name = name; t.role = r;
      } else {
        const nid = 'b' + Math.random().toString(36).slice(2, 8);
        s.tabs.push({ id: nid, name, role: r });
        setActiveTab(nid);
      }
      return s;
    });
    setBoardModal(false);
    setEditingBoardId(null);
  }

  function deleteBoard() {
    if (!editingBoardId || state.tabs.length <= 1) return;
    const b = state.tabs.find((t) => t.id === editingBoardId)!;
    const n = state.cards.filter((c) => c.tab === editingBoardId).length;
    if (!window.confirm(
      `Delete the "${b.name}" board${n ? ` and its ${n} card${n > 1 ? 's' : ''}` : ''}? This cannot be undone.`,
    )) return;
    mutate((s) => {
      s.cards = s.cards.filter((c) => c.tab !== editingBoardId);
      s.tabs = s.tabs.filter((t) => t.id !== editingBoardId);
      return s;
    });
    if (activeTab === editingBoardId) {
      setActiveTab(state.tabs.filter((t) => t.id !== editingBoardId)[0]?.id ?? null);
    }
    setBoardModal(false);
    setEditingBoardId(null);
  }

  /* ================================================================
     Members
     ================================================================ */
  function addMember() {
    const v = newMember.trim();
    if (v && !(state.members || []).includes(v)) {
      mutate((s) => { s.members = [...(s.members || []), v]; return s; });
    }
    setNewMember('');
  }

  function removeMember(m: string) {
    mutate((s) => { s.members = s.members.filter((x) => x !== m); return s; });
  }

  /* ================================================================
     Admin
     ================================================================ */
  function setBoardRole(tid: string, r: 'all' | 'committee') {
    mutate((s) => {
      const t = s.tabs.find((x) => x.id === tid);
      if (t) t.role = r;
      return s;
    });
  }

  /* ================================================================
     CSV export
     ================================================================ */
  function boardName(tid: string) {
    return state.tabs.find((x) => x.id === tid)?.name || tid;
  }

  function csvCell(v: string | null | undefined) {
    return '"' + (v == null ? '' : String(v)).replace(/"/g, '""') + '"';
  }

  function exportAssigneeCSV(person?: string) {
    const rows = [['Assignee', 'Board', 'Status', 'Task', 'Due']];
    const people = person ? [person] : uniqueAssignees();
    people.forEach((pn) => {
      state.cards
        .filter((c) => {
          if (c.assignee !== pn) return false;
          if (isCommittee) return true;
          const tab = state.tabs.find(t => t.id === c.tab);
          return tab?.role !== 'committee';
        })
        .sort((a, b) => (boardName(a.tab) + a.column).localeCompare(boardName(b.tab) + b.column))
        .forEach((c) => rows.push([pn, boardName(c.tab), c.column, c.title, c.due || '']));
    });
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kbca-tasks-by-assignee' + (person ? '-' + person.replace(/[^a-z0-9]+/gi, '_') : '') + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ================================================================
     Drag
     ================================================================ */
  function handleDragStart(cid: string) { draggingRef.current = true; dragCardIdRef.current = cid; }
  function handleDragEnd() { draggingRef.current = false; dragCardIdRef.current = null; setDropTarget(null); }
  function handleDrop(col: string) {
    const cid = dragCardIdRef.current;
    if (!cid) return;
    mutate((s) => { const c = s.cards.find((x) => x.id === cid); if (c) c.column = col; return s; });
    setDropTarget(null);
  }

  /* ================================================================
     Derived UI values
     ================================================================ */
  const assignees = uniqueAssignees();
  const curTab = state.tabs.find((x) => x.id === activeTab);
  const assigneeMode = activeTab === ASSIGNEE_VIEW;
  const dotColor = conn === 'live' ? '#34a853' : conn === 'off' ? '#ea4335' : '#fbbc04';
  const connText = conn === 'live' ? 'Live — synced' : conn === 'off' ? 'Reconnecting…' : 'Connecting…';

  /* ================================================================
     JSX
     ================================================================ */
  return (
    <div className="todo-root">

      {/* ── HEADER ── */}
      <header className="todo-header">
        <img src={stampBengali} alt="KBCA Logo" className="todo-header__mark" />
        <div>
          <div className="todo-header__bengali">কোন্ডাপুর বাঙালি সাংস্কৃতিক সংঘ</div>
          <h1 className="todo-header__h1">KBCA Durga Puja</h1>
          <div className="todo-header__sub">Committee Task Board</div>
        </div>
        <div className="todo-header__spacer" />
        {isLoggedIn && (
          <span className={`todo-role-badge${isCommittee ? ' todo-role-badge--committee' : ''}`}>
            {isCommittee ? executiveRole || 'Committee' : 'Volunteer'}
          </span>
        )}
        <span className="todo-conn-pill" title={connText}>
          <span className="todo-conn-dot" style={{ background: dotColor }} />
          <span>{connText}</span>
        </span>
        {/* Profile / Home */}
        {isLoggedIn ? (
          <button className="todo-link-btn" style={{ marginLeft: 10 }} onClick={onOpenProfile}>
            Profile
          </button>
        ) : (
          <a href="/" className="todo-link-btn" style={{ marginLeft: 10 }}>← Home</a>
        )}
      </header>

      {/* ── NOT LOGGED IN WALL ── */}
      {!isLoggedIn && (
        <div className="todo-gate">
          <div className="todo-gate__card">
            <img src={stampBengali} alt="KBCA Logo" className="todo-gate__mark" />
            <div className="todo-gate__bengali">কোন্ডাপুর বাঙালি সাংস্কৃতিক সংঘ</div>
            <h2 className="todo-gate__h2">KBCA Durga Puja</h2>
            <div className="todo-gate__sub">Committee Task Board</div>
            <p className="todo-note" style={{ marginBottom: 20, marginTop: 4 }}>
              Please sign in with your KBCA account to access the task board.
            </p>
            <button
              className="todo-btn todo-btn--primary todo-gate__btn"
              onClick={onOpenLogin}
            >
              Sign in
            </button>
          </div>
        </div>
      )}

      {/* ── LOADING / ERROR ── */}
      {isLoggedIn && loading && (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)' }}>
          Loading board…
        </div>
      )}

      {isLoggedIn && !loading && loadError && (
        <div style={{ textAlign: 'center', padding: '60px 20px' }}>
          <p style={{ color: '#ee5588', marginBottom: 16 }}>{loadError}</p>
          <button className="todo-btn todo-btn--primary" onClick={() => loadBoard()}>Retry</button>
        </div>
      )}

      {/* ── BOARD CONTENT ── */}
      {isLoggedIn && !loading && !loadError && (
        <>
          {/* TABS */}
          <nav className="todo-tabs">
            {state.tabs
              .filter((t) => isCommittee || t.role !== 'committee')
              .map((t) => {
              const n = state.cards.filter((c) => c.tab === t.id).length;
              return (
                <button
                  key={t.id}
                  className={`todo-tab${activeTab === t.id ? ' todo-tab--active' : ''}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.name}
                  {t.role === 'committee' && (
                    <span className="todo-tab__plock" title="Committee only">🔒</span>
                  )}
                  <span className="todo-tab__count">{n}</span>
                </button>
              );
            })}
            <button
              className={`todo-tab${activeTab === ASSIGNEE_VIEW ? ' todo-tab--active' : ''}`}
              onClick={() => setActiveTab(ASSIGNEE_VIEW)}
            >
              👤 By assignee
            </button>
            {isCommittee && (
              <button className="todo-tab todo-tab--add" onClick={() => openBoard(null)}>
                ＋ Board
              </button>
            )}
          </nav>

          {/* TOOLBAR */}
          <div className="todo-toolbar">
            <span className="todo-toolbar__title">
              {assigneeMode ? 'Tasks by assignee' : (curTab ? curTab.name + ' board' : '')}
            </span>
            {!assigneeMode && curTab && (
              <span className="todo-toolbar__vis">
                {curTab.role === 'committee' ? '🔒 Committee only' : 'Volunteers + Committee'}
              </span>
            )}
            <span className="todo-toolbar__spacer" />
            <label className="todo-note" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              Filter&nbsp;
              <input
                className="todo-select"
                type="text"
                list="todo-filter-list"
                placeholder={assigneeMode ? 'Everyone' : 'All members'}
                value={filterAssignee}
                onChange={(e) => setFilterAssignee(e.target.value)}
              />
              {filterAssignee && (
                <button
                  className="todo-icon-btn"
                  title="Clear filter"
                  onClick={() => setFilterAssignee('')}
                  style={{ marginLeft: 4 }}
                >✕</button>
              )}
              <datalist id="todo-filter-list">
                {assignees.map((m) => <option key={m} value={m} />)}
              </datalist>
            </label>
            {isCommittee && (
              <button className="todo-btn" onClick={() => setAdminModal(true)}>⚙ Admin</button>
            )}
            {isCommittee && !assigneeMode && (
              <button className="todo-btn" onClick={() => openBoard(activeTab)}>✎ Rename board</button>
            )}
            <button className="todo-btn" onClick={() => setMemberModal(true)}>👥 Members</button>
          </div>

          {/* BOARD */}
          <div className={`todo-board${assigneeMode ? ' todo-board--block' : ''}`}>
            {assigneeMode ? (
              <AssigneeView
                state={state}
                filter={filterAssignee}
                isCommittee={isCommittee}
                openCard={openCard}
                exportAssigneeCSV={exportAssigneeCSV}
                colorFor={colorFor}
                initials={initials}
                dueSoon={dueSoon}
                fmtDue={fmtDue}
                esc={esc}
                boardName={boardName}
              />
            ) : curTab ? (
              COLUMNS.map((col) => {
                const cards = state.cards.filter(
                  (c) => c.tab === activeTab && c.column === col &&
                    (!filterAssignee || (c.assignee || '').toLowerCase().includes(filterAssignee.toLowerCase())),
                );
                return (
                  <div
                    key={col}
                    className={`todo-col${dropTarget === col ? ' todo-col--drop' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setDropTarget(col); }}
                    onDragLeave={() => setDropTarget(null)}
                    onDrop={(e) => { e.preventDefault(); handleDrop(col); }}
                  >
                    <div className="todo-col__head">
                      <span className="todo-col__name">{col}</span>
                      <span className="todo-col__n">{cards.length}</span>
                    </div>
                    {cards.length === 0 && <div className="todo-empty">No cards</div>}
                    {cards.map((c) => (
                      <CardEl
                        key={c.id}
                        card={c}
                        isEditable={true}
                        onEdit={() => openCard(c.id)}
                        onDragStart={() => handleDragStart(c.id)}
                        onDragEnd={handleDragEnd}
                        colorFor={colorFor}
                        initials={initials}
                        dueSoon={dueSoon}
                        fmtDue={fmtDue}
                        esc={esc}
                      />
                    ))}
                    <button className="todo-add-card" onClick={() => openCard(null, col)}>
                      + Add card
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="todo-empty" style={{ margin: '30px auto' }}>
                No boards to show.
              </div>
            )}
          </div>
        </>
      )}

      {/* ================================================================
          MODALS
          ================================================================ */}

      {/* Card modal */}
      {cardModal && (
        <div className="todo-overlay">
          <div className="todo-modal">
            <div className="todo-modal__head">
              <span>{editingCardId ? 'Edit card' : 'Add card'}</span>
              <button className="todo-icon-btn" onClick={() => setCardModal(false)}>✕</button>
            </div>
            <div className="todo-modal__body">
              <div className="todo-field">
                <label>Title</label>
                <input
                  className="todo-input"
                  type="text"
                  placeholder="What needs to be done?"
                  value={cardEdit.title || ''}
                  onChange={(e) => setCardEdit((p) => ({ ...p, title: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveCard(); }}
                  autoFocus
                />
              </div>
              <div className="todo-field">
                <label>Description</label>
                <textarea
                  className="todo-textarea"
                  placeholder="Details (optional)"
                  value={cardEdit.desc || ''}
                  onChange={(e) => setCardEdit((p) => ({ ...p, desc: e.target.value }))}
                />
              </div>
              <div className="todo-field">
                <label>Assignee</label>
                <input
                  className="todo-input"
                  type="text"
                  list="todo-card-assignee-list"
                  placeholder="Search or pick a name… (blank = Unassigned)"
                  value={cardEdit.assignee || ''}
                  onChange={(e) => setCardEdit((p) => ({ ...p, assignee: e.target.value }))}
                />
                <datalist id="todo-card-assignee-list">
                  {[...new Set([...(state.members || []), ...(cardEdit.assignee ? [cardEdit.assignee] : [])])]
                    .sort((a, b) => a.localeCompare(b))
                    .map((m) => <option key={m} value={m} />)}
                </datalist>
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <div className="todo-field" style={{ flex: 1 }}>
                  <label>Column</label>
                  <select
                    className="todo-select"
                    value={cardEdit.column || 'To Do'}
                    onChange={(e) => setCardEdit((p) => ({ ...p, column: e.target.value }))}
                  >
                    {COLUMNS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="todo-field" style={{ flex: 1 }}>
                  <label>Due date</label>
                  <input
                    className="todo-date-input"
                    type="date"
                    value={cardEdit.due || ''}
                    onChange={(e) => setCardEdit((p) => ({ ...p, due: e.target.value }))}
                  />
                </div>
              </div>
            </div>
            <div className="todo-modal__foot">
              {editingCardId && (
                <button
                  className="todo-btn todo-btn--ghost"
                  style={{ marginRight: 'auto', color: '#ee5588', borderColor: 'transparent' }}
                  onClick={deleteCard}
                >
                  Delete
                </button>
              )}
              <button className="todo-btn todo-btn--ghost" onClick={() => setCardModal(false)}>Cancel</button>
              <button className="todo-btn todo-btn--primary" onClick={saveCard}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Board modal */}
      {boardModal && (
        <div className="todo-overlay">
          <div className="todo-modal todo-modal--sm">
            <div className="todo-modal__head">
              <span>{editingBoardId ? 'Edit board' : 'Add board'}</span>
              <button className="todo-icon-btn" onClick={() => setBoardModal(false)}>✕</button>
            </div>
            <div className="todo-modal__body">
              <div className="todo-field">
                <label>Board name</label>
                <input
                  className="todo-input"
                  type="text"
                  placeholder="e.g. Logistics"
                  value={boardEdit.name || ''}
                  onChange={(e) => setBoardEdit((p) => ({ ...p, name: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveBoard(); }}
                  autoFocus
                />
              </div>
              <div className="todo-field">
                <label>Who can see this board</label>
                <select
                  className="todo-select"
                  value={boardEdit.role || 'committee'}
                  onChange={(e) => setBoardEdit((p) => ({ ...p, role: e.target.value as 'all' | 'committee' }))}
                >
                  <option value="all">Volunteers + Committee</option>
                  <option value="committee">Committee only</option>
                </select>
              </div>
              <div className="todo-note">
                Committee-only boards are only shown to executive members.
              </div>
            </div>
            <div className="todo-modal__foot">
              {editingBoardId && state.tabs.length > 1 && (
                <button
                  className="todo-btn todo-btn--ghost"
                  style={{ marginRight: 'auto', color: '#ee5588', borderColor: 'transparent' }}
                  onClick={deleteBoard}
                >
                  Delete
                </button>
              )}
              <button className="todo-btn todo-btn--ghost" onClick={() => setBoardModal(false)}>Cancel</button>
              <button className="todo-btn todo-btn--primary" onClick={saveBoard}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Admin modal */}
      {adminModal && (
        <div className="todo-overlay">
          <div className="todo-modal">
            <div className="todo-modal__head">
              <span>Admin — board access</span>
              <button className="todo-icon-btn" onClick={() => setAdminModal(false)}>✕</button>
            </div>
            <div className="todo-modal__body">
              <div className="todo-note">
                Set who can see each board. Committee-only boards are only visible to executive members.
              </div>
              <div>
                {state.tabs.map((t) => (
                  <div key={t.id} className="todo-adminrow">
                    <span className="todo-adminrow__nm">{t.name}</span>
                    <select
                      className="todo-select"
                      value={t.role || 'all'}
                      onChange={(e) => setBoardRole(t.id, e.target.value as 'all' | 'committee')}
                    >
                      <option value="all">Volunteers + Committee</option>
                      <option value="committee">Committee only</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
            <div className="todo-modal__foot">
              <button className="todo-btn todo-btn--primary" onClick={() => setAdminModal(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* Members modal */}
      {memberModal && (
        <div className="todo-overlay">
          <div className="todo-modal">
            <div className="todo-modal__head">
              <span>Committee members</span>
              <button className="todo-icon-btn" onClick={() => setMemberModal(false)}>✕</button>
            </div>
            <div className="todo-modal__body">
              <div className="todo-chips">
                {(state.members || []).map((m) => (
                  <span key={m} className="todo-chip">
                    <span className="todo-dot" style={{ background: colorFor(m) }}>{initials(m)}</span>
                    {m}
                    <button onClick={() => removeMember(m)} title="Remove">✕</button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="todo-input"
                  type="text"
                  placeholder="Add a name…"
                  style={{ flex: 1 }}
                  value={newMember}
                  onChange={(e) => setNewMember(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addMember(); }}
                />
                <button className="todo-btn todo-btn--primary" onClick={addMember}>Add</button>
              </div>
              <div className="todo-note">Assignees pick from this list.</div>
            </div>
            <div className="todo-modal__foot">
              <button className="todo-btn todo-btn--primary" onClick={() => setMemberModal(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   Sub-components
   ================================================================ */

interface CardElProps {
  card: Card;
  isEditable: boolean;
  onEdit: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  colorFor: (n: string | undefined | null) => string;
  initials: (n: string | undefined | null) => string;
  dueSoon: (d: string | undefined | null) => boolean;
  fmtDue: (d: string | undefined | null) => string;
  esc: (s: string | undefined | null) => string;
}

function CardEl({ card: c, isEditable, onEdit, onDragStart, onDragEnd, colorFor, initials, dueSoon, fmtDue, esc }: CardElProps) {
  return (
    <div
      className={`todo-card${isEditable ? ' todo-card--draggable' : ''}`}
      style={{ borderLeftColor: colorFor(c.assignee || '') }}
      draggable={isEditable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <h4 className="todo-card__h4">{esc(c.title)}</h4>
      {c.desc && <div className="todo-note">{esc(c.desc)}</div>}
      <div className="todo-card__meta">
        {c.assignee ? (
          <span className="todo-assignee">
            <span className="todo-dot" style={{ background: colorFor(c.assignee) }}>{initials(c.assignee)}</span>
            {esc(c.assignee)}
          </span>
        ) : (
          <span className="todo-assignee todo-assignee--unassigned">Unassigned</span>
        )}
        {c.due && (
          <span className={`todo-due${dueSoon(c.due) ? ' todo-due--soon' : ''}`}>
            📅 {fmtDue(c.due)}
          </span>
        )}
      </div>
      {isEditable && (
        <div className="todo-card__actions">
          <button className="todo-icon-btn" title="Edit" onClick={(e) => { e.stopPropagation(); onEdit(); }}>
            ✎
          </button>
        </div>
      )}
    </div>
  );
}

interface AssigneeViewProps {
  state: BoardState;
  filter: string;
  isCommittee: boolean;
  openCard: (id: string | null) => void;
  exportAssigneeCSV: (person?: string) => void;
  colorFor: (n: string | undefined | null) => string;
  initials: (n: string | undefined | null) => string;
  dueSoon: (d: string | undefined | null) => boolean;
  fmtDue: (d: string | undefined | null) => string;
  esc: (s: string | undefined | null) => string;
  boardName: (tid: string) => string;
}

function AssigneeView({ state, filter, isCommittee, openCard, exportAssigneeCSV, colorFor, initials, dueSoon, fmtDue, esc, boardName }: AssigneeViewProps) {
  const visibleTabs = isCommittee ? state.tabs : state.tabs.filter(t => t.role !== 'committee');
  const visibleCards = state.cards.filter(c => {
    if (isCommittee) return true;
    const t = state.tabs.find(tab => tab.id === c.tab);
    return t?.role !== 'committee';
  });

  const allPeople = [...new Set([
    ...visibleCards.filter((c) => c.assignee).map((c) => c.assignee!),
    ...(state.members || []),
  ])].sort((a, b) => a.localeCompare(b));
  const people = filter
    ? allPeople.filter((p) => p.toLowerCase().includes(filter.toLowerCase()))
    : allPeople;

  let any = false;

  return (
    <div style={{ maxWidth: 800, width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
        <button className="todo-btn" title="Download CSV" onClick={() => exportAssigneeCSV(filter || undefined)}>
          ⬇ Export CSV
        </button>
      </div>
      {!filter && (
        <div className="todo-note" style={{ margin: '4px 0 10px' }}>
          Showing everyone. Pick a name in the Filter above to see just one person's tasks.
        </div>
      )}
      {people.map((pn) => {
        const pcards = visibleCards.filter((c) => c.assignee === pn);
        if (!pcards.length) return null;
        any = true;
        return (
          <div key={pn}>
            <div className="todo-av-person">
              <span className="todo-dot" style={{ background: colorFor(pn) }}>{initials(pn)}</span>
              {esc(pn)}
              <span className="todo-note" style={{ fontWeight: 400 }}>({pcards.length})</span>
            </div>
            {visibleTabs.map((t) => {
              const tc = pcards.filter((c) => c.tab === t.id);
              if (!tc.length) return null;
              return (
                <div key={t.id}>
                  <div className="todo-av-board">{boardName(t.id)}</div>
                  {tc.map((c) => (
                    <div key={c.id} className="todo-av-row" style={{ borderLeftColor: colorFor(pn) }}>
                      <span className="todo-av-row__t">{esc(c.title)}</span>
                      <span className="todo-status-chip">{esc(c.column)}</span>
                      {c.due && (
                        <span className={`todo-due${dueSoon(c.due) ? ' todo-due--soon' : ''}`}>
                          📅 {fmtDue(c.due)}
                        </span>
                      )}
                      <button className="todo-icon-btn" title="Edit" onClick={() => openCard(c.id)}>✎</button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })}
      {!any && (
        <div className="todo-empty" style={{ margin: '30px auto' }}>
          {filter ? `No tasks assigned to ${esc(filter)}.` : 'No tasks yet.'}
        </div>
      )}
    </div>
  );
}
