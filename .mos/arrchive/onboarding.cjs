const filename = 'arrchive-onboarding.json';
const steps = ['sources', 'quality', 'complete'];
const transitions = {sources: ['quality'], quality: ['sources', 'complete'], complete: []};

function createOnboarding({read, write, SetupError}) {
  const missing = Symbol();
  function state() {
    try {
      const record = read(filename, missing);
      if (record === missing) return read('arrchive-account.json', null) ? 'complete' : null;
      if (record?.version !== 1 || !steps.includes(record.step)) throw Error('Invalid onboarding state');
      return record.step;
    } catch {
      throw new SetupError('failed', 'Setup progress could not be read. Check the app configuration in MOS and retry.', 503);
    }
  }
  function save(step) {
    try {
      write(filename, {version: 1, step});
    } catch {
      throw new SetupError('failed', 'Setup progress could not be saved. Check the app configuration in MOS and retry.', 503);
    }
    return step;
  }
  function change(from, step) {
    if (!steps.includes(from) || !steps.includes(step)) throw new SetupError('failed', 'Choose a valid setup step.', 400);
    const current = state();
    if (current === step) return current;
    if (current !== from || !transitions[from].includes(step)) {
      throw new SetupError('failed', 'Setup progress changed. Reload to continue from the saved step.', 409);
    }
    return save(step);
  }
  return {state, initialize: () => state() ?? save('sources'), change};
}

module.exports = {createOnboarding};
