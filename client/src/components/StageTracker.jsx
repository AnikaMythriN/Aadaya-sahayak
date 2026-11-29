import { Check, FileSearch, MapPinned, ClipboardCheck, Gavel, Undo2, X, Flag } from 'lucide-react';
import { useI18n } from '../i18n.jsx';

const STEPS = [
  { key: 'scrutiny', icon: FileSearch },
  { key: 'field_verification', icon: MapPinned },
  { key: 'ri_review', icon: ClipboardCheck },
  { key: 'tahsildar_decision', icon: Gavel },
];

export default function StageTracker({ stage }) {
  const { t } = useI18n();
  const idx = stage === 'approved' || stage === 'rejected' ? 4 : stage === 'returned_to_applicant' ? 0 : STEPS.findIndex((s) => s.key === stage);
  return (
    <ol className="tracker">
      {STEPS.map((s, i) => {
        const state = i < idx ? 'done' : i === idx ? (stage === 'returned_to_applicant' ? 'paused' : 'current') : 'todo';
        const Icon = state === 'done' ? Check : state === 'paused' ? Undo2 : s.icon;
        return (
          <li key={s.key} className={`step ${state}`}>
            <span className="step-dot"><Icon size={16} /></span>
            <span className="step-label">{t(`stages.${s.key}`)}</span>
          </li>
        );
      })}
      {/* Final outcome: neutral until the Tahsildar decides, so nothing looks approved in advance. */}
      <li className={`step ${stage === 'approved' ? 'done ok' : stage === 'rejected' ? 'done bad' : 'todo'}`}>
        <span className="step-dot">{stage === 'rejected' ? <X size={16} /> : stage === 'approved' ? <Check size={16} /> : <Flag size={16} />}</span>
        <span className="step-label">{stage === 'approved' || stage === 'rejected' ? t(`stages.${stage}`) : t('th.decision')}</span>
      </li>
    </ol>
  );
}
