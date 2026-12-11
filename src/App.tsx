import { useState } from 'react';
import styles from './App.module.css';
import './global.css';
import Shell from './layout/Shell/Shell';
import LogoWidget from './widgets/LogoWidget/LogoWidget';
import AchtWidget from './widgets/AchtWidget/AchtWidget';
import IlluminatorWidget from './widgets/IlluminatorWidget/IlluminatorWidget';
import ActuatorWidget from './widgets/ActuatorWidget/ActuatorWidget';
import { useCncServer } from './hooks/useCncServer';

export default function App() {
  const {isConnected, isDeviceConnected, send, lastMessage } = useCncServer("ws://localhost:8080/ws");

  const [currentMode, setCurrentMode] = useState("");

  // ТЗ #12.42.11.12.2026: единый источник флага инженерного режима.
  // Управляется переключателем в LogoWidget, прокидывается в ActuatorWidget.
  const [isEngineerMode, setIsEngineerMode] = useState(false);

  return (
    <Shell>
        {/* LogoWidget */}
        <LogoWidget 
          label="v1.26"
          send={send}
          lastMessage={lastMessage}
          isConnected={isConnected}
          isEngineerMode={isEngineerMode}
          onEngineerModeChange={setIsEngineerMode}
        />
      <div className={styles.dashboard}>

        <ActuatorWidget
          label="Актуатор (мира)"
          currentMode={currentMode}
          send={send}
          lastMessage={lastMessage}
          isConnected={isConnected}
          isEngineerMode={isEngineerMode}
          onHomeClick={() => {
            console.log("Home button clicked");
            if (isConnected) send("amove home");
          }}
          onModeChange={(modeId) => {
            // только обновляем стейт — НИКАКИХ send
            console.log("Mode selected:", modeId);
            setCurrentMode(modeId);
          }}
          onExecute={(command) => {
            console.log("Execute command:", command);
            if (isConnected) send(command);
          }}
          onPosChange={(value) => {
            console.log("Move by:", value);
            if (isConnected) {
              const cleanValue = value.replace('+', '');
              send(`imove ${cleanValue}`);
            }
          }}
        />
        
        <AchtWidget 
          label="АЧТ"
          send={send}
          lastMessage={lastMessage}
          isConnected={isConnected}
          onHeatChange={(active) => {
            console.log("Heater status:", active);
          }}
          onFanChange={(active) => {
            console.log("Fan status:", active);
          }}
          onHeater={(command) => {
            if (isConnected) send(command);
            // Убираем setTimeout — теперь виджет сам обновит температуру
          }}
          onFan={(command) => {
            if (isConnected) send(command);
          }}
          onValueSubmit={(value) => {
            console.log("Setting target temp to:", value);
            if (isConnected) {
              send(`heat ${value.toFixed(1)}`);
              // setTimeout тоже убираем, виджет сам запросит
            }
          }}
        />

        <IlluminatorWidget 
          label="Осветитель"
          onCommand={(command) => {
            console.log("Illuminator command:", command);
            if (isConnected) {
              send(command);
            }
          }}
        />
      </div>

      {/* Индикаторы статуса внизу страницы */}
      <div className={styles.statusPanel} style={{ padding: '10px', fontSize: '16px', display: 'flex', gap: '30px'}}>
        <div style={{ color: isConnected ? 'rgba(0, 255, 0, 0.50)' : '#f00' }}>
          ncserv (L2): {isConnected ? "CONNECTED" : "NOT FOUND"}
        </div>
        
        <div style={{ color: isDeviceConnected ? 'rgba(0, 255, 0, 0.5)' : '#f00' }}>
          СОКМ-4-1600 Сер.№26002 (L1): {isDeviceConnected ? "CONNECTED" : "NOT FOUND"}
        </div>
        
      </div>

    </Shell>
  );
}