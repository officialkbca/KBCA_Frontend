import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../api';
import './Dashboard.css';

// ── Types ─────────────────────────────────────────────────────────────────────

type DashboardRecord = Record<string, unknown>;
type FilterOperator = 'contains' | 'equals' | 'startsWith' | 'endsWith' | 'isTrue' | 'isFalse';

interface ActiveFilter {
  id: string;
  column: string;
  operator: FilterOperator;
  value: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const HIDDEN_COLUMNS = ['password', 'muhurat_code', 'hashed_password', 'password_hash'];
const PAGE_SIZE = 25;
const YEARLY_RATE = 3000;
const YEARLY_INDIVIDUAL_RATE = 1000;
const LIFETIME_RATE = 10000;
const KNOWN_TABLES = ['profiles', 'Members', 'Saraswati Donate', 'Haat-e-Khori'];
const REFRESH_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '30 s', value: 30 },
  { label: '1 min', value: 60 },
  { label: '5 min', value: 300 },
] as const;

// ── Pure utilities ────────────────────────────────────────────────────────────

const normalizeColumnKey = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, '');

const formatCellValue = (value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value.toLocaleString('en-IN');
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '—';
    return trimmed.length > 72 ? `${trimmed.slice(0, 69)}…` : trimmed;
  }
  return String(value);
};

const formatCellFull = (value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value.toLocaleString('en-IN');
  if (typeof value === 'string') return value.trim() || '—';
  return String(value);
};

const isNullOrEmpty = (val: unknown): boolean => {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const s = val.trim();
    return s === '' || s === '—' || s === '-' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined';
  }
  return false;
};

const parseDateValue = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }
  if (typeof value !== 'string') return null;
  const str = value.trim();
  if (!str || str === '—' || str === '-' || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') {
    return null;
  }

  // 1. "DD Mon YYYY" e.g. "05 Sep 2024" or "5 Sep 2024" or "05-Sep-2024"
  const ddmmyyyyMatch = str.match(
    /^(\d{1,2})[-/ ]([A-Za-z]{3,9})[-/ ](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (ddmmyyyyMatch) {
    const [, day, monthStr, year, h, m, s] = ddmmyyyyMatch;
    const months: Record<string, number> = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
    };
    const monthKey = monthStr.slice(0, 3).toLowerCase();
    if (monthKey in months) {
      const d = new Date(
        Date.UTC(
          Number(year),
          months[monthKey],
          Number(day),
          Number(h || 0),
          Number(m || 0),
          Number(s || 0),
        )
      );
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }
  }

  // 2. ISO or standard date formats (e.g. "2026-07-10 09:46:22.833331+00:00", "2024-08-09T18:34:02.000Z", "2024-08-09")
  if (/[-/:]|[a-z]/i.test(str)) {
    const parsed = Date.parse(str);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
};

// Tables whose columns are already in the order to show, as the server sends them.
const SERVER_ORDERED_TABLES = ['Members'];

const getVisibleColumns = (records: DashboardRecord[], keepOrder = false): string[] => {
  const discovered = Array.from(
    new Set(records.flatMap((r) => Object.keys(r))),
  );
  const cols = discovered.filter(
    (col) => !HIDDEN_COLUMNS.includes(col.toLowerCase()),
  );
  if (keepOrder) return cols;
  const normalizedMap = new Map(
    cols.map((col) => [normalizeColumnKey(col), col]),
  );
  const orderedColumns: string[] = [];
  const preferredOrder = [
    'id', 'userid', 'fullname', 'name', 'email', 'phone', 'address',
    'regadult', 'regchildren', 'persons6', 'children6', 'memberratepersons', 'transport',
    'muttoncurry', 'chickenkosha', 'chickencurry', 'chhanardalna', 'chanardalna',
    'numberofveg', 'amount', 'registrationstatus', 'attendance', 'robibaarentry', 'code', 'cashfreetransactionid'
  ];
  preferredOrder.forEach((key) => {
    const match = normalizedMap.get(key);
    if (match) {
      orderedColumns.push(match);
      normalizedMap.delete(key);
    }
  });
  const remaining = Array.from(normalizedMap.values()).sort((a, b) =>
    a.localeCompare(b),
  );
  return [...orderedColumns, ...remaining];
};

const testFilter = (record: DashboardRecord, filter: ActiveFilter): boolean => {
  const rawValue = record[filter.column];
  const stringValue = formatCellValue(rawValue).toLowerCase();
  const compareValue = filter.value.trim().toLowerCase();
  switch (filter.operator) {
    case 'equals': return stringValue === compareValue;
    case 'startsWith': return stringValue.startsWith(compareValue);
    case 'endsWith': return stringValue.endsWith(compareValue);
    case 'isTrue': return Boolean(rawValue);
    case 'isFalse': return !rawValue;
    case 'contains':
    default: return stringValue.includes(compareValue);
  }
};

const getRowHighlightClass = (record: DashboardRecord): string => {
  if (record.founding_member || record.foundingMember || record.foundingmember) {
    return 'row-highlight-purple';
  }
  if (
    record.registration_status ||
    record.registrationStatus ||
    record.muhurat_registration
  ) {
    return 'row-highlight-green';
  }
  if (
    record.yearly_membership ||
    record.yearlyMembership ||
    record.yearly_individual_membership ||
    record.yearlyIndividualMembership ||
    record.lifetime_membership ||
    record.lifetimeMembership
  ) {
    return 'row-highlight-blue';
  }
  return 'row-highlight-amber';
};

const exportToCsv = (
  records: DashboardRecord[],
  columns: string[],
  tableName: string,
) => {
  const escape = (val: unknown) => {
    const str = formatCellFull(val);
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [
    columns.map(escape).join(','),
    ...records.map((r) => columns.map((col) => escape(r[col])).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tableName}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

// ── Pure utilities ────────────────────────────────────────────────────────────

export function computeKpis(records: DashboardRecord[], activeTable: string) {
  const totalYearly = records.filter(
    (r) => !!(r.yearly_membership || r.yearlyMembership),
  ).length;
  const totalYearlyIndividual = records.filter(
    (r) => !!(r.yearly_individual_membership || r.yearlyIndividualMembership),
  ).length;
  const totalLifetime = records.filter(
    (r) => !!(r.lifetime_membership || r.lifetimeMembership),
  ).length;
  const totalFounding = records.filter(
    (r) => !!(r.founding_member || r.foundingMember),
  ).length;
  const totalMuhurat = records.filter(
    (r) => !!(r.registration_status || r.registrationStatus || r.muhurat_registration),
  ).length;

  const totalRevenue = records.reduce((sum, r) => {
    const paid = Number(r.amount_paid ?? r.amount ?? 0);
    return sum + (Number.isNaN(paid) ? 0 : paid);
  }, 0);
  const payingCount = records.filter((r) => Number(r.amount_paid ?? r.amount ?? 0) > 0).length;
  const avgRevenue = payingCount > 0 ? Math.round(totalRevenue / payingCount) : 0;

  const totalAdults = records.reduce((s, r) => s + Number(r.registered_adults ?? r['reg adult'] ?? 0), 0);
  const totalKidsOlder = records.reduce((s, r) => s + Number(r.registered_children_6_12 ?? 0), 0);
  const totalKidsUnder = records.reduce((s, r) => s + Number(r.registered_children_under_6 ?? r['reg children'] ?? 0), 0);
  const totalAttendees = totalAdults + totalKidsOlder + totalKidsUnder;

  if (activeTable === 'Members') {
    const ofType = (...types: string[]) =>
      records.filter((r) => types.includes(String(r['Membership Type'] ?? ''))).length;
    return [
      { label: 'Total Memberships', value: records.length, color: '#1a73e8', subtitle: 'One row per membership' },
      { label: 'Founding & Lifetime', value: ofType('Founding', 'Lifetime'), color: '#8e24aa' },
      {
        label: '2026-27 Memberships',
        value: ofType('Gold Celebrate', 'Silver Participate', 'Bronze Belong'),
        color: '#c9a84c',
        subtitle: `Gold ${ofType('Gold Celebrate')} · Silver ${ofType('Silver Participate')} · Bronze ${ofType('Bronze Belong')}`,
      },
      { label: 'Yearly (older plans)', value: ofType('Yearly', 'Yearly Individual'), color: '#34a853' },
    ];
  }

  if (activeTable === 'Adhibas') {
    const totalAttended = records.filter(
      (r) => Boolean(r.attendance || r.adhibas_entry),
    ).length;
    const confirmedCount = records.filter(
      (r) => Boolean(r.registration_status || r.registrationStatus),
    ).length;
    return [
      {
        label: 'Total Registrations',
        value: records.length,
        color: '#1a73e8',
        subtitle: confirmedCount > 0 ? `${confirmedCount} confirmed` : undefined,
      },
      {
        label: 'Total Attendees',
        value: totalAttendees,
        color: '#34a853',
        subtitle: totalAttendees > 0 ? `${totalAdults} adults · ${totalKidsUnder} under 6` : undefined,
      },
      {
        label: 'Attendance',
        value: totalAttended,
        color: '#ff9800',
        subtitle: records.length > 0 ? `${Math.round((totalAttended / records.length) * 100)}% checked in (${totalAttended}/${records.length})` : 'No check-ins yet',
      },
      {
        label: 'Adhibas Collection',
        value: `₹${totalRevenue.toLocaleString('en-IN')}`,
        color: '#0f9d58',
        subtitle:
          totalAttendees > 0
            ? `Avg ₹${Math.round(totalRevenue / totalAttendees).toLocaleString('en-IN')} / attendee`
            : undefined,
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Donate' || activeTable === 'Saraswati Donate') {
    const successRecords = records.filter((r) => r.status === 'Success');
    const totalCollected = successRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return [
      { label: 'Total Donations', value: records.length, color: '#1a73e8' },
      { label: 'Successful Donations', value: successRecords.length, color: '#34a853' },
      {
        label: 'Total Collected',
        value: `₹${totalCollected.toLocaleString('en-IN')}`,
        color: '#0f9d58',
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Robibaar') {
    const totalAttended = records.filter(
      (r) => Boolean(r.attendance || r.robibaar_entry),
    ).length;
    return [
      { label: 'Total Registrations', value: records.length, color: '#1a73e8' },
      {
        label: 'Robibaar Registered',
        value: totalMuhurat,
        color: '#34a853',
        subtitle: totalAttendees > 0 ? `${totalAttendees} attendees` : undefined,
      },
      {
        label: 'Attendance',
        value: totalAttended,
        color: '#ff9800',
        subtitle: records.length > 0 ? `${Math.round((totalAttended / records.length) * 100)}% checked in (${totalAttended}/${records.length})` : undefined,
      },
      {
        label: 'Robibaar Collection',
        value: `₹${totalRevenue.toLocaleString('en-IN')}`,
        color: '#0f9d58',
        subtitle:
          payingCount > 0 && totalAttendees > 0
            ? `Avg ₹${Math.round(totalRevenue / totalAttendees).toLocaleString('en-IN')} / head · ₹${avgRevenue.toLocaleString('en-IN')} / family`
            : payingCount > 0
              ? `Avg ₹${avgRevenue.toLocaleString('en-IN')} / family`
              : undefined,
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Bijoya Registration' || activeTable === 'Bijoya') {
    const confirmedCount = records.filter((r) => Boolean(r.registration_status || r.registrationStatus)).length;
    const totalAbove6 = records.reduce((s, r) => s + Number(r['persons (>6)'] ?? r.registered_persons ?? 0), 0);
    const totalBelow6 = records.reduce((s, r) => s + Number(r['children (<6)'] ?? r.registered_children_under_6 ?? 0), 0);
    const totalBijoyaAttendees = totalAbove6 + totalBelow6;
    const totalMutton = records.reduce((s, r) => s + Number(r['mutton curry'] ?? r.mutton_curry ?? 0), 0);
    const totalChicken = records.reduce((s, r) => s + Number(r['chicken kosha'] ?? r.chicken_kosha ?? 0), 0);
    const totalChhanar = records.reduce((s, r) => s + Number(r['chhanar dalna'] ?? r.chhanar_dalna ?? 0), 0);
    const totalCurries = totalMutton + totalChicken + totalChhanar;
    const totalAttended = records.filter((r) => Boolean(r.attendance || r.bijoya_entry)).length;

    return [
      {
        label: 'Total Registrations',
        value: records.length,
        color: '#1a73e8',
        subtitle: confirmedCount > 0 ? `${confirmedCount} confirmed` : undefined,
      },
      {
        label: 'Total Attendees',
        value: totalBijoyaAttendees,
        color: '#34a853',
        subtitle: totalBijoyaAttendees > 0 ? `${totalAbove6} above 6 · ${totalBelow6} below 6` : undefined,
      },
      {
        label: 'Main Course Meals',
        value: totalCurries,
        color: '#ff9800',
        subtitle: `${totalMutton} Mutton · ${totalChicken} Chicken · ${totalChhanar} Chhanar`,
      },
      {
        label: 'Bijoya Collection',
        value: `₹${totalRevenue.toLocaleString('en-IN')}`,
        color: '#0f9d58',
        subtitle: records.length > 0 ? `${totalAttended}/${records.length} checked in` : undefined,
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Chaduibhati Registration' || activeTable === 'Chaduibhati') {
    const confirmedCount = records.filter((r) => Boolean(r.registration_status || r.registrationStatus)).length;
    const totalAbove6 = records.reduce((s, r) => s + Number(r['persons (>6)'] ?? r.registered_persons ?? 0), 0);
    const totalBelow6 = records.reduce((s, r) => s + Number(r['children (<6)'] ?? r.registered_children_under_6 ?? 0), 0);
    const totalChaduibhatiAttendees = totalAbove6 + totalBelow6;
    const totalMutton = records.reduce((s, r) => s + Number(r['mutton curry'] ?? r.mutton_curry ?? 0), 0);
    const totalChicken = records.reduce((s, r) => s + Number(r['chicken curry'] ?? r.chicken_curry ?? 0), 0);
    const totalChanar = records.reduce((s, r) => s + Number(r['chanar dalna'] ?? r.chanar_dalna ?? 0), 0);
    const totalCurries = totalMutton + totalChicken + totalChanar;
    const totalAttended = records.filter((r) => Boolean(r.attendance || r.chaduibhati_entry)).length;

    return [
      {
        label: 'Total Registrations',
        value: records.length,
        color: '#1a73e8',
        subtitle: confirmedCount > 0 ? `${confirmedCount} confirmed` : undefined,
      },
      {
        label: 'Total Attendees',
        value: totalChaduibhatiAttendees,
        color: '#34a853',
        subtitle: totalChaduibhatiAttendees > 0 ? `${totalAbove6} above 6 · ${totalBelow6} below 6` : undefined,
      },
      {
        label: 'Main Course Meals',
        value: totalCurries,
        color: '#ff9800',
        subtitle: `${totalMutton} Mutton · ${totalChicken} Chicken · ${totalChanar} Chanar`,
      },
      {
        label: 'Chaduibhati Collection',
        value: `₹${totalRevenue.toLocaleString('en-IN')}`,
        color: '#0f9d58',
        subtitle: records.length > 0 ? `${totalAttended}/${records.length} checked in` : undefined,
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Haat-e-Khori') {
    const children = records.reduce((s, r) => s + Number(r.children ?? 0), 0);
    const checkedIn = records.filter((r) => Boolean(r.attendance)).length;
    return [
      { label: 'Bookings', value: records.length, color: '#1a73e8' },
      { label: 'Children Booked', value: children, color: '#34a853', subtitle: 'Up to 10 seats' },
      {
        label: 'Haat-e-Khori Collection',
        value: `₹${totalRevenue.toLocaleString('en-IN')}`,
        color: '#0f9d58',
        subtitle: records.length > 0 ? `${checkedIn}/${records.length} checked in` : undefined,
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  if (activeTable === 'Devi Interaction') {
    const totalInteractions = records.length;
    const successful = records.filter((r) => r.status === 'success').length;
    const errorCount = records.filter((r) => r.status === 'error').length;
    const memberChats = records.filter((r) => r.user && r.user !== 'guest').length;
    const guestChats = records.filter((r) => !r.user || r.user === 'guest').length;

    return [
      {
        label: 'Total Inquiries',
        value: totalInteractions,
        color: '#1a73e8',
        subtitle: 'All questions logged',
      },
      {
        label: 'Successful Replies',
        value: successful,
        color: '#34a853',
        subtitle: totalInteractions > 0 ? `${Math.round((successful / totalInteractions) * 100)}% answered` : 'No queries yet',
      },
      {
        label: 'Member vs Guest',
        value: `${memberChats} / ${guestChats}`,
        color: '#9c27b0',
        subtitle: `${memberChats} members · ${guestChats} guests`,
      },
      {
        label: 'Errors / Issues',
        value: errorCount,
        color: errorCount > 0 ? '#d93025' : '#70757a',
        subtitle: errorCount > 0 ? 'Review failed queries' : 'Zero errors',
      },
    ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
  }

  return [
    { label: 'Total Profiles', value: records.length, color: '#1a73e8' },
    {
      label: 'Yearly Members',
      value: totalYearly,
      color: '#fbbc04',
      subtitle: `₹${(totalYearly * YEARLY_RATE).toLocaleString('en-IN')}`,
    },
    {
      label: 'Yearly Individual',
      value: totalYearlyIndividual,
      color: '#ff9800',
      subtitle: `₹${(totalYearlyIndividual * YEARLY_INDIVIDUAL_RATE).toLocaleString('en-IN')}`,
    },
    {
      label: 'Lifetime Members',
      value: totalLifetime,
      color: '#ea4335',
      subtitle: `₹${(totalLifetime * LIFETIME_RATE).toLocaleString('en-IN')}`,
    },
    { label: 'Founding Members', value: totalFounding, color: '#8e24aa' },
  ] as Array<{ label: string; value: string | number; color: string; subtitle?: string }>;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function CashfreeCell({ orderId }: { orderId: string }) {
  const [hovered, setHovered] = useState(false);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  
  const handleMouseEnter = () => {
    setHovered(true);
    if (!data && !loading) {
      setLoading(true);
      const token = localStorage.getItem('access_token');
      fetch(`/api/supabase-dashboard?table=cashfree_orders&order_id=${encodeURIComponent(orderId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
        .then(r => r.json())
        .then(d => { setData(d); setLoading(false); })
        .catch(() => setLoading(false));
    }
  };

  return (
    <div 
      style={{ position: 'relative', display: 'inline-block', borderBottom: '1px dashed rgba(201,168,76,0.5)', cursor: 'help' }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => e.stopPropagation()}
    >
      {orderId}
      {hovered && (
        <div style={{
          position: 'absolute', zIndex: 100, bottom: '100%', left: '50%', transform: 'translateX(-50%)',
          background: 'var(--ink)', padding: '12px', border: '1px solid var(--border)', borderRadius: '8px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.5)', width: '220px', fontSize: '0.75rem', color: 'var(--cream)',
          marginBottom: '8px', textAlign: 'left', pointerEvents: 'none'
        }}>
          {loading ? 'Loading details...' : data ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div><strong style={{ color: 'var(--gold)' }}>Order Status:</strong> {data.order_status || data.status || '—'}</div>
              <div><strong style={{ color: 'var(--gold)' }}>Payment Status:</strong> {data.raw_payload?.data?.payment?.payment_status || data.payment_status || '—'}</div>
              <div><strong style={{ color: 'var(--gold)' }}>Amount:</strong> ₹{data.raw_payload?.data?.order?.order_amount || data.raw_payload?.data?.payment?.payment_amount || '—'}</div>
              {data.raw_payload?.data?.payment?.payment_method && (
                <div><strong style={{ color: 'var(--gold)' }}>Method:</strong> {Object.keys(data.raw_payload.data.payment.payment_method)[0] || 'Unknown'}</div>
              )}
              {data.raw_payload?.event_time && (
                <div><strong style={{ color: 'var(--gold)' }}>Time:</strong> {new Date(data.raw_payload.event_time).toLocaleString('en-IN')}</div>
              )}
            </div>
          ) : 'No details found.'}
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  color,
  subtitle,
}: {
  label: string;
  value: string | number;
  color: string;
  subtitle?: string;
}) {
  return (
    <div
      className="dashboard-kpi-card"
      style={{ '--kpi-color': color } as React.CSSProperties}
    >
      <div className="dashboard-kpi-accent" />
      <div className="dashboard-kpi-value">
        {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
      </div>
      <div className="dashboard-kpi-label">{label}</div>
      {subtitle && <div className="dashboard-kpi-subtitle">{subtitle}</div>}
    </div>
  );
}

function CohortChart({ records }: { records: DashboardRecord[] }) {
  const buckets = useMemo(() => {
    const map = new Map<string, number>();
    records.forEach((r) => {
      const raw = r.created_at ?? r.createdAt ?? r.createdat;
      if (!raw || typeof raw !== 'string') return;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [records]);

  if (buckets.length < 2) return null;

  const max = Math.max(...buckets.map(([, v]) => v), 1);

  return (
    <section className="dashboard-card dashboard-cohort-card">
      <div className="dashboard-metrics-header">
        <div>
          <p className="dashboard-eyebrow">Growth</p>
          <h3>Membership cohort</h3>
        </div>
        <span className="dashboard-muted">
          {buckets.length} day{buckets.length !== 1 ? 's' : ''} of data
        </span>
      </div>
      <div className="dashboard-cohort-bars">
        {buckets.map(([date, count]) => (
          <div key={date} className="dashboard-cohort-col">
            <div className="dashboard-cohort-bar-wrap">
              <div
                className="dashboard-cohort-bar"
                style={{ height: `${Math.round((count / max) * 100)}%` }}
                title={`${count} joined on ${date}`}
              />
            </div>
            <div className="dashboard-cohort-label">
              {date.slice(8)}/{date.slice(5, 7)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function DetailPanel({
  record,
  onClose,
}: {
  record: DashboardRecord;
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const allCols = Object.keys(record).filter(
    (k) =>
      !['hashed_password', 'password_hash', 'password'].includes(
        k.toLowerCase(),
      ),
  );

  return (
    <>
      <div
        className="dashboard-detail-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="dashboard-detail-panel"
        role="dialog"
        aria-label="Row detail"
      >
        <div className="dashboard-detail-header">
          <p className="dashboard-eyebrow">Row detail</p>
          <button
            type="button"
            className="dashboard-detail-close"
            onClick={onClose}
            aria-label="Close panel"
          >
            ✕
          </button>
        </div>
        <div className="dashboard-detail-body">
          {allCols.map((col) => (
            <div key={col} className="dashboard-detail-row">
              <div className="dashboard-detail-key">{col}</div>
              <div className="dashboard-detail-val">{formatCellFull(record[col])}</div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function Dashboard() {
  // Access control
  const [accessState, setAccessState] = useState<'loading' | 'denied' | 'ready'>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  // Data
  const [records, setRecords] = useState<DashboardRecord[]>([]);
  const [allColumns, setAllColumns] = useState<string[]>([]);
  const [columnOrder, setColumnOrder] = useState<string[]>([]);
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());
  const [dataSource, setDataSource] = useState('Not connected');
  const [lastRefreshed, setLastRefreshed] = useState('—');
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [activeTable, setActiveTable] = useState(
    () => (import.meta.env.VITE_DASHBOARD_TABLE as string | undefined)?.trim() || 'profiles',
  );
  const [viewMode, setViewMode] = useState<'table' | 'json'>('table');
  const [copiedJson, setCopiedJson] = useState(false);

  // Search & multi-filter chips
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilters, setActiveFilters] = useState<ActiveFilter[]>([]);
  const [draftFilter, setDraftFilter] = useState<{
    column: string;
    operator: FilterOperator;
    value: string;
  }>({ column: '', operator: 'contains', value: '' });
  const [showFilterBuilder, setShowFilterBuilder] = useState(false);

  // Sort
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Column drag-to-reorder
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);

  // Column visibility popover
  const [showColToggle, setShowColToggle] = useState(false);
  const colToggleRef = useRef<HTMLDivElement>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);

  // Row detail panel
  const [expandedRecord, setExpandedRecord] = useState<DashboardRecord | null>(null);

  // Auto-refresh
  const [refreshInterval, setRefreshInterval] = useState(0);
  const [refreshCountdown, setRefreshCountdown] = useState(0);
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Derived columns ──────────────────────────────────────────────────────

  const visibleColumns = useMemo(
    () => columnOrder.filter((col) => !hiddenColumns.has(col)),
    [columnOrder, hiddenColumns],
  );

  // ── Data loading ─────────────────────────────────────────────────────────

  const loadData = useCallback(async (table: string) => {
    setIsLoadingData(true);
    setErrorMessage('');
    try {
      let nextRecords: DashboardRecord[] = [];
      if (table === 'Devi Interaction') {
        const response = await apiFetch('/devi-interactions');
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            (payload as { detail?: string } | null)?.detail ||
            `Unable to read Devi interactions (${response.status}).`
          );
        }
        const payload: unknown = await response.json();
        nextRecords = Array.isArray(payload) ? payload : [];
      } else if (table === 'Adhibas') {
        let response = await apiFetch('/adhibas-registrations').catch(() => null);
        if (!response || !response.ok) {
          response = await fetch(`/api/supabase-dashboard?table=Adhibas`, { headers: localStorage.getItem('access_token') ? { Authorization: `Bearer ${localStorage.getItem('access_token')}` } : {} });
        }
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            (payload as { error?: string; detail?: string } | null)?.error ||
            (payload as { error?: string; detail?: string } | null)?.detail ||
            `Unable to read Adhibas registrations (${response.status}).`,
          );
        }
        const payload: unknown = await response.json();
        nextRecords = Array.isArray(payload) ? payload : [];
      } else {
        const token = localStorage.getItem('access_token');
        const response = await fetch(
          `/api/supabase-dashboard?table=${encodeURIComponent(table)}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        );
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            (payload as { error?: string } | null)?.error ||
            `Unable to read the dashboard table (${response.status}).`,
          );
        }
        const payload: unknown = await response.json();
        nextRecords = Array.isArray(payload) ? payload : [];
      }
      const columns = getVisibleColumns(nextRecords, SERVER_ORDERED_TABLES.includes(table));
      setRecords(nextRecords);
      setAllColumns(columns);
      setColumnOrder(columns);
      setHiddenColumns(new Set());
      setDataSource(table);
      setLastRefreshed(new Date().toLocaleString('en-IN'));
      setCurrentPage(1);
      if (columns[0]) {
        setDraftFilter((f) => ({ ...f, column: columns[0] }));
      }
    } catch (error) {
      setRecords([]);
      setAllColumns([]);
      setColumnOrder([]);
      setDataSource('Unavailable');
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load dashboard data.',
      );
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  // Access check on mount
  useEffect(() => {
    let cancelled = false;
    const verifyAccess = async () => {
      try {
        const response = await apiFetch('/me');
        if (!response.ok) throw new Error('Please log in to access the dashboard.');
        const profile = await response.json() as { founding_member?: boolean };
        if (!profile?.founding_member)
          throw new Error('This dashboard is restricted to founding members only.');
        if (!cancelled) setAccessState('ready');
      } catch (error) {
        if (!cancelled) {
          setAccessState('denied');
          setErrorMessage(error instanceof Error ? error.message : 'Access denied.');
        }
      }
    };
    void verifyAccess();
    return () => { cancelled = true; };
  }, []);

  // Load on open or table switch. This runs alongside the access check above rather than
  // after it: the data endpoints check founding membership themselves, and waiting for /me
  // first made every visit to the dashboard take two slow round trips instead of one.
  useEffect(() => {
    setSortColumn(null);
    setActiveFilters([]);
    setSearchTerm('');
    void loadData(activeTable);
  }, [activeTable, loadData]);

  // Auto-refresh timer
  useEffect(() => {
    if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    if (refreshInterval === 0) { setRefreshCountdown(0); return; }
    setRefreshCountdown(refreshInterval);
    refreshTimerRef.current = setInterval(() => {
      void loadData(activeTable);
      setRefreshCountdown(refreshInterval);
    }, refreshInterval * 1000);
    countdownTimerRef.current = setInterval(() => {
      setRefreshCountdown((c) => (c > 1 ? c - 1 : refreshInterval));
    }, 1000);
    return () => {
      if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, [refreshInterval, activeTable, loadData]);

  // Close column-toggle popover on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (colToggleRef.current && !colToggleRef.current.contains(e.target as Node)) {
        setShowColToggle(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Reset page when filters / search / sort change
  useEffect(() => { setCurrentPage(1); }, [searchTerm, activeFilters, sortColumn, sortDirection]);

  // ── Filtering & sorting ──────────────────────────────────────────────────

  const filteredRecords = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const base = records.filter((record) => {
      if (
        normalizedSearch &&
        !Object.values(record).some((v) =>
          String(v).toLowerCase().includes(normalizedSearch),
        )
      ) return false;
      return activeFilters.every((f) => testFilter(record, f));
    });

    if (!sortColumn) return base;

    const isDateCol = /date|time|birthday|created/i.test(sortColumn);

    return [...base].sort((left, right) => {
      const lv = left[sortColumn];
      const rv = right[sortColumn];

      const lEmpty = isNullOrEmpty(lv);
      const rEmpty = isNullOrEmpty(rv);

      if (lEmpty && rEmpty) return 0;
      if (lEmpty) return 1;
      if (rEmpty) return -1;

      const ld = parseDateValue(lv);
      const rd = parseDateValue(rv);

      if (isDateCol || (ld !== null && rd !== null)) {
        if (ld !== null && rd !== null) {
          return sortDirection === 'asc' ? ld - rd : rd - ld;
        }
        if (ld !== null) return -1;
        if (rd !== null) return 1;
      }

      const ln = typeof lv === 'number' ? lv : typeof lv === 'string' && lv.trim() !== '' ? Number(lv) : NaN;
      const rn = typeof rv === 'number' ? rv : typeof rv === 'string' && rv.trim() !== '' ? Number(rv) : NaN;
      if (!Number.isNaN(ln) && !Number.isNaN(rn)) {
        return sortDirection === 'asc' ? ln - rn : rn - ln;
      }

      const cmp = formatCellValue(lv)
        .toLowerCase()
        .localeCompare(formatCellValue(rv).toLowerCase());
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [activeFilters, records, searchTerm, sortColumn, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));

  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [currentPage, filteredRecords]);

  // ── KPI metrics ──────────────────────────────────────────────────────────

  const kpiCards = useMemo(() => computeKpis(records, activeTable), [records, activeTable]);

  const summaryStats = useMemo(
    () => ({
      totalRows: records.length,
      visibleRows: filteredRecords.length,
      columns: visibleColumns.length,
    }),
    [filteredRecords.length, records.length, visibleColumns.length],
  );

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleSort = (col: string) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortColumn(col);
    setSortDirection('asc');
  };

  const handleColumnDrop = (target: string) => {
    if (!draggedColumn || draggedColumn === target) { setDraggedColumn(null); return; }
    setColumnOrder((cols) => {
      const next = [...cols];
      const from = next.indexOf(draggedColumn);
      const to = next.indexOf(target);
      if (from < 0 || to < 0) return cols;
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDraggedColumn(null);
  };

  const addFilter = () => {
    if (!draftFilter.column) return;
    const needsValue = !['isTrue', 'isFalse'].includes(draftFilter.operator);
    if (needsValue && !draftFilter.value.trim()) return;
    setActiveFilters((prev) => [
      ...prev,
      { id: String(Date.now() + Math.random()), ...draftFilter },
    ]);
    setDraftFilter((f) => ({ ...f, value: '' }));
    setShowFilterBuilder(false);
  };

  const removeFilter = (id: string) =>
    setActiveFilters((prev) => prev.filter((f) => f.id !== id));

  // ── Pagination helpers ────────────────────────────────────────────────────

  const pageButtons = (): (number | '…')[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | '…')[] = [1];
    if (currentPage > 3) pages.push('…');
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (currentPage < totalPages - 2) pages.push('…');
    pages.push(totalPages);
    return pages;
  };

  // ── Render guards ─────────────────────────────────────────────────────────

  if (accessState === 'loading') {
    return (
      <div className="dashboard-shell">
        <div className="dashboard-card dashboard-empty-state">
          <p className="dashboard-eyebrow">Founding Member Access</p>
          <h1>Checking your access…</h1>
          <p>Please wait while we confirm your founding-member permissions.</p>
        </div>
      </div>
    );
  }

  if (accessState === 'denied') {
    return (
      <div className="dashboard-shell">
        <div className="dashboard-card dashboard-empty-state">
          <p className="dashboard-eyebrow">Restricted Area</p>
          <h1>Access denied</h1>
          <p>{errorMessage}</p>
          <div className="dashboard-actions">
            <a className="dashboard-action-btn" href="https://www.kbcahyd.co.in/">
              Return home
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ── Full render ───────────────────────────────────────────────────────────

  return (
    <div className="dashboard-shell">

      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className="dashboard-sidebar">
        <div className="dashboard-sidebar-top">

          <a
            className="dashboard-home-link"
            href="https://kbcahyd.co.in"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Home: open kbcahyd.co.in in a new tab"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
              <path d="M10 21v-6h4v6" />
            </svg>
            Home
          </a>

          <div>
            <p className="dashboard-eyebrow">Admin Dashboard</p>
            <h1>Member Insights</h1>
            <p className="dashboard-muted">Founding member access only.</p>
          </div>

          {/* Table switcher */}
          <div>
            <p className="dashboard-sidebar-section-label">Table</p>
            <div className="dashboard-table-tabs">
              {KNOWN_TABLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`dashboard-table-tab${activeTable === t ? ' active' : ''}`}
                  onClick={() => setActiveTable(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Summary stats */}
          <div className="dashboard-sidebar-card">
            <div className="dashboard-stat-row">
              <span>Total rows</span>
              <strong>{summaryStats.totalRows}</strong>
            </div>
            <div className="dashboard-stat-row">
              <span>Visible rows</span>
              <strong>{summaryStats.visibleRows}</strong>
            </div>
            <div className="dashboard-stat-row">
              <span>Columns</span>
              <strong>{summaryStats.columns}</strong>
            </div>
            <div className="dashboard-stat-row">
              <span>Page</span>
              <strong>{currentPage} / {totalPages}</strong>
            </div>
          </div>

          {/* Auto-refresh */}
          <div className="dashboard-sidebar-card">
            <p className="dashboard-sidebar-section-label">Auto-refresh</p>
            <div className="dashboard-refresh-row">
              {REFRESH_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dashboard-refresh-chip${refreshInterval === opt.value ? ' active' : ''}`}
                  onClick={() => setRefreshInterval(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {refreshInterval > 0 && (
              <div className="dashboard-refresh-countdown">
                <div className="dashboard-refresh-progress">
                  <div
                    className="dashboard-refresh-progress-fill"
                    style={{ width: `${(refreshCountdown / refreshInterval) * 100}%` }}
                  />
                </div>
                <span>{refreshCountdown}s</span>
              </div>
            )}
          </div>
        </div>

        <a className="dashboard-link" href="/">← Back to site</a>
      </aside>

      {/* ── Main ─────────────────────────────────────────────────────────── */}
      <main className="dashboard-main">

        {/* Hero */}
        <section className="dashboard-card dashboard-hero">
          <div>
            <p className="dashboard-eyebrow">Protected data view</p>
            <h2>KBCA dashboard</h2>
            <p className="dashboard-muted">
              Live table: <strong>{dataSource}</strong>. Sensitive columns are hidden.
            </p>
          </div>
          <div className="dashboard-badge-row">
            <span className="dashboard-badge">Last refresh {lastRefreshed}</span>
            <span className="dashboard-badge">Secure read-only access</span>
            {isLoadingData && (
              <span className="dashboard-badge dashboard-badge-loading">Loading…</span>
            )}
          </div>
        </section>

        {/* KPI cards */}
        <section className="dashboard-kpi-grid">
          {kpiCards.map((card) => (
            <KpiCard
              key={card.label}
              label={card.label}
              value={card.value}
              color={card.color}
              subtitle={card.subtitle}
            />
          ))}
        </section>

        {/* Cohort chart — only renders if created_at data is present */}
        <CohortChart records={records} />

        {/* Data table section */}
        <section className="dashboard-card">

          {/* Toolbar: search + action buttons */}
          <div className="dashboard-table-toolbar">
            <input
              type="search"
              className="dashboard-search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search across all columns…"
              aria-label="Search records"
            />
            <div className="dashboard-toolbar-actions">
              {activeTable === 'Devi Interaction' && (
                <div className="dashboard-devi-toggle-group">
                  <button
                    type="button"
                    className={`dashboard-devi-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
                    onClick={() => setViewMode('table')}
                  >
                    📋 Table View
                  </button>
                  <button
                    type="button"
                    className={`dashboard-devi-toggle-btn ${viewMode === 'json' ? 'active' : ''}`}
                    onClick={() => setViewMode('json')}
                  >
                    {'{ }'} JSON Content
                  </button>
                </div>
              )}

              {/* Column visibility toggle */}
              <div className="dashboard-col-toggle-wrap" ref={colToggleRef}>
                <button
                  type="button"
                  className="dashboard-toolbar-btn"
                  onClick={() => setShowColToggle((v) => !v)}
                  aria-expanded={showColToggle}
                >
                  ⊞ Columns
                </button>
                {showColToggle && (
                  <div className="dashboard-col-toggle-popover">
                    <p className="dashboard-col-toggle-heading">Toggle columns</p>
                    {allColumns.map((col) => (
                      <label key={col} className="dashboard-col-toggle-item">
                        <input
                          type="checkbox"
                          checked={!hiddenColumns.has(col)}
                          onChange={() =>
                            setHiddenColumns((s) => {
                              const next = new Set(s);
                              if (next.has(col)) next.delete(col);
                              else next.add(col);
                              return next;
                            })
                          }
                        />
                        {col}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="dashboard-toolbar-btn"
                onClick={() => setShowFilterBuilder((v) => !v)}
              >
                ⊕ Add filter
              </button>

              <button
                type="button"
                className="dashboard-toolbar-btn"
                onClick={() => exportToCsv(filteredRecords, visibleColumns, activeTable)}
                disabled={filteredRecords.length === 0}
                title="Download current view as CSV"
              >
                ⬇ Export CSV
              </button>
            </div>
          </div>

          {/* Inline filter builder */}
          {showFilterBuilder && (
            <div className="dashboard-filter-bar">
              <select
                value={draftFilter.column}
                onChange={(e) =>
                  setDraftFilter((f) => ({ ...f, column: e.target.value }))
                }
              >
                <option value="">Select column…</option>
                {allColumns.map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
              <select
                value={draftFilter.operator}
                onChange={(e) =>
                  setDraftFilter((f) => ({
                    ...f,
                    operator: e.target.value as FilterOperator,
                  }))
                }
              >
                <option value="contains">Contains</option>
                <option value="equals">Equals</option>
                <option value="startsWith">Starts with</option>
                <option value="endsWith">Ends with</option>
                <option value="isTrue">Is true</option>
                <option value="isFalse">Is false</option>
              </select>
              {!['isTrue', 'isFalse'].includes(draftFilter.operator) && (
                <input
                  type="text"
                  value={draftFilter.value}
                  onChange={(e) =>
                    setDraftFilter((f) => ({ ...f, value: e.target.value }))
                  }
                  placeholder="Filter value"
                  onKeyDown={(e) => { if (e.key === 'Enter') addFilter(); }}
                />
              )}
              <button
                type="button"
                className="dashboard-action-btn"
                style={{ fontSize: '0.85rem', padding: '8px 16px' }}
                onClick={addFilter}
              >
                Apply
              </button>
            </div>
          )}

          {/* Active filter chips */}
          {activeFilters.length > 0 && (
            <div className="dashboard-chips-row">
              {activeFilters.map((f) => (
                <span key={f.id} className="dashboard-chip">
                  <span className="dashboard-chip-label">
                    <strong>{f.column}</strong>{' '}
                    <em>{f.operator}</em>{' '}
                    {!['isTrue', 'isFalse'].includes(f.operator) && <>"{f.value}"</>}
                  </span>
                  <button
                    type="button"
                    className="dashboard-chip-remove"
                    onClick={() => removeFilter(f.id)}
                    aria-label={`Remove filter on ${f.column}`}
                  >
                    ✕
                  </button>
                </span>
              ))}
              <button
                type="button"
                className="dashboard-chip dashboard-chip-clear"
                onClick={() => setActiveFilters([])}
              >
                Clear all
              </button>
            </div>
          )}

          {/* Table body */}
          {isLoadingData ? (
            <p className="dashboard-muted">Loading data…</p>
          ) : errorMessage ? (
            <p className="dashboard-error">{errorMessage}</p>
          ) : activeTable === 'Devi Interaction' && viewMode === 'json' ? (
            <div className="dashboard-json-container">
              <div className="dashboard-json-topbar">
                <div className="dashboard-json-meta">
                  <span className="dashboard-json-filename">chat_interactions.json</span>
                  <span className="dashboard-json-count">{records.length} interactions logged</span>
                </div>
                <div className="dashboard-json-btn-group">
                  <button
                    type="button"
                    className="dashboard-toolbar-btn"
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(records, null, 2));
                      setCopiedJson(true);
                      setTimeout(() => setCopiedJson(false), 2000);
                    }}
                  >
                    {copiedJson ? '✓ Copied!' : '📋 Copy JSON'}
                  </button>
                  <button
                    type="button"
                    className="dashboard-toolbar-btn"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `devi_interactions_${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    ⬇ Download JSON
                  </button>
                </div>
              </div>
              <pre className="dashboard-json-pre">
                <code>{JSON.stringify(records, null, 2)}</code>
              </pre>
            </div>
          ) : filteredRecords.length === 0 ? (
            <p className="dashboard-muted">No rows match the current filters.</p>
          ) : (
            <>
              <div className="dashboard-table-wrap">
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      {visibleColumns.map((col) => (
                        <th
                          key={col}
                          draggable
                          className={`dashboard-column-header${draggedColumn === col ? ' dragging' : ''}`}
                          onDragStart={() => setDraggedColumn(col)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleColumnDrop(col)}
                          onDragEnd={() => setDraggedColumn(null)}
                        >
                          <button
                            type="button"
                            className="dashboard-sort-button"
                            onClick={() => handleSort(col)}
                          >
                            <span>{col}</span>
                            <span className="dashboard-sort-indicator">
                              {sortColumn === col
                                ? sortDirection === 'asc' ? '↑' : '↓'
                                : '↕'}
                            </span>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRecords.map((record, index) => (
                      <tr
                        key={`${index}-${record.id ?? 'row'}`}
                        className={`dashboard-data-row ${getRowHighlightClass(record)}`}
                        onClick={() => setExpandedRecord(record)}
                        title="Click to view full detail"
                      >
                        {visibleColumns.map((col) => (
                          <td key={`${col}-${index}`}>
                            {(col === 'cashfree_transaction_id' || col === 'cashfree_order_id') && record[col] ? (
                              <CashfreeCell orderId={String(record[col])} />
                            ) : col.toLowerCase() === 'attendance' ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '12px',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  backgroundColor: record[col] ? 'rgba(52, 168, 83, 0.15)' : 'rgba(234, 67, 53, 0.08)',
                                  color: record[col] ? '#137333' : '#c5221f',
                                  border: `1px solid ${record[col] ? 'rgba(52, 168, 83, 0.3)' : 'rgba(234, 67, 53, 0.2)'}`,
                                }}
                              >
                                {record[col] ? '✓ Present' : '✕ Absent'}
                              </span>
                            ) : (
                              formatCellValue(record[col])
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="dashboard-pagination">
                  <button
                    type="button"
                    className="dashboard-page-btn"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                  >
                    ← Prev
                  </button>
                  {pageButtons().map((p, i) =>
                    p === '…' ? (
                      <span key={`ellipsis-${i}`} className="dashboard-page-ellipsis">…</span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        className={`dashboard-page-btn${currentPage === p ? ' active' : ''}`}
                        onClick={() => setCurrentPage(p as number)}
                      >
                        {p}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    className="dashboard-page-btn"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                  >
                    Next →
                  </button>
                  <span className="dashboard-pagination-info">
                    {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(
                      currentPage * PAGE_SIZE,
                      filteredRecords.length,
                    )}{' '}
                    of {filteredRecords.length}
                  </span>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* ── Row detail slide-in panel ────────────────────────────────────── */}
      {expandedRecord !== null && (
        <DetailPanel
          record={expandedRecord}
          onClose={() => setExpandedRecord(null)}
        />
      )}
    </div>
  );
}
