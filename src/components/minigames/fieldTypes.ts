export interface MinigameHit {
  /** ตำแหน่งในสนาม (%) สำหรับประกายและตัวเลข +แต้ม */
  x: number;
  y: number;
  el: HTMLElement;
  points: number;
  /** ของพิเศษ: ประกายใหญ่และเสียงสูงขึ้น */
  special: boolean;
  /** ภาพชิ้นเล็กที่บินเข้ากล่องคะแนน */
  flySrc: string;
}

export interface MinigameFieldProps {
  onHit: (hit: MinigameHit) => void;
  /** ปล่อยผ่านไป: คอมโบเริ่มใหม่ ไม่เสียแต้ม */
  onMiss: () => void;
  /** โบนัสที่ไม่นับเป็นการแตะ (ไม่เพิ่มคอมโบ) */
  onBonus: (bonus: { x: number; y: number; points: number }) => void;
}
