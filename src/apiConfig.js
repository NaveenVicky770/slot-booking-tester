export const API_ENVIRONMENTS = {
  local: {
    id: 'local',
    label: 'Local',
    base: 'http://localhost:3000',
  },
  dev: {
    id: 'dev',
    label: 'Dev',
    base: 'https://v2.dev.sandbox.iudx.io/api/',
  },
};

export const DEFAULT_API_ENV = 'local';
export const DEFAULT_API_BASE = API_ENVIRONMENTS[DEFAULT_API_ENV].base;

export function getApiBase() {
  return localStorage.getItem('api_base') || DEFAULT_API_BASE;
}

export function getApiEnv() {
  const savedEnv = localStorage.getItem('api_env');
  if (savedEnv && API_ENVIRONMENTS[savedEnv]) return savedEnv;

  const savedBase = localStorage.getItem('api_base');
  const matched = Object.values(API_ENVIRONMENTS).find(env => env.base === savedBase);
  return matched?.id ?? DEFAULT_API_ENV;
}

export function buildApiUrl(path, base = getApiBase()) {
  return `${base}${path}`;
}
