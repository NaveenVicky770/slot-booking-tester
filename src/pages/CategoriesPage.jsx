import { useState, useEffect } from 'react';
import { api } from '../api';

export default function CategoriesPage({ onSelect, selected }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [raw, setRaw] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getCategories();
      setRaw(data);
      // Normalize: API may return array or { categories: [...] } or { data: [...] }
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.categories)
        ? data.categories
        : Array.isArray(data?.data)
        ? data.data
        : Object.entries(data).map(([key, val]) =>
            typeof val === 'object' ? { key, ...val } : { key, name: key }
          );
      setCategories(list);
    } catch (e) {
      setError(JSON.stringify(e?.data ?? e, null, 2));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <button id="refresh-categories-btn" className="btn btn-ghost" onClick={load} disabled={loading}>
          {loading ? <span className="spinner" /> : '↻'} Refresh
        </button>
      </div>

      {error && (
        <div className="alert alert-error">
          <span>⚠️</span>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 }}>{error}</pre>
        </div>
      )}

      {loading && <div className="loading-center"><span className="spinner" /> Loading categories…</div>}

      {!loading && categories.length === 0 && !error && (
        <div className="alert alert-info">ℹ️ No categories returned. Check your API URL and token in Settings.</div>
      )}

      <div className="category-grid">
        {categories.map((cat, i) => {
          const key = cat.key ?? cat.id ?? cat.slug ?? cat.name ?? String(i);
          const name = cat.name ?? cat.displayName ?? cat.title ?? key;
          const desc = cat.description ?? cat.desc ?? '';
          const type = cat.type ?? cat.category_type ?? '';
          const isSelected = selected === key;
          return (
            <div
              key={key}
              id={`category-card-${key}`}
              className={`category-card${isSelected ? ' selected' : ''}`}
              onClick={() => onSelect(key)}
            >
              <div className="category-name">{name}</div>
              {desc && <div className="category-desc">{desc}</div>}
              <div className="category-chip">{type || key}</div>
              {cat.maxConcurrentUsers != null && (
                <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-dim)' }}>
                  Max slots: {cat.maxConcurrentUsers}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {raw && (
        <details style={{ marginTop: 24 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--text-muted)' }}>Raw API response</summary>
          <pre style={{ marginTop: 8, fontSize: 12, background: 'var(--surface2)', padding: 16, borderRadius: 8, overflow: 'auto', color: 'var(--text-muted)' }}>
            {JSON.stringify(raw, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
