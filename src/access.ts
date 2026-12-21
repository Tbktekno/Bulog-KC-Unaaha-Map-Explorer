export const roles = {
  admin: 'Admin Kantor',
  maklon: 'OS Maklon',
  gudang: 'OS Gudang',
  pimpinan: 'Pimpinan',
};
export type Role = keyof typeof roles;
export type Profile = { uid: string; name: string; role: Role };
export type Session = Profile & { sites: string[] };
export type Assignment = { site: string; uid: string };
export type Directory = { users: Profile[]; assignments: Assignment[] };
