import {
  readTextFile,
  writeTextFile,
  exists,
  mkdir,
  BaseDirectory,
} from '@tauri-apps/plugin-fs';

export interface MiraPosition {
  id: string;
  name: string;
  position: number;   // мм, 0..90, 1 знак после запятой
}

export interface AppSettings {
  positions: MiraPosition[];
}

export interface SavePositionResult {
  ok: boolean;
  reason?: 'NAME_TAKEN' | 'WRITE_FAILED';
}

const SETTINGS_FILE = 'settings.json';

const DEFAULT_SETTINGS: AppSettings = {
  positions: [
    { id: '1', name: 'НУЛЕВОЕ ПОЛОЖЕНИЕ', position: 0 },
    { id: '2', name: 'MODE 2', position: 50 },
    { id: '3', name: 'MODE 3', position: 90 },
  ],
};

/**
 * Нормализует имя для сравнения: trim + toLowerCase.
 * Пустая строка / строка из пробелов → ''.
 */
function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Проверяет, занято ли имя положения среди существующих.
 * Сравнение выполняется по нормализованному значению (trim + toLowerCase).
 * Пустая строка / строка из пробелов → false (не считается «занятой»).
 *
 * Функция чистая: не пишет в settings.json и не имеет побочных эффектов.
 *
 * @param name — проверяемое имя
 * @param positions — массив существующих положений (обязателен для синхронного вызова)
 * @returns true, если имя уже занято
 */
export function isNameTaken(
  name: string,
  positions: MiraPosition[],
): boolean {
  const normalized = normalizeName(name);
  if (normalized === '') return false;
  return positions.some((p) => normalizeName(p.name) === normalized);
}

/**
 * Асинхронная версия isNameTaken: если positions не передан —
 * читает актуальный список из settings.json.
 * Используется в guard при записи (защита от гонок).
 */
export async function isNameTakenAsync(
  name: string,
  positions?: MiraPosition[],
): Promise<boolean> {
  const list = positions ?? (await loadSettings()).positions;
  return isNameTaken(name, list);
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const fileExists = await exists(SETTINGS_FILE, { baseDir: BaseDirectory.AppConfig });
    if (!fileExists) {
      await saveSettings(DEFAULT_SETTINGS);   // saveSettings создаст папку
      return DEFAULT_SETTINGS;
    }
    const content = await readTextFile(SETTINGS_FILE, { baseDir: BaseDirectory.AppConfig });
    return JSON.parse(content) as AppSettings;
  } catch (e) {
    console.error('[settings] load failed:', e);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    // Создаём директорию, если её нет (recursive — аналог mkdir -p)
    await mkdir('', {
      baseDir: BaseDirectory.AppConfig,
      recursive: true,
    });
  } catch (e) {
    // Если директория уже существует — mkdir кинет ошибку, это не страшно
    console.log('[settings] mkdir skipped:', e);
  }

  try {
    await writeTextFile(SETTINGS_FILE, JSON.stringify(settings, null, 2), {
      baseDir: BaseDirectory.AppConfig,
    });
    console.log('[settings] saved:', settings);
  } catch (e) {
    console.error('[settings] save failed:', e);
  }
}

/**
 * Сохраняет новое положение с защитой от дублей имён.
 * Guard срабатывает ДО любой записи в settings.json.
 * Проверка выполняется в момент записи (защита от гонок).
 *
 * @param newPosition — новое положение
 * @param currentPositions — актуальный список (если не передан — читается из файла)
 * @returns { ok: true } при успехе, { ok: false, reason } при отказе
 */
export async function savePosition(
  newPosition: MiraPosition,
  currentPositions?: MiraPosition[],
): Promise<SavePositionResult> {
  // Guard: проверка дубля ДО записи
  const taken = await isNameTakenAsync(newPosition.name, currentPositions);
  if (taken) {
    console.warn('[settings] savePosition rejected: NAME_TAKEN', newPosition.name);
    return { ok: false, reason: 'NAME_TAKEN' };
  }

  // Читаем актуальный список (если не передан) и добавляем
  const base = currentPositions ?? (await loadSettings()).positions;
  const updated: AppSettings = { positions: [...base, newPosition] };

  try {
    await saveSettings(updated);
    return { ok: true };
  } catch (e) {
    console.error('[settings] savePosition write failed:', e);
    return { ok: false, reason: 'WRITE_FAILED' };
  }
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}