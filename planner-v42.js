(() => {
  'use strict';

  let expandedDayKey = null;
  let pendingCalendarDayKey = null;
  let expandedPanel = null;
  let allowLargeOpen = false; // null | 'day' | 'notes'

  const desktopMode = () => window.matchMedia('(min-width:1101px)').matches;

  function pad2(n){
    return String(n).padStart(2,'0');
  }

  function capitalizeFirstLetter(value){
    const chars = Array.from(String(value ?? ''));
    const index = chars.findIndex(ch => /\p{L}/u.test(ch));
    if(index < 0) return chars.join('');
    chars[index] = chars[index].toLocaleUpperCase('it-IT');
    return chars.join('');
  }

  function resizeTextarea(textarea){
    if(!textarea) return;

    const minHeight =
      textarea.classList.contains('hour-input') ? 14 :
      textarea.classList.contains('todo-text') ? 15 :
      textarea.classList.contains('organizer-note-input') ? 17 :
      15;

    textarea.style.height = '0px';
    textarea.style.height = Math.max(textarea.scrollHeight,minHeight) + 'px';
  }

  function resizeAllTextareas(root=document){
    if(root?.matches?.('.hour-input, .todo-text, .organizer-note-input')){
      resizeTextarea(root);
    }

    root?.querySelectorAll?.(
      '.hour-input, .todo-text, .organizer-note-input'
    ).forEach(resizeTextarea);
  }

  function prepareFields(root=document){
    const selector = [
      '.hour-input',
      '.todo-text',
      '[data-add-input]',
      '#quickTaskText',
      '#mobileQuickTaskText',
      '.organizer-note-input'
    ].join(',');

    const fields = [];
    if(root?.matches?.(selector)) fields.push(root);
    if(root?.querySelectorAll) fields.push(...root.querySelectorAll(selector));

    fields.forEach(field => {
      field.setAttribute('autocapitalize','sentences');
    });

    resizeAllTextareas(root);
  }

  function rowHasContent(row){
    if(!row) return false;
    const text = String(row.querySelector('.hour-input')?.value || '').trim();
    const checked = Boolean(row.querySelector('[data-hour-check]')?.checked);
    return Boolean(text || checked);
  }

  /*
    VISTA STANDARD:
    - mostra sempre 08:00
    - mostra sempre 22:00
    - mostra tutte le righe dove c'è scritto qualcosa
    - mostra una riga flaggata anche se non ha testo, per non nascondere dati
    - nasconde gli altri orari vuoti
  */
  function applyCompactHoursToCard(card){
    if(!card) return;

    const expanded =
      desktopMode() &&
      expandedDayKey &&
      card.dataset.key === expandedDayKey;

    card.querySelectorAll('.hour-row[data-base-hour]').forEach(row => {
      if(expanded || !desktopMode()){
        row.style.removeProperty('display');
        return;
      }

      const baseHour = row.dataset.baseHour;
      const keepBoundary = ['08:00','10:00','12:00','14:00','16:00','18:00','20:00','22:00'].includes(baseHour);
      const keepContent = rowHasContent(row);

      row.style.display = (keepBoundary || keepContent) ? '' : 'none';
    });
  }

  function applyCompactHours(){
    document.querySelectorAll('.day[data-key]').forEach(applyCompactHoursToCard);
  }

  
  
  function forceCompactNotes(){
    const notes = document.querySelector('.week-notes');
    if(!notes) return;

    notes.classList.remove('v42-notes-expanded');
    document.body.classList.remove('v42-notes-expanded-active');

    notes.style.removeProperty('grid-column');
    notes.style.removeProperty('width');
    notes.style.removeProperty('max-width');
    notes.style.removeProperty('min-width');
    notes.style.removeProperty('min-height');

    requestAnimationFrame(updateCompactNotesSpan);
  }

  function forceCompactDays(){
    const grid = document.getElementById('weekGrid');
    if(!grid) return;

    grid.querySelectorAll('.day[data-key]').forEach(card => {
      clearExpansion(card);
    });

    document.body.classList.remove('v42-expanded-active');
  }

function setStandardView(options={}){
    const {scrollTarget=null} = options;

    expandedDayKey = null;
    pendingCalendarDayKey = null;
    expandedPanel = null;

    forceCompactDays();
    forceCompactNotes();

    applyExpandedLayout();
    applyNotesLayout();
    updateCompactNotesSpan();
    applyCompactHours();
    resizeAllTextareas(document);

    if(scrollTarget){
      scrollTarget.scrollIntoView({
        behavior:'smooth',
        block:'nearest'
      });
    }
  }

function ensureStandardButton(){
    /* V42: il pulsante non viene più mostrato nella sidebar. */
  }

  
  
  function nextPlannerDay(date){
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    return next;
  }

  
  /* V48: "A domani" compare su ogni giorno fino a oggi (ieri, oggi e tutti i giorni passati)
     e manda le cose non fatte SEMPRE al giorno dopo OGGI, non al giorno dopo quello della scheda. */
  function plannerTodayDate(){
    let today;
    if(typeof dateFromKey === 'function' && typeof todayKey === 'function'){
      today = dateFromKey(todayKey());
    }
    if(!(today instanceof Date) || Number.isNaN(today.getTime())){
      today = new Date();
      today.setHours(0,0,0,0);
    }
    return today;
  }

  function plannerKeyOf(date){
    if(typeof dateKey === 'function'){
      try{return dateKey(date);}catch(error){}
    }
    return [
      date.getFullYear(),
      String(date.getMonth()+1).padStart(2,'0'),
      String(date.getDate()).padStart(2,'0')
    ].join('-');
  }

  function moveTomorrowAllowed(key){
    return String(key) <= plannerKeyOf(plannerTodayDate());
  }

  function moveTomorrowTarget(){
    return nextPlannerDay(plannerTodayDate());
  }

function ensureMoveTomorrowButton(card){
    if(!card?.dataset?.key) return;

    /* V48: il pulsante esiste su tutti i giorni passati e su oggi. */
    if(!moveTomorrowAllowed(card.dataset.key)){
      card.querySelector('.v42-move-tomorrow')?.remove();
      return;
    }

    const todoBox = card.querySelector('.todo-box');
    const addRow = todoBox?.querySelector('.todo-add');
    if(!todoBox || !addRow || todoBox.querySelector('.v42-move-tomorrow')) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'v42-move-tomorrow';
    button.innerHTML = '<span aria-hidden="true">↪</span><span>A domani</span>';
    const targetDate = moveTomorrowTarget();
    button.title = 'Sposta a domani (' + String(targetDate.getDate()).padStart(2,'0') + '/' +
      String(targetDate.getMonth()+1).padStart(2,'0') + ') tutte le cose da fare senza flag';

    addRow.insertAdjacentElement('afterend',button);

    button.addEventListener('click', async event => {
      event.preventDefault();
      event.stopPropagation();

      if(button.disabled) return;
      button.disabled = true;

      const originalHTML = button.innerHTML;

      try{
        if(
          typeof dateFromKey !== 'function' ||
          typeof loadDay !== 'function' ||
          typeof saveDay !== 'function'
        ){
          throw new Error('Funzioni del Planner non disponibili');
        }

        const key = card.dataset.key;
        const date = dateFromKey(key);
        if(!date) throw new Error('Data non valida');

        const nextDate = moveTomorrowTarget();
        const nextKey =
          typeof dateKey === 'function'
            ? dateKey(nextDate)
            : [
                nextDate.getFullYear(),
                String(nextDate.getMonth()+1).padStart(2,'0'),
                String(nextDate.getDate()).padStart(2,'0')
              ].join('-');

        /* V49: prima salva il testo che stai scrivendo in questo giorno. */
        const active = document.activeElement;
        if(active && card.contains(active) && active.matches?.('textarea, input')){
          active.blur();
          await new Promise(resolve => setTimeout(resolve,250));
        }

        /* V49: lavora su copie e scrive i due giorni nello stesso istante.
           Prima le due scritture erano una dopo l'altra: se nel frattempo arrivava
           un aggiornamento da Firebase (es. tornando sull'app), il giorno di arrivo
           veniva salvato senza le attivita spostate e queste andavano perse. */
        await loadDay(date);
        await loadDay(nextDate);
        const todayData = cloneUndoValue(dataCache[key]);
        const tomorrowData = cloneUndoValue(dataCache[nextKey]);

        const tasks = Array.isArray(todayData.tasks) ? todayData.tasks : [];
        const unfinished = tasks.filter(task => !task.done);

        if(!unfinished.length){
          button.innerHTML = '<span aria-hidden="true">✓</span><span>Niente da spostare</span>';
          setTimeout(()=>{
            button.innerHTML = originalHTML;
            button.disabled = false;
          },1200);
          return;
        }

        /*
          Un solo Ctrl+Z deve ripristinare contemporaneamente
          sia il giorno di partenza sia quello di arrivo.
        */
        if(typeof pushPlannerUndo === 'function'){
          pushPlannerUndo({
            type:'day-pair',
            label:'Spostamento al giorno dopo annullato',
            days:[
              {key, value:cloneUndoValue(todayData)},
              {key:nextKey, value:cloneUndoValue(tomorrowData)}
            ]
          });
        }

        const movedIds = new Set(unfinished.map(task => String(task.id)));
        todayData.tasks = tasks.filter(task => !movedIds.has(String(task.id)));

        const destinationTasks = Array.isArray(tomorrowData.tasks)
          ? tomorrowData.tasks.filter(task => !movedIds.has(String(task.id)))
          : [];

        tomorrowData.tasks = [
          ...destinationTasks,
          ...unfinished.map(task => ({
            ...task,
            done:false,
            completedAt:''
          }))
        ];

        /* Le due scritture partono insieme: ognuna prende subito il proprio giorno. */
        dataCache[key] = todayData;
        const saveFrom = saveDay(date);
        dataCache[nextKey] = tomorrowData;
        const saveTo = saveDay(nextDate);
        await Promise.all([saveFrom, saveTo]);

        /* Controllo finale: se il giorno di arrivo non ha tutto, lo riscrive. */
        const check = dataCache[nextKey];
        const missing = unfinished.filter(task =>
          !(check?.tasks || []).some(item => String(item.id) === String(task.id))
        );
        if(missing.length){
          const fixed = cloneUndoValue(check || tomorrowData);
          fixed.tasks = [...(fixed.tasks || []), ...missing.map(task => ({...task, done:false, completedAt:''}))];
          dataCache[nextKey] = fixed;
          await saveDay(nextDate);
        }

        /* Aggiorna il giorno corrente. */
        const currentList = card.querySelector(`[data-list="${key}"]`);
        if(currentList && typeof renderTodos === 'function'){
          renderTodos(currentList,dataCache[key] || todayData);
        }

        /* Se domani è visibile nella settimana corrente, aggiornalo subito. */
        const nextCard = document.querySelector(`.day[data-key="${nextKey}"]`);
        const nextList = nextCard?.querySelector(`[data-list="${nextKey}"]`);
        if(nextList && typeof renderTodos === 'function'){
          renderTodos(nextList,dataCache[nextKey] || tomorrowData);
        }

        if(typeof renderUpcomingPanels === 'function'){
          await renderUpcomingPanels();
        }

        if(typeof resizeAllTextareas === 'function'){
          resizeAllTextareas(document);
        }
        if(typeof applyCompactHours === 'function'){
          applyCompactHours();
        }

        const count = unfinished.length;
        button.innerHTML =
          `<span aria-hidden="true">✓</span><span>${count} ${count === 1 ? 'attività spostata' : 'attività spostate'}</span>`;

        setTimeout(()=>{
          button.innerHTML = originalHTML;
          button.disabled = false;
        },1400);

      }catch(error){
        console.error('Spostamento attività a domani non riuscito',error);
        button.innerHTML = '<span aria-hidden="true">!</span><span>Errore nello spostamento</span>';

        setTimeout(()=>{
          button.innerHTML = originalHTML;
          button.disabled = false;
        },1600);
      }
    });
  }

  function ensureMoveTomorrowButtons(root=document){
    root.querySelectorAll?.('.day[data-key]').forEach(ensureMoveTomorrowButton);
  }

  function ensureLargeDayButton(card){
    if(!card) return;
    const head = card.querySelector('.day-head');
    if(!head || head.querySelector('.v42-large-day')) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'v42-large-day';
    button.textContent = '⛶ Vista grande';
    button.title = 'Apri questo giorno in vista grande';
    head.appendChild(button);

    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if(!desktopMode()) return;
      allowLargeOpen = true;
      try{
        expandDay(card);
      }finally{
        allowLargeOpen = false;
      }
    });
  }

  function ensureLargeDayButtons(root=document){
    root.querySelectorAll?.('.day[data-key]').forEach(ensureLargeDayButton);
  }

function ensureInsideStandardButton(card){
    if(!card) return;

    let row = card.querySelector('.v42-standard-row');
    if(row) return;

    const head = card.querySelector('.day-head');
    if(!head) return;

    row = document.createElement('div');
    row.className = 'v42-standard-row';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'v42-standard-inside';
    button.textContent = '↺ Vista standard';
    button.title = 'Torna alla vista standard';

    row.appendChild(button);
    head.appendChild(row);

    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      setStandardView({scrollTarget:card});
    });
  }

  function ensureNotesActions(){
    const notes = document.querySelector('.week-notes');
    if(!notes) return;

    const head = notes.querySelector('.week-notes-head');
    const addButton = notes.querySelector('.organizer-add-row');
    if(!head || !addButton) return;
    if(head.querySelector('.v42-notes-actions')) return;

    const actions = document.createElement('div');
    actions.className = 'v42-notes-actions';

    const largeButton = document.createElement('button');
    largeButton.type = 'button';
    largeButton.className = 'v42-notes-large';
    largeButton.textContent = '⛶ Vista grande';
    largeButton.title = 'Apri le Note in vista grande';

    const standardButton = document.createElement('button');
    standardButton.type = 'button';
    standardButton.className = 'v42-notes-standard';
    standardButton.textContent = '↺ Vista standard';
    standardButton.title = 'Torna alla vista standard';

    actions.appendChild(largeButton);
    actions.appendChild(addButton);
    actions.appendChild(standardButton);
    head.appendChild(actions);

    largeButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if(!desktopMode()) return;
      allowLargeOpen = true;
      try{
        expandNotes();
      }finally{
        allowLargeOpen = false;
      }
    });

    standardButton.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      setStandardView({scrollTarget:notes});
    });
  }

  function updateCompactNotesSpan(){
    const notes = document.querySelector('.week-notes');
    const grid = document.getElementById('weekGrid');
    if(!notes || !grid) return;

    notes.classList.remove('v42-notes-one-col');

    /* Se le Note sono grandi o non siamo su desktop, nessun calcolo compatto. */
    if(!desktopMode() || expandedPanel === 'notes'){
      return;
    }

    /*
      Simuliamo la griglia a 3 colonne usando l'ordine reale dei giorni.
      Ogni giorno piccolo occupa 1 colonna.
      Il giorno aperto occupa 3 colonne e, se necessario, va a capo.
      Se alla fine restano esattamente 2 colonne già occupate
      (es. Sabato + Domenica), alle Note resta 1 sola colonna:
      in quel caso diventano automaticamente da 1 spazio.
      Altrimenti restano da 2 spazi.
    */
    const cards = [...grid.querySelectorAll('.day[data-key]')];
    let col = 0; // colonne già occupate nell'ultima riga: 0..2

    for(const card of cards){
      const isExpanded =
        expandedPanel === 'day' &&
        expandedDayKey &&
        card.dataset.key === expandedDayKey;

      const span = isExpanded ? 3 : 1;

      if(span === 3){
        if(col !== 0){
          col = 0; // il giorno grande parte dalla riga successiva
        }
        col = 0;   // occupa tutta la riga e quella successiva riparte da zero
        continue;
      }

      col += 1;
      if(col >= 3){
        col = 0;
      }
    }

    if(col === 2){
      notes.classList.add('v42-notes-one-col');
    }
  }

function applyNotesLayout(){
    const notes = document.querySelector('.week-notes');
    if(!notes) return false;

    /*
      Se non sono le Note il pannello attivo, devono essere
      SEMPRE nella loro forma compatta da una colonna.
    */
    if(!desktopMode() || expandedPanel !== 'notes'){
      forceCompactNotes();
      updateCompactNotesSpan();
      return false;
    }

    /*
      Aprire le Note chiude obbligatoriamente qualsiasi giorno.
    */
    forceCompactDays();

    document.body.classList.add('v42-notes-expanded-active');
    document.body.classList.remove('v42-expanded-active');
    notes.classList.remove('v42-notes-one-col');
    notes.classList.add('v42-notes-expanded');

    resizeAllTextareas(notes);
    return true;
  }

  function focusExpandedNotes(){
    const notes = document.querySelector('.week-notes');
    if(!notes) return;

    const move = () => {
      const rect = notes.getBoundingClientRect();
      const absoluteTop = window.scrollY + rect.top;

      const target = rect.height >= window.innerHeight - 80
        ? absoluteTop - 18
        : absoluteTop - ((window.innerHeight - rect.height) / 2);

      window.scrollTo({
        top:Math.max(0,target),
        behavior:'smooth'
      });
    };

    requestAnimationFrame(move);
    setTimeout(move,120);
    setTimeout(move,280);
  }

  function expandNotes(){
    if(!allowLargeOpen) return;
    if(!desktopMode()) return;

    forceCompactDays();

    expandedPanel = 'notes';
    expandedDayKey = null;
    pendingCalendarDayKey = null;

    applyNotesLayout();
    applyCompactHours();
    focusExpandedNotes();
  }

  function clearExpansion(card){
    card.classList.remove('v42-expanded');

    card.style.removeProperty('grid-column');
    card.style.removeProperty('width');
    card.style.removeProperty('max-width');

    const body = card.querySelector('.day-body');
    if(body){
      body.style.removeProperty('display');
      body.style.removeProperty('grid-template-columns');
      body.style.removeProperty('gap');
    }

    const todo = card.querySelector('.todo-box');
    if(todo){
      todo.style.removeProperty('width');
      todo.style.removeProperty('max-width');
    }
  }

  function applyExpandedLayout(){
    const grid = document.getElementById('weekGrid');
    if(!grid) return false;

    const cards = [...grid.querySelectorAll('.day[data-key]')];
    cards.forEach(clearExpansion);

    const button = null;

    if(!desktopMode() || expandedPanel !== 'day' || !expandedDayKey){
      document.body.classList.remove('v42-expanded-active');
      
      applyCompactHours();
      resizeAllTextareas(document);
      return false;
    }

    const selected = cards.find(card => card.dataset.key === expandedDayKey);
    if(!selected){
      expandedDayKey = null;
      document.body.classList.remove('v42-expanded-active');
      
      applyCompactHours();
      return false;
    }

    document.body.classList.add('v42-expanded-active');
    selected.classList.add('v42-expanded');
    ensureInsideStandardButton(selected);

    /* Backup inline per evitare problemi dovuti a vecchie cache CSS. */
    selected.style.setProperty('grid-column','1 / -1','important');
    selected.style.setProperty('width','100%','important');
    selected.style.setProperty('max-width','none','important');

    const body = selected.querySelector('.day-body');
    if(body){
      body.style.setProperty('display','grid','important');
      body.style.setProperty(
        'grid-template-columns',
        'minmax(0,1fr) minmax(0,1fr)',
        'important'
      );
      body.style.setProperty('gap','24px','important');
    }

    const todo = selected.querySelector('.todo-box');
    if(todo){
      todo.style.setProperty('width','100%','important');
      todo.style.setProperty('max-width','none','important');
    }

    

    applyCompactHours();
    resizeAllTextareas(selected);
    return true;
  }

  /*
    Porta il giorno selezionato direttamente in primo piano.
    Se il riquadro è più alto della finestra, allinea il suo inizio;
    altrimenti ne centra il contenuto nello schermo.
  */
  function focusExpandedCard(card){
    if(!card) return;

    const move = () => {
      const rect = card.getBoundingClientRect();
      const absoluteTop = window.scrollY + rect.top;

      let target;
      if(rect.height >= window.innerHeight - 80){
        target = absoluteTop - 18;
      }else{
        target =
          absoluteTop -
          ((window.innerHeight - rect.height) / 2);
      }

      window.scrollTo({
        top:Math.max(0,target),
        behavior:'smooth'
      });
    };

    requestAnimationFrame(move);
    setTimeout(move,120);
    setTimeout(move,280);
  }

  function expandDay(card){
    if(!allowLargeOpen) return;
    if(!desktopMode() || !card?.dataset?.key) return;

    forceCompactNotes();
    forceCompactDays();

    expandedPanel = 'day';
    expandedDayKey = card.dataset.key;
    pendingCalendarDayKey = null;

    applyExpandedLayout();
    updateCompactNotesSpan();
    applyCompactHours();
    resizeAllTextareas(card);
    focusExpandedCard(card);
  }

  function selectedCalendarKey(dayNumber){
    const select = document.getElementById('monthSelect');
    if(!select?.value) return null;

    const [yearText,monthText] = select.value.split('-');
    const year = Number(yearText);
    const monthZeroBased = Number(monthText);

    if(!Number.isInteger(year) || !Number.isInteger(monthZeroBased)) return null;

    return `${year}-${pad2(monthZeroBased + 1)}-${pad2(dayNumber)}`;
  }

  function tryApplyPendingCalendarDay(){
    if(!pendingCalendarDayKey || !desktopMode()) return;

    const card = document.querySelector(
      `.day[data-key="${pendingCalendarDayKey}"]`
    );

    if(!card) return;

    forceCompactNotes();
    forceCompactDays();

    expandedPanel = 'day';
    expandedDayKey = pendingCalendarDayKey;
    pendingCalendarDayKey = null;

    applyExpandedLayout();
    updateCompactNotesSpan();
    applyCompactHours();
    resizeAllTextareas(card);
    focusExpandedCard(card);
  }

  async function deleteEmptyTodo(textarea){
    if(!textarea || String(textarea.value || '').trim()) return;

    const item = textarea.closest('.todo-item[data-task-id]');
    const card = textarea.closest('.day[data-key]');
    if(!item || !card) return;

    const taskId = String(item.dataset.taskId || '');
    const key = card.dataset.key;
    if(!taskId || !key) return;

    try{
      if(
        typeof dateFromKey !== 'function' ||
        typeof loadDay !== 'function' ||
        typeof saveDay !== 'function'
      ) return;

      const d = dateFromKey(key);
      if(!d) return;

      const val = await loadDay(d);
      val.tasks = Array.isArray(val.tasks)
        ? val.tasks.filter(task => String(task.id) !== taskId)
        : [];

      const list = card.querySelector(`[data-list="${key}"]`);

      if(list && typeof renderTodos === 'function'){
        renderTodos(list,val);
      }else{
        item.remove();
      }

      await saveDay(d);

      if(typeof renderUpcomingPanels === 'function'){
        await renderUpcomingPanels();
      }

      resizeAllTextareas(card);
      applyCompactHoursToCard(card);

    }catch(error){
      console.warn('Eliminazione automatica Cosa da fare vuota non riuscita',error);
    }
  }

  /* Maiuscola automatica + righe che crescono per mostrare tutto il testo. */
  document.addEventListener('input', event => {
    const target = event.target;

    if(target?.matches?.(
      '.hour-input, .todo-text, [data-add-input], #quickTaskText, #mobileQuickTaskText, .organizer-note-input'
    )){
      const before = target.value;
      const after = capitalizeFirstLetter(before);

      if(after !== before){
        const start = target.selectionStart;
        const end = target.selectionEnd;
        target.value = after;

        try{
          if(start !== null && end !== null){
            target.setSelectionRange(start,end);
          }
        }catch(error){}
      }
    }

    if(target?.matches?.('.hour-input, .todo-text, .organizer-note-input')){
      resizeTextarea(target);

      if(target.matches('.organizer-note-input')){
        requestAnimationFrame(() => resizeTextarea(target));
      }
    }

    if(target?.matches?.('.hour-input') && !expandedDayKey){
      applyCompactHoursToCard(target.closest('.day[data-key]'));
    }
  }, true);

  /*
    Se cancelli tutto il testo di una Cosa da fare e poi esci dalla casella,
    la voce viene eliminata realmente dai dati e da Firebase.
  */
  document.addEventListener('focusout', event => {
    const textarea = event.target?.closest?.('.todo-text');
    if(!textarea) return;

    setTimeout(() => {
      deleteEmptyTodo(textarea);
    },0);
  }, true);

  /*
    Click su qualsiasi zona del giorno:
    titolo, ore, Cose da fare, testo, checkbox e pulsanti.
  */
  document.addEventListener('click', event => {
    if(!desktopMode()) return;

    const calendarButton = event.target.closest('[data-calendar-day]');
    if(calendarButton){
      const dayNumber = Number(calendarButton.dataset.calendarDay);
      const key = selectedCalendarKey(dayNumber);

      if(key){
        forceCompactNotes();
        pendingCalendarDayKey = key;
        expandedDayKey = key;
        expandedPanel = 'day';

        setTimeout(tryApplyPendingCalendarDay,0);
        setTimeout(tryApplyPendingCalendarDay,60);
        setTimeout(tryApplyPendingCalendarDay,180);
        setTimeout(tryApplyPendingCalendarDay,400);
        setTimeout(tryApplyPendingCalendarDay,800);
      }
      return;
    }

    const notes = event.target.closest('.week-notes');
    if(notes){
      expandNotes();
      return;
    }

    const card = event.target.closest('.day[data-key]');
    if(!card) return;

    expandDay(card);
  });

  
  /* =========================================================
     V42 · UNDO DEL PLANNER CON CTRL+Z
     ========================================================= */
  const plannerUndoStack = [];
  const PLANNER_UNDO_LIMIT = 50;
  let plannerUndoRestoring = false;
  let plannerUndoLastFocusTarget = null;
  let plannerUndoToastTimer = null;

  function cloneUndoValue(value){
    if(value == null) return value;
    if(typeof structuredClone === 'function'){
      try{return structuredClone(value);}catch(error){}
    }
    return JSON.parse(JSON.stringify(value));
  }

  function undoToast(message){
    let toast = document.querySelector('.v42-undo-toast');
    if(!toast){
      toast = document.createElement('div');
      toast.className = 'v42-undo-toast';
      toast.setAttribute('role','status');
      toast.setAttribute('aria-live','polite');
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<strong>Ctrl + Z</strong> · ${message}`;
    toast.classList.add('show');
    clearTimeout(plannerUndoToastTimer);
    plannerUndoToastTimer = setTimeout(()=>toast.classList.remove('show'),1800);
  }

  function undoEntrySignature(entry){
    try{
      if(entry.type === 'organizer') return `organizer:${JSON.stringify(entry.notes)}`;
      if(entry.type === 'day') return `day:${entry.key}:${JSON.stringify(entry.value)}`;
      if(entry.type === 'day-pair') return `day-pair:${JSON.stringify(entry.days)}`;
    }catch(error){}
    return `${entry.type}:${Date.now()}`;
  }

  function pushPlannerUndo(entry){
    if(plannerUndoRestoring || !entry) return;
    entry.signature = undoEntrySignature(entry);
    const last = plannerUndoStack[plannerUndoStack.length-1];
    if(last && last.signature === entry.signature) return;
    plannerUndoStack.push(entry);
    if(plannerUndoStack.length > PLANNER_UNDO_LIMIT){
      plannerUndoStack.splice(0,plannerUndoStack.length-PLANNER_UNDO_LIMIT);
    }
  }

  function snapshotOrganizerUndo(label='Modifica note'){
    try{
      if(typeof organizerNotes === 'undefined') return;
      pushPlannerUndo({type:'organizer',label,notes:cloneUndoValue(organizerNotes)});
    }catch(error){console.warn('Snapshot note non riuscito',error)}
  }

  function snapshotDayUndoByKey(key,label='Modifica giornata'){
    if(!key) return;
    try{
      if(typeof dataCache === 'undefined') return;
      const current = dataCache[key];
      if(!current) return;
      pushPlannerUndo({type:'day',key,label,value:cloneUndoValue(current)});
    }catch(error){console.warn('Snapshot giornata non riuscito',error)}
  }

  function dayKeyFromUndoTarget(target){
    if(!target?.closest) return '';
    const card = target.closest('.day[data-key]');
    if(card?.dataset?.key) return card.dataset.key;
    const upcoming = target.closest('[data-upcoming-date]');
    if(upcoming?.dataset?.upcomingDate) return upcoming.dataset.upcomingDate;
    if(target.closest('#quickTaskBtn')) return document.getElementById('quickTaskDate')?.value || '';
    if(target.closest('#mobileQuickTaskBtn')) return document.getElementById('mobileQuickTaskDate')?.value || '';
    return '';
  }

  function isOrganizerUndoTarget(target){
    return Boolean(target?.closest?.('.organizer-note-input,[data-organizer-note-delete],[data-organizer-add-row]'));
  }

  function isDayUndoTarget(target){
    return Boolean(target?.closest?.([
      '.hour-input','.hour-minute','[data-hour-check]','.extra-hour-del',
      '.todo-text','[data-task-check]','[data-task-del]','.todo-add input','.todo-add button',
      '.upcoming-check','#quickTaskBtn','#mobileQuickTaskBtn'
    ].join(',')));
  }

  async function restorePlannerUndo(entry){
    if(!entry) return;
    plannerUndoRestoring = true;
    try{
      if(entry.type === 'organizer'){
        if(typeof organizerNotes === 'undefined' || typeof renderAllOrganizerNotes !== 'function' || typeof saveOrganizerNotesSetting !== 'function') return;
        organizerNotes.splice(0,organizerNotes.length,...cloneUndoValue(entry.notes));
        renderAllOrganizerNotes(true);
        await saveOrganizerNotesSetting();
        if(typeof resizeAllTextareas === 'function') resizeAllTextareas(document);
        undoToast(entry.label || 'Note ripristinate');
        return;
      }
      if(entry.type === 'day-pair'){
        if(
          typeof dataCache === 'undefined' ||
          typeof dateFromKey !== 'function' ||
          typeof saveDay !== 'function'
        ) return;

        for(const day of (entry.days || [])){
          const d = dateFromKey(day.key);
          if(!d) continue;

          dataCache[day.key] = cloneUndoValue(day.value);
          const val = dataCache[day.key];

          const card = document.querySelector(`.day[data-key="${day.key}"]`);
          if(card){
            const hoursEl = card.querySelector(`[data-hours="${day.key}"]`);
            const listEl = card.querySelector(`[data-list="${day.key}"]`);

            if(hoursEl && typeof renderHours === 'function'){
              renderHours(hoursEl,d,val);
            }
            if(listEl && typeof renderTodos === 'function'){
              renderTodos(listEl,val);
            }
          }

          await saveDay(d);
        }

        if(typeof renderUpcomingPanels === 'function'){
          await renderUpcomingPanels();
        }
        if(typeof resizeAllTextareas === 'function'){
          resizeAllTextareas(document);
        }
        if(typeof applyCompactHours === 'function'){
          applyCompactHours();
        }

        undoToast(entry.label || 'Spostamento annullato');
        return;
      }

      if(entry.type === 'day'){
        if(typeof dataCache === 'undefined' || typeof dateFromKey !== 'function' || typeof saveDay !== 'function') return;
        const d = dateFromKey(entry.key);
        if(!d) return;
        dataCache[entry.key] = cloneUndoValue(entry.value);
        const val = dataCache[entry.key];
        const card = document.querySelector(`.day[data-key="${entry.key}"]`);
        if(card){
          const hoursEl = card.querySelector(`[data-hours="${entry.key}"]`);
          const listEl = card.querySelector(`[data-list="${entry.key}"]`);
          if(hoursEl && typeof renderHours === 'function') renderHours(hoursEl,d,val);
          if(listEl && typeof renderTodos === 'function') renderTodos(listEl,val);
        }
        await saveDay(d);
        if(typeof renderUpcomingPanels === 'function') await renderUpcomingPanels();
        if(typeof resizeAllTextareas === 'function') resizeAllTextareas(document);
        if(typeof applyCompactHours === 'function') applyCompactHours();
        undoToast(entry.label || 'Modifica ripristinata');
      }
    }catch(error){
      console.error('Ctrl+Z Planner non riuscito',error);
      undoToast('Ripristino non riuscito');
    }finally{
      plannerUndoRestoring = false;
    }
  }

  document.addEventListener('pointerdown',event=>{
    if(plannerUndoRestoring) return;
    const target = event.target;
    if(isOrganizerUndoTarget(target)){
      const destructive = target.closest('[data-organizer-note-delete]');
      const add = target.closest('[data-organizer-add-row]');
      snapshotOrganizerUndo(destructive ? 'Riga ripristinata' : add ? 'Aggiunta riga annullata' : 'Note ripristinate');
      return;
    }
    if(isDayUndoTarget(target)){
      const key = dayKeyFromUndoTarget(target);
      if(!key) return;
      let label = 'Modifica ripristinata';
      if(target.closest('[data-task-del]')) label = 'Cosa da fare ripristinata';
      else if(target.closest('.extra-hour-del')) label = 'Riga oraria ripristinata';
      else if(target.closest('.todo-add button,#quickTaskBtn,#mobileQuickTaskBtn')) label = 'Aggiunta annullata';
      else if(target.closest('[data-task-check],[data-hour-check],.upcoming-check')) label = 'Flag ripristinato';
      snapshotDayUndoByKey(key,label);
    }
  },true);

  document.addEventListener('focusin',event=>{
    if(plannerUndoRestoring) return;
    const target = event.target;
    if(target === plannerUndoLastFocusTarget) return;
    plannerUndoLastFocusTarget = target;
    if(target?.matches?.('.organizer-note-input')){
      snapshotOrganizerUndo('Testo note ripristinato');
      return;
    }
    if(target?.matches?.('.hour-input,.hour-minute,.todo-text')){
      snapshotDayUndoByKey(dayKeyFromUndoTarget(target),'Testo ripristinato');
    }
  },true);

  document.addEventListener('focusout',event=>{
    if(event.target === plannerUndoLastFocusTarget) plannerUndoLastFocusTarget = null;
  },true);

  document.addEventListener('keydown',event=>{
    if(plannerUndoRestoring) return;
    const target = event.target;
    if(event.ctrlKey && !event.altKey && !event.shiftKey && String(event.key).toLowerCase()==='z'){
      if(!plannerUndoStack.length) return;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();
      restorePlannerUndo(plannerUndoStack.pop());
      return;
    }
    /* V47: Ctrl+4 sulle Note si annulla con Ctrl+Z come le altre modifiche. */
    if(event.ctrlKey && (event.code === 'Digit4' || event.code === 'Numpad4' || event.key === '4')){
      if(target?.matches?.('.organizer-note-input')) snapshotOrganizerUndo('Evidenziazione ripristinata');
      return;
    }
    if(event.ctrlKey && event.key === '1'){
      if(target?.closest?.('[data-organizer-notes]')) snapshotOrganizerUndo('Modifica ripristinata');
      else snapshotDayUndoByKey(dayKeyFromUndoTarget(target),'Flag ripristinato');
      return;
    }
    if(event.key === 'Enter' && !event.altKey){
      if(target?.matches?.('.organizer-note-input')){
        snapshotOrganizerUndo('Riga ripristinata');
        return;
      }
      if(target?.matches?.('.todo-add input,.hour-input,.todo-text')){
        snapshotDayUndoByKey(dayKeyFromUndoTarget(target),'Modifica ripristinata');
      }
    }
  },true);


  /* =========================================================
     V42 · INVIO NELLE NOTE = INSERISCI UNA NUOVA RIGA SOTTO
     ========================================================= */
  document.addEventListener('keydown', event => {
    const textarea = event.target?.closest?.('.organizer-note-input');
    if(!textarea) return;

    if(event.key !== 'Enter' || event.altKey) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const index = Number(textarea.dataset.organizerNoteIndex);
    if(!Number.isInteger(index) || index < 0) return;

    /* Mantiene l'ultimo testo digitato prima dell'inserimento. */
    if(typeof organizerNotes !== 'undefined' && index < organizerNotes.length){
      organizerNotes[index] = textarea.value;
    }

    /* Snapshot per Ctrl+Z prima di modificare l'array. */
    if(typeof snapshotOrganizerUndo === 'function'){
      snapshotOrganizerUndo('Aggiunta riga annullata');
    }

    const container =
      textarea.closest('[data-organizer-notes]') ||
      document.querySelector('[data-organizer-notes="desktop"]') ||
      document.querySelector('[data-organizer-notes="mobile"]');

    /* addOrganizerRow(index) esegue splice(index+1,0,''):
       crea quindi SEMPRE una nuova riga subito sotto e sposta le altre. */
    if(typeof addOrganizerRow === 'function'){
      addOrganizerRow(index, container);
      return;
    }

    /* Fallback */
    if(typeof organizerNotes !== 'undefined'){
      organizerNotes.splice(index + 1, 0, '');
      if(typeof renderAllOrganizerNotes === 'function') renderAllOrganizerNotes(true);
      if(typeof saveOrganizerNotesSetting === 'function') saveOrganizerNotesSetting();

      requestAnimationFrame(() => {
        const next = container?.querySelector(`[data-organizer-note-index="${index + 1}"]`);
        next?.focus();
      });
    }
  }, true);

function initialize(){
    /* Rimuoviamo l'eventuale zoom lasciato da V25. */
    document.querySelector('.planner-layout')?.style.removeProperty('zoom');

    ensureStandardButton();
    ensureNotesActions();
    ensureLargeDayButtons(document);
    ensureMoveTomorrowButtons(document);
    prepareFields(document);
    applyExpandedLayout();
    applyNotesLayout();
    updateCompactNotesSpan();
    applyCompactHours();

    const observer = new MutationObserver(mutations => {
      let changed = false;

      for(const mutation of mutations){
        mutation.addedNodes.forEach(node => {
          if(node.nodeType !== 1) return;
          prepareFields(node);
          changed = true;
        });
      }

      ensureStandardButton();
      ensureNotesActions();
      ensureLargeDayButtons(document);
      ensureMoveTomorrowButtons(document);

      if(pendingCalendarDayKey){
        tryApplyPendingCalendarDay();
      }else if(expandedPanel === 'notes'){
        forceCompactDays();
        applyNotesLayout();
      }else if(expandedPanel === 'day' && expandedDayKey){
        forceCompactNotes();
        applyExpandedLayout();
      }else{
        forceCompactDays();
        forceCompactNotes();

        if(changed){
          applyCompactHours();
          resizeAllTextareas(document);
        }

        updateCompactNotesSpan();
      }
    });

    observer.observe(document.body,{
      childList:true,
      subtree:true
    });

    window.addEventListener('resize',() => {
      document.querySelector('.planner-layout')?.style.removeProperty('zoom');

      if(expandedPanel === 'notes'){
        forceCompactDays();
        applyNotesLayout();
        focusExpandedNotes();
      }else if(expandedPanel === 'day' && expandedDayKey){
        forceCompactNotes();
        applyExpandedLayout();

        const card = document.querySelector(
          `.day[data-key="${expandedDayKey}"]`
        );
        focusExpandedCard(card);
      }else{
        forceCompactDays();
        forceCompactNotes();
        applyCompactHours();
        resizeAllTextareas(document);
      }

      updateCompactNotesSpan();
    });

    setTimeout(() => {
      document.querySelector('.planner-layout')?.style.removeProperty('zoom');
      applyCompactHours();
      resizeAllTextareas(document);
    },250);
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded',initialize,{once:true});
  }else{
    initialize();
  }
})();