import { useState, useEffect } from 'react';
import styles from './LogoWidget.module.css';
import logo from './main_logo.png';
import settingsLogo from './settings_logo.png';
import Iswitch from '../../components/Iswitch/Iswitch';
import Password from '../../frames/Modals/Password/Password';
import Settings from '../../frames/Settings/Settings';

interface Props { 
  label: string; 
  onClick?: () => void; 
  send?: (cmd: string) => void;
  lastMessage?: string | null;
  isConnected?: boolean;
  // ТЗ #12.42.11.12.2026: единый источник флага инженерного режима.
  isEngineerMode?: boolean;
  onEngineerModeChange?: (value: boolean) => void;
}

export default function LogoWidget({
  label,
  onClick,
  send,
  lastMessage,
  isConnected,
  isEngineerMode: isEngineerModeProp,
  onEngineerModeChange,
}: Props) {
  // Внутренний стейт — fallback, если родитель не передал пропсы.
  const [internalEngineerMode, setInternalEngineerMode] = useState(false);
  const isControlled = isEngineerModeProp !== undefined;
  const isEngineerMode = isControlled ? (isEngineerModeProp as boolean) : internalEngineerMode;

  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const setEngineerMode = (value: boolean) => {
    if (isControlled) {
      onEngineerModeChange?.(value);
    } else {
      setInternalEngineerMode(value);
    }
  };

  // Если инженерный режим выключили — закрываем «Настройки».
  useEffect(() => {
    if (!isEngineerMode && isSettingsOpen) {
      setIsSettingsOpen(false);
    }
  }, [isEngineerMode, isSettingsOpen]);

  const handleSwitchChange = (newValue: boolean) => {
    if (newValue) {
      // Попытка включить инженерный режим → открываем модалку пароля
      setIsPasswordOpen(true);
    } else {
      // Выключение инженерного режима — без пароля
      setEngineerMode(false);
    }
  };

  const handlePasswordSuccess = () => {
    setIsPasswordOpen(false);
    setEngineerMode(true);
  };

  const handlePasswordClose = () => {
    // Крестик: просто закрываем, переключатель остаётся disable
    setIsPasswordOpen(false);
  };

  const handleSettingsClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isEngineerMode) return;
    setIsSettingsOpen(true);
  };

  return (
    <div className={styles.tile} onClick={onClick}>
      <img src={logo} alt={label} className={styles.logo} />
      <div className={styles.text}>{label}</div>

      <div className={styles.actions}>
        <div className={styles.engineerSwitch}>
          <Iswitch
            checked={isEngineerMode}
            onChange={handleSwitchChange}
          />
          <span className={styles.engineerLabel}>Перейти в инженерный режим</span>
        </div>
        <button
          type="button"
          className={`${styles.iconBtn} ${!isEngineerMode ? styles.disabled : ''}`}
          title="Настройки"
          aria-label="Настройки"
          onClick={handleSettingsClick}
          disabled={!isEngineerMode}
        >
          <img src={settingsLogo} alt="" className={styles.iconImg} />
        </button>
      </div>

      <Password
        isOpen={isPasswordOpen}
        onClose={handlePasswordClose}
        onSuccess={handlePasswordSuccess}
      />

      <Settings
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        send={send}
        lastMessage={lastMessage}
        isConnected={isConnected}
      />
    </div>
  );
}