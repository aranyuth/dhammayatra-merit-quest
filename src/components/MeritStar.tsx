/* Hallmark · pre-emit critique: P4 H4 E4 S4 R4 V4 */
/**
 * ดวงบุญ (ภาพบรีฟข้อ 6.2) ใช้แทน emoji ⭐ ให้ทุกยี่ห้อมือถือเห็นเหมือนกัน
 * ขนาดตามตัวอักษรรอบข้าง (1em) จึงวางกลางประโยคได้เลย
 */
export function MeritStar({ className = '', label = 'ดวงบุญ' }: { className?: string; label?: string }) {
  return (
    <img
      src="/assets/game/merit-star.webp"
      alt={label}
      aria-hidden={label ? undefined : true}
      width={128}
      height={128}
      draggable={false}
      className={`inline-block w-[1.15em] h-[1.15em] align-[-0.22em] select-none ${className}`}
    />
  );
}
