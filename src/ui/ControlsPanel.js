import GUI from 'lil-gui';

export function createControlsPanel(initialParams, callbacks) {
  const gui = new GUI({ title: 'Настройки пруда' });
  let isSyncing = false;

  gui
    .add(initialParams, 'waterDensity', 0.0, 1.0, 0.02)
    .name('Плотность воды')
    .onChange((v) => callbacks.onWaterDensityChange(v));

  gui
    .add(initialParams, 'waveStrength', 0.25, 2.0, 0.05)
    .name('Сила волн');

  gui
    .add(initialParams, 'scareRadius', 1.5, 6.5, 0.1)
    .name('Радиус пугливости');

  gui
    .add(initialParams, 'fishCount', 6, 24, 1)
    .name('Количество рыб')
    .onChange((v) => callbacks.onFishCountChange(v));

  const presetCtrl = gui
    .add(initialParams, 'timeOfDay', ['Утро', 'Полдень', 'Закат', 'Ночь'])
    .name('Время суток')
    .onChange((v) => {
      if (!isSyncing) callbacks.onTimeOfDayChange(v);
    });

  const time24hCtrl = gui
    .add(initialParams, 'time24h')
    .name('Время (24ч ЧЧ:ММ)')
    .onChange((v) => {
      if (isSyncing) return;
      if (/^\d{1,2}\s*:\s*\d{2}$/.test(String(v).trim()) && callbacks.onTime24hChange) {
        callbacks.onTime24hChange(v, { liveInput: true });
      }
    })
    .onFinishChange((v) => {
      if (!isSyncing && callbacks.onTime24hChange) callbacks.onTime24hChange(v, { liveInput: false });
    });

  const autoCycleCtrl = gui
    .add(initialParams, 'autoCycle')
    .name('Автосмена (10 мин)')
    .onChange((v) => {
      if (!isSyncing && callbacks.onAutoCycleChange) callbacks.onAutoCycleChange(v);
    });

  gui
    .add(initialParams, 'lanternsEnabled')
    .name('Освещение фонарей')
    .onChange((v) => callbacks.onLanternsToggle(v));

  gui
    .add(initialParams, 'bloomStrength', 0.0, 0.6, 0.02)
    .name('Свечение бликов')
    .onChange((v) => callbacks.onBloomChange(v));

  gui
    .add(initialParams, 'soundEnabled')
    .name('Звук всплеска')
    .onChange((v) => callbacks.onSoundToggle(v));

  gui.syncTimeControls = (timeStr, autoCycleVal, presetName) => {
    isSyncing = true;
    try {
      if (typeof timeStr === 'string') {
        const activeEl = document.activeElement;
        const inputFocused = activeEl && time24hCtrl.domElement.contains(activeEl);
        if (!inputFocused && (initialParams.time24h !== timeStr || time24hCtrl.$input?.value !== timeStr)) {
          initialParams.time24h = timeStr;
          time24hCtrl.updateDisplay();
        }
      }
      if (typeof autoCycleVal === 'boolean') {
        initialParams.autoCycle = autoCycleVal;
        autoCycleCtrl.updateDisplay();
      }
      if (typeof presetName === 'string') {
        initialParams.timeOfDay = presetName;
        presetCtrl.updateDisplay();
      }
    } finally {
      isSyncing = false;
    }
  };

  gui.close();

  return gui;
}