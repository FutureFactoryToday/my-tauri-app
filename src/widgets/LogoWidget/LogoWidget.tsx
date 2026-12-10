import { useState } from 'react';
import styles from './LogoWidget.module.css';
import logo from './main_logo.png';
import avatarLogo from './avatar_logo.png';
import settingsLogo from './settings_logo.png';
import Iswitch from '../../components/Iswitch/Iswitch';
import Password from '../../frames/Modals/Password/Password';

interface Props { 
  label: string; 
  onClick?: () => void; 
}

export default function LogoWidget({ label, onClick }: Props) {
  const [isEngineerMode, setIsEngineerMode] = useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  const handleSwitchChange = (newValue: boolean) => {
    if (newValue) {
      // Попытка включить инженерный режим → открываем модалку пароля
      setIsPasswordOpen(true);
    } else {
      // Выключение инженерного режима — без пароля
      setIsEngineerMode(false);
    }
  };

  const handlePasswordSuccess = () => {
    setIsPasswordOpen(false);
    setIsEngineerMode(true);
  };

  const handlePasswordClose = () => {
    // Крестик: просто закрываем, переключатель остаётся disable
    setIsPasswordOpen(false);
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
          className={styles.iconBtn}
          title="Сменить пользователя"
          aria-label="Сменить пользователя"
          onClick={(e) => e.stopPropagation()}
        >
          <img src={avatarLogo} alt="" className={styles.iconImg} />
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          title="Настройки"
          aria-label="Настройки"
          onClick={(e) => e.stopPropagation()}
        >
          <img src={settingsLogo} alt="" className={styles.iconImg} />
        </button>
      </div>

      <Password
        isOpen={isPasswordOpen}
        onClose={handlePasswordClose}
        onSuccess={handlePasswordSuccess}
      />
    </div>
  );
}