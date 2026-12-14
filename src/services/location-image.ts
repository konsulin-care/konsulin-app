import { getAPI, type ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { fetchCSRFToken } from '@/services/auth';

/** Options for {@link uploadLocationImage}. */
export interface UploadLocationImageOptions {
  /** Optional API client override; defaults to the direct multipart instance. */
  client?: ApiClient;
}

/** Response shape returned by the location media endpoint. */
interface LocationImageResponse {
  url: string;
}

/**
 * Uploads a processed location image through the direct multipart API instance.
 *
 * The CSRF token is attached as `X-CSRF-Token` when available, matching the
 * previous direct Axios call.
 *
 * @param formData - Multipart body containing the `file` field.
 * @param options - Optional client override.
 * @returns The uploaded image URL.
 */
export async function uploadLocationImage(
  formData: FormData,
  options: UploadLocationImageOptions = {}
): Promise<LocationImageResponse> {
  const client =
    options.client ?? (await getAPI({ proxy: false, multipart: true }));
  const csrfToken = await fetchCSRFToken();

  return apiRequest<LocationImageResponse>('POST', '/api/media/location', {
    body: formData,
    headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
    client
  });
}
