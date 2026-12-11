import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import styles from './Settings.module.css';
import DigitalKeyboard from '../../widgets/DigitalKeyboard/DigitalKeyboard';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  send?: (cmd: string) => void;
  lastMessage?: string | null;
  isConnected?: boolean;
}

type TabId = 'polynom' | 'tab2' | 'tab3' | 'tab4' | 'tab5' | 'tab6';

interface TabDef {
  id: TabId;
  label: string;
}

const TABS: TabDef[] = [
  { id: 'polynom', label: 'Полином' },
  { id: 'tab2', label: 'Вкладка 2' },
  { id: 'tab3', label: 'Вкладка 3' },
  { id: 'tab4', label: 'Вкладка 4' },
  { id: 'tab5', label: 'Вкладка 5' },
  { id: 'tab6', label: 'Вкладка 6' },
];

type CoefKey = 'A0' | 'A1' | 'A2' | 'A3';
type Direction = 'cel_to_del' | 'del_to_cel';

interface Coefs {
  A0: string;
  A1: string;
  A2: string;
  A3: string;
}

interface PolynomData {
  cel_to_del: Coefs;
  del_to_cel: Coefs;
}

const EMPTY_COEFS: Coefs = { A0: '-', A1: '-', A2: '-', A3: '-' };

const EMPTY_POLYNOM: PolynomData = {
  cel_to_del: { ...EMPTY_COEFS },
  del_to_cel: { ...EMPTY_COEFS },
};

const COEF_KEYS: CoefKey[] = ['A0', 'A1', 'A2', 'A3'];

/**
 * Парсит ответ вида:
 * [ROUGHLY]
 *   cel_to_del:
 *     A3 = 1.459672451, A2 = -26.493265152
 *     A1 = 254.3051605225, A0 = 0
 *   del_to_cel:
 *     A3 = 0, A2 = 0.0000038576
 *     A1 = 0.0032490401, A0 = 0
 *   polynomium <precisely/roughly> <cel_to_del/del_to_cel> [A3] [A2] [A1] [A0]
 *
 * Замечание Заказчика: секция cel_to_del должна обрезаться строго
 * до начала del_to_cel, а не до первого вхождения подстроки
 * (иначе "cel_to_del" внутри "del_to_cel" ломает разбор).
 *
 * Дополнительно: нормализуем \r\n → \n, чтобы регулярки работали
 * независимо от платформы сервера.
 */
function parseRoughlyResponse(raw: string): PolynomData | null {
  if (!raw) return null;

  // Нормализация переводов строк
  const text = raw.replace(/\r\n?/g, '\n');

  if (!text.includes('[ROUGHLY]')) return null;

  const result: PolynomData = {
    cel_to_del: { ...EMPTY_COEFS },
    del_to_cel: { ...EMPTY_COEFS },
  };

  // Ищем позиции секций. Важно: "del_to_cel:" содержит подстроку "cel_to_del:",
  // поэтому сначала находим del_to_cel, а cel_to_del ищем ДО него.
  const delIdx = text.indexOf('del_to_cel:');
  if (delIdx === -1) return null;

  const celIdx = text.indexOf('cel_to_del:');
  if (celIdx === -1 || celIdx >= delIdx) return null;

  const celSection = text.slice(celIdx, delIdx);
  const delSection = text.slice(delIdx);

  const parseSection = (section: string): Coefs => {
    const coefs: Coefs = { ...EMPTY_COEFS };
    // Ищем пары "A0 = value", "A1 = value" и т.д.
    // Поддерживаем: целые, дробные, отрицательные, экспоненциальные.
    const regex = /A([0-3])\s*=\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(section)) !== null) {
      const key = `A${m[1]}` as CoefKey;
      coefs[key] = m[2];
    }
    return coefs;
  };

  result.cel_to_del = parseSection(celSection);
  result.del_to_cel = parseSection(delSection);

  return result;
}

function coefsEqual(a: Coefs, b: Coefs): boolean {
  return COEF_KEYS.every((k) => a[k] === b[k]);
}

function polynomEqual(a: PolynomData, b: PolynomData): boolean {
  return coefsEqual(a.cel_to_del, b.cel_to_del) && coefsEqual(a.del_to_cel, b.del_to_cel);
}

export default function Settings({ isOpen, onClose, send, lastMessage, isConnected = false }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('polynom');
  const [polynom, setPolynom] = useState<PolynomData>(EMPTY_POLYNOM);
  const [defaults, setDefaults] = useState<PolynomData>(EMPTY_POLYNOM);
  const [isLoading, setIsLoading] = useState(false);

  // Активное поле для DigitalKeyboard
  const [activeField, setActiveField] = useState<{ dir: Direction; key: CoefKey } | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  // ↓ Защита от дублирования команды options polynomium roughly
  //   (StrictMode двойной вызов useEffect + переподключение isConnected).
  const requestedRef = useRef(false);

  // ↓ Последнее полученное сообщение — чтобы распарсить его при открытии,
  //   если ответ пришёл ДО того, как isOpen стал true.
  const lastMessageRef = useRef<string | null>(lastMessage ?? null);
  useEffect(() => {
    lastMessageRef.current = lastMessage ?? null;
  }, [lastMessage]);

  // ↓ Буфер накопления ответа от контроллера
  const bufferRef = useRef<string>('');

  /**
   * ТЗ #10.54.11.12.2026:
   * Запрос актуальных данных полинома из контроллера.
   * Используется при открытии фрейма и при каждом возврате на вкладку «Полином».
   */
  const requestPolynom = useCallback(() => {
    // Сбрасываем буфер и флаг, чтобы гарантированно отправить новый запрос
    bufferRef.current = '';
    requestedRef.current = false;

    // Если в кэше уже есть готовый ответ — сразу парсим его
    const cached = lastMessageRef.current;
    if (cached && cached.includes('[ROUGHLY]')) {
      const parsed = parseRoughlyResponse(cached);
      if (parsed) {
        const isComplete = COEF_KEYS.every(
          (k) => parsed.cel_to_del[k] !== '-' && parsed.del_to_cel[k] !== '-',
        );
        if (isComplete) {
          console.log('[Settings] cached [ROUGHLY] parsed:', parsed);
          setPolynom(parsed);
          setDefaults(parsed);
          setIsLoading(false);
          requestedRef.current = true;
          return;
        }
      }
    }

    setIsLoading(true);

    if (isConnected && !requestedRef.current) {
      requestedRef.current = true;
      console.log('[Settings] Sending: options polynomium roughly');
      sendRef.current?.('options polynomium roughly');
    }
  }, [isConnected]);

  // При открытии фрейма — сброс на вкладку «Полином» и запрос данных
  useEffect(() => {
    if (!isOpen) {
      // При закрытии — сбрасываем флаг, чтобы при следующем открытии
      // команда снова была отправлена.
      requestedRef.current = false;
      bufferRef.current = '';
      return;
    }

    setActiveTab('polynom');
    setPolynom(EMPTY_POLYNOM);
    setDefaults(EMPTY_POLYNOM);
    setActiveField(null);
    setKeyboardOpen(false);

    requestPolynom();
  }, [isOpen, isConnected, requestPolynom]);

  // Парсинг ответа от контроллера
  useEffect(() => {
    if (!isOpen || !lastMessage) return;

    // 1. Если это начало нового блока, сбрасываем буфер
    if (lastMessage.includes('[ROUGHLY]')) {
      bufferRef.current = lastMessage + '\n';
    }
    // 2. Если буфер уже есть, добавляем новую строку
    else if (bufferRef.current.length > 0) {
      bufferRef.current += lastMessage + '\n';
    }
    // 3. Если буфер пуст и это не начало, игнорируем
    else {
      return;
    }

    // 4. Пытаемся распарсить накопленный текст
    const parsed = parseRoughlyResponse(bufferRef.current);

    if (parsed) {
      // 5. Проверяем, что все коэффициенты считаны (нет прочерков '-')
      const isComplete = COEF_KEYS.every(
        (k) => parsed.cel_to_del[k] !== '-' && parsed.del_to_cel[k] !== '-',
      );

      if (isComplete) {
        console.log('[Settings] Parsed polynom:', parsed);
        setPolynom(parsed);
        setDefaults(parsed);
        setIsLoading(false);
        bufferRef.current = ''; // Очищаем буфер после успешного парсинга
      } else {
        console.log('[Settings] Partial parse, waiting for more data...');
      }
    }
  }, [lastMessage, isOpen]);

  // Таймаут на случай отсутствия ответа — заполняем "-"
  useEffect(() => {
    if (!isOpen || !isLoading) return;
    const t = window.setTimeout(() => {
      setIsLoading(false);
    }, 3000);
    return () => window.clearTimeout(t);
  }, [isOpen, isLoading]);

  /**
   * ТЗ #10.54.11.12.2026:
   * При каждом переключении на вкладку «Полином» — повторный запрос данных
   * из контроллера. При уходе с вкладки — очищаем таблицу.
   */
  const handleTabClick = (id: TabId) => {
    setActiveTab(id);

    if (id === 'polynom') {
      // Возврат на «Полином» — сбрасываем таблицу и запрашиваем свежие данные
      setPolynom(EMPTY_POLYNOM);
      setDefaults(EMPTY_POLYNOM);
      requestPolynom();
    } else {
      // Переключение на пустые вкладки очищает основное поле
      setPolynom(EMPTY_POLYNOM);
    }
  };

  const handleFieldClick = (dir: Direction, key: CoefKey) => {
    setActiveField({ dir, key });
    setKeyboardOpen(true);
  };

  const handleKeyboardChange = (value: string) => {
    if (!activeField) return;
    const { dir, key } = activeField;
    setPolynom((prev) => ({
      ...prev,
      [dir]: {
        ...prev[dir],
        [key]: value === '' ? '-' : value,
      },
    }));
  };

  const handleKeyboardClose = () => {
    setKeyboardOpen(false);
    setActiveField(null);
  };

  // Валидатор для DigitalKeyboard: знаковые числа
  const validateNumber = (candidate: string): boolean => {
    if (candidate === '') return true;
    let body = candidate;
    if (body.startsWith('-')) {
      body = body.slice(1);
      if (body === '') return true;
    }
    return /^[0-9]*\.?[0-9]*$/.test(body);
  };

  // Изменено ли хоть одно значение относительно defaults
  const hasChanges = !polynomEqual(polynom, defaults);

  const handleResetToDefaults = () => {
    setPolynom(defaults);
  };

  const handleOverwrite = () => {
    if (!sendRef.current) return;
    const cel = polynom.cel_to_del;
    const del = polynom.del_to_cel;
    const celCmd = `options polynomium roughly cel_to_del ${cel.A3} ${cel.A2} ${cel.A1} ${cel.A0}`;
    const delCmd = `options polynomium roughly del_to_cel ${del.A3} ${del.A2} ${del.A1} ${del.A0}`;
    console.log('[Settings] Overwrite cel_to_del:', celCmd);
    console.log('[Settings] Overwrite del_to_cel:', delCmd);
    sendRef.current(celCmd);
    sendRef.current(delCmd);
  };

  const isModified = useCallback(
    (dir: Direction, key: CoefKey): boolean => {
      return polynom[dir][key] !== defaults[dir][key];
    },
    [polynom, defaults],
  );

  if (!isOpen) return null;

  const renderPolynomTable = (dir: Direction, title: string) => {
    const coefs = polynom[dir];
    return (
      <div className={styles.polynomSection}>
        <div className={styles.sectionTitle}>{title}</div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Коэф.</th>
              <th>Значение</th>
              <th>М</th>
            </tr>
          </thead>
          <tbody>
            {COEF_KEYS.map((key) => (
              <tr key={key}>
                <td className={styles.coefName}>{key}</td>
                <td
                  className={styles.coefValue}
                  onClick={() => handleFieldClick(dir, key)}
                >
                  {coefs[key]}
                </td>
                <td className={styles.markCell}>
                  {isModified(dir, key) ? <span className={styles.mark}>М</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return createPortal(
    <>
      <div className={styles.overlay}>
        <div className={styles.titleBar}>
          <span className={styles.title}>Настройки</span>
          <button className={styles.closeBtn} onClick={onClose} title="Закрыть">
            ✕
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.tabs}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
                onClick={() => handleTabClick(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className={styles.content}>
            {activeTab === 'polynom' ? (
              <>
                {renderPolynomTable('cel_to_del', 'Преобразование °C → АЦП')}
                {renderPolynomTable('del_to_cel', 'Преобразование АЦП → °C')}

                <div className={styles.footer}>
                  <button
                    className={styles.actionBtn}
                    onClick={handleResetToDefaults}
                    disabled={!hasChanges}
                  >
                    По умолчанию
                  </button>
                  <button
                    className={styles.actionBtn}
                    onClick={handleOverwrite}
                  >
                    Перезаписать
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.emptyContent}>—</div>
            )}
          </div>
        </div>
      </div>

      <DigitalKeyboard
        open={keyboardOpen}
        onClose={handleKeyboardClose}
        onChange={handleKeyboardChange}
        initialValue={
          activeField ? polynom[activeField.dir][activeField.key] : ''
        }
        validate={validateNumber}
        allowNegative={true}
      />
    </>,
    document.body,
  );
}