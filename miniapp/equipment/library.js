/* Catalog templates and personal instances have separate identities.
   Numeric instance IDs retain the existing workout/history/plan contract. */
(() => {
  'use strict';
  const data = window.GymMachineLibraryData;
  if (!data || data.schema !== 1) throw new Error('Не удалось загрузить каталог тренажёров.');
  const equipment = new Map(data.equipment.map(item => [item.id, item]));
  const exercises = new Map(data.exercises.map(item => [item.id, item]));
  // Retired templates remain resolvable by ID for plans and existing instances only.
  const activeEquipment = data.equipment.filter(item => !item.retired);
  const activeExercises = data.exercises.filter(item => !item.retired && !equipment.get(item.equipmentId)?.retired);
  const legacy = new Map(data.exercises.filter(item => item.legacySeedId).map(item => [item.legacySeedId, item]));
  const defaultWeightStep = 1;
  const weightSteps = Object.freeze([1, 2, 2.5, 5, 10]);
  // Three original seed rows used 5 kg before the catalog defined their steps.
  const oldSeedWeightSteps = { 2: 5, 4: 5, 6: 5 };
  const modes = Object.freeze({
    stack: {name: 'Вес стека', hint: 'Число на выбранной плитке грузового стека.'},
    plates: {name: 'Блины с двух сторон', hint: 'Общий вес установленных блинов с обеих сторон, без массы каретки.'},
    total: {name: 'Общий вес снаряда', hint: 'Вес грифа и всех блинов вместе. Для Смита учитывай массу грифа своего тренажёра.'},
    'per-dumbbell': {name: 'Вес одной гантели', hint: 'Вес одной гантели, даже если упражнение выполняется с двумя.'},
    additional: {name: 'Дополнительный вес', hint: 'Только добавленный вес. Без отягощения — 0 кг.'},
    none: {name: 'На время', hint: 'Результат записывается в секундах.'}
  });
  const copy = value => JSON.parse(JSON.stringify(value));
  const normalize = value => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  function migrate(state) {
    let changed = false;
    (state.m || []).forEach(machine => {
      if (machine.origin) return;
      // Only the nine reserved seed IDs prove catalog provenance. Names never do.
      const template = legacy.get(machine.id);
      machine.origin = template ? 'catalog' : 'custom';
      if (template) {
        machine.catalogId = template.id;
        machine.equipmentId = template.equipmentId;
        if (!machine.loadMode) machine.loadMode = template.loadMode;
      }
      changed = true;
    });
    return changed;
  }
  function migrateWeightSteps(state) {
    const hasOldDefaults = !(state.machineWeightStepVersion >= 1);
    for (const machine of state.m || []) {
      const step = Number(machine.st);
      if (!weightSteps.includes(step)) {
        machine.st = defaultWeightStep;
      } else if (hasOldDefaults) {
        const template = machine.origin === 'catalog' ? exercises.get(machine.catalogId) : null;
        const seedStep = template?.legacySeedId === machine.id ? oldSeedWeightSteps[machine.id] : undefined;
        const oldDefault = seedStep ?? template?.step ?? 2.5;
        // Old records stored a single step value, with no distinction between defaults and manual choices.
        machine.st = step === oldDefault ? defaultWeightStep : step;
      } else {
        machine.st = step;
      }
    }
    if (hasOldDefaults) state.machineWeightStepVersion = 1;
  }
  function nextId(state) {
    const occupied = new Set((state.m || []).map(item => item.id));
    (state.history || []).forEach(item => occupied.add(item.mid));
    (state.plans || []).forEach(plan => (plan.items || []).forEach(id => occupied.add(id)));
    let id;
    do {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const words = crypto.getRandomValues(new Uint32Array(2));
        id = 0x10000000000000 + (words[0] & 0xfffff) * 0x100000000 + words[1];
      } else {
        state.machineIdSeq = Math.max((state.machineIdSeq || 0) + 1, Date.now() * 1024 + Math.floor(Math.random() * 1024));
        id = state.machineIdSeq;
      }
    } while (occupied.has(id));
    return id;
  }
  function instances(state, templateId) {
    return (state.m || []).filter(machine => machine.origin === 'catalog' && machine.catalogId === templateId);
  }
  function create(state, templateId, options = {}) {
    const template = exercises.get(templateId);
    if (!template || template.retired || equipment.get(template.equipmentId)?.retired) return null;
    const existing = instances(state, templateId);
    if (existing.length && !options.another) return {added: false, machine: existing[0]};
    const mode = modes[options.loadMode] ? options.loadMode : template.loadMode;
    const machine = {
      id: nextId(state), origin: 'catalog', catalogId: template.id, equipmentId: template.equipmentId,
      n: String(options.name || template.name).trim().slice(0, 40) || template.name,
      g: template.group, type: template.type, loadMode: template.type === 'time' ? 'none' : template.type === 'body' ? 'additional' : mode,
      location: String(options.location || (options.another ? 'Тренажёр ' + (existing.length + 1) : '')).trim().slice(0, 40),
      w: template.type === 'time' ? 0 : Math.max(0, Math.min(1000, Number(options.weight) || 0)),
      st: weightSteps.includes(Number(options.step)) ? Number(options.step) : defaultWeightStep,
      s: 3, r: template.reps, h: [], d: 0, used: false
    };
    state.m.push(machine);
    return {added: true, machine};
  }
  function equipmentFor(machine) {
    if (!machine || machine.origin !== 'catalog' || !machine.catalogId) return null;
    const template = exercises.get(machine.catalogId);
    return template && template.equipmentId === machine.equipmentId ? equipment.get(template.equipmentId) || null : null;
  }
  function addStarters(state) {
    for (const item of activeEquipment) {
      const result = create(state, item.exerciseIds[0]);
      if (result?.added) result.machine.starter = true;
    }
  }
  // Only remove unused entries that still match the complete factory signature.
  // Never remove personal additions, including instances added from the old catalog.
  function upgradeStarters(state, originals) {
    if (state.silverStartersVersion >= 1) return;
    const referenced = new Set((state.history || []).map(log => log.mid));
    for (const plan of state.plans || []) for (const id of plan.items || []) referenced.add(id);
    const untouched = new Set();
    for (const m of state.m) {
      const initial = originals.find(row => row.id === m.id);
      const template = legacy.get(m.id);
      if (!initial || !template || m.origin !== 'catalog' || m.catalogId !== template.id ||
          m.equipmentId !== template.equipmentId || referenced.has(m.id)) continue;
      const expected = {...initial, origin:'catalog', catalogId:template.id, equipmentId:template.equipmentId, loadMode:template.loadMode};
      if (Object.keys(m).length === Object.keys(expected).length &&
          Object.keys(expected).every(key => JSON.stringify(m[key]) === JSON.stringify(expected[key]))) untouched.add(m);
    }
    const fullSet = untouched.size === originals.length && untouched.size === state.m.length;
    state.m = state.m.filter(m => {
      if (!untouched.has(m)) return true;
      const template = legacy.get(m.id);
      if (template.retired) return false;
      m.n = template.name;
      m.starter = true;
      return true;
    });
    if (fullSet) {
      addStarters(state);
      if (state.filter === 'Все') state.filter = 'Грудь';
    }
    state.silverStartersVersion = 1;
  }
  function photoPair(machine, theme, writable = false) {
    if (machine.photosShared !== false || machine.photoTheme === theme) return machine;
    if (writable && !machine.otherPhotos) machine.otherPhotos = {};
    return machine.otherPhotos || {};
  }
  function photosFor(machine, theme) {
    const pair = photoPair(machine, theme);
    const choice = pair.photoChoice;
    const photo = choice && equipment.get(choice.id)?.photo;
    if (!photo) return pair;
    return {
      img: choice.img ? '../' + photo : pair.img,
      cover: choice.cover ? '../' + photo : pair.cover
    };
  }
  function setPhoto(machine, theme, key, value) {
    const pair = photoPair(machine, theme, true);
    // Removing a catalog override reveals the underlying user upload.
    if (value || !pair.photoChoice?.[key]) pair[key] = value;
    if (pair.photoChoice) pair.photoChoice = {...pair.photoChoice, [key]:false};
  }
  function setPhotosShared(machine, theme, shared) {
    if (shared) {
      if (machine.photosShared === false && machine.photoTheme !== theme) {
        const other = machine.otherPhotos || {};
        machine.otherPhotos = {img: machine.img, cover: machine.cover, photoChoice:machine.photoChoice};
        machine.img = other.img;
        machine.cover = other.cover;
        machine.photoChoice = other.photoChoice;
        machine.photoTheme = theme;
      }
    } else {
      machine.photoTheme ||= theme;
    }
    machine.photosShared = shared;
  }

  // Names only suggest photos. Neither a match nor an explicit choice changes catalog identity.
  const photoKey = name => normalize(name).replace(/(?:^| )(?:тренажер|машина для|мой|моя|в зале|номер|[0-9]+)(?= |$)/g, ' ')
    .split(' ').filter(Boolean).sort().join(' ');
  const candidates = activeEquipment.filter(item => item.photo).map(item => {
    const children = activeExercises.filter(ex => ex.equipmentId === item.id);
    const names = [item.name, ...item.aliases, ...children.flatMap(ex => [ex.name, ...ex.aliases])];
    return {item, keys:new Set(names.map(photoKey).filter(Boolean)), groups:new Set(children.map(ex => ex.group))};
  });
  function oneTypo(a, b) {
    if (a.length > b.length) return oneTypo(b, a);
    if (a.length < 7 || b.length - a.length > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + (a.length === b.length ? 1 : 0)) === b.slice(i + 1);
  }
  function photoSuggestion(machine, theme, includeDismissed = false) {
    if (!machine) return null;
    const pair = photoPair(machine, theme);
    const choice = pair.photoChoice;
    if (choice?.img || choice?.cover) return null;
    let match = equipmentFor(machine);
    if (match?.photo && !match.retired) {
      if (!pair.img && !pair.cover) return null;
    } else {
      const key = photoKey(machine.n);
      if (key.length < 4) return null;
      let hits = candidates.filter(c => c.keys.has(key));
      // Allow a brand, grip or location around an unambiguous multi-word name.
      if (!hits.length) {
        const words = new Set(key.split(' '));
        hits = candidates.filter(c => c.groups.has(machine.g) && [...c.keys].some(alias => {
          const parts = alias.split(' ');
          return alias.length >= 9 && parts.length >= 2 && words.size <= parts.length + 3 &&
            parts.every(word => words.has(word));
        }));
      }
      if (!hits.length) hits = candidates.filter(c => c.groups.has(machine.g) &&
        [...c.keys].some(alias => oneTypo(alias, key)));
      if (hits.length !== 1) return null;
      match = hits[0].item;
    }
    if (!includeDismissed && choice?.id === match.id) return null;
    return {id:match.id, name:match.name, src:'../' + match.photo};
  }
  function choosePhoto(machine, theme, id, accept) {
    if (photoSuggestion(machine, theme, true)?.id !== id) return false;
    // Keep original uploads intact. The synced preference only references a catalog ID.
    photoPair(machine, theme, true).photoChoice = {id, img:accept, cover:accept};
    return true;
  }
  function modeFor(machine) {
    if (machine?.type === 'time') return modes.none;
    if (machine?.type === 'body') return modes.additional;
    const template = machine?.origin === 'catalog' && exercises.get(machine.catalogId);
    return modes[machine?.loadMode] || modes[template?.loadMode] || (machine?.type === 'body' ? modes.additional : modes.total);
  }
  function sourceFor(machine, all = []) {
    const source = machine.origin === 'custom' ? 'Свой тренажёр' : 'Из каталога';
    if (machine.location) return source + ' · ' + machine.location;
    const peers = all.filter(item => normalize(item.n) === normalize(machine.n) && item.origin === machine.origin && !item.location);
    return source + (peers.length > 1 ? ' · №' + (peers.findIndex(item => item.id === machine.id) + 1) : '');
  }
  function labelFor(machine, all = []) {
    if (!machine) return '';
    const peers = all.filter(item => normalize(item.n) === normalize(machine.n));
    return machine.n + (peers.length > 1 ? ' · ' + sourceFor(machine, all) : '');
  }
  function search(query, group = 'Все') {
    const words = normalize(query).split(' ').filter(Boolean);
    return activeEquipment.filter(item => {
      const children = activeExercises.filter(exercise => exercise.equipmentId === item.id);
      if (group !== 'Все' && item.group !== group && !children.some(exercise => exercise.group === group)) return false;
      const haystack = normalize([item.name, ...item.aliases, ...item.muscles, ...children.flatMap(exercise => [exercise.name, ...exercise.aliases])].join(' '));
      return words.every(word => haystack.includes(word));
    });
  }
  window.GymMachineLibrary = Object.freeze({
    revision: data.revision, modes, defaultWeightStep, weightSteps, migrate, migrateWeightSteps, nextId, create,
    instances, equipmentFor, modeFor, sourceFor, labelFor, search, normalize,
    addStarters, upgradeStarters, photosFor, photoPair, photoSuggestion, choosePhoto, setPhoto, setPhotosShared,
    equipment: () => copy(activeEquipment), exercises: () => copy(activeExercises),
    getEquipment: id => equipment.has(id) ? copy(equipment.get(id)) : null,
    getExercise: id => exercises.has(id) ? copy(exercises.get(id)) : null,
    exercisesFor: id => copy(activeExercises.filter(exercise => exercise.equipmentId === id))
  });
})();
