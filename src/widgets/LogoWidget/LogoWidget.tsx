import styles from './LogoWidget.module.css';
import logo from './main_logo.png';
import avatarLogo from './avatar_logo.png';
import settingsLogo from './settings_logo.png';

interface Props { 
  label: string; 
  onClick?: () => void; 
}

export default function LogoWidget({ label, onClick }: Props) {
  return (
    <div className={styles.tile} onClick={onClick}>
      <img src={logo} alt={label} className={styles.logo} />
      <div className={styles.text}>{label}</div>

      <div className={styles.actions}>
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
    </div>
  );
}