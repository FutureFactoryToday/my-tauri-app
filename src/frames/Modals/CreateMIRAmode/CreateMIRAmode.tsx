import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './CreateMIRAmode.module.css';
import DigitalKeyboard from '../../../widgets/DigitalKeyboard/DigitalKeyboard';
import Iswitch from '../../../components/Iswitch/Iswitch';
import { isNameTakenAsync, loadSettings, MiraPosition } from '../../../utils/settings';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string, position: number) => void;
}

const NAME_TAKEN_MESSAGE = 'ВВЕДЁННОЕ ИМЯ НЕДОСТУПНО';
const POSITIVE_REQUIRED_MESSAGE = 'Введите положительное значение';
const INFINITY_NAME = 'Бесконечность';

export default function CreateMIRAmode({ isOpen, onClose, onSubmit }: Props) {
    const [name, setName] = useState('');
    const [position, setPosition] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [nameError, setNameError] = useState<string | null>(null);
    const [positionError, setPositionError] = useState<string | null>(null);
    const [activeField, setActiveField] = useState<'name' | 'position' | null>(null);
    const [relativeToInfinity, setRelativeToInfinity] = useState(false);
    const [infinityPosition, setInfinityPosition] = useState<MiraPosition | null>(null);
    const nameRef = useRef<HTMLInputElement>(null);
    const positionRef = useRef<HTMLInputElement>(null);
    const modalRef = useRef<HTMLDivElement>(null);

useEffect(() => {
  if (isOpen && modalRef.current) {
    modalRef.current.focus();
  }
}, [isOpen]);

// Сброс при открытии + загрузка «Бесконечности» из settings.json
useEffect(() => {
if (isOpen) {
    setName('');
    setPosition('');
    setError(null);
    setNameError(null);
    setPositionError(null);
    setRelativeToInfinity(false);

    // ТЗ #11.53.09.12.2026, п.5: наличие «Бесконечности» в settings.json
    (async () => {
      const s = await loadSettings();
      const inf = s.positions.find(
        (p) => p.name.trim().toLowerCase() === INFINITY_NAME.toLowerCase(),
      );
      setInfinityPosition(inf ?? null);
    })();
}
}, [isOpen]);

if (!isOpen) return null;

  // «Наименование»: только цифры и точки, до 15 символов
const validateName = (candidate: string): boolean => {
    return /^[A-Za-zА-Яа-я0-9.\s]*$/.test(candidate);
};

    // «Положение»: 0..90, один знак после запятой.
    // ТЗ #11.53.09.12.2026, п.3: при включённом переключателе допускаем
    // отрицательные значения (ввод относительно «Бесконечности»).
const validatePosition = (candidate: string): boolean => {
    if (candidate === '') return true;

    let body = candidate;
    if (relativeToInfinity && body.startsWith('-')) {
        body = body.slice(1);
        if (body === '') return true;
    } else if (body.startsWith('-')) {
        return false;
    }

    if (!/^[0-9]*\.?[0-9]?$/.test(body)) return false;

    const num = parseFloat(body);
    if (isNaN(num)) return false;
    if (num < 0 || num > 90) return false;

    // запрет лишних ведущих нулей: "00", "05" — но "0", "0.", "0.5" разрешены
    if (body.length > 1 && body[0] === '0' && body[1] !== '.') {
        return false;
    }
    return true;
};

const handleSubmit = async () => {
    setError(null);
    setNameError(null);
    setPositionError(null);

    const trimmed = name.trim();

    if (!trimmed) {
        setError('Введите наименование');
        return;
    }

    const posNum = parseFloat(position);
    if (isNaN(posNum)) {
        setError('Введите корректное положение');
        return;
    }

    // ТЗ #11.53.09.12.2026, п.3:
    //  - переключатель ВКЛ → значение относительно «Бесконечности»,
    //    знак учитывается (может быть отрицательным);
    //  - переключатель ВЫКЛ → отрицательные значения запрещены.
    let finalPosition: number;

    if (relativeToInfinity) {
        if (!infinityPosition) {
            setError('Положение «Бесконечность» не найдено в settings.json');
            return;
        }
        finalPosition = infinityPosition.position + posNum;
    } else {
        if (posNum < 0) {
            setPositionError(POSITIVE_REQUIRED_MESSAGE);
            return;
        }
        finalPosition = posNum;
    }

    if (finalPosition < 0 || finalPosition > 90) {
        setError('Положение должно быть от 0 до 90 мм');
        return;
    }

    // Проверка дубля имени по submit (ТЗ #16.07.07.12.2026, п.2, п.3)
    const taken = await isNameTakenAsync(trimmed);
    if (taken) {
        setNameError(NAME_TAKEN_MESSAGE);
        return;
    }

    const rounded = Math.round(finalPosition * 10) / 10;
    setNameError(null);
    onSubmit(trimmed, rounded);
};

// ТЗ #11.53.09.12.2026, п.5: переключатель неактивен, если «Бесконечности» нет
const infinityAvailable = infinityPosition !== null;

return createPortal(
  <>                                                              {/* ← Fragment */}
    <div className={styles.overlay}>
      <div className={styles.modal} ref={modalRef} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className={styles.titleBar}>
          <span className={styles.title}>Создание рабочего положения МИРЫ</span>
          <button className={styles.closeBtn} onClick={onClose} title="Закрыть">
            ✕
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.row}>
            <label className={styles.label}>Наименование</label>
            <input
              ref={nameRef}
              className={`${styles.input} ${nameError ? styles.inputError : ''}`}
              type="text"
              value={nameError ?? name}
              readOnly
              onFocus={() => setActiveField('name')}
              maxLength={15}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'mira-name-error' : undefined}
            />
          </div>

          {/* ТЗ #11.53.09.12.2026, п.1, п.2: переключатель между
              «Наименование» и «Положение» */}
          <div className={styles.row}>
            <label className={styles.label}>ввод относительно бесконечности</label>
            <Iswitch
              checked={relativeToInfinity}
              onChange={(v) => {
                setRelativeToInfinity(v);
                setPositionError(null);
                setError(null);
                // При выключении — сбрасываем знак «−», если он был
                if (!v && position.startsWith('-')) {
                  setPosition(position.slice(1));
                }
              }}
              disabled={!infinityAvailable}
            />
          </div>

          <div className={styles.row}>
            <label className={styles.label}>Положение</label>
            <input
              ref={positionRef}
              className={`${styles.input} ${styles.inputPosition} ${positionError ? styles.inputError : ''}`}
              type="text"
              value={positionError ?? position}
              readOnly
              onFocus={() => setActiveField('position')}
              aria-invalid={!!positionError}
            />
            <span className={styles.unit}>мм</span>
          </div>

          {error && <div className={styles.error}>{error}</div>}

          <div className={styles.footer}>
            <button className={styles.submitBtn} onClick={handleSubmit}>
              Подтвердить
            </button>
          </div>
        </div>
      </div>
    </div>

    <DigitalKeyboard
      open={activeField !== null}
      targetRef={
        activeField === 'name' ? nameRef :
        activeField === 'position' ? positionRef :
        undefined
      }
      initialValue={
        activeField === 'name' ? name :
        activeField === 'position' ? position :
        ''
      }
      maxLength={activeField === 'name' ? 15 : undefined}
      validate={
        activeField === 'name' ? validateName :
        activeField === 'position' ? validatePosition :
        undefined
      }
      // ТЗ #11.53.09.12.2026, п.4: allowNegative активен только для поля
      // «Положение» при включённом переключателе «ввод относительно бесконечности».
      allowNegative={activeField === 'position' && relativeToInfinity}
      onChange={(value) => {
        if (activeField === 'name') {
          setName(value);
          if (nameError) setNameError(null);
        }
        if (activeField === 'position') {
          setPosition(value);
          if (positionError) setPositionError(null);
        }
      }}
      onClose={() => setActiveField(null)}
    />
  </>,
  document.body
);
}