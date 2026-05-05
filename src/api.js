import { buildApiUrl, getApiBase } from './apiConfig';

// Central API helper — reads base URL + token from localStorage
const cfg = () => ({
  base: getApiBase(),
  token: localStorage.getItem('api_token') || '',
});

const headers = () => ({
  Authorization: `Bearer ${cfg().token}`,
  'Content-Type': 'application/json',
});

async function req(method, path, body) {
  const { base } = cfg();
  const res = await fetch(buildApiUrl(path, base), {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) throw { status: res.status, data };
  return data;
}

export const api = {
  getCategories: () => req('GET', '/v1/categories'),

  getCalendar: (category, month) =>
    req('GET', `/v1/slots/calendar?category=${encodeURIComponent(category)}&month=${month}`),

  getAvailableSlots: (category, date) =>
    req('GET', `/v1/slots/available?category=${encodeURIComponent(category)}&date=${date}`),

  createBooking: (body) => req('POST', '/v1/bookings', body),

  getBookings: (params = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.limit != null) q.set('limit', params.limit);
    if (params.offset != null) q.set('offset', params.offset);
    return req('GET', `/v1/bookings?${q.toString()}`);
  },

  cancelBooking: (id) => req('PATCH', `/v1/bookings/${id}/cancel`),

  resetBooking: (id) => req('PATCH', `/v1/bookings/${id}/reset`),

  terminateBooking: (id) => req('PATCH', `/v1/bookings/${id}/terminate`),

  extendBooking: (id) => req('PATCH', `/v1/bookings/${id}/extend`),

  getNotebooks: (params = {}) => {
    const q = new URLSearchParams();
    if (params.limit != null) q.set('limit', params.limit);
    if (params.offset != null) q.set('offset', params.offset);
    if (params.order) q.set('order', params.order);
    return req('GET', `/v1/notebook/list?${q.toString()}`);
  },

  getNotebookStatus: (name) => req('GET', `/v1/notebook/status/${name}`),
};
