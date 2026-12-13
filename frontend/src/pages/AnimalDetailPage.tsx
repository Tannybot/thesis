import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, QrCode, Heart, Pill, Syringe, Truck,
  Beef, Calendar, Printer, Download, Activity, ClipboardList, X
} from 'lucide-react';
import api from '@/lib/api';
import type { AnimalDetail, HealthRecord, Treatment, Vaccination, Movement, TimelineEvent } from '@/types';
import CollapsibleText from '@/components/ui/CollapsibleText';
import PageSkeleton from '@/components/ui/PageSkeleton';
import PageHeader from '@/components/ui/PageHeader';
import AnimalGallery from '@/components/AnimalGallery';

function AnimalFields({ fields }: { fields: [string, string][] }) {
  return (
    <dl className="animal-identity-grid">
      {fields.map(([label, value]) => (
        <div key={label} className="animal-identity-field">
          <dt className="animal-identity-label">{label}</dt>
          <dd className="animal-identity-value">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function AnimalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [animal, setAnimal] = useState<AnimalDetail | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [healthRecords, setHealthRecords] = useState<HealthRecord[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [vaccinations, setVaccinations] = useState<Vaccination[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [qrBroken, setQrBroken] = useState(false);
  const [qrBlobUrl, setQrBlobUrl] = useState<string | null>(null);
  const [qrFullscreen, setQrFullscreen] = useState(false);
  const [error, setError] = useState('');
  const qrDialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (qrBlobUrl) {
        URL.revokeObjectURL(qrBlobUrl);
      }
    };
  }, [qrBlobUrl]);

  useEffect(() => {
    if (!qrFullscreen) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    qrDialogRef.current?.querySelector<HTMLElement>('button')?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setQrFullscreen(false);
      } else if (event.key === 'Tab' && qrDialogRef.current) {
        const buttons = qrDialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled)');
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (first && last && event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (first && last && !event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [qrFullscreen]);

  const loadAnimal = useCallback(async () => {
    setLoading(true);
    setError('');
    setAnimal(null);
    setQrBlobUrl(null);
    setQrBroken(false);
    try {
      const [animalRes, timelineRes] = await Promise.all([
        api.get(`/animals/${id}`),
        api.get(`/movements/timeline/${id}`),
      ]);
      setAnimal(animalRes.data);
      setTimeline(timelineRes.data);

      // Load related data in parallel
      const [hrRes, trRes, vaRes, moRes] = await Promise.all([
        api.get(`/health-records/animal/${id}`),
        api.get(`/treatments/animal/${id}`),
        api.get(`/vaccinations/animal/${id}`),
        api.get(`/movements/animal/${id}`),
      ]);
      setHealthRecords(hrRes.data);
      setTreatments(trRes.data);
      setVaccinations(vaRes.data);
      setMovements(moRes.data);

      // Load secure QR blob natively
      api.get(`/qr-codes/${id}`, { responseType: 'blob' })
        .then(res => {
           setQrBlobUrl(URL.createObjectURL(res.data));
           setQrBroken(false);
        })
        .catch(() => setQrBroken(true));

    } catch {
      setError('Could not load all animal details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) void loadAnimal();
  }, [id, loadAnimal]);

  function printQR() {
    window.print();
  }

  function handleSave() {
    if (!qrBlobUrl) return;
    const a = document.createElement('a');
    a.href = qrBlobUrl;
    a.download = `qr_${animal?.animal_uid || 'code'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  if (loading) {
    return <><PageHeader /><PageSkeleton variant="cards" /></>;
  }

  if (!animal) {
    return <><PageHeader /><div className="empty-state glass-card" role="alert"><p>{error || 'Animal not found'}</p></div></>;
  }

  const tabs = [
    { key: 'overview', label: 'Overview', icon: QrCode },
    { key: 'health', label: 'Health', icon: Heart, count: healthRecords.length },
    { key: 'treatments', label: 'Treatments', icon: Pill, count: treatments.length },
    { key: 'vaccinations', label: 'Vaccinations', icon: Syringe, count: vaccinations.length },
    { key: 'supply-chain', label: 'Supply Chain', icon: Truck, count: movements.length },
    { key: 'timeline', label: 'Timeline', icon: Calendar },
  ];


  return (
    <>
    <div className="page-shell print:hidden">
      <PageHeader>
        <Link to="/animals" className="animal-detail-back inline-flex items-center gap-2 text-sm">
          <ArrowLeft size={16} /> Back to Animals
        </Link>
      </PageHeader>
      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="animal-detail-top">
        <section className="glass-card animal-detail-header">
          <div className="animal-detail-hero">
            <div className="animal-detail-icon">
              <Beef size={34} />
            </div>
            <div className="animal-detail-copy">
              <div className="animal-detail-title-row">
                <h1 className="animal-detail-title">{animal.name || animal.animal_uid.split('-')[1]}</h1>
                <span className={`animal-detail-status ${animal.status === 'active' ? 'active' : ''}`}>
                  {animal.status}
                </span>
              </div>
              <p className="animal-detail-uid">#{animal.animal_uid}</p>
            </div>
            <div className="animal-detail-metrics">
              {animal.weight ? (
                <div className="animal-detail-chip">
                  <span>Weight</span>
                  <strong>{animal.weight} kg</strong>
                </div>
              ) : null}
              {animal.growth_stage && (
                <div className="animal-detail-chip">
                  <span>Stage</span>
                  <strong>{animal.growth_stage}</strong>
                </div>
              )}
            </div>
          </div>

          <div className="animal-detail-meta">
            {[
              ['Species', animal.species],
              ['Breed', animal.breed],
              ['Gender', animal.gender],
            ].map(([label, value]) => value && (
              <div key={label} className="animal-detail-chip">
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          <div className="animal-detail-tabs">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                className={`animal-detail-tab ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
                aria-pressed={activeTab === tab.key}
              >
                <tab.icon size={18} />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="animal-detail-tab-count">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>

        <section className="glass-card animal-detail-qr">
          <h2 className="detail-section-title">
            <QrCode size={20} />
            QR Code
          </h2>
          <button
            type="button"
            className="animal-detail-qr-box animal-detail-qr-trigger"
            onClick={() => {
              if (qrBlobUrl && !qrBroken) setQrFullscreen(true);
            }}
            disabled={qrBroken || !qrBlobUrl}
            aria-label={`Open full-screen QR code for ${animal.animal_uid}`}
            title="Open full-screen QR code"
          >
            {qrBroken || !qrBlobUrl ? (
              <div className="flex flex-col items-center justify-center text-gray-400">
                <QrCode size={32} className="opacity-40" />
              </div>
            ) : (
              <img
                src={qrBlobUrl}
                alt={`QR Code for ${animal.animal_uid}`}
                onError={() => setQrBroken(true)}
              />
            )}
          </button>
          <div className="animal-detail-qr-actions">
            <button onClick={printQR} disabled={qrBroken || !qrBlobUrl} className="btn btn-secondary btn-sm">
              <Printer size={14} /> Print
            </button>
            <button onClick={handleSave} disabled={qrBroken || !qrBlobUrl} className="btn btn-primary btn-sm">
              <Download size={14} /> Save
            </button>
          </div>
          {qrBroken && <p className="text-sm" role="alert">QR code unavailable</p>}
        </section>
      </div>

      <div hidden={activeTab !== 'overview'}>
        <AnimalGallery key={animal.id} animalId={animal.id} uid={animal.animal_uid} />
      </div>

      {/* Tab content */}
      <div className="animate-in animal-detail-content">
        {activeTab === 'overview' && (
          <div className="animal-detail-overview">
            <section className="glass-card animal-info-card">
              <h2 className="detail-section-title">
                <Beef size={20} />
                Animal Details
              </h2>
              <AnimalFields fields={[
                ['Species', animal.species],
                ['Breed', animal.breed || 'N/A'],
                ['Gender', animal.gender],
                ['Date of Birth', animal.date_of_birth || 'N/A'],
                ['Weight', animal.weight ? `${animal.weight} kg` : 'N/A'],
                ['Growth Stage', animal.growth_stage || 'N/A'],
              ]} />
            </section>

            <section className="glass-card animal-info-card animal-registration-card">
              <h2 className="detail-section-title">
                <ClipboardList size={20} />
                Registration
              </h2>
              <AnimalFields fields={[
                ['UID', animal.animal_uid],
                ['Name', animal.name || 'N/A'],
                ['Status', animal.status],
                ['Owner', animal.owner_name],
                ['Registered', new Date(animal.created_at).toLocaleDateString()],
              ]} />
              {animal.notes && (
                <div className="animal-detail-notes">
                  <span className="animal-identity-label">Notes</span>
                  <p>
                    <CollapsibleText text={animal.notes} collapsedLength={180} />
                  </p>
                </div>
              )}
            </section>

            <div className="glass-card animal-summary-card">
              <h2 className="detail-section-title">
                <Activity size={20} />
                Records
              </h2>
              <div className="animal-summary-list">
                {[
                  { label: 'Health Records', count: animal.health_records_count },
                  { label: 'Treatments', count: animal.treatments_count },
                  { label: 'Vaccinations', count: animal.vaccinations_count },
                  { label: 'Movements', count: animal.movements_count },
                ].map((item) => (
                  <div key={item.label} className="animal-summary-row">
                    <span>{item.label}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'health' && (
          <div className="glass-card table-wrapper min-w-0">
            <table className="data-table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>Description</th><th>Severity</th><th>Diagnosis</th><th>Recorded By</th></tr>
              </thead>
              <tbody>
                {healthRecords.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No health records</td></tr>
                ) : healthRecords.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Date" className="whitespace-nowrap">{r.record_date}</td>
                    <td data-label="Type" className="capitalize">{r.record_type}</td>
                    <td data-label="Description" className="max-w-[340px]"><CollapsibleText text={r.description} collapsedLength={90} /></td>
                    <td data-label="Severity">{r.severity && <span className={`badge badge-${r.severity}`}>{r.severity}</span>}</td>
                    <td data-label="Diagnosis">{r.diagnosis || '—'}</td>
                    <td data-label="Recorded by">{r.recorder_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'treatments' && (
          <div className="glass-card table-wrapper min-w-0">
            <table className="data-table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>Medication</th><th>Dosage</th><th>Administered By</th><th>Next Date</th></tr>
              </thead>
              <tbody>
                {treatments.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8" style={{ color: 'var(--muted)' }}>No treatments</td></tr>
                ) : treatments.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Date" className="whitespace-nowrap">{t.treatment_date}</td>
                    <td data-label="Type" className="capitalize">{t.treatment_type}</td>
                    <td data-label="Medication">{t.medication || '—'}</td>
                    <td data-label="Dosage">{t.dosage || '—'}</td>
                    <td data-label="Administered by">{t.administered_by || '—'}</td>
                    <td data-label="Next date">{t.next_treatment_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'vaccinations' && (
          <div className="glass-card table-wrapper min-w-0">
            <table className="data-table">
              <thead>
                <tr><th>Date</th><th>Vaccine</th><th>Batch #</th><th>Administered By</th><th>Next Due</th></tr>
              </thead>
              <tbody>
                {vaccinations.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-8" style={{ color: 'var(--muted)' }}>No vaccinations</td></tr>
                ) : vaccinations.map((v) => (
                  <tr key={v.id}>
                    <td data-label="Date" className="whitespace-nowrap">{v.vaccination_date}</td>
                    <td data-label="Vaccine">{v.vaccine_name}</td>
                    <td data-label="Batch #" className="font-mono text-sm">{v.batch_number || '—'}</td>
                    <td data-label="Administered by">{v.administered_by || '—'}</td>
                    <td data-label="Next due">{v.next_due_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'supply-chain' && (
          <div className="glass-card table-wrapper min-w-0">
            <table className="data-table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>From</th><th>To</th><th>Handler</th><th>Transport</th><th>Purpose</th></tr>
              </thead>
              <tbody>
                {movements.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-8" style={{ color: 'var(--muted)' }}>No movements recorded</td></tr>
                ) : movements.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Date" className="whitespace-nowrap">{new Date(m.departure_date).toLocaleDateString()}</td>
                    <td data-label="Type" className="capitalize">{m.movement_type}</td>
                    <td data-label="From">{m.from_location}</td>
                    <td data-label="To">{m.to_location}</td>
                    <td data-label="Handler">{m.handler || '—'}</td>
                    <td data-label="Transport" className="capitalize">{m.transport_method || '—'}</td>
                    <td data-label="Purpose">{m.purpose || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="glass-card overflow-x-auto min-w-0">
            <h3 className="text-lg font-semibold text-white/90 mb-6 flex items-center gap-2">
              Traceability Timeline
            </h3>
            {timeline.length === 0 ? (
              <div className="empty-state py-8">No timeline events</div>
            ) : (
              <div>
                {timeline.map((event, i) => {
                  const typeColors: Record<string, string> = {
                    registration: 'border-[#10b981]',
                    health: 'border-[#fbbf24]',
                    treatment: 'border-[#34d399]',
                    vaccination: 'border-[#059669]',
                    movement: 'border-[#22d3ee]',
                  };
                  return (
                    <div key={i} className="timeline-item">
                      <div className={`timeline-dot ${typeColors[event.event_type] || ''}`} />
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <span className="timeline-title">{event.title}</span>
                          <span className="timeline-date">
                            {new Date(event.date).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="timeline-description">
                          <CollapsibleText text={event.description} collapsedLength={140} />
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>

    {qrFullscreen && qrBlobUrl && (
      <div
        className="qr-fullscreen-overlay print:hidden"
        role="dialog"
        aria-modal="true"
        aria-label={`Full-screen QR code for ${animal.animal_uid}`}
        onClick={() => setQrFullscreen(false)}
      >
        <div className="qr-fullscreen-panel" ref={qrDialogRef} onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className="qr-fullscreen-close"
            onClick={() => setQrFullscreen(false)}
            aria-label="Close full-screen QR code"
          >
            <X size={22} />
          </button>

          <div className="qr-fullscreen-code">
            <img src={qrBlobUrl} alt={`QR Code for ${animal.animal_uid}`} />
          </div>

          <div className="qr-fullscreen-copy">
            <span>Scan QR Code</span>
            <strong>{animal.animal_uid}</strong>
            <p>{animal.name || 'Livestock traceability record'}</p>
          </div>

          <div className="qr-fullscreen-actions">
            <button type="button" onClick={printQR} className="btn btn-secondary">
              <Printer size={16} /> Print
            </button>
            <button type="button" onClick={handleSave} className="btn btn-secondary">
              <Download size={16} /> Save
            </button>
            <button type="button" onClick={() => setQrFullscreen(false)} className="btn btn-primary">
              Done
            </button>
          </div>
        </div>
      </div>
    )}
    
    {qrBlobUrl && !qrBroken && createPortal(
      <figure className="qr-print-area">
        <img src={qrBlobUrl} alt={`QR code and serial number ${animal.animal_uid}`} />
        {animal.name && <figcaption>{animal.name}</figcaption>}
      </figure>,
      document.body,
    )}
    </>
  );
}
