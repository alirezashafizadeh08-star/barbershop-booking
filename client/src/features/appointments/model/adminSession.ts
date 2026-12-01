import { AdminApiError } from '../api/adminAppointmentsApi.ts';

const STORAGE_KEY = 'barbershop_admin_token';
const USERNAME_KEY = 'barbershop_admin_username';

export function getStoredAdminToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredAdminUsername(): string | null {
  try {
    return localStorage.getItem(USERNAME_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminSession(token: string, username: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, token);
    localStorage.setItem(USERNAME_KEY, username);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredAdminSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(USERNAME_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Determines whether an error from admin endpoints represents an expired or unauthorized session.
 */
export function isUnauthorizedAdminError(error: unknown): boolean {
  if (error instanceof AdminApiError && error.status === 401) {
    return true;
  }
  if (error instanceof Error) {
    return error.message.includes('منقضی') || error.message.includes('دسترسی غیرمجاز');
  }
  return false;
}
