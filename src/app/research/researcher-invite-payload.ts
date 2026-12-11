import type { ResearcherInviteOrganization } from '@/services/api/researcher-directory';
import type { OrganizationOption } from './organization-options';

/**
 * Map a picked organization option to the invite request shape.
 *
 * A stored organization is sent by id. A pending ROR organization keeps its
 * ROR id and metadata. A free-form pending organization is sent by name with
 * only the known optional fields; undefined fields are omitted.
 *
 * @param option - The organization picked in the combobox.
 * @returns The organization payload for the invite request.
 */
export function toInviteOrganization(
  option: OrganizationOption
): ResearcherInviteOrganization {
  const pending = option.pending;
  if (pending === undefined) {
    return { id: option.id };
  }

  if (pending.rorId !== undefined && pending.rorId !== '') {
    return {
      rorId: pending.rorId,
      name: pending.name,
      ...(pending.city === undefined ? {} : { city: pending.city }),
      ...(pending.country === undefined ? {} : { country: pending.country }),
      ...(pending.website === undefined ? {} : { website: pending.website })
    };
  }

  return {
    name: pending.name,
    ...(pending.country === undefined ? {} : { country: pending.country }),
    ...(pending.website === undefined ? {} : { website: pending.website })
  };
}
