/* Hallmark · pre-emit critique: P4 H4 E4 S4 R5 V4 */
/** รูปเล็กของสิ่งในลาน ใช้คู่กับข้อความเสมอ จึงซ่อนจากโปรแกรมอ่านจอ */
const ART = '/assets/game';

export function LampIcon({ lit, className = '' }: { lit: boolean; className?: string }) {
  return (
    <img
      src={`${ART}/lamp-stand-${lit ? 'lit' : 'unlit'}.webp`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`cs-lamp ${className}`}
    />
  );
}

export function PetalIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 24" aria-hidden="true" className={`cs-petal ${className}`}>
      <path d="M10 23C4.500 18 1.500 12.500 2 7c.300-2.500 2-4 4-3.500C7 1.800 8.500 1 10 1s3 .800 4 2.500c2-.500 3.700 1 4 3.500.500 5.500-2.500 11-8 16Z" fill="var(--court-petal)" />
      <path d="M10 21V8M10 17 6.500 9M10 17l3.500-8" fill="none" stroke="var(--court-flame-soft)" strokeWidth="1.400" strokeLinecap="round" />
    </svg>
  );
}

export function LotusIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M16 2c4 4 5.5 8 5.5 11.500S19 20 16 21.500c-3-1.500-5.500-4.500-5.500-8S12 6 16 2Z" />
      <path d="M8.500 6.500c-.8 5 .6 11.500 5.600 15C7.500 21.500 3.500 17 3 11c2-.300 4 .300 5.200 1.300-.300-2-.100-4 .300-5.800Z" opacity=".78" />
      <path d="M23.500 6.500c.8 5-.6 11.500-5.600 15 6.600 0 10.600-4.500 11.100-10.500-2-.300-4 .300-5.200 1.300.300-2 .100-4-.300-5.800Z" opacity=".78" />
    </svg>
  );
}

export function TableIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9h18M5 9v10M19 9v10" />
      <path d="M8 9c0-2.500 1.800-4 4-4s4 1.500 4 4" fill="currentColor" />
    </svg>
  );
}

export function FriendIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <circle cx="6.500" cy="6.500" r="3" />
      <circle cx="17.500" cy="6.500" r="3" />
      <circle cx="12" cy="11" r="7" />
      <circle cx="9.500" cy="10" r="1.100" className="cs-icon-hole" />
      <circle cx="14.500" cy="10" r="1.100" className="cs-icon-hole" />
      <path d="M10 13.500c1.200 1.300 2.800 1.300 4 0" fill="none" stroke="var(--court-ground)" strokeWidth="1.500" strokeLinecap="round" />
    </svg>
  );
}

export function TileIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      <rect x="13" y="13" width="8" height="8" rx="2" opacity=".45" />
    </svg>
  );
}

/** ผีเสื้อ: เครื่องหมายของโจทย์แถม */
export function ButterflyIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M11 11C9.500 6 5.500 3.500 2 4.500c-.5 4 1.500 8 6 8.800-3 .700-4.300 3.200-3 6 3.200.700 5.500-1.800 6-5.300Z" />
      <path d="M13 11c1.500-5 5.500-7.500 9-6.500.5 4-1.500 8-6 8.800 3 .700 4.300 3.200 3 6-3.200.700-5.500-1.800-6-5.300Z" />
      <path d="M12 8.500v10M12 8.500 10.200 5M12 8.500 13.800 5" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" />
    </svg>
  );
}

/** แสงจิ๋ว: ดาวสี่แฉกสีมิ้นต์ */
export function SparkIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 1.500c1 6.500 4 9.500 10.500 10.500C16 13 13 16 12 22.500 11 16 8 13 1.500 12 8 11 11 8 12 1.500Z" />
    </svg>
  );
}
