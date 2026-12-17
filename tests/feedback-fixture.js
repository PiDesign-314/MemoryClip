/* Local DOM fixture: the saved-memory notice must open the memory space. */
(async () => {
  const results = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const show = (kind, id) => window.__listener({ type: 'SHOW_SAVE_FEEDBACK', kind, id }, null, () => {});
  const toast = () => document.getElementById('mi-memory-save-feedback');
  const ID = '11111111-2222-3333-4444-555555555555';

  try {
    show('success', ID);
    assert(toast() && toast().classList.contains('mi-memory-openable'), 'success toast is not clickable');
    assert(!toast().querySelector('.mi-memory-open') && !toast().textContent.includes('查看'), 'hint icon or text returned');
    toast().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert(window.__sent.at(-1)?.type === 'OPEN_MEMORY', 'click did not request the memory');
    assert(window.__sent.at(-1)?.id === ID, 'click sent the wrong id');
    results.push('PASS clicking the notice opens the memory');

    show('duplicate', '22222222-2222-3333-4444-555555555555');
    assert(toast().classList.contains('mi-memory-openable'), 'duplicate toast is not clickable');
    toast().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert(window.__sent.at(-1)?.id === '22222222-2222-3333-4444-555555555555', 'keyboard did not open the memory');
    results.push('PASS keyboard opens the existing memory');

    show('error');
    assert(!toast().classList.contains('mi-memory-openable'), 'error toast became clickable');
    assert(!toast().querySelector('.mi-memory-open'), 'error toast shows a view hint');
    results.push('PASS error toast stays passive');

    document.getElementById('results').textContent = 'PASS ' + results.length + ' feedback cases\n' + results.join('\n');
  } catch (error) {
    document.getElementById('results').textContent = 'FAIL ' + error.message + '\n' + results.join('\n');
  }
})();
