import { ArrowRight, CalendarDays, MapPin, Truck, UserRound } from 'lucide-react';
import { timestamp } from '@/components/records/fields';
import type { Movement } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import RecordListPage from '@/components/records/RecordListPage';
import { RecordTrigger } from '@/components/records/RecordRow';

export default function SupplyChainPage() {
  return (
    <RecordListPage title="Supply Chain" kind="movements" addLabel="Log Movement" buttonId="add-movement-btn">
      {(records, open) => <MovementCards records={records} onOpen={open} />}
    </RecordListPage>
  );
}

function MovementCards({ records: movements, onOpen }: {
  records: Movement[];
  onOpen: (record: Movement) => void;
}) {
  function getTypeBadge(type: string) {
    const colors: Record<string, string> = {
      transfer: 'badge-active', transport: 'badge-sold', sale: 'badge-warning', slaughter: 'badge-deceased',
    };
    return `badge ${colors[type] || 'badge-active'}`;
  }

  return movements.length === 0 ? (
    <div className="empty-state glass-card" style={{ padding: '60px 20px' }}>
      <Truck size={48} className="mb-4" style={{ color: 'var(--emerald)' }} />
      <p className="text-lg font-medium" style={{ color: 'var(--muted)' }}>No movements recorded</p>
    </div>
  ) : (
    <div className="movement-list">
      {movements.map((m) => (
        <div key={m.id} className="glass-card movement-card cursor-pointer" onClick={event => {
          if (!(event.target as Element).closest('button, a')) onOpen(m);
        }}>
          <div className="movement-card-main">
            <div className="movement-card-header">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className={getTypeBadge(m.movement_type)}>{m.movement_type}</span>
                <RecordTrigger record={m} onOpen={() => onOpen(m)}><span className="movement-uid">{m.animal_uid}</span></RecordTrigger>
              </div>
              <div className="movement-date">
                <CalendarDays size={15} />
                <span>{timestamp(m.departure_date).toLocaleDateString()}</span>
              </div>
            </div>

            <div className="movement-route">
              <div className="movement-location">
                <MapPin size={16} />
                <span>{m.from_location}</span>
              </div>
              <div className="movement-arrow">
                <ArrowRight size={16} />
              </div>
              <div className="movement-location">
                <MapPin size={16} />
                <span>{m.to_location}</span>
              </div>
            </div>

            <div className="movement-meta">
              {m.handler && <span><UserRound size={14} /> Handler: {m.handler}</span>}
              {m.transport_method && <span className="capitalize"><Truck size={14} /> Via: {m.transport_method}</span>}
              {m.purpose && <span>Purpose: <CollapsibleText text={m.purpose} collapsedLength={90} /></span>}
            </div>

            {m.buyer_info && (
              <div className="movement-buyer">
                <p>Buyer</p>
                <span><CollapsibleText text={m.buyer_info} collapsedLength={120} /></span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
