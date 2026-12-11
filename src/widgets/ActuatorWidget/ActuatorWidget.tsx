import { useState, useRef, useEffect } from 'react';
import styles from './ActuatorWidget.module.css';
import Iswitch from '../../components/Iswitch/Iswitch';
import ModeSelect from '../../components/ModeSelect/ModeSelect';
import CreateMIRAmode from '../../frames/Modals/CreateMIRAmode/CreateMIRAmode';
import {
  loadSettings,
  saveSettings,
  savePosition,
  generateId,
  MiraPosition,
} from '../../utils/settings';

interface Props {
  label: string;
  onHomeClick?: () => void;
  onModeChange?: (modeId: string) => void;      // выбор в списке (без отправки)
  onExecute?: (command: string) => void;         // нажатие «ВЫПОЛНИТЬ»
  onPosChange?: (mode: string) => void;
  onStepModeToggle?: (active: boolean) => void;
  onPrecisionModeToggle?: (active: boolean) => void;
  onPulse?: () => void;
  currentMode?: string;                          // id выбранной позиции (снаружи)
  send?: (cmd: string) => void;
  lastMessage?: string | null;
  isConnected?: boolean;
  isEngineerMode?: boolean;                      // ТЗ #12.42.11.12.2026
}

const NAME_TAKEN_MESSAGE = 'ВВЕДЁННОЕ ИМЯ НЕДОСТУПНО';
const WRITE_FAILED_MESSAGE = 'НЕ УДАЛОСЬ СОХРАНИТЬ ПОЛОЖЕНИЕ';
const INFINITY_NOT_FOUND_MESSAGE = 'Создайте положение бесконечности и проведите инициализацию вручную';
const INFINITY_NAME = 'бесконечность';

export default function ActuatorWidget({
  label,
  onHomeClick,
  onModeChange,
  onExecute,
  onPosChange,
  onStepModeToggle,
  onPrecisionModeToggle,
  currentMode = '',
  send,
  lastMessage,
  isConnected = false,
  isEngineerMode = false,
}: Props) {
  const [isPrecisionModeOn, setIsPrecisionModeOn] = useState(false);
  const [isStepModeOn, setIsStepModeOn] = useState(false);

  // Машинные координаты (currentPos от контроллера), мм
  const [currentPos, setCurrentPos] = useState(0);

  // Координаты МИРЫ (относительно «Бесконечности»), мм.
  // null → ещё не инициализировано, отображаем «-.-»
  const [miraPos, setMiraPos] = useState<number | null>(null);

  // Машинная координата «Бесконечности» (мм), полученная при инициализации.
  // Нужна для пересчёта МИРА = currentPos − infinityMachinePos.
  const [infinityMachinePos, setInfinityMachinePos] = useState<number | null>(null);

  const [initializationStatus, setInitializationStatus] = useState('Готов');

  // ↓ Список сохранённых позиций
  const [positions, setPositions] = useState<MiraPosition[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // ↓ Ошибка создания положения (синхронизировано с CreateMIRAmode).
  const [nameError, setNameError] = useState<string | null>(null);

  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  // ТЗ #14.26.08.12.2026, п.1.1:
  // Флаг «в текущем цикле инициализации amove уже отправлен» —
  // защита от повторного amove при повторных is_home=true без сброса.
  const infinityInitDoneRef = useRef(false);

  // Загрузка settings.json при старте
  useEffect(() => {
    (async () => {
      const s = await loadSettings();
      setPositions(s.positions);
      console.log('[ActuatorWidget] Loaded positions:', s.positions);
    })();
  }, []);

  // Парсинг ответов МК
  useEffect(() => {
    if (!lastMessage) return;
    console.log('[ActuatorWidget] Received:', lastMessage);

    if (lastMessage.startsWith('Mpos is')) {
      const raw = lastMessage.replace('Mpos is ', '').trim();
      const microns = parseInt(raw, 10);
      if (!isNaN(microns)) {
        setCurrentPos(microns / 1000);
      }
    }

    // ТЗ #14.26.08.12.2026, п.1.1:
    // Реагируем на КАЖДЫЙ приход is_home = true (а не только при первом).
    // Полный цикл п.2.2–2.6 из #09.38.08.12.2026 выполняется каждый раз.
    if (lastMessage.includes('is_home = true')) {
      console.log('[ActuatorWidget] is_home = true received');
      // Сбрасываем флаг «amove уже отправлен» — новый цикл инициализации
      infinityInitDoneRef.current = false;
      void runInfinityInit();
    }
  }, [lastMessage]);

  // Опрос позиции
  useEffect(() => {
    if (!isConnected) return;
    sendRef.current?.('amove current');
    const interval = setInterval(() => {
      sendRef.current?.('amove current');
    }, 2000);
    return () => clearInterval(interval);
  }, [isConnected]);

  /**
   * ТЗ #09.38.08.12.2026, п.2.2–2.4 + ТЗ #14.26.08.12.2026, п.1.1:
   * Поиск «Бесконечности» в settings.json и инициализация МИРЫ.
   *  - найдено → amove $VALUE, обнуление МИРЫ, статус «Готов»
   *  - не найдено → красный статус с инструкцией
   *
   * Вызывается при КАЖДОМ приходе is_home = true.
   * Защита от дублирования amove в рамках одного цикла — infinityInitDoneRef.
   */
  const runInfinityInit = async () => {
    const fresh = await loadSettings();
    setPositions(fresh.positions);

    const infinity = fresh.positions.find(
      (p) => p.name.trim().toLowerCase() === INFINITY_NAME,
    );

    if (!infinity) {
      // п.2.4: не найдено — красный статус
      setInitializationStatus(INFINITY_NOT_FOUND_MESSAGE);
      setMiraPos(null);
      setInfinityMachinePos(null);
      infinityInitDoneRef.current = false;
      return;
    }

    // п.2.3: найдено — отправляем amove $VALUE (только один раз в цикле)
    if (!infinityInitDoneRef.current) {
      if (isConnected) {
        sendRef.current?.(`amove ${infinity.position.toFixed(1)}`);
      }
      infinityInitDoneRef.current = true;
    }

    // Запоминаем машинную координату «Бесконечности» для пересчёта МИРЫ
    setInfinityMachinePos(infinity.position);
    // Обнуляем индикатор МИРЫ
    setMiraPos(0);
    // Статус «Готов»
    setInitializationStatus('Готов');
  };

  const handleHomeClick = () => {
    if (onHomeClick) onHomeClick();
    if (isConnected) {
      sendRef.current?.('amove home');
      setInitializationStatus('Инициализация...');
      // Сбрасываем МИРУ до получения is_home=true
      setMiraPos(null);
      setInfinityMachinePos(null);
      infinityInitDoneRef.current = false;
    }
  };

  const isMovingRef = useRef(false);

  const handleModeSelect = (id: string) => {
    if (onModeChange) onModeChange(id);
  };

  const handleExecute = () => {
    const pos = positions.find((p) => p.id === currentMode);
    if (!pos) return;
    onExecute?.(`amove ${pos.position.toFixed(1)}`);
  };
  // --- Работа со списком позиций ---

  const handleCreatePosition = async (name: string, position: number) => {
    setNameError(null);

    const trimmed = name.trim();
    const newPos: MiraPosition = { id: generateId(), name: trimmed, position };

    const result = await savePosition(newPos, positions);

    if (!result.ok) {
      if (result.reason === 'NAME_TAKEN') {
        setNameError(NAME_TAKEN_MESSAGE);
      } else {
        setNameError(WRITE_FAILED_MESSAGE);
      }
      return;
    }

    const fresh = await loadSettings();
    setPositions(fresh.positions);

    setIsModalOpen(false);
    setNameError(null);

    if (onModeChange) onModeChange(newPos.id);
  };

  const handleDeletePosition = async (id: string) => {
    const updated = positions.filter((p) => p.id !== id);
    setPositions(updated);
    await saveSettings({ positions: updated });

    if (id === currentMode && updated.length > 0 && onModeChange) {
      onModeChange(updated[0].id);
    }
    if (updated.length === 0 && onModeChange) {
      onModeChange('');
    }
  };

  const handleStepModeToggle = () => {
    const newState = !isStepModeOn;
    setIsStepModeOn(newState);
    onStepModeToggle?.(newState);
  };

  const handlePrecisionModeToggle = () => {
    const newState = !isPrecisionModeOn;
    setIsPrecisionModeOn(newState);
    onPrecisionModeToggle?.(newState);
  };

  // ТЗ #14.26.08.12.2026, п.1.2:
  // Координата МИРЫ реально проинициализирована, если есть и miraPos, и infinityMachinePos.
  const isMiraInitialized = miraPos !== null && infinityMachinePos !== null;

  // Статус «Готов» — только при проинициализированной координате МИРЫ.
  const isReady = initializationStatus === 'Готов' && isMiraInitialized;

  // Замечание Заказчика: при статусе «Создайте положение ...» кнопка «+»
  // должна быть активна, чтобы пользователь мог создать «Бесконечность».
  const isInfinityNotFound = initializationStatus === INFINITY_NOT_FOUND_MESSAGE;
  const canCreatePosition = isReady || isInfinityNotFound;

  // ТЗ #12.42.11.12.2026, п.1, п.2:
  // Кнопка «+» («Создать положение») активна только при isEngineerMode === true.
  const canCreateByEngineer = canCreatePosition && isEngineerMode;

  // ТЗ #09.38.08.12.2026, п.1.4, п.2.1, п.3.1:
  // Координаты МИРЫ = currentPos − infinityMachinePos (если инициализировано).
  // До инициализации — «-.-».
  const miraDisplay = isMiraInitialized
    ? (currentPos - (infinityMachinePos as number)).toFixed(1)
    : '-.-';

  // ТЗ #14.26.08.12.2026, п.1.2:
  // Текст статуса: «Готов» показываем только при проинициализированной МИРЕ.
  // Если статус «Готов», но МИРА не инициализирована — не выводим «Готов».
  const statusText = initializationStatus === 'Готов' && !isMiraInitialized
    ? ''
    : initializationStatus;

  const moveSteps = [
    { label: '- 0,1 мм', value: '-0.1' },
    { label: '- 1 мм', value: '-1' },
    { label: '- 10 мм', value: '-10' },
    { label: '+ 10 мм', value: '+10' },
    { label: '+ 1 мм', value: '+1' },
    { label: '+ 0,1 мм', value: '+0.1' },
  ];

  return (
    <div className={styles.tile}>
      <div className={styles.header}>{label}</div>

      {/* 1. Панель инициализации */}
      <div className={styles.panel}>
        <div className={styles.statusDisplay}>
          <button onClick={handleHomeClick} className={styles.homeBtn}>
            Инициализировать
          </button>
          <span className={styles.statusLabel}>Статус инициализации:</span>
          <span className={`${styles.statusValue} ${isReady ? styles.ready : styles.notReady}`}>
            {statusText}
          </span>
          <div className={styles.DroGroup}>
            <div className={styles.DroStack}>
              {/* Координаты МИРЫ (п.1.4, п.3.1) */}
              <span className={styles.DroValue}>{miraDisplay}</span>
              {/* Машинные координаты (п.1.5, п.3.2) */}
              <span className={styles.DroMachine}>{currentPos.toFixed(1)}</span>
            </div>
            <span className={styles.DroLabel}>mm</span>
          </div>
        </div>
      </div>

      {/* 2. Панель выбора положения */}
      <div className={styles.panel}>
        <ModeSelect
          positions={positions}
          value={currentMode}
          onChange={handleModeSelect}
          onDelete={handleDeletePosition}
          disabled={!isReady}
          isEngineerMode={isEngineerMode}
        />
        <button
          onClick={() => {
            setNameError(null);
            setIsModalOpen(true);
          }}
          disabled={!canCreateByEngineer}
          className={`${styles.addBtn} ${!canCreateByEngineer ? styles.disabled : ''}`}
          title="Создать положение"
        >
          +
        </button>
        <button
          onClick={handleExecute}
          disabled={!isReady || !currentMode}
          className={styles.goBtn}
        >
          Выполнить
        </button>
      </div>

      {nameError && (
        <div className={styles.nameError} role="alert">
          {nameError}
        </div>
      )}

      {/* 3. Панель управления положением */}
      <div className={`${styles.panel} ${!isStepModeOn ? styles.disabled : ''}`}>
        <Iswitch checked={isStepModeOn} onChange={handleStepModeToggle} /*disabled={!isReady}*/ />
        <span>ШАГОВЫЙ РЕЖИМ</span>

        <div className={styles.panelPos}>
          {moveSteps.map((step) => (
            <button
              key={step.value}
              onClick={() => onPosChange?.(step.value)}
              disabled={!isStepModeOn}
              className={styles.goBtn}
            >
              {step.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Панель плавного управления */}
      <div className={`${styles.panel} ${!isPrecisionModeOn ? styles.disabled : ''}`}>
        <Iswitch checked={isPrecisionModeOn} onChange={handlePrecisionModeToggle} /*disabled={!isReady}*/ />
        <span>ПЛАВНЫЙ РЕЖИМ</span>

        <div className={styles.panelPos}>
          <button
            onMouseDown={() => {
              if (!isMovingRef.current) {
                isMovingRef.current = true;
                onPosChange?.('-500');
              }
            }}
            onMouseUp={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onMouseLeave={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onTouchStart={() => {
              if (!isMovingRef.current) {
                isMovingRef.current = true;
                onPosChange?.('-500');
              }
            }}
            onTouchEnd={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onTouchCancel={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            className={styles.goBtn}
            disabled={!isPrecisionModeOn}
          >
            &lt;&lt;
          </button>

          <button
            onMouseDown={() => {
              if (!isMovingRef.current) {
                isMovingRef.current = true;
                onPosChange?.('+500');
              }
            }}
            onMouseUp={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onMouseLeave={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onTouchStart={() => {
              if (!isMovingRef.current) {
                isMovingRef.current = true;
                onPosChange?.('+500');
              }
            }}
            onTouchEnd={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            onTouchCancel={() => {
              if (isMovingRef.current) {
                isMovingRef.current = false;
                onPosChange?.('0');
              }
            }}
            className={styles.goBtn}
            disabled={!isPrecisionModeOn}
          >
            &gt;&gt;
          </button>
        </div>
      </div>

      {/* Модальное окно создания положения */}
      <CreateMIRAmode
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setNameError(null);
        }}
        onSubmit={handleCreatePosition}
      />
    </div>
  );
}