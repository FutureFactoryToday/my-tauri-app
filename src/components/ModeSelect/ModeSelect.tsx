import { useState, useRef, useEffect } from 'react';
import styles from './ModeSelect.module.css';
import { MiraPosition } from '../../utils/settings';

interface Props {
  positions: MiraPosition[];
  value: string;                        // id выбранной позиции
  onChange: (id: string) => void;
  onDelete: (id: string) => void;
  disabled?: boolean;
  isEngineerMode?: boolean;             // ТЗ #12.42.11.12.2026
}

const INFINITY_NAME = 'Бесконечность';

export default function ModeSelect({ positions, value, onChange, onDelete, disabled, isEngineerMode = false }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = positions.find((p) => p.id === value);

  // ТЗ #15.26.08.12.2026, п.1.1: наличие положения «Бесконечность» в settings.json
  const infinityPosition = positions.find((p) => p.name === INFINITY_NAME);
  const hasInfinity = infinityPosition !== undefined;

  // Закрытие при клике вне
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  /**
   * ТЗ #15.26.08.12.2026, п.1:
   *  - Ветка 1 (есть «Бесконечность»): для всех положений, кроме самой
   *    «Бесконечности», выводим (X.X мм к бесконечности), где
   *    X.X = position − infinityValue (знак может быть ±).
   *    Для «Бесконечности» — её собственное значение (X.X мм).
   *  - Ветка 2 (нет «Бесконечности»): текущее поведение — (X.X мм)
   *    в машинной системе координат.
   */
  const renderPositionLabel = (p: MiraPosition): string => {
    if (!hasInfinity) {
      // Ветка 2: машинная система координат
      return `(${p.position.toFixed(1)} мм)`;
    }

    if (p.name === INFINITY_NAME) {
      // Сама «Бесконечность» — её собственное значение
      return `(${p.position.toFixed(1)} мм)`;
    }

    // Ветка 1: пересчёт в систему координат МИРЫ
    const miraValue = p.position - (infinityPosition as MiraPosition).position;
    return `(${miraValue.toFixed(1)} мм к бесконечности)`;
  };

  return (
    <div className={styles.wrapper} ref={ref}>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
      >
        <span className={styles.triggerText}>
          {selected ? selected.name : '— выберите —'}
        </span>
        <span className={styles.arrow}>{isOpen ? '▲' : '▼'}</span>
      </button>

      {isOpen && (
        <div className={styles.dropdown}>
          {positions.length === 0 && (
            <div className={styles.empty}>Нет сохранённых положений</div>
          )}
          {positions.map((p) => (
            <div
              key={p.id}
              className={`${styles.option} ${p.id === value ? styles.optionActive : ''}`}
            >
              <span
                className={styles.optionText}
                onClick={() => {
                  onChange(p.id);
                  setIsOpen(false);
                }}
              >
                {p.name}
                <span className={styles.optionPos}> {renderPositionLabel(p)}</span>
              </span>
              <button
                type="button"
                className={`${styles.deleteBtn} ${!isEngineerMode ? styles.disabled : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isEngineerMode) return;
                  onDelete(p.id);
                }}
                disabled={!isEngineerMode}
                title="Удалить"
              >
                −
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}