import { useState } from 'react';
import { Star } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { formatDateTime } from '../ticketUtils.js';

function StarDisplay({ score }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`Nota ${score} de 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={[
            'h-4 w-4',
            value <= score
              ? 'fill-[#F79009] text-[#F79009]'
              : 'fill-transparent text-[#D5D7D2]',
          ].join(' ')}
        />
      ))}
    </div>
  );
}

export function TicketRatingPanel({ ticket, isRequester, onRated }) {
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!ticket) return null;

  const ratings = ticket.ratings || [];
  const currentCycle = ticket.resolutionCycle ?? 1;
  const currentRating = ratings.find((r) => r.resolutionCycle === currentCycle);
  const isFinalized = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  const canRate = isRequester && isFinalized && !currentRating;

  if (!canRate && ratings.length === 0) {
    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiClient.post(`/tickets/${ticket.id}/rating`, {
        score,
        comment: comment.trim() || undefined,
      });
      setComment('');
      await onRated?.();
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar sua avaliação.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
          <Star className="h-4 w-4 text-[#F79009]" />
          Avaliação de Atendimento (CSAT)
        </h2>
        {currentRating && <Badge variant="success">Avaliado</Badge>}
      </div>

      {canRate && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-4">
          <p className="text-xs text-[#5A626A]">
            Como você avalia o atendimento recebido neste chamado?
          </p>

          {error && (
            <Alert variant="error" onClose={() => setError('')}>
              {error}
            </Alert>
          )}

          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Nota de 1 a 5 estrelas">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={score === value}
                aria-label={`${value} ${value === 1 ? 'estrela' : 'estrelas'}`}
                onClick={() => setScore(value)}
                className="rounded p-1 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]"
              >
                <Star
                  className={[
                    'h-6 w-6',
                    value <= score
                      ? 'fill-[#F79009] text-[#F79009]'
                      : 'fill-transparent text-[#D5D7D2]',
                  ].join(' ')}
                />
              </button>
            ))}
            <span className="ml-2 text-xs font-semibold text-[#14171A] tabular-nums">
              {score}/5
            </span>
          </div>

          <textarea
            rows={2}
            maxLength={1500}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Comentário opcional sobre o atendimento..."
            className="w-full rounded-md border border-[#D5D7D2] bg-white px-3 py-2 text-sm text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
          />

          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={submitting}>
              Enviar Avaliação
            </Button>
          </div>
        </form>
      )}

      {ratings.length > 0 && (
        <div className="space-y-2.5">
          {ratings.map((item) => (
            <div
              key={item.id}
              className="rounded-md border border-[#E4E5E1] bg-white p-3.5 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StarDisplay score={item.score} />
                  <span className="text-xs font-semibold text-[#14171A] tabular-nums">
                    {item.score}/5
                  </span>
                  {ratings.length > 1 && (
                    <Badge variant="default">Ciclo #{item.resolutionCycle}</Badge>
                  )}
                </div>
                <time className="text-xs text-[#7C848D] tabular-nums">
                  {formatDateTime(item.createdAt)}
                </time>
              </div>
              {item.comment && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-[#5A626A]">{item.comment}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
