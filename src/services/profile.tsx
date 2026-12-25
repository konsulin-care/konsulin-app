import { validateEmail } from '@/utils/validation';
import { useMutation } from '@tanstack/react-query';
import { Bundle, Patient, Practitioner } from 'fhir/r4';
import { apiRequest } from './api-request';
import { invokeHook } from './hook';

type IProfileRequest = {
  payload: Patient | Practitioner;
};

type ProfileResource = Patient | Practitioner;

type EmailExistenceResponse = {
  exists: boolean;
  patientIds: string[];
  practitionerIds: string[];
  status: string;
};

type ModifyProfileResponseItem = {
  chatwoot_id?: number | string;
  email?: string;
  phone_number?: string;
  phoneNumber?: string;
};

/** Create a new FHIR profile for the given user and role type. */
export const createProfile = ({
  userId,
  email,
  phoneNumber,
  type
}: {
  userId: string;
  email: string;
  phoneNumber: string;
  type: string;
}) => {
  const telecom = [];

  if (email && typeof email === 'string' && email.trim() !== '') {
    telecom.push({
      system: 'email',
      use: 'home',
      value: email.trim()
    });
  }

  if (
    phoneNumber &&
    typeof phoneNumber === 'string' &&
    phoneNumber.trim() !== ''
  ) {
    telecom.push({
      system: 'phone',
      use: 'mobile',
      value: phoneNumber.trim()
    });
  }

  const payload = {
    resourceType: type,
    active: true,
    identifier: userId
      ? [
          {
            system: 'https://login.konsulin.care/userid',
            value: userId
          }
        ]
      : [],
    ...(telecom.length > 0 && { telecom })
  };

  return apiRequest<Patient | Practitioner>('POST', `/fhir/${type}`, {
    body: payload
  });
};

/** Look up a FHIR profile by user ID and role type. */
export const getProfileByIdentifier = async ({
  userId,
  type
}: {
  userId: string;
  type: string;
}): Promise<Patient | Practitioner | null> => {
  const bundle = await apiRequest<Bundle>('GET', `/fhir/${type}`, {
    params: { identifier: `https://login.konsulin.care/userid|${userId}` }
  });

  const entries = bundle?.entry;

  if (Array.isArray(entries) && entries.length > 0 && entries[0]?.resource) {
    return entries[0].resource as Patient | Practitioner;
  }

  return null;
};

/** Fetch a FHIR profile by its resource ID and type. */
export const getProfileById = async (
  id: string,
  type: 'Patient' | 'Practitioner'
): Promise<ProfileResource> => {
  if (!id) throw new Error('Missing FHIR id');

  const response = await apiRequest<ProfileResource>(
    'GET',
    `/fhir/${type}/${id}`,
    {}
  );

  return response;
};

/** Check whether an email is already registered. */
export const checkEmailExists = (email: string) => {
  return apiRequest<EmailExistenceResponse>(
    'GET',
    '/api/v1/auth/passwordless/email/exists',
    { params: { email } }
  );
};

/** Sign up a new user via email (returns JWT or verification token). */
export const signupByEmail = (email: string) => {
  if (!email) throw new Error('Missing email');

  return apiRequest('POST', '/api/v1/auth/signinup/code', {
    body: {
      email,
      shouldTryLinkingWithSessionUser: false
    }
  });
};

/** Mutation hook to update user profile via PATCH. */
export const useUpdateProfile = () => {
  return useMutation<ProfileResource, Error, IProfileRequest>({
    mutationKey: ['update-profile'],
    mutationFn: async ({ payload }) => {
      const { id, resourceType } = payload;
      try {
        return await apiRequest<ProfileResource>(
          'PUT',
          `/fhir/${resourceType}/${id}`,
          { body: payload }
        );
      } catch (error) {
        console.error(`Error updating profile ${resourceType} : `, error);
        throw error;
      }
    }
  });
};

/** Strip non-digit characters and leading '0' or '62' prefix, return last 11+ digits. */
function normalizePhone(phone: string): string {
  if (!phone) return '';
  return phone.startsWith('+') ? phone.replace(/^\++/, '+') : `+${phone}`;
}

/** Create or update a FHIR Practitioner/Patient profile resource. */
export const modifyProfile = async ({
  email,
  phoneNumber,
  name
}: {
  email?: string | null;
  phoneNumber?: string | null;
  name: string;
}): Promise<{
  chatwootId: string;
  email?: string;
  phoneNumber?: string;
  // eslint-disable-next-line complexity
}> => {
  const trimmedName = (name || '').trim();
  const trimmedEmail = (email ?? '').trim();
  const trimmedPhone = (phoneNumber ?? '').trim();
  const phoneForRequest = normalizePhone(trimmedPhone);

  if (!trimmedName) {
    throw new Error('Missing name for modify-profile');
  }

  if (!trimmedEmail && !trimmedPhone) {
    throw new Error('Missing email or phoneNumber for modify-profile');
  }

  if (trimmedEmail && !validateEmail(trimmedEmail)) {
    throw new Error('Invalid email for modify-profile');
  }

  const body: Record<string, string> = {
    name: trimmedName
  };
  if (trimmedEmail) body.email = trimmedEmail;
  if (phoneForRequest) body.phoneNumber = phoneForRequest;

  const data = await invokeHook<ModifyProfileResponseItem[]>(
    'automation',
    'modify-profile',
    { body }
  );
  const first: ModifyProfileResponseItem | null =
    Array.isArray(data) && data.length > 0 ? data[0] : null;
  const chatwootId = first?.chatwoot_id;

  if (!chatwootId) {
    throw new Error('Invalid modify-profile response');
  }

  const phone = first?.phoneNumber ?? first?.phone_number;
  return {
    chatwootId: String(chatwootId),
    ...(first?.email != null && first.email !== '' && { email: first.email }),
    ...(phone != null && phone !== '' && { phoneNumber: phone })
  };
};

/** Upload a user avatar image to Chatwoot. */
export const uploadAvatar = async (
  chatwootId: string,
  file: File | Blob
): Promise<string> => {
  if (!chatwootId) throw new Error('Missing chatwoot_id');

  const formData = new FormData();
  formData.append('chatwoot_id', chatwootId);
  formData.append('avatar', file);

  const data = await invokeHook<Array<{ avatar_url?: string }>>(
    'automation',
    'update-avatar',
    {
      body: formData,
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    }
  );

  const url =
    Array.isArray(data) && data.length > 0 ? data[0]?.avatar_url : null;

  if (!url) {
    throw new Error('Failed to upload avatar');
  }

  return url;
};
