import { useState } from 'react';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Button } from '../../../components/ui/Button.jsx';

export function TicketTasksPanel({ ticket, user, onUpdated }) {
  const canManage = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';
  const tasks = ticket?.tasks || [];
  const [newTitle, setNewTitle] = useState('');
  const [busy, setBusy] = useState(false);

  if (!canManage && tasks.length === 0) return null;

  const doneCount = tasks.filter((t) => t.done).length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      await apiClient.post(`/tickets/${ticket.id}/tasks`, { title: newTitle.trim() });
      setNewTitle('');
      if (onUpdated) await onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (task) => {
    await apiClient.patch(`/tickets/${ticket.id}/tasks/${task.id}`, {
      done: !task.done,
    });
    if (onUpdated) await onUpdated();
  };

  const handleDelete = async (taskId) => {
    await apiClient.delete(`/tickets/${ticket.id}/tasks/${taskId}`);
    if (onUpdated) await onUpdated();
  };

  return (
    <div className="rounded-lg border border-[#E2E4DF] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[#0D5245]" />
          <h3 className="text-sm font-semibold text-[#11161A]">
            Checklist de Atendimento
          </h3>
        </div>
        {tasks.length > 0 && (
          <span className="font-mono text-xs text-[#57606A]">
            {doneCount}/{tasks.length} ({pct}%)
          </span>
        )}
      </div>

      {tasks.length > 0 && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E4DF]">
          <div
            className="h-full bg-[#0D5245] transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {tasks.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex items-center justify-between gap-2 rounded-md border border-[#E2E4DF] bg-[#F4F5F2]/50 px-3 py-2 text-xs"
            >
              <label className="flex flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={task.done}
                  disabled={!canManage}
                  onChange={() => handleToggle(task)}
                  className="h-4 w-4 rounded border-[#D4D6D0] text-[#0D5245] focus:ring-[#0D5245]"
                />
                <span className={task.done ? 'line-through text-[#6E7781]' : 'text-[#11161A]'}>
                  {task.title}
                </span>
              </label>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => handleDelete(task.id)}
                  aria-label={`Remover tarefa ${task.title}`}
                  className="rounded p-1 text-[#6E7781] hover:bg-[#E2E4DF] hover:text-[#B42318]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {canManage ? (
        <form onSubmit={handleAdd} className="mt-3 flex gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Adicionar etapa ao checklist..."
            className="flex-1 rounded-md border border-[#D4D6D0] px-2.5 py-1.5 text-xs focus:border-[#0D5245] focus:outline-none"
          />
          <Button type="submit" size="sm" variant="secondary" disabled={busy || !newTitle.trim()}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      ) : null}
    </div>
  );
}
