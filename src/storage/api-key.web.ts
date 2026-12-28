const NAME = 'claude-api-key';

/** Browsers have no keychain, so the key is forgotten when the tab closes. */
export const loadApiKey = async () => sessionStorage.getItem(NAME) ?? '';
export const saveApiKey = async (key: string) => {
  if (key) sessionStorage.setItem(NAME, key);
  else sessionStorage.removeItem(NAME);
};
