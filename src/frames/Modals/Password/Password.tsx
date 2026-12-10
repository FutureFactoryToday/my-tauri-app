import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Password.module.css';
import DigitalKeyboard from '../../../widgets/DigitalKeyboard/DigitalKeyboard';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const CORRECT_PASSWORD = 'МПро';
const WRONG_PASSWORD_MESSAGE = 'НЕВЕРНЫЙ ПАРОЛЬ!';

export default function Password({ isOpen, onClose, onSuccess }: Props) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  // Сброс при открытии
  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setError(null);
      setIsKeyboardOpen(false);
    }
  }, [isOpen]);

  // Фокус на модалку при открытии
  useEffect(() => {
    if (isOpen && modalRef.current) {
      modalRef.current.focus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    if (password === CORRECT_PASSWORD) {
      setError(null);
      setIsKeyboardOpen(false);
      onSuccess();
    } else {
      setError(WRONG_PASSWORD_MESSAGE);
    }
  };

  const handleClose = () => {
    setIsKeyboardOpen(false);
    onClose();
  };

  // Валидатор для DigitalKeyboard: разрешаем любые символы (буквы/цифры/пробел),
  // т.к. пароль регистрозависимый и содержит кириллицу.
  const validatePassword = (_candidate: string): boolean => true;

  return createPortal(
    <>
      <div className={styles.overlay}>
        <div
          className={styles.modal}
          ref={modalRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
        >
          <div className={styles.titleBar}>
            <span className={styles.title}>Смена пользователя</span>
            <button
              className={styles.closeBtn}
              onClick={handleClose}
              title="Закрыть"
              aria-label="Закрыть"
            >
              ✕
            </button>
          </div>

          <div className={styles.body}>
            <div className={styles.row}>
              <label className={styles.label}>Введите пароль!</label>
              <input
                ref={inputRef}
                className={`${styles.input} ${error ? styles.inputError : ''}`}
                type="text"
                value={error ?? password}
                readOnly
                onFocus={() => setIsKeyboardOpen(true)}
                aria-invalid={!!error}
              />
            </div>

            <div className={styles.footer}>
              <button className={styles.submitBtn} onClick={handleSubmit}>
                Ок
              </button>
            </div>
          </div>
        </div>
      </div>

      <DigitalKeyboard
        open={isKeyboardOpen}
        targetRef={inputRef}
        initialValue={password}
        validate={validatePassword}
        onChange={(value) => {
          setPassword(value);
          if (error) setError(null);
        }}
        onClose={() => setIsKeyboardOpen(false)}
      />
    </>,
    document.body,
  );
}