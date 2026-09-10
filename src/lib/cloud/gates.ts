import { CloudUploadDecision, CloudUploadInput } from './types';

/**
 * Per-file gate for My Cloud. Unpaid jobs and preview bytes never upload.
 * A paid neighbour in a batch does not unlock this file.
 */
export function decideCloudUpload(input: {
  entitled: boolean;
  previewSeconds: number;
  queueUseId?: string;
  fileIdentity?: string;
  byteLength?: number;
  authenticated: boolean;
  configured: boolean;
  /** Off removes the paid/preview refusals; ownership and identity remain. */
  paymentsEnabled?: boolean;
}): CloudUploadDecision {
  const paymentsEnabled = input.paymentsEnabled ?? true;
  if (!input.configured) return { allowed: false, reason: 'not-configured' };
  if (!input.authenticated) return { allowed: false, reason: 'unauthenticated' };
  if (!input.queueUseId?.trim() || !input.fileIdentity?.trim()) {
    return { allowed: false, reason: 'missing-identity' };
  }
  if (paymentsEnabled) {
    if (!input.entitled) return { allowed: false, reason: 'unpaid' };
    if (input.previewSeconds > 0) return { allowed: false, reason: 'preview' };
  }
  if (!input.byteLength || input.byteLength <= 0) {
    return { allowed: false, reason: 'missing-audio' };
  }
  return { allowed: true, reason: 'paid' };
}

export function decideCloudUploadFromJob(
  input: CloudUploadInput,
  options: { authenticated: boolean; configured: boolean; paymentsEnabled?: boolean }
): CloudUploadDecision {
  return decideCloudUpload({
    entitled: input.entitled,
    previewSeconds: input.previewSeconds,
    queueUseId: input.queueUseId,
    fileIdentity: input.fileIdentity,
    byteLength: input.data.byteLength,
    authenticated: options.authenticated,
    configured: options.configured,
    paymentsEnabled: options.paymentsEnabled,
  });
}

export function cloudDenyMessage(reason: CloudUploadDecision['reason'] | string): string {
  switch (reason) {
    case 'unpaid':
      return 'Save to my cloud stays locked until this file is paid.';
    case 'preview':
      return 'Preview files never upload. Encode the full file after purchase, then save.';
    case 'missing-identity':
      return 'This file is not ready to save — identity is still missing.';
    case 'missing-audio':
      return 'There is no full render to upload.';
    case 'unauthenticated':
      return 'Sign in to save this paid render to your cloud.';
    case 'not-configured':
      return 'Connect your Supabase to save this paid render.';
    case 'quota':
      return 'This render would exceed your cloud quota.';
    case 'rls':
      return 'Cloud storage refused that path. Objects must live under your user id.';
    default:
      return typeof reason === 'string' && reason
        ? reason
        : 'Cloud save failed. Local download still works.';
  }
}
