/* Hallmark · pre-emit critique: P4 H5 E4 S4 R5 V3 */
import { Component, type ReactNode } from 'react';
import { askFeedback } from '../lib/feedback';
import './court.css';

interface Props {
  children: ReactNode;
  /** ข้อความบนปุ่มพากลับ */
  label: string;
  onReset: () => void;
  /** เต็มจอ (ลาน ฉากจบ) หรืออยู่ในหน้า (แท็บลานแสง) */
  full?: boolean;
}

/** ลานสะดุด: ไม่ให้ทั้งแอปหาย แสงที่ถึงซุ้มแล้วถูกบันทึกแยกไปก่อนหน้านี้ จึงพากลับได้โดยไม่เสียอะไร */
export class CourtBoundary extends Component<Props, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div role="alert" className={`court court-pause${this.props.full ? ' court-pause-full' : ''}`}>
        <img src="/assets/game/lamp-stand-lit.webp" alt="" width={82} height={167} />
        <h2>ลานนี้ขอพักสักครู่</h2>
        <p>แสงที่คุณจุดไว้แล้วยังอยู่ครบ</p>
        <button
          type="button"
          className="rbk-btn rbk-btn-gold"
          onClick={() => {
            this.props.onReset();
            this.setState({ broken: false });
          }}
        >
          {this.props.label}
        </button>
        <button type="button" className="court-pause-tell" onClick={() => askFeedback('crash')}>
          บอกทีมงานว่าหน้านี้มีปัญหา
        </button>
      </div>
    );
  }
}
