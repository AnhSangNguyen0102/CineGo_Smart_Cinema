import apiClient from './client';
import {
  LoginPayload,
  RegisterPayload,
  TokenResponse,
  UserPublic,
} from '../types/auth';

/**
 * Register a new customer account.
 * Endpoint: POST /api/v1/auth/register
 */
export async function register(payload: RegisterPayload): Promise<UserPublic> {
  const { data } = await apiClient.post<UserPublic>('/auth/register', {
    full_name: payload.full_name.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone?.trim() || null,
    password: payload.password,
    password_confirmation: payload.password_confirmation,
  });
  return data;
}

/**
 * Log in with email and password to receive bearer token.
 * Endpoint: POST /api/v1/auth/login
 */
export async function login(payload: LoginPayload): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/auth/login', {
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  });
  return data;
}

/**
 * Revoke the current authenticated session on the backend.
 * Endpoint: POST /api/v1/auth/logout
 */
export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

/**
 * Retrieve the current authenticated user profile.
 * Endpoint: GET /api/v1/auth/me
 */
export async function me(): Promise<UserPublic> {
  const { data } = await apiClient.get<UserPublic>('/auth/me');
  return data;
}

export interface UpdateProfilePayload {
  full_name?: string;
  phone?: string | null;
  current_password?: string;
  new_password?: string;
  new_password_confirmation?: string;
}

/**
 * Update current user's profile or password.
 * Pass `accessToken` to explicitly pin the request to the initiating session.
 * Endpoint: PATCH /api/v1/auth/me
 */
export async function updateProfile(
  payload: UpdateProfilePayload,
  accessToken?: string
): Promise<UserPublic> {
  const { data } = await apiClient.patch<UserPublic>(
    '/auth/me',
    payload,
    accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
  );
  return data;
}

export interface PasswordResetRequestResponse {
  message: string;
  demo_token?: string;
}

/**
 * Request a one-time password reset token.
 * Endpoint: POST /api/v1/auth/password-reset/request
 */
export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResponse> {
  const { data } = await apiClient.post<PasswordResetRequestResponse>('/auth/password-reset/request', {
    email: email.trim().toLowerCase(),
  });
  return data;
}

/**
 * Confirm password reset using one-time token and new password.
 * Endpoint: POST /api/v1/auth/password-reset/confirm
 */
export async function confirmPasswordReset(payload: {
  token: string;
  new_password: string;
  new_password_confirmation: string;
}): Promise<void> {
  await apiClient.post('/auth/password-reset/confirm', payload);
}
