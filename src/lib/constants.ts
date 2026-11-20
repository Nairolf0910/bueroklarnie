// Status configurations for service requests
export const REQUEST_STATUS = {
  EINGEGANGEN: 'Eingegangen',
  IN_PRUEFUNG: 'In Prüfung',
  RUECKFRAGE: 'Rückfrage',
  ABGESCHLOSSEN: 'Abgeschlossen',
} as const;

export const REQUEST_STATUS_VALUES = Object.values(REQUEST_STATUS);

// Status configurations for tasks
export const TASK_STATUS = {
  OFFEN: 'offen',
  IN_BEARBEITUNG: 'in_bearbeitung',
  ERLEDIGT: 'erledigt',
} as const;

// Priority levels
export const PRIORITY = {
  NIEDRIG: 'Niedrig',
  NORMAL: 'Normal',
  HOCH: 'Hoch',
} as const;

// Contact message status
export const CONTACT_STATUS = {
  UNREAD: 'unread',
  READ: 'read',
  RESPONDED: 'responded',
  ARCHIVED: 'archived',
} as const;

// User roles
export const USER_ROLES = {
  ADMIN: 'admin',
  CLIENT: 'client',
  USER: 'user',
} as const;
