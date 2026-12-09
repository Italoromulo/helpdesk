import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { PRIORITY_LABELS } from '../../utils/labels.js';

const WEEKDAYS = [
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
  { value: 0, label: 'Dom' },
];

export function SlaSettingsPanel() {
  const [policies, setPolicies] = useState([]);
  const [calendar, setCalendar] = useState({
    timezone: 'America/Sao_Paulo',
    workDays: [1, 2, 3, 4, 5],
    startTime: '09:00',
    endTime: '18:00',
  });
  const [holidays, setHolidays] = useState([]);
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadSlaConfig = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/sla/policies');
      const data = res?.data;
      if (data?.policies) setPolicies(data.policies);
      if (data?.calendar) setCalendar(data.calendar);
      if (data?.holidays) setHolidays(data.holidays);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as políticas de SLA.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlaConfig();
  }, [loadSlaConfig]);

  function handlePolicyChange(priority, field, value) {
    setPolicies((prev) =>
      prev.map((p) => (p.priority === priority ? { ...p, [field]: value } : p))
    );
  }

  async function handleSavePolicy(policy) {
    setSavingKey(policy.priority);
    setError('');
    setFeedback('');
    try {
      await apiClient.put(`/sla/policies/${policy.priority}`, {
        firstResponseMinutes: Number(policy.firstResponseMinutes),
        resolutionMinutes: Number(policy.resolutionMinutes),
        warningThresholdPct: Number(policy.warningThresholdPct ?? 80),
        useBusinessHours: Boolean(policy.useBusinessHours),
      });
      setFeedback(
        `Política de SLA para prioridade ${PRIORITY_LABELS[policy.priority] || policy.priority} atualizada.`
      );
      await loadSlaConfig();
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a política.');
    } finally {
      setSavingKey('');
    }
  }

  function toggleWorkDay(day) {
    setCalendar((prev) => {
      const exists = prev.workDays.includes(day);
      const next = exists ? prev.workDays.filter((d) => d !== day) : [...prev.workDays, day];
      return { ...prev, workDays: next };
    });
  }

  async function handleSaveCalendar(event) {
    event.preventDefault();
    setSavingKey('calendar');
    setError('');
    setFeedback('');
    try {
      await apiClient.put('/sla/calendar', {
        timezone: calendar.timezone,
        workDays: calendar.workDays,
        startTime: calendar.startTime,
        endTime: calendar.endTime,
      });
      setFeedback('Calendário de horário comercial atualizado.');
      await loadSlaConfig();
    } catch (err) {
      setError(err?.message || 'Não foi possível atualizar o calendário.');
    } finally {
      setSavingKey('');
    }
  }

  async function handleAddHoliday(event) {
    event.preventDefault();
    if (!holidayDate || !holidayName.trim()) return;
    setSavingKey('holiday');
    setError('');
    setFeedback('');
    try {
      await apiClient.post('/sla/holidays', {
        date: holidayDate,
        name: holidayName.trim(),
      });
      setHolidayDate('');
      setHolidayName('');
      setFeedback('Feriado cadastrado com sucesso.');
      await loadSlaConfig();
    } catch (err) {
      setError(err?.message || 'Não foi possível cadastrar o feriado.');
    } finally {
      setSavingKey('');
    }
  }

  async function handleDeleteHoliday(id) {
    setSavingKey(id);
    setError('');
    setFeedback('');
    try {
      await apiClient.delete(`/sla/holidays/${id}`);
      setFeedback('Feriado removido.');
      await loadSlaConfig();
    } catch (err) {
      setError(err?.message || 'Não foi possível remover o feriado.');
    } finally {
      setSavingKey('');
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-[#E4E5E1] bg-white p-8 text-center text-sm text-[#5A626A]">
        Carregando políticas de SLA...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert variant="success" onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}
      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Priority Policies */}
      <div className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white shadow-xs">
        <div className="border-b border-[#E4E5E1] bg-[#F6F7F5] px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
            <Clock className="h-4 w-4 text-[#0F5C4D]" />
            Metas por Prioridade (em minutos)
          </h2>
        </div>

        <div className="divide-y divide-[#E4E5E1]">
          {policies.map((policy) => (
            <div
              key={policy.priority}
              className="grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-6"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5A626A]">
                  Prioridade
                </p>
                <p className="mt-1 text-sm font-semibold text-[#14171A]">
                  {PRIORITY_LABELS[policy.priority] || policy.priority}
                </p>
              </div>

              <Input
                label="1ª Resposta (min)"
                type="number"
                min={1}
                value={policy.firstResponseMinutes}
                onChange={(e) =>
                  handlePolicyChange(policy.priority, 'firstResponseMinutes', e.target.value)
                }
              />

              <Input
                label="Resolução (min)"
                type="number"
                min={1}
                value={policy.resolutionMinutes}
                onChange={(e) =>
                  handlePolicyChange(policy.priority, 'resolutionMinutes', e.target.value)
                }
              />

              <Input
                label="Alerta (%)"
                type="number"
                min={10}
                max={99}
                value={policy.warningThresholdPct ?? 80}
                onChange={(e) =>
                  handlePolicyChange(policy.priority, 'warningThresholdPct', e.target.value)
                }
              />

              <label className="inline-flex h-9 cursor-pointer items-center gap-2 text-xs font-medium text-[#14171A]">
                <input
                  type="checkbox"
                  checked={Boolean(policy.useBusinessHours)}
                  onChange={(e) =>
                    handlePolicyChange(policy.priority, 'useBusinessHours', e.target.checked)
                  }
                  className="h-4 w-4 rounded border-[#D5D7D2] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Horário comercial
              </label>

              <div className="flex justify-end">
                <Button
                  size="sm"
                  loading={savingKey === policy.priority}
                  onClick={() => handleSavePolicy(policy)}
                >
                  Salvar
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Business Calendar & Holidays */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleSaveCalendar}
          className="space-y-4 rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
            <Calendar className="h-4 w-4 text-[#0F5C4D]" />
            Horário Comercial e Dias Úteis
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Início (HH:MM)"
              value={calendar.startTime}
              onChange={(e) => setCalendar((p) => ({ ...p, startTime: e.target.value }))}
              required
            />
            <Input
              label="Fim (HH:MM)"
              value={calendar.endTime}
              onChange={(e) => setCalendar((p) => ({ ...p, endTime: e.target.value }))}
              required
            />
          </div>

          <Input
            label="Fuso horário (IANA)"
            value={calendar.timezone}
            onChange={(e) => setCalendar((p) => ({ ...p, timezone: e.target.value }))}
            required
          />

          <div>
            <p className="mb-2 text-[13px] font-medium text-[#14171A]">Dias úteis</p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const checked = calendar.workDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleWorkDay(day.value)}
                    className={[
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      checked
                        ? 'border-[#0F5C4D] bg-[#EBF5F2] text-[#0B463B]'
                        : 'border-[#D5D7D2] bg-white text-[#5A626A] hover:bg-[#F6F7F5]',
                    ].join(' ')}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end border-t border-[#E4E5E1] pt-3">
            <Button type="submit" size="sm" loading={savingKey === 'calendar'}>
              Salvar Calendário
            </Button>
          </div>
        </form>

        <div className="space-y-4 rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-[#14171A]">Feriados (sem expediente)</h2>

          <form onSubmit={handleAddHoliday} className="flex flex-wrap items-end gap-2">
            <Input
              label="Data"
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              required
              containerClassName="w-40"
            />
            <Input
              label="Descrição"
              placeholder="Ex.: Natal"
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              required
              containerClassName="flex-1 min-w-[140px]"
            />
            <Button type="submit" size="sm" loading={savingKey === 'holiday'}>
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </Button>
          </form>

          {holidays.length === 0 ? (
            <p className="text-xs text-[#5A626A]">Nenhum feriado cadastrado.</p>
          ) : (
            <ul className="divide-y divide-[#E4E5E1] rounded-md border border-[#E4E5E1]">
              {holidays.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#14171A]">{h.date}</span>
                    <span className="ml-2 text-[#5A626A]">{h.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteHoliday(h.id)}
                    disabled={savingKey === h.id}
                    aria-label={`Remover ${h.name}`}
                    className="rounded p-1 text-[#7C848D] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
