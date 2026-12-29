export interface User {
  _id?: string
  name: string
  /** Plan 948: the person's real name (optional, up to 60 chars); screens show it before the login name. */
  displayName?: string
  email: string
  imgUrl?: string
  businessId?: string
  businessRole?: 'owner' | 'staff' | 'consultant'
  /** The user's own business; `businessId` is the active one (plan 632). */
  homeBusinessId?: string
  /** Set while the user works in another business than his own. */
  acting?: 'consultant' | 'platform'
  /** The resolved modules of the home business, sent only while acting. */
  homeModules?: string[]
  isPlatformAdmin?: boolean
  /** Plan 584: the terms version this user last accepted; null/missing = never. */
  termsAcceptedVersion?: string | null
  /** Plan 886: the owner typed the password; the person must choose their own. */
  mustChangePassword?: boolean
  /** Plan 1031: ids of the guided page tours this person has seen. */
  toursSeen?: string[]
}
