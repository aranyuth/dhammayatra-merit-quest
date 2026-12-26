/* Hallmark · pre-emit critique: P5 H4 E5 S4 R5 V4 */
import { useRef, type ComponentPropsWithoutRef, type PointerEvent } from 'react';

/** click ที่เบราว์เซอร์ส่งตามหลังนิ้วยกมาไม่ช้ากว่านี้ */
const GHOST_CLICK_MS = 700;

/**
 * ปุ่มช่วยเล่นที่ทำงานตอนยกนิ้ว ไม่รอ click
 * แตะทั้งที่นิ้วยังไหล (เพิ่งลากทางมา หรือมือสั่น) เบราว์เซอร์อาจไม่ส่ง click เลย ปุ่มจึงดูเหมือนกดไม่ติด
 * เมาส์ คีย์บอร์ด และโปรแกรมอ่านหน้าจอยังใช้ click ตามปกติ
 */
export function ToolButton({ onPress, ...rest }: Omit<ComponentPropsWithoutRef<'button'>, 'onClick' | 'type'> & { onPress: () => void }) {
  const finger = useRef(-1);
  const pressedAt = useRef(-Infinity);

  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const mine = finger.current === e.pointerId;
    finger.current = -1;
    if (!mine || e.currentTarget.disabled) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return;
    pressedAt.current = e.timeStamp;
    onPress();
  };

  return (
    <button
      {...rest}
      type="button"
      onPointerDown={(e) => {
        pressedAt.current = -Infinity;
        if (e.pointerType !== 'mouse' && e.isPrimary) finger.current = e.pointerId;
      }}
      onPointerUp={up}
      onPointerCancel={() => {
        finger.current = -1;
      }}
      onClick={(e) => {
        // detail 0 = คีย์บอร์ดหรือโปรแกรมอ่านหน้าจอ
        if (e.detail > 0 && e.timeStamp - pressedAt.current < GHOST_CLICK_MS) return;
        onPress();
      }}
    />
  );
}
